// 图解页的数据层：纯函数，不碰 DOM，构建脚本、浏览器和单元测试共用。
// 时间线来自流程图记录器（apps/tutorial/src/templates/default/harness/diagram/recorder.ts）。

/** @typedef {import('../../tutorial/src/templates/default/harness/diagram/model.ts').Timeline} Timeline */
/** @typedef {import('../../tutorial/src/templates/default/harness/diagram/model.ts').DiagramGraph} DiagramGraph */
/** @typedef {import('../../tutorial/src/templates/default/harness/diagram/model.ts').DiagramNode} DiagramNode */
/** @typedef {import('../../tutorial/src/templates/default/harness/diagram/model.ts').DiagramEdge} DiagramEdge */
/** @typedef {import('../../tutorial/src/templates/default/harness/diagram/model.ts').FlowStep} FlowStep */

/**
 * @typedef {object} PackedRun
 * @property {Array<[number[], number[]]>} graphs 每张结构图：节点表和边表的下标
 * @property {unknown[][]} frames 结构帧 `[graph, caption]`；数据流帧 `[graph, turn, n, event, label, from, to, detail, payload, session]`，末尾的空值省略
 * @property {Timeline['turns']} turns
 */
/**
 * @typedef {object} Packed
 * @property {unknown[][]} nodes 去重后的节点记录
 * @property {unknown[][]} edges 去重后的边记录
 * @property {Record<string, PackedRun>} runs
 */

const NODE_KEYS = /** @type {const} */ (['id', 'label', 'plugin', 'layer', 'kind', 'scope', 'state', 'provides', 'injects', 'missing', 'origin', 'error'])

/**
 * 一课的几次运行（起始代码、答案）压成一份：相邻的结构图只差一两个节点的状态，
 * 所以节点和边各存一张去重表，结构图只存下标。
 * @param {Record<string, Timeline>} runs
 * @returns {Packed}
 */
export function pack(runs) {
  /** @type {Map<string, number>} */
  const nodeIndex = new Map()
  /** @type {Map<string, number>} */
  const edgeIndex = new Map()
  /** @type {unknown[][]} */
  const nodes = []
  /** @type {unknown[][]} */
  const edges = []
  const intern = (index, table, record) => {
    const key = JSON.stringify(record)
    let at = index.get(key)
    if (at === undefined) {
      at = table.length
      table.push(record)
      index.set(key, at)
    }
    return at
  }
  /** @type {Record<string, PackedRun>} */
  const packed = {}
  for (const [name, timeline] of Object.entries(runs)) {
    packed[name] = {
      graphs: timeline.graphs.map(graph => [
        graph.nodes.map((node) => {
          const record = NODE_KEYS.map(key => node[key] ?? null)
          if (record.at(-1) === null) record.pop()
          return intern(nodeIndex, nodes, record)
        }),
        graph.edges.map(edge => intern(edgeIndex, edges, [edge.kind, edge.from, edge.to, edge.label, edge.count])),
      ]),
      frames: timeline.frames.map((frame) => {
        const step = frame.step
        if (!step) return [frame.graph, frame.caption]
        const record = [frame.graph, step.turn, step.n, step.event, step.label, step.from, step.to, step.detail ?? null, step.payload ?? null, step.session ?? null]
        while (record.at(-1) === null) record.pop()
        return record
      }),
      turns: timeline.turns,
    }
  }
  return { nodes, edges, runs: packed }
}

/**
 * `pack()` 的逆运算。
 * @param {Packed} packed
 * @param {string} name
 * @returns {Timeline}
 */
