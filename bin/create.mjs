#!/usr/bin/env node
import { AVAILABLE_TEMPLATES, scaffoldProject } from '../src/scaffold.mjs'

function printHelp() {
  console.log(`mrcap-kit — 瓶盖先生个人 App 工厂脚手架

用法:
  node bin/create.mjs <目标目录> [选项]

选项:
  -t, --template <name>   模板类型（默认 web-fullstack），可选: ${AVAILABLE_TEMPLATES.join(' | ')}
  --name <pkg-name>       package.json 名称（默认由目录名生成）
  --title <title>         应用中文/展示标题
  --desc <description>    应用一句话描述
  --vault                 附带精简 Vault 协作骨架（AGENTS.md / CLAUDE.md / docs/progress.md）
  --force                 允许写入非空目录
  -h, --help              查看帮助
`)
}

function parseArgs(argv) {
  const opts = { template: 'web-fullstack', vault: false, force: false }
  const positional = []

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') {
      opts.help = true
    } else if (arg === '-t' || arg === '--template') {
      opts.template = argv[++i]
    } else if (arg === '--name') {
      opts.name = argv[++i]
    } else if (arg === '--title') {
      opts.title = argv[++i]
    } else if (arg === '--desc' || arg === '--description') {
      opts.description = argv[++i]
    } else if (arg === '--vault') {
      opts.vault = true
    } else if (arg === '--force') {
      opts.force = true
    } else if (arg.startsWith('-')) {
      throw new Error(`未知参数：${arg}`)
    } else {
      positional.push(arg)
    }
  }

  opts.targetDir = positional[0]
  return opts
}

try {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help || !opts.targetDir) {
    printHelp()
    process.exit(opts.help ? 0 : 1)
  }
  const result = scaffoldProject(opts)
  console.log(`✅ 已生成 ${result.template} 项目（共 ${result.fileCount} 个文件）：${result.targetDir}`)
  console.log('')
  console.log('下一步：')
  console.log(`  cd "${result.targetDir}"`)
  console.log('  npm install')
  console.log('  npm run test')
  console.log('  npm run dev')
} catch (err) {
  console.error(`❌ ${err instanceof Error ? err.message : String(err)}`)
  process.exit(1)
}
