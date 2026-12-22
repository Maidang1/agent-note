// 图解页：左边选课，中间看插件结构和消息流，右边看这一课和当前这条消息。
// 数据是构建时内嵌的（build.ts），每一课的时间线来自真实运行；这里只负责画。
import { nodeExplain, stepExplain } from '../../tutorial/src/templates/default/harness/diagram/glossary.js'
import { LAYERS, NODE_H, cornerPath, layoutGraph, routeEdges, textWidth } from '../../tutorial/src/templates/default/harness/diagram/layout.js'
import { buildMessages, flowUpTo, participants, unpack } from './flow.js'

const DATA = JSON.parse(document.getElementById('data').textContent)
/** @type {import('../data.ts').LessonData[]} */
const LESSONS = DATA.lessons
// 直接打开 dist/index.html 时没有教程站点，链接指向本机默认端口。
const TUTORIAL = location.protocol === 'file:' ? 'http://localhost:4321' : ''

const $ = (selector, root = document) => root.querySelector(selector)
const esc = text => String(text).replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char])
const clip = (text, max) => [...text].length > max ? `${[...text].slice(0, max - 1).join('')}…` : text
/** 按画出来的宽度截断，中文比英文宽。 */
function fitText(text, size, max) {
  if (textWidth(text, size) <= max) return text
  const chars = [...text]
  while (chars.length > 1 && textWidth(`${chars.join('')}…`, size) > max) chars.pop()
  return `${chars.join('')}…`
}
const load = (key) => { try { return localStorage.getItem(key) } catch { return null } }
const save = (key, value) => { try { localStorage.setItem(key, value) } catch { /* 存不了就不记 */ } }

const RUN_TEXT = { files: '起始代码', solution: '答案' }
const KIND_TEXT = { struct: '结构变化', input: '用户输入', call: '事件派发', reply: '模型响应', log: '会话日志', mark: '检查点' }
const STATE_TEXT = { pending: '等待依赖', loading: '启动中', active: '已激活', failed: '失败', disposed: '已卸载', unloading: '卸载中' }
const USER = { id: 'user', label: '用户' }

const st = {
  lesson: LESSONS[0],
  run: 'solution',
  /** @type {import('./flow.js').Timeline} */
  timeline: /** @type {any} */ (null),
  /** @type {Map<string, import('./flow.js').DiagramNode>} 这次运行里出现过的全部节点，取最后一次的记录 */
  nodes: new Map(),
  idx: 0,
  playing: false,
  view: load('explained-view') === 'sequence' ? 'sequence' : 'network',
  simple: load('explained-simple') !== 'false',
  /** 点选的节点：右栏显示它的说明。 */
  node: /** @type {string | null} */ (null),
  timer: 0,
}
/** @type {import('./flow.js').Message[]} */
let MSGS = []
/** @type {import('./flow.js').Phase[]} */
let PHASES = []

/** 整次运行图上只有根：这类课（例如监听器直接挂在根上）要靠终端输出来看。 */
const rootOnly = () => st.timeline.graphs.every(graph => graph.nodes.length === 1)
const labelOf = id => id === 'user' ? USER.label : st.nodes.get(id)?.label ?? id
const isIntro = () => document.body.classList.contains('intro')

// ── 左栏
function renderList() {
  const parts = []
  let part = ''
  for (const lesson of LESSONS) {
    if (lesson.part !== part) {
      part = lesson.part
      parts.push(`<div class="gh">${esc(part)}</div>`)
    }
    const open = lesson === st.lesson
    parts.push(`<div class="li${open ? ' open' : ''}"><button type="button" data-l="${esc(lesson.id)}"${open ? ' aria-current="page"' : ''}><span class="li-t">${esc(lesson.title)}</span><span class="li-s">${esc(lesson.chapter)}</span></button>`)
    if (open) {
      const current = MSGS[st.idx]?.phase
      let turn = 0
      const items = PHASES.map((phase, index) => {
        let head = ''
        if (phase.turn && phase.turn !== turn) {
          turn = phase.turn
          const input = st.timeline.turns.find(item => item.id === turn)?.input ?? ''
          head = `<li class="turn">轮次 ${turn}${input ? `「${esc(clip(input, 16))}」` : ''}</li>`
        }
        return `${head}<li><button type="button" data-phase="${index}"${index === current ? ' aria-current="step"' : ''}><span class="num">${index + 1}</span><span>${esc(phase.title)}</span></button></li>`
      })
      parts.push(`<ol class="ps">${items.join('')}</ol>`)
    }
    parts.push('</div>')
  }
  $('#list').innerHTML = parts.join('')
  $('#btn-lessons').textContent = $('#left').classList.contains('expanded') ? '收起' : st.lesson.title
}