export function unpack(packed, name) {
  const run = packed.runs[name]
  if (!run) throw new Error(`没有运行 ${name}`)
  const nodes = packed.nodes.map((record) => {
    /** @type {Record<string, unknown>} */
    const node = {}
    for (const [index, key] of NODE_KEYS.entries()) {
      if (key === 'error' && record[index] == null) continue
      node[key] = record[index] ?? null
    }
    return /** @type {DiagramNode} */ (/** @type {unknown} */ (node))
  })
  const edges = packed.edges.map(([kind, from, to, label, count]) =>
    /** @type {DiagramEdge} */ ({ id: `${kind}:${from}>${to}:${label}`, kind, from, to, label, count }))
  return {
    version: 1,
    graphs: run.graphs.map(([n, e]) => ({ nodes: n.map(index => nodes[index]), edges: e.map(index => edges[index]) })),
    frames: run.frames.map((record) => {
      if (record.length === 2) return { kind: 'structure', graph: record[0], caption: record[1] }
      const [graph, turn, n, event, label, from, to, detail, payload, session] = record
      /** @type {FlowStep} */
      const step = { turn, n, event, label, from, to }
      if (detail != null) step.detail = detail
      if (payload != null) step.payload = payload
      if (session != null) step.session = session
      return { kind: 'flow', graph, caption: label, step }
    }),
    turns: run.turns,
  }
}

/** 两次运行在图上是否走了同一条路：只比结构和步骤，不比 payload（里面有时间戳和随机 id）。 */
export function sameFlow(a, b) {
  const strip = timeline => JSON.stringify([
    timeline.graphs,
    timeline.frames.map(frame => [frame.kind, frame.graph, frame.caption, frame.step?.from, frame.step?.to, frame.step?.detail]),
    timeline.turns,
  ])
  return strip(a) === strip(b)
}

const STATE_TEXT = { pending: '等待依赖', loading: '启动中', active: '已激活', failed: '失败', disposed: '已卸载', unloading: '卸载中' }

/**
 * 两张结构图之间的全部变化。记录器的帧标题只写前两处，检查器里要列全。
 * @param {DiagramGraph | undefined} previous
 * @param {DiagramGraph} next
 * @returns {Array<{ kind: 'mount' | 'state' | 'detail' | 'edge-add' | 'edge-count' | 'edge-remove', nodes: string[], state?: string, edge?: string, text: string }>}
 *   nodes：挂载、状态和属性（detail）变化是那一个节点，连线变化是它的两端；state：节点的新状态
 */
export function structureChanges(previous, next) {
  if (!previous) return []
  const label = new Map(next.nodes.map(node => [node.id, node.label]))
  const before = new Map(previous.nodes.map(node => [node.id, node]))
  /** @type {ReturnType<typeof structureChanges>} */
  const changes = []
  for (const node of next.nodes) {
    const old = before.get(node.id)
    if (!old) changes.push({ kind: 'mount', nodes: [node.id], state: node.state, text: node.state === 'active' ? `挂载 ${node.label}` : `挂载 ${node.label}（${STATE_TEXT[node.state] ?? node.state}）` })
    else if (old.state !== node.state) changes.push({ kind: 'state', nodes: [node.id], state: node.state, text: `${node.label}：${STATE_TEXT[old.state] ?? old.state} → ${STATE_TEXT[node.state] ?? node.state}` })
    if (!old) continue
    // 状态之外，节点上还会变的几样：提供的服务、还在等的依赖、所在的层。
    const provided = node.provides.filter(service => !old.provides.includes(service))
    const withdrawn = old.provides.filter(service => !node.provides.includes(service))
    const details = []
    if (provided.length) details.push(`提供 ${provided.join('、')}`)
    if (withdrawn.length) details.push(`不再提供 ${withdrawn.join('、')}`)
    if (old.missing.join() !== node.missing.join()) details.push(node.missing.length ? `还在等 ${node.missing.join('、')}` : '依赖都就绪了')
    if (old.layer !== node.layer) details.push(`移到 L${node.layer}`)
    if (details.length) changes.push({ kind: 'detail', nodes: [node.id], state: node.state, text: `${node.label}：${details.join('，')}` })
  }
  const edgeText = edge => `${label.get(edge.from) ?? edge.from} → ${label.get(edge.to) ?? edge.to}：${edge.label}`
  const oldEdges = new Map(previous.edges.map(edge => [edge.id, edge]))
  const newEdges = new Set(next.edges.map(edge => edge.id))
  for (const edge of next.edges) {
    const old = oldEdges.get(edge.id)
    if (!old) changes.push({ kind: 'edge-add', nodes: [edge.from, edge.to], edge: edge.id, text: edgeText(edge) })
    else if (old.count !== edge.count) changes.push({ kind: 'edge-count', nodes: [edge.from, edge.to], edge: edge.id, text: `${edgeText(edge)} ×${old.count} → ×${edge.count}` })
  }
  for (const edge of oldEdges.values()) {
    if (!newEdges.has(edge.id)) changes.push({ kind: 'edge-remove', nodes: [edge.from, edge.to], edge: edge.id, text: `撤销 ${edgeText(edge)}` })
  }
  return changes
}

