import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
export const TEMPLATES_ROOT = resolve(__dirname, '..', 'templates')

export const AVAILABLE_TEMPLATES = ['web-fullstack', 'web-static']

const TEXT_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.html', '.css', '.md', '.txt', '.yml', '.yaml',
])

export function toPackageName(rawName) {
  const cleaned = String(rawName || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[._-]+|-+$/g, '')
  // 纯中文目录不能共用静态模板的 localStorage 键，重建同名项目仍需稳定。
  const normalized = String(rawName || '').trim().normalize()
  if (cleaned && !/[^a-zA-Z0-9._ -]/.test(normalized)) return cleaned
  const suffix = createHash('sha256').update(normalized).digest('hex').slice(0, 16)
  return (cleaned || 'mrcap-app') + '-' + suffix
}

function isTextFile(fileName) {
  if (fileName === 'gitignore' || fileName === '.gitignore') return true
  const idx = fileName.lastIndexOf('.')
  if (idx === -1) return false
  return TEXT_EXTENSIONS.has(fileName.slice(idx).toLowerCase())
}

export function renderPlaceholders(content, vars, file) {
  // 单次回调替换，文案中的美元符和占位符保持原样。按目标语法编码。
  const values = { APP_NAME: vars.appName, APP_TITLE: vars.appTitle, APP_DESCRIPTION: vars.appDescription }
  return content.replace(/("?)\{\{(APP_NAME|APP_TITLE|APP_DESCRIPTION)\}\}\1/g, (_, quote, key) => {
    const value = values[key]
    if (file.endsWith('.json')) return JSON.stringify(value)
    if (file.endsWith('.tsx') && quote) return '{' + JSON.stringify(value) + '}'
    if (file.endsWith('.html')) return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    return quote + value + quote
  })
}

function copyTemplateDir(srcDir, destDir, vars, writtenFiles) {
  mkdirSync(destDir, { recursive: true })
  for (const entry of readdirSync(srcDir)) {
    const srcPath = join(srcDir, entry)
    const destName = entry === 'gitignore' ? '.gitignore' : entry
    const destPath = join(destDir, destName)
    const st = statSync(srcPath)
    if (st.isDirectory()) {
      copyTemplateDir(srcPath, destPath, vars, writtenFiles)
    } else if (isTextFile(entry)) {
      const raw = readFileSync(srcPath, 'utf8')
      writeFileSync(destPath, renderPlaceholders(raw, vars, entry), 'utf8')
      writtenFiles.push(destPath)
    } else {
      writeFileSync(destPath, readFileSync(srcPath))
      writtenFiles.push(destPath)
    }
  }
}

function writeVaultScaffold(targetDir, vars, template, writtenFiles) {
  const today = new Date().toISOString().slice(0, 10)
  const agentsPath = join(targetDir, 'AGENTS.md')
  const claudePath = join(targetDir, 'CLAUDE.md')
  const progressPath = join(targetDir, 'docs', 'progress.md')

  mkdirSync(join(targetDir, 'docs'), { recursive: true })

  writeFileSync(
    agentsPath,
    `# AGENTS.md — ${vars.appTitle} 项目规则

> 本项目由 \`mrcap-kit\`（模板：\`${template}\`）初始化。
> 已预装中台：\`mrcap-ui\`${template === 'web-fullstack' ? ' + `mrcap-llm`' : ''}，提交前请先跑 \`npm run test\` 与 \`npm run build\`。

## 定位

${vars.appDescription}

## 硬约束

- 前端 UI 统一复用 \`mrcap-ui\`，必须通过 \`tests/gates.test.ts\` 的 AST 门禁。
${template === 'web-fullstack' ? '- 模型调用统一经 \`server/llm-config.ts\` 与 \`mrcap-llm\`，严禁手写裸 fetch 调模型端点或硬编码 API Key。\n' : ''}- 每次实质推进后追加记录到 \`docs/progress.md\`。
`,
    'utf8',
  )
  writeFileSync(claudePath, '@AGENTS.md\n', 'utf8')
  writeFileSync(
    progressPath,
    `# ${vars.appTitle} 进展账本

## 进展总览

| 阶段 | 状态 | 一句话 | 文档 |
|------|------|--------|------|
| S0 脚手架冷启动 | ✅ 完成 | 由 \`mrcap-kit\`（\`${template}\`）生成初始骨架与双门禁 | [AGENTS.md](../AGENTS.md) |

---

## 流水记录

### ${today}

- **【完成】** 使用 \`mrcap-kit\` 初始化项目骨架。
`,
    'utf8',
  )

  writtenFiles.push(agentsPath, claudePath, progressPath)
}

/**
 * 从指定模板生成新项目。
 *
 * 关键约束：目标目录若已存在且非空，除非显式传 `force: true`，否则直接报错拒绝覆盖。
 */
export function scaffoldProject(options) {
  const template = options.template ?? 'web-fullstack'
  if (!AVAILABLE_TEMPLATES.includes(template)) {
    throw new Error(`未知模板 "${template}"，可选值：${AVAILABLE_TEMPLATES.join(', ')}`)
  }
  if (!options.targetDir || !String(options.targetDir).trim()) {
    throw new Error('请指定目标项目目录')
  }

  const targetDir = resolve(options.targetDir)
  if (existsSync(targetDir) && !options.force) {
    const entries = readdirSync(targetDir)
    if (entries.length > 0) {
      throw new Error(`目标目录非空，已拒绝覆盖：${targetDir}`)
    }
  }

  const folderName = basename(targetDir)
  const vars = {
    appName: toPackageName(options.name || folderName),
    appTitle: String(options.title || folderName).trim(),
    appDescription: String(options.description || `${folderName} — 基于 mrcap 中台构建的本地优先应用`).trim(),
  }

  const templateDir = join(TEMPLATES_ROOT, template)
  if (!existsSync(templateDir)) {
    throw new Error(`模板目录缺失：${templateDir}`)
  }

  const writtenFiles = []
  copyTemplateDir(templateDir, targetDir, vars, writtenFiles)

  if (options.vault) {
    writeVaultScaffold(targetDir, vars, template, writtenFiles)
  }

  return {
    targetDir,
    template,
    vars,
    fileCount: writtenFiles.length,
    files: writtenFiles,
  }
}