// ── 舞台上方：这一段在讲什么
function renderCaption() {
  const message = MSGS[st.idx]
  const phase = PHASES[message.phase]
  const turn = phase.turn ? st.timeline.turns.find(item => item.id === phase.turn) : null
  const where = turn ? ` · 轮次 ${turn.id}${turn.input ? `「${clip(turn.input, 18)}」` : ''}` : ''
  const desc = rootOnly() ? '这一课的代码没有往根上挂具名的插件，图上只有根。发生了什么，看右栏的终端输出。' : phase.desc
  $('#caption').innerHTML = `<p class="cap-o">第 ${message.phase + 1} 段，共 ${PHASES.length} 段${esc(where)}</p><h3 class="cap-t">${esc(phase.title)}</h3><p class="cap-d">${esc(desc)}</p>`
  const runs = Object.keys(st.lesson.data.runs)
  $('#variants').innerHTML = ['files', 'solution'].map((run) => {
    const missing = !runs.includes(run)
    const title = missing ? (st.lesson.sameFlow ? '这一课的起始代码和答案在图上走的是同一条路' : '这一课没有这份代码的运行记录') : `看${RUN_TEXT[run]}运行时发生了什么`
    return `<button type="button" data-run="${run}" aria-pressed="${st.run === run}"${missing ? ' disabled' : ''} title="${title}">${RUN_TEXT[run]}</button>`
  }).join('')
  for (const button of document.querySelectorAll('[data-view]')) button.setAttribute('aria-pressed', String(button.dataset.view === st.view))
  for (const button of document.querySelectorAll('[data-simple]')) button.setAttribute('aria-pressed', String(button.dataset.simple === String(st.simple)))
}

// ── 结构视图
const NS = 'http://www.w3.org/2000/svg'
const USER_W = 86

function nodeSub(node, labels) {
  if (node.kind === 'root') return 'new Context()'
  if (node.state === 'failed') return '失败'
  if (node.state === 'disposed') return '已卸载'
  if (node.missing.length) return `等待 ${node.missing.join('、')}`
  if (node.state !== 'active') return STATE_TEXT[node.state] ?? node.state
  if (node.provides.length) return `提供 ${node.provides.join('、')}`
  if (node.kind === 'scope') return 'agent 作用域'
  if (node.scope) return `在 ${labels.get(node.scope) ?? node.scope} 里`
  if (node.injects.length) return `依赖 ${node.injects.length > 2 ? `${node.injects.length} 个服务` : node.injects.join('、')}`
  return '没有依赖'
}

function pillText(message) {
  if (message.kind === 'input') return `「${clip(message.info, 18)}」`
  if (message.kind === 'reply') return clip(message.info, 30)
  if (message.kind === 'mark') return clip(`检查点 ${message.info}`, 30)
  return clip(message.info && message.kind !== 'log' ? `${message.method} · ${message.info}` : message.method, 34)
}

function pill(cx, cy, text, classes, width) {
  const w = textWidth(text, 11.5) + 36
  const x = Math.max(w / 2 + 4, Math.min(width - w / 2 - 4, cx))
  return `<g class="pill ${classes}" transform="translate(${x.toFixed(1)},${cy.toFixed(1)})"><rect x="${(-w / 2).toFixed(1)}" y="-12" width="${w.toFixed(1)}" height="24" rx="12"/><circle class="pd" cx="${(-w / 2 + 13).toFixed(1)}" cy="0" r="3.5"/><text x="${(-w / 2 + 23).toFixed(1)}" y="4">${esc(text)}</text></g>`
}

let anim = 0

