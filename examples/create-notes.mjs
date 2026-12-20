import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scaffoldProject } from '../src/scaffold.mjs'

const targetDir = resolve(process.argv[2] ?? fileURLToPath(new URL('./notes', import.meta.url)))
scaffoldProject({ targetDir, name: 'notes', title: '拾页', description: '本地笔记', template: 'web-fullstack' })
for (const [src, dest] of [['App.tsx', 'src/App.tsx'], ['notes.ts', 'server/notes.ts']]) {
  copyFileSync(new URL('./source/' + src, import.meta.url), join(targetDir, dest))
}
const entry = join(targetDir, 'server/index.ts')
const source = readFileSync(entry, 'utf8')
const anchor = '  const app = express()'
const middleware = "  app.use(express.json({ limit: '4mb' }))"
if (![anchor, middleware, "caller: 'demo-ask'", '你是简洁务实的 AI 助手，请直接给出清晰回答。'].every(s => source.includes(s))) {
  throw new Error('模板入口已变化，请更新示例组装步骤')
}
writeFileSync(entry, "import { registerNotes } from './notes.js'\n" + source
  .replace(middleware, middleware + '\n  registerNotes(app, dataDir)')
  .replace("caller: 'demo-ask'", "caller: '笔记摘要'")
  .replace('你是简洁务实的 AI 助手，请直接给出清晰回答。', '请用一句简短中文概括这条笔记。保留原意，不编造内容，只输出摘要。'))
console.log('已生成拾页', targetDir)
