/**
 * 图解页的数据层：用“轮次与步骤”一课答案的真实时间线，检查压缩和还原、消息流的合并和分段，
 * 以及从课程目录读标题和讲解开头的几个小函数。
 */
import { join } from 'node:path'
import { Script } from 'node:vm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { lessonDirs, runLesson, templateRoot } from '../../tutorial/scripts/lesson-runner.ts'
import type { Timeline } from '../../tutorial/src/templates/default/harness/diagram/model.ts'
import { bundle } from '../bundle.ts'
import { inline, lead, lessonIds, lessonMeta } from '../data.ts'
import { buildMessages, flowUpTo, pack, participants, sameFlow, structureChanges, unpack } from '../src/flow.js'

const LESSON = '1-kernel/4-turns/1-turns-and-steps'
let timeline: Timeline
let start: Timeline
const payloads = process.env.LESSON_DIAGRAM_PAYLOADS

beforeAll(async () => {
  process.env.LESSON_DIAGRAM_PAYLOADS = '1'
  const [solution, files] = await Promise.all([runLesson(LESSON, 'solution'), runLesson(LESSON, 'files')])
  expect(solution.code, solution.stderr).toBe(0)
  expect(files.code, files.stderr).toBe(0)
  timeline = solution.diagram!
  start = files.diagram!
}, 60_000)

afterAll(() => {
  if (payloads === undefined) delete process.env.LESSON_DIAGRAM_PAYLOADS
  else process.env.LESSON_DIAGRAM_PAYLOADS = payloads
})

describe('记录器的 payload', () => {
  it('会话事件带着事件本身和所属会话，工具调用带着参数和结果', () => {
    const steps = timeline.frames.flatMap(frame => frame.step ? [frame.step] : [])
    const call = steps.find(step => step.label === 'session/event · tool/call')!
    expect(call.session).toBe('s')
    expect(call.payload).toMatchObject({ type: 'tool/call', data: { name: 'add', step: 1 } })
    const result = steps.find(step => step.event === 'tools/result')!
    expect(result.payload).toMatchObject([{ name: 'add', arguments: { a: 1, b: 2 } }, { isError: false, value: 3 }])
  })

  it('只留纯数据：没有 agent、session 这样的对象', () => {
    const text = JSON.stringify(timeline.frames.map(frame => frame.step?.payload))
    expect(text).not.toContain('loopCtx')
    expect(text).not.toContain('surfaceManager')
  })
})

describe('pack / unpack', () => {
  it('还原出来和原来的时间线一样', () => {
    const packed = pack({ solution: timeline, files: start })
    expect(unpack(packed, 'solution')).toEqual(timeline)
    expect(unpack(packed, 'files')).toEqual(start)
  })

  it('节点和边去重后比逐帧的结构图小得多', () => {
    const packed = pack({ solution: timeline })
    expect(JSON.stringify(packed).length).toBeLessThan(JSON.stringify(timeline).length / 2)
    const nodes = timeline.graphs.reduce((sum, graph) => sum + graph.nodes.length, 0)
    expect(packed.nodes.length).toBeLessThan(nodes / 2)
  })

  it('sameFlow 不受 payload 里的时间戳影响，但认得出不同的流程', () => {
    const again = structuredClone(timeline)
    for (const frame of again.frames) if (frame.step?.payload) frame.step.payload = { time: 1 }
    expect(sameFlow(timeline, again)).toBe(true)
    expect(sameFlow(timeline, start)).toBe(false)
  })
})

describe('structureChanges', () => {
  it('列出挂载、状态变化和新增的注册', () => {
    const index = timeline.graphs.findIndex(graph => graph.nodes.some(node => node.label === 'calculator'))
    const texts = structureChanges(timeline.graphs[index - 1], timeline.graphs[index]!).map(change => change.text)
    expect(texts.some(text => text.startsWith('挂载 calculator'))).toBe(true)
    expect(structureChanges(undefined, timeline.graphs[0]!)).toEqual([])
  })
})