function renderNetwork(animate) {
  cancelAnimationFrame(anim)
  const box = $('#viewnet')
  const message = MSGS[st.idx]
  const graph = st.timeline.graphs[st.timeline.frames[message.last].graph]
  // 画布的宽高比跟着舞台走，条带铺满宽度。
  const aspect = box.clientWidth && box.clientHeight ? box.clientWidth / box.clientHeight : 1.8
  const height = LAYERS.reduce((sum, layer) => sum + layer.h, 0)
  const layout = layoutGraph(graph, Math.max(720, Math.round(height * aspect)))
  const labels = new Map(graph.nodes.map(node => [node.id, node.label]))
  const byId = new Map(graph.nodes.map(node => [node.id, node]))
  const lessonish = edge => byId.get(edge.from)?.origin === 'lesson' || byId.get(edge.to)?.origin === 'lesson'
  const flow = flowUpTo(MSGS, st.idx)
  const kind = `k-${message.kind}${message.error ? ' err' : ''}`
  const text = pillText(message)

  // 底图：轮次进行中只留课程插件的注册关系，免得盖住数据流；轮次之外画出全部依赖和注册。
  const added = message.kind === 'struct' ? message.changes.filter(change => change.kind === 'edge-add' || change.kind === 'edge-count').map(change => change.edge) : []
  const base = graph.edges
    .filter(edge => message.turn ? edge.kind !== 'inject' && lessonish(edge) : true)
    .map((edge) => {
      const fresh = added.length <= 6 && added.includes(edge.id)
      return { ...edge, tone: fresh ? 'cur' : edge.kind === 'inject' ? 'inject' : lessonish(edge) ? 'lesson' : 'reg', text: fresh && added.length <= 4 ? clip(edge.count > 1 ? `${edge.label} ×${edge.count}` : edge.label, 26) : '' }
    })
  const moving = flow.edges.filter(edge => edge.from !== 'user').map((edge, index, all) => ({
    ...edge,
    tone: edge.current ? (message.error ? 'err' : 'cur') : 'flown',
    text: edge.current && all.findIndex(other => other.current) === index ? text : '',
  }))
  const edges = [...base, ...moving]
  const routes = routeEdges(layout, edges.map(edge => ({ id: edge.id, from: edge.from, to: edge.to, label: edge.text })))
  const edgeById = new Map(edges.map(edge => [edge.id, edge]))

  // 用户不是插件，画在 L4 条带里空着的一侧。
  const hasUser = MSGS.some(item => item.from === 'user')
  const band4 = layout.bands[4]
  const row4 = [...layout.nodes.values()].filter(rect => rect.node.layer === 4)
  let user = null
  if (hasUser) {
    const y = row4[0]?.y ?? band4.y + 12
    const right = layout.width - 12 - USER_W - 6
    const free = x => !row4.some(rect => x < rect.x + rect.w + 40 && rect.x < x + USER_W + 40)
    user = { x: free(right) ? right : 90, y, w: USER_W, h: NODE_H }
  }

  const parts = [`<svg viewBox="0 0 ${layout.width} ${layout.height}" preserveAspectRatio="xMidYMid meet" role="group" aria-label="${esc(`插件结构：${graph.nodes.length - 1} 个插件`)}">`]
  parts.push('<defs><pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" class="gdot"/></pattern>')
  for (const tone of ['', '-flown', '-cur', '-err']) parts.push(`<marker id="ah${tone}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="ah${tone ? ` ah${tone}` : ''}"/></marker>`)
  parts.push(`</defs><rect x="-400" y="-200" width="${layout.width + 800}" height="${layout.height + 400}" fill="url(#dots)"/>`)
  for (const band of layout.bands) {
    const count = graph.nodes.filter(node => node.layer === band.layer).length
    parts.push(`<g><title>L${band.layer} ${esc(band.name)}：${esc(band.caption)}</title><rect class="band-box" x="4" y="${band.y + 4}" width="${layout.width - 8}" height="${band.h - 8}" rx="12"/>`)
    parts.push(`<text class="band-l" x="18" y="${band.y + 27}">L${band.layer}</text><text class="band-n" x="18" y="${band.y + 45}">${esc(band.name)}</text>`)
    if (!count) parts.push(`<text class="band-e" x="${(layout.width + 84) / 2}" y="${band.y + band.h / 2 + 4}" text-anchor="middle">${esc(band.caption)} · 这一层还没有插件</text>`)
    parts.push('</g>')
  }
  const order = { inject: 0, reg: 0, lesson: 1, flown: 2, cur: 3, err: 3 }
  for (const route of [...routes].sort((a, b) => order[edgeById.get(a.id).tone] - order[edgeById.get(b.id).tone])) {
    const edge = edgeById.get(route.id)
    const marker = edge.tone === 'flown' ? 'ah-flown' : edge.tone === 'cur' ? 'ah-cur' : edge.tone === 'err' ? 'ah-err' : 'ah'
    const live = edge.id.startsWith('flow:') && edge.current
    parts.push(`<path class="eg ${edge.tone === 'err' ? 'cur err' : edge.tone}"${live ? ' data-live' : ''} d="${cornerPath(route.points)}" marker-end="url(#${marker})"/>`)
  }
  const on = new Set(message.kind === 'struct' ? [] : [message.from, ...message.to])
  const fresh = new Set(message.kind === 'struct' ? message.to : [])
  for (const { node, x, y, w, h } of layout.nodes.values()) {
    const title = fitText(node.label, 13.6, w - 34)
    const sub = fitText(nodeSub(node, labels), 11.4, w - 20)
    const classes = ['nd', `s-${node.state}`, node.kind === 'scope' ? 'scope' : '', fresh.has(node.id) ? 'fresh' : '', on.has(node.id) ? 'on' : '', st.node === node.id ? 'sel' : ''].filter(Boolean).join(' ')
    const tagged = node.origin === 'lesson' && node.kind === 'plugin'
    const tag = tagged ? `<g class="tag"><rect x="${x + w - 40}" y="${y - 8}" width="34" height="16" rx="8"/><text x="${x + w - 23}" y="${y + 3.5}" text-anchor="middle">课程</text></g>` : ''
    // 可访问名称就是节点上看得见的字；说明在点开后的右栏里，不另外放 <title>。
    parts.push(`<g class="${classes}" data-node="${esc(node.id)}" role="button" tabindex="0" aria-pressed="${st.node === node.id}">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/><circle class="dot" cx="${x + 15}" cy="${y + 17}" r="3.5"/>
      <text class="nd-t" x="${x + 25}" y="${y + 21.5}">${esc(title)}</text><text class="nd-s" x="${x + 11}" y="${y + 38}">${esc(sub)}</text>${tag}</g>`)
  }

  // 当前这条消息：沿连线走的标签，或者停在发出方旁边的标签。
  const rest = []
  for (const route of routes) {
    const edge = edgeById.get(route.id)
    if (!route.label || !edge.text) continue
    rest.push(pill(route.label.x + route.label.w / 2, route.label.y + route.label.h / 2, edge.text, `rest ${edge.id.startsWith('flow:') ? kind : 'k-struct'}`, layout.width))
  }
  if (user) {
    const active = message.from === 'user'
    parts.push(`<g class="user${active ? ' on' : ''}"><rect x="${user.x}" y="${user.y}" width="${user.w}" height="${user.h}" rx="10"/><text class="nd-t" x="${user.x + user.w / 2}" y="${user.y + 21}" text-anchor="middle">用户</text><text class="nd-s" x="${user.x + user.w / 2}" y="${user.y + 37}" text-anchor="middle">发消息的人</text></g>`)
    const target = layout.nodes.get(message.to[0])
    if (active && target) {
      const y = user.y + user.h / 2
      const [x1, x2] = user.x > target.x ? [user.x, target.x + target.w] : [user.x + user.w, target.x]
      parts.push(`<path class="eg cur" data-live d="M ${x1} ${y} L ${x2} ${y}" marker-end="url(#ah-cur)"/>`)
      rest.push(pill((x1 + x2) / 2, y - 20, text, `rest ${kind}`, layout.width))
    }
  }
  const routedLive = moving.some(edge => edge.current && routes.some(route => route.id === edge.id))
  if (message.kind !== 'struct' && message.from !== 'user' && !routedLive) {
    const rect = layout.nodes.get(message.from ?? message.to[0])
    if (rect) {
      const below = rect.node.layer === 4 || rect.node.layer === 0
      rest.push(pill(rect.x + rect.w / 2, below ? rect.y + rect.h + 18 : rect.y - 18, text, `rest ${kind}`, layout.width))
    }
  }
  parts.push(rest.join(''), '</svg>')
  box.innerHTML = parts.join('')
  // 图比舞台宽（窄屏）时，把当前涉及的节点滚到中间。
  const focus = layout.nodes.get(message.from ?? '') ?? layout.nodes.get(message.to[0])
  if (box.scrollWidth > box.clientWidth && focus) box.scrollLeft = Math.max(0, (focus.x + focus.w / 2) / layout.width * box.scrollWidth - box.clientWidth / 2)
  travel(box, animate, text, kind)
}

