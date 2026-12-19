import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { AVAILABLE_TEMPLATES, scaffoldProject } from '../src/scaffold.mjs'

const repoRoot = resolve(import.meta.dirname, '..')
const tempRoot = mkdtempSync(join(tmpdir(), 'mrcap-kit-e2e-'))
const tscBin = join(repoRoot, 'node_modules', 'typescript', 'bin', 'tsc')
const vitestBin = join(repoRoot, 'node_modules', 'vitest', 'vitest.mjs')
const viteBin = join(repoRoot, 'node_modules', 'vite', 'bin', 'vite.js')

try {
  for (const template of AVAILABLE_TEMPLATES) {
    const projectDir = join(tempRoot, `smoke-${template}`)
    scaffoldProject({
      targetDir: projectDir,
      template,
      name: `smoke-${template}`,
      title: `Smoke ${template}`,
      description: `Automated verification for ${template}`,
      vault: true,
    })

    // 复用本仓已安装的真实依赖（含 mrcap-ui#v0.6.1 与 mrcap-llm#v0.1.0）
    symlinkSync(join(repoRoot, 'node_modules'), join(projectDir, 'node_modules'), 'junction')

    console.log(`\n▶ 校验模板：${template}`)
    execFileSync(process.execPath, [tscBin, '--noEmit'], { cwd: projectDir, stdio: 'inherit' })
    execFileSync(process.execPath, [vitestBin, 'run'], { cwd: projectDir, stdio: 'inherit' })
    execFileSync(process.execPath, [viteBin, 'build'], { cwd: projectDir, stdio: 'inherit' })
    console.log(`✅ 模板通过：${template}（tsc + 双/UI AST 门禁 + vite build）`)
  }
} finally {
  rmSync(tempRoot, { recursive: true, force: true })
}
