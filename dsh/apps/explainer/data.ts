/**
 * 图解页的课程数据：读课程目录里的标题和讲解开头，在本机 Node 上把每一课的起始代码和答案各运行一遍，
 * 把流程图记录器写出的时间线压成页面内嵌的数据。页面上的每个节点、每条消息都来自这些真实运行。
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { contentRoot, hasSolution, lessonDirs, runLesson } from '../tutorial/scripts/lesson-runner.ts'
import type { Variant } from '../tutorial/scripts/lesson-runner.ts'
import type { Timeline } from '../tutorial/src/templates/default/harness/diagram/model.ts'
import { pack, sameFlow } from './src/flow.js'
import type { Packed } from './src/flow.js'

export interface LessonRun {
  id: Variant
  /** 这次运行的终端输出（去掉了颜色）。 */
  stdout: string
  /** 退出码不为 0 时的错误输出。 */
  stderr?: string
}

export interface LessonData {
  /** 地址栏里的名字，例如 `turns-and-steps`。 */
  id: string
  /** 课程目录，也是教程站点里的路径，例如 `1-kernel/4-turns/1-turns-and-steps`。 */
  path: string
  part: string
  chapter: string
  title: string
  /** 讲解的第一段，已经转成 HTML。 */
  summary: string
  runs: LessonRun[]
  /** 起始代码和答案在图上走的是同一条路：只保留答案那一次的时间线。 */
  sameFlow: boolean
  data: Packed
}

export interface LessonFailure {
  lesson: string
  variant: Variant
  code: number
  stderr: string
}