/** 标签沿当前连线从发出方走到接收方，走完后停在连线旁边。 */
function travel(box, animate, text, kind) {
  const svg = $('svg', box)
  const paths = [...svg.querySelectorAll('path[data-live]')]
  const settle = () => { for (const item of svg.querySelectorAll('.pill.rest')) item.classList.add('show') }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!animate || reduce || !paths.length) return animate && !reduce ? requestAnimationFrame(settle) : settle()
  const tracks = paths.map((path) => {
    const length = path.getTotalLength()
    const marker = path.getAttribute('marker-end')
    path.removeAttribute('marker-end')
    path.style.strokeDasharray = `${length}`
    path.style.strokeDashoffset = `${length}`
    const holder = document.createElementNS(NS, 'g')
    holder.innerHTML = pill(0, 0, text, `pkt ${kind}`, Infinity)
    const packet = /** @type {SVGGElement} */ (holder.firstChild)
    svg.appendChild(packet)
    return { path, length, marker, packet }
  })
  const started = performance.now()
  const ease = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
  const tick = (now) => {
    const t = Math.min(1, (now - started) / 850)
    for (const { path, length, marker, packet } of tracks) {
      const at = path.getPointAtLength(length * ease(t))
      packet.setAttribute('transform', `translate(${at.x.toFixed(1)},${at.y.toFixed(1)})`)
      path.style.strokeDashoffset = `${length * (1 - ease(t))}`
      if (t === 1) {
        path.style.strokeDasharray = ''
        path.style.strokeDashoffset = ''
        if (marker) path.setAttribute('marker-end', marker)
        packet.classList.add('gone')
      }
    }
    if (t < 1) anim = requestAnimationFrame(tick)
    else settle()
  }
  anim = requestAnimationFrame(tick)
}

// ── 时序视图
function seqText(message) {
  if (message.kind === 'input') return `「${clip(message.info, 22)}」`
  if (message.kind === 'reply') return clip(message.info, 40)
  if (message.kind === 'mark') return clip(`检查点 ${message.info}`, 40)
  if (message.kind === 'struct') return clip(`${message.method} · ${message.info}`, 58)
  return clip(message.info ? `${message.method} · ${message.info}` : message.method, 46)
}