describe('buildMessages', () => {
  it('完整模式每一帧一行', () => {
    const { messages } = buildMessages(timeline, { simple: false })
    expect(messages).toHaveLength(timeline.frames.length)
    expect(messages.map(message => message.frame)).toEqual(timeline.frames.map((_, index) => index))
  })

  it('简明模式合并日志行和挂载到激活的几帧，不丢数据流里的步骤', () => {
    const full = buildMessages(timeline, { simple: false }).messages
    const { messages } = buildMessages(timeline, { simple: true })
    expect(messages.length).toBeLessThan(full.length * 0.7)
    const logs = messages.filter(message => message.kind === 'log')
    expect(logs.some(message => message.steps.length > 1 && message.method === `session/event ×${message.steps.length}`)).toBe(true)
    expect(logs.every(message => message.to.length === 0)).toBe(true)
    // 每一个数据流步骤都还在某一行里。
    const kept = new Set(messages.flatMap(message => message.steps))
    for (const frame of timeline.frames) if (frame.step) expect(kept.has(frame.step), frame.step.label).toBe(true)
    // 内核的几个插件合成一行“挂载”，最后都是已激活，说明里不带中间状态。
    const boot = messages.find(message => message.method === '挂载' && message.to.length > 4)!
    expect(boot.frames.length).toBeGreaterThan(1)
    expect(boot.info).toContain('挂载 session')
    expect(boot.info).not.toContain('启动中')
  })

  it('分段：挂载、领取输入、三个步骤、轮次结束、收尾', () => {
    for (const simple of [true, false]) {
      const { messages, phases } = buildMessages(timeline, { simple })
      expect(phases.map(phase => phase.title)).toEqual([
        '挂载插件', '领取输入', '第 1 步 · 模型调用 add', '第 2 步 · 模型调用 add', '第 3 步 · 模型回答', '轮次结束', '收尾',
      ])
      // 各段首尾相接，盖住全部消息。
      let next = 0
      for (const [index, phase] of phases.entries()) {
        expect(phase.first).toBe(next)
        expect(messages.slice(phase.first, phase.first + phase.count).every(message => message.phase === index)).toBe(true)
        next += phase.count
      }
      expect(next).toBe(messages.length)
      // 每一步里有且只有一次模型请求。
      for (const [index, phase] of phases.entries()) {
        if (phase.kind !== 'step') continue
        expect(messages.filter(message => message.phase === index && message.method === 'llm/stream')).toHaveLength(1)
      }
    }
  })

  it('起始代码少一个步骤', () => {
    const { phases } = buildMessages(start)
    expect(phases.filter(phase => phase.kind === 'step').map(phase => phase.title)).toEqual(['第 1 步 · 模型调用 add', '第 2 步 · 模型回答'])
  })
})

describe('flowUpTo / participants', () => {
  it('用户排在最前，之后按第一次出现的顺序', () => {
    const { messages } = buildMessages(timeline)
    const labels = new Map(timeline.graphs.at(-1)!.nodes.map(node => [node.id, node.label]))
    const ids = participants(messages)
    expect(ids[0]).toBe('user')
    expect(ids.slice(1, 3).map(id => labels.get(id))).toEqual(['agent-loop', 'session'])
    expect(ids.map(id => labels.get(id))).toContain('calculator')
  })

  it('只累计这一轮里走过的连线，轮次之外没有', () => {
    const { messages } = buildMessages(timeline)
    expect(flowUpTo(messages, 0).edges).toEqual([])
    const request = messages.findIndex(message => message.method === 'llm/stream')
    const flow = flowUpTo(messages, request)
    expect(flow.edges.filter(edge => edge.current)).toHaveLength(1)
    expect(flow.edges.some(edge => edge.from === 'user')).toBe(true)
    expect(flowUpTo(messages, messages.length - 1).edges).toEqual([])
  })
})

describe('课程目录', () => {
  it('每一课都有唯一的地址名、标题和讲解开头', () => {
    const paths = lessonDirs()
    const ids = lessonIds(paths)
    expect(new Set(ids.values()).size).toBe(paths.length)
    expect(ids.get(LESSON)).toBe('turns-and-steps')
    for (const path of paths) {
      const meta = lessonMeta(path)
      expect(meta.title, path).not.toBe(path)
      expect(meta.part, path).not.toMatch(/^\d/)
      expect(meta.chapter, path).not.toMatch(/^\d/)
      expect(meta.summary, path).toMatch(/^<p>.+<\/p>/s)
    }
  })

  it('重名的课带上章名', () => {
    expect([...lessonIds(['1-a/1-x/1-intro', '1-a/2-y/1-intro', '1-a/2-y/2-more']).values()]).toEqual(['x-intro', 'y-intro', 'more'])
  })

  it('讲解开头：冒号结尾的段落带上它引出的那一块', () => {
    expect(lead('# 标题\n\n第一段，有 `code` 和 **重点**。\n\n第二段。')).toBe('<p>第一段，有 <code>code</code> 和 <b>重点</b>。</p>')
    expect(lead('# 标题\n\n两个定义：\n\n- **步骤**：一次请求\n- 轮次\n\n后面。')).toBe('<p>两个定义：</p><ul><li><b>步骤</b>：一次请求</li><li>轮次</li></ul>')
    expect(lead('# 标题\n\n第一句是：\n\n> built on **plugins**\n')).toBe('<p>第一句是：</p><blockquote>built on <b>plugins</b></blockquote>')
  })

  it('行内 Markdown 先转义，只有 http 链接保留成链接', () => {
    expect(inline('<b> [`dsh`](https://example.com/a) 和 [本地](../x.md)')).toBe('&lt;b&gt; <a href="https://example.com/a" target="_blank" rel="noopener"><code>dsh</code></a> 和 本地')
  })
})

describe('bundle', () => {
  it('页面脚本拼成一段能解析的脚本，没有残留的 import 和 export', () => {
    const diagram = join(templateRoot, 'harness/diagram')
    const src = join(import.meta.dirname, '../src')
    const code = bundle([join(diagram, 'layout.js'), join(diagram, 'glossary.js'), join(src, 'flow.js'), join(src, 'app.js')])
    expect(code).not.toMatch(/^\s*(import|export)\s/m)
    expect(code).toContain('__modules["flow.js"]')
    expect(() => new Script(code)).not.toThrow()
  })
})
