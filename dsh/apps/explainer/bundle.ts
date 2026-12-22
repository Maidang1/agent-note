import { readFileSync } from 'node:fs'
import { basename } from 'node:path'

/**
 * 把几个 ES 模块拼成一段脚本：每个模块包进一个函数，导出的名字放到 `__modules` 上，
 * `import { a, b } from './x.js'` 换成从 `__modules` 里取。只支持具名导入导出，够这里用。
 * 顺序就是依赖顺序：被依赖的在前。
 */
export function bundle(files: readonly string[]): string {
  const parts = ['const __modules = {}']
  for (const file of files) {
    const exported: string[] = []
    const body = readFileSync(file, 'utf8')
      .replace(/^import \{([^}]+)\} from '([^']+)'\s*;?$/gm, (_, names: string, from: string) =>
        `const {${names.replace(/(\w+) as (\w+)/g, '$1: $2')}} = __modules[${JSON.stringify(basename(from))}]`)
      .replace(/^export (?=(?:async )?(?:function\*?|const|let|class) (\w+))/gm, (_, name: string) => {
        exported.push(name)
        return ''
      })
    const left = /^\s*(import|export)\b.*$/m.exec(body)
    if (left) throw new Error(`${file}：拼接脚本只支持单行的具名 import 和声明前的 export，这一行处理不了：${left[0].trim()}`)
    parts.push(`__modules[${JSON.stringify(basename(file))}] = (() => {\n${body}\nreturn { ${exported.join(', ')} }\n})()`)
  }
  return parts.join('\n')
}