/** 一帧结构变化在表格“事件”列里的名字：挑最要紧的一种。 */
function structureMethod(changes, graph) {
  const state = id => graph.nodes.find(node => node.id === id)?.state
  if (changes.some(change => change.kind === 'mount')) return '挂载'
  const states = changes.filter(change => change.kind === 'state')
  if (states.some(change => state(change.nodes[0]) === 'failed')) return '失败'
  if (states.some(change => state(change.nodes[0]) === 'disposed')) return '卸载'
  if (states.length) return states.every(change => state(change.nodes[0]) === 'active') ? '激活' : '状态变化'
  if (changes.some(change => change.kind === 'detail')) return '状态变化'
  if (changes.some(change => change.kind === 'edge-add')) return '注册'
  if (changes.some(change => change.kind === 'edge-remove')) return '撤销'
  return changes.length ? '注册变化' : '结构变化'
}

/**
 * @typedef {object} Message 消息流表格里的一行
 * @property {number} frame 第一次出现的帧
 * @property {number} last 合并的最后一帧；画这一行时用它的结构图
 * @property {number[]} frames
 * @property {'struct' | 'input' | 'call' | 'reply' | 'log' | 'mark'} kind
 * @property {boolean} error
 * @property {string | null} from 节点 id；用户输入是 `user`
 * @property {string[]} to
 * @property {string} method
 * @property {string} info
 * @property {number} turn 所在轮次，不在任何轮次里为 0
 * @property {number} phase `phases` 的下标
 * @property {FlowStep[]} steps 这一行对应的步骤；合并的日志行有多个，结构行没有
 * @property {ReturnType<typeof structureChanges>} changes 结构行的变化
 */
/**
 * @typedef {object} Phase 左栏里课程展开后的一段
 * @property {'boot' | 'between' | 'open' | 'step' | 'close'} kind
 * @property {number} turn
 * @property {string} title
 * @property {string} desc
 * @property {number} first 第一条消息的下标
 * @property {number} count
 */

const PHASE_TEXT = {
  boot: ['挂载插件', '课程代码把插件一个个挂到 Cordis 根上。每挂上一个，图上多一个节点；依赖的服务就绪之后，插件才会激活。'],
  between: ['轮次之间', '轮次之外的结构变化：挂载、卸载，或者注册被撤销。'],
  after: ['收尾', '轮次结束之后的结构变化：卸载的插件和 agent 作用域，连同它们的注册一起撤销。'],
  open: ['领取输入', '用户消息先进入 agent 的 inbox，轮次打开，驱动器再从 inbox 里领取这条输入。'],
  wake: ['被唤醒', '这一轮不是用户发消息开始的：后台的事情（例如子 agent 完成）唤醒了 agent。'],
  close: ['轮次结束', '这一轮不再欠下任何工作，写下 turn/end，轮次关闭。'],
}