function renderSequence() {
  const wrap = $('#seqwrap')
  const ids = participants(MSGS)
  const padL = 46
  const padR = 22
  // 画布至少和舞台一样宽，这样字不会被缩小；参与者太多时才整体缩放。
  const W = Math.max(wrap.clientWidth - 32, 640, padL + ids.length * 86 + padR)
  const slot = Math.min(230, (W - padL - padR) / Math.max(ids.length, 1))
  const left = padL + (W - padL - padR - slot * ids.length) / 2
  const X = new Map(ids.map((id, index) => [id, left + slot * (index + 0.5)]))
  // 名字太长的参与者在连字符处折成两行。
  const fit = Math.max(8, Math.floor((slot - 34) / 7.6))
  const names = new Map(ids.map((id) => {
    const label = labelOf(id)
    const cut = label.length > fit ? label.lastIndexOf('-', Math.max(fit, Math.ceil(label.length / 2)) - 1) : -1
    return [id, cut > 0 ? [label.slice(0, cut + 1), clip(label.slice(cut + 1), fit)] : [clip(label, fit)]]
  }))
  const headH = [...names.values()].some(lines => lines.length > 1) ? 46 : 34
  const headTotal = headH + 44
  const rowH = 38
  const H = MSGS.length * rowH + 30
  // 表头单独一张图，滚动时留在顶上。
  // 画布比舞台宽时先缩到八成，还放不下就横向滚动。
  const shown = Math.max(wrap.clientWidth - 32, W * 0.8)
  const head = [`<svg class="sq-head" style="width:${shown}px" viewBox="0 0 ${W} ${headTotal}" aria-hidden="true">`]
  const parts = [`<svg style="width:${shown}px" viewBox="0 0 ${W} ${H}" role="group" aria-label="时序图：${ids.map(labelOf).join('、')}，${MSGS.length} 条消息">`]
  for (const id of ids) {
    const x = X.get(id)
    const node = st.nodes.get(id)
    const lines = names.get(id)
    const w = Math.min(slot - 10, Math.max(84, ...lines.map(line => textWidth(line, 13) + 30)))
    const caption = id === 'user' ? '发消息的人' : node ? `L${node.layer} ${LAYERS[node.layer].name}` : ''
    const first = 12 + headH / 2 + 4.5 - (lines.length - 1) * 8
    const text = lines.map((line, index) => `<text x="${x}" y="${first + index * 16}" text-anchor="middle">${esc(line)}</text>`).join('')
    head.push(`<g class="sq-h"><rect x="${x - w / 2}" y="12" width="${w}" height="${headH}" rx="9"/>${text}</g><text class="sq-c" x="${x}" y="${headH + 31}" text-anchor="middle">${esc(caption)}</text>`)
    parts.push(`<line class="sq-life" x1="${x}" y1="0" x2="${x}" y2="${H}"/>`)
  }
  head.push('</svg>')
  for (const [index, message] of MSGS.entries()) {
    const y = index * rowH + 28
    const classes = ['sm', `k-${message.kind}`, message.error ? 'err' : '', index === st.idx ? 'cur' : index > st.idx ? 'up' : ''].filter(Boolean).join(' ')
    const text = seqText(message)
    const tw = textWidth(text, 11.5) + 10
    const row = [`<g class="${classes}" data-i="${index}"><rect x="0" y="${y - 20}" width="${W}" height="${rowH}" fill="transparent"/><text class="sq-n" x="14" y="${y + 4}">${index + 1}</text>`]
    // 箭头的标签写在线的上方；没有接收方的消息，标签写在圆点旁边（inline）。
    const label = (cx, anchor = 'middle') => {
      const inline = anchor !== 'middle'
      const x = inline ? cx : Math.max(padL + tw / 2, Math.min(W - padR - tw / 2, cx))
      const start = anchor === 'middle' ? x - tw / 2 : anchor === 'start' ? x - 4 : x - tw + 4
      return `<rect class="bg" x="${start}" y="${inline ? y - 7 : y - 19}" width="${tw}" height="14"/><text x="${x}" y="${inline ? y + 4 : y - 8}" text-anchor="${anchor}">${esc(text)}</text>`
    }
    const from = message.from ? X.get(message.from) : undefined
    const targets = message.to.map(id => X.get(id)).filter(x => x !== undefined)
    if (message.kind === 'struct') {
      row.push(`<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}"/>`, ...targets.map(x => `<rect class="mk" x="${x - 4}" y="${y - 4}" width="8" height="8" rx="2"/>`), label((W + padL - padR) / 2))
    } else if (from !== undefined && targets.length) {
      const all = [from, ...targets]
      row.push(`<line x1="${Math.min(...all)}" y1="${y}" x2="${Math.max(...all)}" y2="${y}"/>`)
      for (const x of targets) {
        const dir = Math.sign(x - from) || 1
        row.push(`<path class="hd" d="M ${x} ${y} L ${x - dir * 9} ${y - 4.5} L ${x - dir * 9} ${y + 4.5} z"/>`)
      }
      row.push(`<circle class="mk" cx="${from}" cy="${y}" r="2.5"/>`, label((Math.min(...all) + Math.max(...all)) / 2))
    } else {
      const x = from ?? targets[0]
      if (x !== undefined) {
        const end = x + 14 + tw > W - padR
        row.push(`<circle class="mk" cx="${x}" cy="${y}" r="4"/>`, label(end ? x - 14 : x + 14, end ? 'end' : 'start'))
      }
    }
    row.push('</g>')
    parts.push(row.join(''))
  }
  parts.push('</svg>')
  wrap.innerHTML = head.join('') + parts.join('')
  // 当前这一行滚到看得见的地方。
  const scale = shown / W
  const y = (headTotal + st.idx * rowH) * scale
  if (y < wrap.scrollTop + headTotal * scale || y > wrap.scrollTop + wrap.clientHeight - 80) wrap.scrollTop = st.idx ? Math.max(0, y - wrap.clientHeight / 2) : 0
  const current = MSGS[st.idx]
  const xs = [current.from, ...current.to].map(id => X.get(id)).filter(x => x !== undefined)
  if (shown > wrap.clientWidth && xs.length) wrap.scrollLeft = Math.max(0, (Math.min(...xs) + Math.max(...xs)) / 2 * scale - wrap.clientWidth / 2)
}

