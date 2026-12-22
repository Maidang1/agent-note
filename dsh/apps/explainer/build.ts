/**
 * `pnpm explain:build`：生成图解页 apps/explainer/dist/index.html。
 *
 * 产物是一个自包含的 HTML 文件：样式、脚本、字体和全部课程数据都内嵌在里面，没有外部请求，
 * 可以直接用浏览器打开，也由教程站点在 /explained/ 提供。
 *
 *   node apps/explainer/build.ts [--jobs 4] [--keep-going] [--reuse-data]
 *
 * --keep-going   有课程运行失败时仍然生成页面（失败的课会在页面上标出来）；默认失败即退出。
 * --reuse-data   不重新运行课程，用上一次的数据（.cache/explainer-data.json）。只改页面时用。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { repoRoot, templateRoot } from '../tutorial/scripts/lesson-runner.ts'
import { bundle } from './bundle.ts'
import { collect, upstream } from './data.ts'
import type { LessonData, LessonFailure } from './data.ts'

const here = import.meta.dirname
const src = join(here, 'src')
const out = join(here, 'dist/index.html')
const cache = join(repoRoot, '.cache/explainer-data.json')

const { values } = parseArgs({
  options: { 'jobs': { type: 'string', default: '4' }, 'keep-going': { type: 'boolean', default: false }, 'reuse-data': { type: 'boolean', default: false } },
})

function fontFace(family: string, file: string): string {
  const data = readFileSync(join(here, 'fonts', file)).toString('base64')
  return `@font-face{font-family:'${family}';font-style:normal;font-weight:100 900;font-display:swap;src:url(data:font/woff2;base64,${data}) format('woff2')}`
}

async function lessons(): Promise<{ lessons: LessonData[], failures: LessonFailure[] }> {
  if (values['reuse-data']) {
    if (!existsSync(cache)) throw new Error(`没有 ${cache}，先不带 --reuse-data 运行一次。`)
    return JSON.parse(readFileSync(cache, 'utf8')) as { lessons: LessonData[], failures: LessonFailure[] }
  }
  const tty = process.stderr.isTTY
  const result = await collect({
    concurrency: Math.max(1, Number(values.jobs) || 1),
    onProgress: (done, total, lesson) => process.stderr.write(tty ? `\r\x1b[K运行课程 ${done}/${total}  ${lesson}` : done === total ? `运行课程 ${done}/${total}\n` : ''),
  })
  if (tty) process.stderr.write('\n')
  mkdirSync(dirname(cache), { recursive: true })
  writeFileSync(cache, JSON.stringify(result))
  return result
}

const data = await lessons()
if (data.failures.length) {
  for (const failure of data.failures) console.error(`✗ ${failure.lesson} (${failure.variant}) 退出码 ${failure.code}\n${failure.stderr.trim().split('\n').slice(-6).join('\n')}\n`)
  if (!values['keep-going']) {
    console.error(`${data.failures.length} 次运行失败，没有生成页面。先用 pnpm lesson <课程> 查清原因；确实要带着失败生成，加 --keep-going。`)
    process.exit(1)
  }
}

const diagram = join(templateRoot, 'harness/diagram')
const script = bundle([join(diagram, 'layout.js'), join(diagram, 'glossary.js'), join(src, 'flow.js'), join(src, 'app.js')])
const payload = JSON.stringify({ lessons: data.lessons, upstream: upstream(repoRoot) })
// 内嵌在 <script> 里的内容不能出现 `</script` 和 `<!--`。
const embed = (text: string) => text.replace(/<(?=\/script|!--)/gi, '\\u003c')
const html = readFileSync(join(src, 'index.html'), 'utf8')
  .replace('/*FONTS*/', () => [fontFace('Geist', 'geist-latin-wght.woff2'), fontFace('Geist Mono', 'geist-mono-latin-wght.woff2')].join('\n'))
  .replace('/*STYLE*/', () => readFileSync(join(src, 'style.css'), 'utf8'))
  .replace('<!--DATA-->', () => embed(payload))
  .replace('/*SCRIPT*/', () => script.replace(/<\/script/gi, '<\\/script'))

mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, html)
const runs = data.lessons.reduce((sum, lesson) => sum + lesson.runs.length, 0)
console.log(`图解页：${out}（${data.lessons.length} 课，${runs} 次运行，${(Buffer.byteLength(html) / 1024).toFixed(0)} KB）`)