function frontmatter(file: string): { meta: Record<string, string>, body: string } {
  const text = readFileSync(file, 'utf8')
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(text)
  const meta: Record<string, string> = {}
  for (const line of (match?.[1] ?? '').split('\n')) {
    const pair = /^(\w+):\s*(.*)$/.exec(line)
    if (pair) meta[pair[1]!] = pair[2]!.replace(/^(['"])(.*)\1$/, '$2')
  }
  return { meta, body: text.slice(match?.[0].length ?? 0) }
}

const escape = (text: string) => text.replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!)

/** 行内 Markdown：代码、加粗、链接。只有 http(s) 链接保留成链接。 */
export function inline(text: string): string {
  return escape(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/\[((?:<code>[^<]*<\/code>|[^\]])+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) =>
      /^https?:\/\//.test(url) ? `<a href="${url}" target="_blank" rel="noopener">${label}</a>` : label)
}

/**
 * 讲解的开头：标题后的第一段。这一段如果以冒号结尾，把它引出的那一块（引用、列表或代码）也带上。
 */
export function lead(body: string): string {
  const blocks = body.replace(/\r\n/g, '\n').split(/\n{2,}/).map(block => block.trim()).filter(Boolean)
  const start = blocks.findIndex(block => !block.startsWith('#'))
  const first = blocks[start]
  if (!first) return ''
  const html = [`<p>${inline(first.replace(/\n/g, ''))}</p>`]
  const next = blocks[start + 1]
  if (/[：:]$/.test(first) && next) {
    const lines = next.split('\n')
    if (lines.every(line => line.startsWith('>'))) {
      html.push(`<blockquote>${inline(lines.map(line => line.replace(/^>\s?/, '')).join(' '))}</blockquote>`)
    } else if (lines.every(line => /^(-|\d+\.)\s/.test(line) || /^\s+\S/.test(line))) {
      const tag = /^\d+\./.test(lines[0]!) ? 'ol' : 'ul'
      const items = lines.filter(line => /^(-|\d+\.)\s/.test(line)).map(line => `<li>${inline(line.replace(/^(-|\d+\.)\s+/, ''))}</li>`)
      html.push(`<${tag}>${items.join('')}</${tag}>`)
    } else if (next.startsWith('```')) {
      html.push(`<pre>${escape(lines.slice(1, -1).join('\n'))}</pre>`)
    }
  }
  return html.join('')
}

/** 课程目录 → 地址栏里的名字：去掉序号的最后一段；重名时带上章名。 */
export function lessonIds(paths: readonly string[]): Map<string, string> {
  const bare = (segment: string) => segment.replace(/^\d+-/, '')
  const short = paths.map(path => bare(path.split('/').at(-1)!))
  return new Map(paths.map((path, index) => {
    const unique = short.filter(id => id === short[index]).length === 1
    return [path, unique ? short[index]! : path.split('/').slice(-2).map(bare).join('-')]
  }))
}

interface Meta {
  path: string
  part: string
  chapter: string
  title: string
  summary: string
}

export function lessonMeta(path: string): Meta {
  const [part, chapter] = path.split('/')
  const title = (dir: string) => frontmatter(join(contentRoot, dir, 'meta.md')).meta.title ?? dir
  const { meta, body } = frontmatter(join(contentRoot, path, 'content.md'))
  return { path, part: title(part!), chapter: title(join(part!, chapter!)), title: meta.title ?? path, summary: lead(body) }
}

/** 终端输出太长时只留开头，免得页面被一课的日志撑大。 */
function clip(text: string, max = 6000): string {
  return text.length > max ? `${text.slice(0, max)}\n…（输出太长，后面省略）` : text
}

export interface CollectOptions {
  /** 同时运行几课。 */
  concurrency?: number
  onProgress?: (done: number, total: number, lesson: string) => void
}

/** 运行全部课程，返回图解页的数据和运行失败的课。 */
export async function collect({ concurrency = 4, onProgress }: CollectOptions = {}): Promise<{ lessons: LessonData[], failures: LessonFailure[] }> {
  const paths = lessonDirs()
  const ids = lessonIds(paths)
  const jobs = paths.flatMap(path => (hasSolution(path) ? ['files', 'solution'] as const : ['files'] as const).map(variant => ({ path, variant })))
  const outputs = new Map<string, Awaited<ReturnType<typeof runLesson>>>()
  const failures: LessonFailure[] = []
  let next = 0
  let done = 0
  // 记录器只在这个开关打开时把派发的参数记进时间线。
  process.env.LESSON_DIAGRAM_PAYLOADS = '1'
  delete process.env.LESSON_DIAGRAM_OUT
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < jobs.length) {
      const { path, variant } = jobs[next++]!
      const output = await runLesson(path, variant)
      outputs.set(`${path}:${variant}`, output)
      if (output.code !== 0 || !output.diagram) failures.push({ lesson: path, variant, code: output.code, stderr: output.stderr })
      onProgress?.(++done, jobs.length, `${path} (${variant})`)
    }
  }))

  const lessons: LessonData[] = []
  for (const path of paths) {
    const timelines: Partial<Record<Variant, Timeline>> = {}
    const runs: LessonRun[] = []
    for (const variant of ['solution', 'files'] as const) {
      const output = outputs.get(`${path}:${variant}`)
      if (!output?.diagram) continue
      timelines[variant] = output.diagram
      runs.push({ id: variant, stdout: clip(output.stdout), ...output.code !== 0 ? { stderr: clip(output.stderr, 2000) } : {} })
    }
    if (!runs.length) continue
    const same = Boolean(timelines.files && timelines.solution && sameFlow(timelines.files, timelines.solution))
    if (same) delete timelines.files
    lessons.push({ id: ids.get(path)!, ...lessonMeta(path), runs, sameFlow: same, data: pack(timelines as Record<string, Timeline>) })
  }
  return { lessons, failures }
}

/** 页面底部写的上游版本，取自 upstream-lock.json 和课程模板的依赖。 */
export function upstream(repoRoot: string): { version: string, commit: string, repository: string } {
  const lock = JSON.parse(readFileSync(join(repoRoot, 'upstream-lock.json'), 'utf8')) as { repository: string, commit: string }
  const template = join(repoRoot, 'apps/tutorial/src/templates/default/package.json')
  const dependencies = existsSync(template) ? (JSON.parse(readFileSync(template, 'utf8')) as { dependencies: Record<string, string> }).dependencies : {}
  return { version: dependencies['@deepseek-ai/dsh-agent-loop'] ?? '', commit: lock.commit.slice(0, 8), repository: lock.repository }
}