// ── 消息流表格
function renderTable() {
  const rows = MSGS.map((message, index) => {
    const from = message.from ? labelOf(message.from) : '—'
    const to = message.to.length ? message.to.map(labelOf).join('、') : '—'
    const classes = [index === st.idx ? 'cur' : index > st.idx ? 'up' : '', index && MSGS[index - 1].phase !== message.phase ? 'gap' : ''].filter(Boolean).join(' ')
    return `<tr data-i="${index}" tabindex="0" class="${classes}"${index === st.idx ? ' aria-current="step"' : ''}><td><span class="bd k-${message.kind}${message.error ? ' err' : ''}"${index >= 99 ? ' style="font-size:9px"' : ''}>${index + 1}</span></td><td title="${esc(from)}">${esc(from)}</td><td title="${esc(to)}">${esc(to)}</td><td class="m" title="${esc(message.method)}">${esc(message.method)}</td><td title="${esc(message.info)}">${esc(message.info)}</td></tr>`
  })
  $('#tbody').innerHTML = rows.join('')
  $('#flowcount').textContent = `${MSGS.length} 条消息 · ${PHASES.length} 段`
  const current = $('#tbody tr.cur')
  const wrap = $('#tablewrap')
  if (current) {
    const top = current.offsetTop - 38
    if (top < wrap.scrollTop || top + current.offsetHeight > wrap.scrollTop + wrap.clientHeight - 38) wrap.scrollTop = Math.max(0, top - wrap.clientHeight / 3)
  }
  const atEnd = st.idx >= MSGS.length - 1
  const icon = st.playing ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3v14H7zM14 5h3v14h-3z"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>'
  $('#btn-play').innerHTML = `${icon}${st.playing ? '暂停' : atEnd ? '重播' : '播放'}`
  $('#btn-step').disabled = atEnd
  $('#btn-reset').disabled = st.idx === 0 && !st.playing
}

// ── 右栏：这一课
function renderOverview() {
  const { lesson } = st
  $('#ov-title').textContent = lesson.title
  $('#ov-sub').textContent = `${lesson.part} · ${lesson.chapter}`
  $('#ov-sum').innerHTML = lesson.summary
  $('#ov-links').innerHTML = `<b>教程</b><a href="${TUTORIAL}/${esc(lesson.path)}/">动手做这一课 ↗</a><a href="${esc(DATA.upstream.repository)}" target="_blank" rel="noopener">上游仓库 ↗</a>`
  const run = lesson.runs.find(item => item.id === st.run) ?? lesson.runs[0]
  const last = st.timeline.graphs.at(-1)
  const plugins = last.nodes.filter(node => node.kind === 'plugin')
  const own = [...st.nodes.values()].filter(node => node.origin === 'lesson' && node.kind === 'plugin').map(node => node.label)
  const requests = st.timeline.frames.filter(frame => frame.step?.event === 'llm/stream').length
  const turns = st.timeline.turns.map(turn => `「${clip(turn.input, 20)}」`)
  const facts = [
    ['代码', `${RUN_TEXT[st.run]}${lesson.sameFlow ? '（和起始代码在图上走的是同一条路）' : ''}`],
    ['插件', `${plugins.length} 个${own.length ? `，其中课程代码挂上的：${[...new Set(own)].join('、')}` : ''}`],
    ['轮次', turns.length ? `${turns.length} 轮：${turns.join(' ')}` : '没有对话，只看结构'],
    ['模型请求', `${requests} 次`],
  ]
  $('#ov-run').innerHTML = `<h3>这次运行</h3><dl class="facts">${facts.map(([key, value]) => `<dt>${key}</dt><dd>${esc(value)}</dd>`).join('')}</dl>
    ${run.stderr ? `<p class="warn">生成这一页时，这一课的进程以错误退出，下面的流程可能不完整。</p>` : ''}
    <details${rootOnly() ? ' open' : ''}><summary>终端输出</summary><pre class="box" tabindex="0">${esc(run.stdout || '(没有输出)')}${run.stderr ? `\n${esc(run.stderr)}` : ''}</pre></details>`
}

// ── 右栏：当前这条消息
function highlight(value) {
  return esc(JSON.stringify(value, null, 2)).replace(/(&quot;(?:[^&\\]|\\.|&(?!quot;))*?&quot;)(\s*:)?|\b(true|false|null)\b|(-?\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b)/gi, (match, text, colon, literal, number) => {
    if (text) return colon ? `<span class="k">${text}</span>${colon}` : `<span class="s">${text}</span>`
    if (literal) return `<span class="l">${literal}</span>`
    return `<span class="n">${number}</span>`
  })
}

function nodeCard(node) {
  const facts = [['层', `L${node.layer} ${LAYERS[node.layer].name}`], ['状态', STATE_TEXT[node.state] ?? node.state], ['插件名', node.plugin]]
  if (node.provides.length) facts.push(['提供', node.provides.join('、')])
  if (node.injects.length) facts.push(['依赖', node.injects.join('、')])
  if (node.missing.length) facts.push(['还在等', node.missing.join('、')])
  if (node.scope) facts.push(['作用域', labelOf(node.scope)])
  if (node.error) facts.push(['错误', node.error])
  return `<div class="ih"><span class="bd k-reply"></span><span class="im">${esc(node.label)}</span></div>
    <div class="ir">节点${node.kind === 'root' ? ' · Cordis 根' : node.origin === 'lesson' ? ' · 课程代码挂上的' : node.origin === 'harness' ? ' · 课程运行器自带的' : ' · 课程运行器挂上的上游内核插件'}</div>
    <dl class="notes"><dt>说明</dt><dd>${esc(nodeExplain(node))}</dd>${facts.map(([key, value]) => `<dt>${key}</dt><dd>${esc(value)}</dd>`).join('')}</dl>
    <p class="pl"><button type="button" id="node-close"><u>回到当前消息</u></button></p>`
}