function stepPhaseText(messages) {
  const reply = messages.findLast(message => message.kind === 'reply')
  const requested = messages.some(message => message.steps[0]?.event === 'llm/stream')
  const prefix = '先组装提示词、经过 pre-step，再把请求发给模型。'
  if (!reply) {
    return requested
      ? ['请求没有得到响应', `${prefix}这次请求没有等到模型的响应。`]
      : ['没有发出请求', '这一步在发出模型请求之前就结束了，没有请求模型。']
  }
  const detail = reply.steps[0]?.detail ?? ''
  const tools = [...new Set([...detail.matchAll(/^调用 ([^\s(]+)\(/gm)].map(match => match[1]))]
  if (tools.length) return [`模型调用 ${tools.join('、')}`, `${prefix}响应里有工具调用：循环执行工具，把结果写进会话日志，于是还欠模型一次请求。`]
  if (reply.error) return ['请求出错', `${prefix}这次请求以错误结束。`]
  return ['模型回答', `${prefix}响应里没有工具调用，这一步结束之后轮次就可以关闭。`]
}

const isLogStep = step => step.event === 'session/event'
const logType = step => step.label.split(' · ')[1] ?? step.label

/**
 * 把时间线排成消息流，并分成几段（挂载、领取输入、每一步、轮次结束）。完整模式每一帧一行。简明模式：
 * - 连续的 `session/event` 合成一行，一步结束（step/end）处断开；
 * - 一个插件从挂载到激活的几帧合成一行；
 * - 略去轮次中间只有注册变化、没有节点变化的结构帧（它们不打断日志行的合并）。
 * @param {Timeline} timeline
 * @param {{ simple?: boolean }} options
 * @returns {{ messages: Message[], phases: Phase[] }}
 */
export function buildMessages(timeline, { simple = true } = {}) {
  /** @type {Message[]} */
  const messages = []
  const turnAt = index => timeline.turns.find(turn => index >= turn.start && index <= (turn.end ?? Infinity))
  for (const [index, frame] of timeline.frames.entries()) {
    const turn = turnAt(index)
    const base = { frame: index, last: index, frames: [index], error: false, turn: turn?.id ?? 0, phase: 0, steps: [], changes: [] }
    const step = frame.step
    if (!step) {
      const changes = structureChanges(timeline.graphs[frame.graph - 1], timeline.graphs[frame.graph])
      const touched = changes.filter(change => change.kind === 'mount' || change.kind === 'state' || change.kind === 'detail').map(change => change.nodes[0])
      const previous = messages.at(-1)
      if (simple && frame.graph > 0) {
        // 接着上一行的结构变化：没有新挂载的节点，上一行动过的节点继续启动、激活，或者登记它们的注册。
        const continues = previous?.kind === 'struct' && previous.turn === base.turn
          && changes.every(change => change.kind !== 'mount' && (change.kind !== 'state' || change.state === 'loading' || change.state === 'active')
            && change.nodes.some(id => previous.to.includes(id)))
        if (continues) {
          previous.frames.push(index)
          previous.last = index
          describeStructure(timeline, previous, [...previous.to, ...touched])
          continue
        }
        // 轮次中间只有注册变化的帧，和看不出变了什么的帧，简明模式里不单列一行。
        if (!touched.length && (turn || !changes.length)) continue
      }
      /** @type {Message} */
      const message = { ...base, kind: 'struct', from: null, to: [], method: '', info: '' }
      describeStructure(timeline, message, touched.length ? touched : changes.map(change => change.nodes[0]))
      messages.push(message)
      continue
    }
    if (isLogStep(step)) {
      const previous = messages.at(-1)
      // 一步结束（step/end）之后另起一行，这样“每一步”和“轮次结束”两段在简明模式里也分得开。
      if (simple && previous?.kind === 'log' && previous.turn === base.turn && logType(previous.steps.at(-1)) !== 'step/end') {
        previous.frames.push(index)
        previous.last = index
        previous.steps.push(step)
        previous.method = `session/event ×${previous.steps.length}`
        previous.info = previous.steps.map(logType).join(' · ')
        previous.error ||= logError(step)
        continue
      }
      // 简明模式里日志行没有接收方：它是“记了一笔”，监听日志的插件在完整步骤里才画出来。
      messages.push({ ...base, kind: 'log', from: step.from, to: simple ? [] : step.to, method: 'session/event', info: logType(step), error: logError(step), steps: [step] })
      continue
    }
    if (step.event === 'input' || step.event === 'wake') {
      const input = timeline.turns.find(item => item.id === step.turn)?.input ?? step.label
      messages.push({ ...base, kind: 'input', from: step.event === 'input' ? 'user' : null, to: step.to, method: step.event === 'input' ? '用户输入' : '唤醒', info: input, steps: [step] })
    } else if (step.event === 'llm/response') {
      messages.push({ ...base, kind: 'reply', from: step.from, to: step.to, method: '模型响应', info: step.label, error: /(^|\n)出错：/.test(step.detail ?? ''), steps: [step] })
    } else if (step.event === 'checkpoint') {
      messages.push({ ...base, kind: 'mark', from: step.from, to: [], method: '检查点', info: `${step.label.replace(/^检查点 /, '')}${step.detail ? ` ${step.detail}` : ''}`, steps: [step] })
    } else {
      const [, rest] = step.label.split(' · ')
      messages.push({ ...base, kind: 'call', from: step.from, to: step.to, method: step.event, info: rest ?? (step.label === step.event ? '' : step.label), steps: [step] })
    }
  }
  return { messages, phases: buildPhases(timeline, messages) }
}

/** 结构行的内容：从这一行第一帧之前到最后一帧之后，结构图净变了什么。 */
function describeStructure(timeline, message, touched) {
  const graph = timeline.graphs[timeline.frames[message.last].graph]
  const changes = structureChanges(timeline.graphs[timeline.frames[message.frame].graph - 1], graph)
  const state = id => graph.nodes.find(node => node.id === id)?.state
  message.changes = changes
  message.to = [...new Set(touched)].filter(id => graph.nodes.some(node => node.id === id))
  message.method = timeline.frames[message.frame].graph === 0 ? '起点' : structureMethod(changes, graph)
  message.info = changes.length ? changes.map(change => change.text).join('；') : timeline.frames[message.frame].caption
  message.error = changes.some(change => (change.kind === 'mount' || change.kind === 'state') && state(change.nodes[0]) === 'failed')
}

function logError(step) {
  const reason = /** @type {{ data?: { reason?: { kind?: string } } } | undefined} */ (step.payload)?.data?.reason
  return logType(step) === 'turn/end' && reason?.kind === 'error'
}

/**
 * @param {Timeline} timeline
 * @param {Message[]} messages
 * @returns {Phase[]}
 */
function buildPhases(timeline, messages) {
  /** @type {Phase[]} */
  const phases = []
  /** @type {Phase | null} */
  let current = null
  let stepEnded = false
  let stepCount = 0
  /** @type {Map<Phase, number>} 没有 payload 时按出现顺序数出来的步骤编号 */
  const counted = new Map()
  const open = (kind, turn, textKey = kind) => {
    const [title, desc] = PHASE_TEXT[textKey]
    current = { kind, turn, title, desc, first: 0, count: 0 }
    phases.push(current)
  }
  for (const [index, message] of messages.entries()) {
    const event = message.steps[0]?.event
    if (!message.turn) {
      if (!current || current.turn !== 0) {
        const lastTurn = timeline.turns.at(-1)
        const after = phases.length > 0 && (!lastTurn || (lastTurn.end !== null && message.frame > lastTurn.end))
        open(phases.length ? 'between' : 'boot', 0, phases.length ? (after ? 'after' : 'between') : 'boot')
      }
    } else if (message.kind === 'input') {
      open('open', message.turn, event === 'wake' ? 'wake' : 'open')
      stepEnded = false
      stepCount = 0
    } else if (!current || current.turn !== message.turn) {
      // 轮次中途才开始记录（没有 input 帧）：从领取输入算起。
      open('open', message.turn)
      stepEnded = false
      stepCount = 0
    } else if ((event === 'system-prompt/assemble' || event === 'agent/pre-step') && (current.kind !== 'step' || stepEnded)) {
      stepCount++
      current = { kind: 'step', turn: message.turn, title: '', desc: '', first: 0, count: 0 }
      counted.set(current, stepCount)
      phases.push(current)
      stepEnded = false
    } else if (stepEnded && message.kind !== 'struct') {
      open('close', message.turn)
      stepEnded = false
    }
    const phase = /** @type {Phase} */ (current)
    if (!phase.count) phase.first = index
    phase.count++
    message.phase = phases.length - 1
    if (phase.kind === 'step' && message.steps.some(step => isLogStep(step) && logType(step) === 'step/end')) stepEnded = true
  }
  for (const [index, phase] of phases.entries()) {
    if (phase.kind !== 'step' && phase.kind !== 'close') continue
    const own = messages.filter(message => message.phase === index)
    const logs = own.flatMap(message => message.steps.filter(isLogStep))
    // 这一段写的是哪个会话的日志。和这一轮的会话不同，说明是另一个 agent（例如子 agent）在走它自己的步骤。
    const marker = logs.find(step => logType(step) === (phase.kind === 'step' ? 'step/start' : 'turn/end'))
    const session = timeline.turns.find(turn => turn.id === phase.turn)?.session
    const other = marker?.session && session && marker.session !== session ? `agent ${shortId(marker.session)}` : ''
    if (phase.kind === 'step') {
      const number = /** @type {{ data?: { step?: unknown } } | undefined} */ (marker?.payload)?.data?.step
      const [title, desc] = stepPhaseText(own)
      phase.title = `${other ? `${other} · ` : ''}第 ${typeof number === 'number' ? number : counted.get(phase)} 步 · ${title}`
      phase.desc = other ? `${desc}这是 ${other} 的步骤：它有自己的会话日志，和这一轮的 agent 分开记。` : desc
    } else if (other) {
      phase.title = `${other} 的轮次结束`
      phase.desc = `${other} 不再欠下任何工作，在它自己的会话日志里写下 turn/end。`
    }
  }
  return phases
}

/** 子 agent 的会话 id 是 UUID，只显示前 8 位（和课程运行器给作用域起的名字一致）。 */
function shortId(id) {
  return /^[0-9a-f]{8}-/.test(id) ? id.slice(0, 8) : id
}

/**
 * 到第 `index` 条消息为止，这一轮里已经走过的连线和当前这一条。
 * @param {Message[]} messages
 * @param {number} index
 */
export function flowUpTo(messages, index) {
  const current = messages[index]
  /** @type {Map<string, { id: string, from: string, to: string, current: boolean }>} */
  const edges = new Map()
  if (!current?.turn) return { edges: [], current }
  for (let at = 0; at <= index; at++) {
    const message = messages[at]
    if (message.turn !== current.turn || !message.from || message.kind === 'struct') continue
    for (const to of message.to) {
      const id = `flow:${message.from}>${to}`
      edges.set(id, { id, from: message.from, to, current: at === index })
    }
  }
  return { edges: [...edges.values()], current }
}

/**
 * 时序图的参与者：按第一次出现的顺序，用户排最前。
 * @param {Message[]} messages
 * @returns {string[]}
 */
export function participants(messages) {
  /** @type {string[]} */
  const order = []
  const add = id => { if (id && !order.includes(id)) order.push(id) }
  if (messages.some(message => message.from === 'user')) add('user')
  for (const message of messages) {
    if (message.kind === 'struct') continue
    add(message.from)
    for (const to of message.to) add(to)
  }
  // 没有任何数据流的课（只挂插件）：把结构变化涉及的节点排出来。
  if (!order.length) for (const message of messages) for (const to of message.to) add(to)
  return order
}