function renderInspector() {
  const box = $('#insp')
  const message = MSGS[st.idx]
  const graph = st.timeline.graphs[st.timeline.frames[message.last].graph]
  const picked = st.node && graph.nodes.find(node => node.id === st.node)
  if (picked) {
    box.innerHTML = nodeCard(picked)
    return
  }
  const from = message.from ? labelOf(message.from) : ''
  const to = message.to.map(labelOf)
  const route = message.kind === 'struct' ? clip(to.join('、'), 40) : `${from || '—'} → ${to.length ? to.join('、') : '没有接收方'}`
  const parts = [`<div class="ih"><span class="bd k-${message.kind}${message.error ? ' err' : ''}"></span><span class="im">${esc(message.method)}</span></div>
    <div class="ir">${esc(route)} · ${KIND_TEXT[message.kind]} · #${st.idx + 1}</div>`]
  const notes = []
  const explainNode = (id) => {
    const node = graph.nodes.find(item => item.id === id)
    if (node && !notes.some(([key]) => key === node.label)) notes.push([node.label, nodeExplain(node)])
  }
  if (message.kind === 'struct') {
    if (message.changes.length) parts.push(`<p class="pl">结构图的变化</p><ul class="chg">${message.changes.map(change => `<li>${esc(change.text)}</li>`).join('')}</ul>`)
    else notes.push(['起点', message.info])
    message.to.slice(0, 6).forEach(explainNode)
  } else {
    const [step] = message.steps
    if (message.kind === 'log') {
      for (const item of message.steps) {
        const type = item.label.split(' · ')[1] ?? item.label
        parts.push(`<p class="pl">${esc(type)}${item.payload ? ' · 写进日志的事件' : ''}</p>${item.payload ? `<pre class="box json" tabindex="0">${highlight(item.payload)}</pre>` : ''}`)
      }
      notes.push(['session/event', stepExplain(message.steps.length > 1 ? { event: 'log', label: '', types: message.steps.map(item => item.label.split(' · ')[1] ?? item.label) } : step)])
    } else {
      if (message.kind === 'input') parts.push(`<p class="pl">用户发来的消息</p><pre class="box" tabindex="0">${esc(message.info)}</pre>`)
      else if (step.detail) parts.push(`<p class="pl">${step.event === 'llm/stream' ? '请求的要点' : step.event === 'llm/response' ? '模型的输出' : '数据'}</p><pre class="box" tabindex="0">${esc(step.detail)}</pre>`)
      if (step.payload !== undefined) parts.push(`<p class="pl">派发时的参数（只保留纯数据）</p><pre class="box json" tabindex="0">${highlight(step.payload)}</pre>`)
      const explain = stepExplain(step)
      if (explain) notes.push([message.method, explain])
      if (message.kind === 'call' && !message.to.length) notes.push(['接收方', '没有别的插件监听这个事件，也没有插件往这个服务登记过相关内容。'])
    }
    if (message.from && message.from !== 'user') explainNode(message.from)
    message.to.slice(0, 4).forEach(explainNode)
  }
  if (notes.length) parts.push(`<dl class="notes">${notes.map(([key, value]) => `<dt>${esc(key)}</dt><dd>${esc(value)}</dd>`).join('')}</dl>`)
  box.innerHTML = parts.join('')
}

function renderAll(animate) {
  renderList()
  renderCaption()
  renderOverview()
  renderInspector()
  renderTable()
  $('#viewnet').hidden = st.view !== 'network'
  $('#seqwrap').hidden = st.view !== 'sequence'
  if (st.view === 'network') renderNetwork(animate)
  else renderSequence()
}

// ── 播放
function go(index, animate = true) {
  st.idx = Math.max(0, Math.min(MSGS.length - 1, index))
  st.node = null
  renderAll(animate)
}

function stop() {
  st.playing = false
  clearTimeout(st.timer)
}

function loop() {
  if (!st.playing) return
  if (st.idx >= MSGS.length - 1) {
    stop()
    renderAll(false)
    return
  }
  go(st.idx + 1)
  const message = MSGS[st.idx]
  const next = MSGS[st.idx + 1]
  st.timer = setTimeout(loop, next && next.phase !== message.phase ? 2100 : 1250)
}

function play() {
  if (st.playing) {
    stop()
    renderAll(false)
    return
  }
  if (st.idx >= MSGS.length - 1) st.idx = -1
  st.playing = true
  loop()
}

/** 按当前的详略重排消息，游标留在同一帧附近。 */
function rebuild(frame = 0) {
  ({ messages: MSGS, phases: PHASES } = buildMessages(st.timeline, { simple: st.simple }))
  const at = MSGS.findLastIndex(message => message.frame <= frame)
  st.idx = Math.max(0, at)
}

function setLesson(id, run) {
  stop()
  st.lesson = LESSONS.find(lesson => lesson.id === id) ?? LESSONS[0]
  const runs = Object.keys(st.lesson.data.runs)
  st.run = runs.includes(run) ? run : runs.includes('solution') ? 'solution' : runs[0]
  st.timeline = unpack(st.lesson.data, st.run)
  st.nodes = new Map(st.timeline.graphs.flatMap(graph => graph.nodes.map(node => [node.id, node])))
  st.node = null
  rebuild()
  renderAll(false)
  // 选中的课留在列表里看得见的位置，上面露出前一课。
  const list = $('#list')
  const open = $('.li.open', list)
  if (open) {
    const top = open.offsetTop - list.offsetTop
    if (top < list.scrollTop || top > list.scrollTop + list.clientHeight - 220) list.scrollTop = Math.max(0, top - 84)
  }
  $('#seqwrap').scrollTop = 0
}

// ── 地址：#课程[:files]
function parseHash() {
  const [id, run] = decodeURIComponent(location.hash.slice(1)).split(':')
  return { id, run: run === 'files' ? 'files' : 'solution' }
}

function writeHash() {
  history.replaceState(null, '', `#${st.lesson.id}${st.run === 'files' ? ':files' : ''}`)
}

function enterIntro() {
  stop()
  document.body.classList.add('intro')
  history.replaceState(null, '', location.pathname + location.search)
}

function exitIntro(id, run) {
  document.body.classList.remove('intro')
  setLesson(id, run)
  writeHash()
}

function syncTheme() {
  const dark = document.documentElement.dataset.theme === 'dark'
  $('#btn-light').setAttribute('aria-pressed', String(!dark))
  $('#btn-dark').setAttribute('aria-pressed', String(dark))
  $('meta[name="theme-color"]').setAttribute('content', dark ? '#191615' : '#F5F3EF')
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme
  save('explained-theme', theme)
  syncTheme()
}

// ── 事件
document.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null
  const node = target?.closest('[data-node]')
  if (node) {
    const id = node.getAttribute('data-node')
    st.node = st.node === id ? null : id
    stop()
    renderAll(false)
    return
  }
  const hit = target?.closest('button, tr[data-i], .sm')
  if (!(hit instanceof HTMLElement || hit instanceof SVGElement)) return
  const { dataset } = hit
  if (dataset.l) {
    $('#left').classList.remove('expanded')
    $('#btn-lessons').setAttribute('aria-expanded', 'false')
    setLesson(dataset.l, 'solution')
    writeHash()
    if (matchMedia('(max-width: 760px)').matches) $('#center').scrollIntoView({ block: 'start' })
  } else if (dataset.phase) {
    stop()
    go(PHASES[Number(dataset.phase)].first)
  } else if (dataset.run) {
    setLesson(st.lesson.id, dataset.run)
    writeHash()
  } else if (dataset.view) {
    st.view = dataset.view
    save('explained-view', st.view)
    renderAll(false)
  } else if (dataset.simple) {
    st.simple = dataset.simple === 'true'
    save('explained-simple', String(st.simple))
    stop()
    rebuild(MSGS[st.idx]?.frame ?? 0)
    renderAll(false)
  } else if (dataset.i) {
    stop()
    go(Number(dataset.i))
  } else if (hit.id === 'btn-play') play()
  else if (hit.id === 'btn-step') { stop(); go(st.idx + 1) }
  else if (hit.id === 'btn-reset') { stop(); go(0, false) }
  else if (hit.id === 'node-close') { st.node = null; renderAll(false) }
  else if (hit.id === 'intro-start') exitIntro(LESSONS[0].id, 'solution')
  else if (hit.id === 'btn-intro') enterIntro()
  else if (hit.id === 'btn-light') setTheme('light')
  else if (hit.id === 'btn-dark') setTheme('dark')
  else if (hit.id === 'btn-lessons') {
    const expanded = $('#left').classList.toggle('expanded')
    hit.setAttribute('aria-expanded', String(expanded))
    hit.textContent = expanded ? '收起' : st.lesson.title
  }
})

document.addEventListener('keydown', (event) => {
  if (isIntro() || event.metaKey || event.ctrlKey || event.altKey) return
  const target = event.target instanceof Element ? event.target : null
  const activate = event.key === 'Enter' || event.key === ' '
  if (activate && target?.matches('tr[data-i], [data-node]')) {
    event.preventDefault()
    target.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  } else if (event.key === 'Escape' && st.node) {
    st.node = null
    renderAll(false)
  } else if (event.key === ' ' && !target?.closest('button, a, summary')) {
    event.preventDefault()
    play()
  } else if (event.key === 'ArrowRight') {
    stop()
    go(st.idx + 1)
  } else if (event.key === 'ArrowLeft') {
    stop()
    go(st.idx - 1, false)
  }
})

window.addEventListener('hashchange', () => {
  const { id, run } = parseHash()
  if (!LESSONS.some(lesson => lesson.id === id)) return
  exitIntro(id, run)
})

let resizeTimer = 0
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(() => { if (!isIntro() && !st.playing) renderAll(false) }, 120)
})

// ── 启动
setTheme(load('explained-theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
$('#link-tutorial').setAttribute('href', `${TUTORIAL}/`)
$('#foot').innerHTML = `dsh ${esc(DATA.upstream.version)}（上游 commit ${esc(DATA.upstream.commit)}）。图上的节点和消息都来自课程代码的真实运行；模型是按脚本回答的假模型。<br><a href="${TUTORIAL}/">Harness Explorer 动手教程</a> · <a href="${esc(DATA.upstream.repository)}" target="_blank" rel="noopener">deepseek-harness</a>`
const featured = ['turns-and-steps', 'tool-pipeline', 'all-together'].map(id => LESSONS.find(lesson => lesson.id === id)).filter(Boolean)
if (featured.length) $('#intro-jump').innerHTML = `或者直接看 ${featured.map(lesson => `<a href="#${lesson.id}">${esc(lesson.title)}</a>`).join(' · ')}`

const initial = parseHash()
setLesson(LESSONS.some(lesson => lesson.id === initial.id) ? initial.id : LESSONS[0].id, initial.run)
if (LESSONS.some(lesson => lesson.id === initial.id)) document.body.classList.remove('intro')
