import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { scaffoldProject } from '../src/scaffold.mjs'
import {
  assertValidAppName,
  checkSettingsSource,
  renderSettingsSource,
  SETTINGS_SOURCE_FILES,
  SETTINGS_SOURCE_TEMPLATE,
} from '../src/settings-source.mjs'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pkgVersion = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')).version

function withTempDir(prefix, fn) {
  const root = mkdtempSync(join(tmpdir(), prefix))
  try {
    return fn(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

function runNpmPack(destDir) {
  const args = ['pack', '--pack-destination', destDir, '--silent']
  const npmCli =
    process.env.npm_execpath ||
    join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')
  if (existsSync(npmCli)) {
    return execFileSync(process.execPath, [npmCli, ...args], {
      cwd: repoRoot,
      encoding: 'utf8',
    }).trim()
  }
  return execFileSync('npm', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  }).trim()
}

describe('mrcap-kit/settings-source 唯一维护源接口', () => {
  it('暴露冻结的固定允许列表并忽略任意额外路径参数', () => {
    expect(SETTINGS_SOURCE_TEMPLATE).toBe('web-fullstack')
    expect(Object.isFrozen(SETTINGS_SOURCE_FILES)).toBe(true)
    expect(SETTINGS_SOURCE_FILES).toEqual([
      'src/components/SettingsModal.tsx',
      'src/components/UsagePanel.tsx',
      'server/usage-ledger.ts',
    ])

    const rendered = renderSettingsSource({
      appName: 'demo-app',
      // 试图传入未授权路径时必须被完全忽略，始终只返回固定 3 份受管文件。
      files: ['package.json', '../README.md'],
      paths: ['server/index.ts'],
    })
    expect(rendered.files.map((f) => f.path)).toEqual([...SETTINGS_SOURCE_FILES])
    expect(rendered.kitVersion).toBe(pkgVersion)
    expect(rendered.template).toBe('web-fullstack')
  })

  it('与真实 scaffoldProject 生成的 web-fullstack 三文件字节级一致', () => {
    withTempDir('mrcap-kit-source-match-', (root) => {
      const targetDir = join(root, 'ops-demo')
      scaffoldProject({
        targetDir,
        template: 'web-fullstack',
        name: 'ops-demo',
        title: '演示工作台',
        description: '一致性校验',
      })

      const rendered = renderSettingsSource({ appName: 'ops-demo' })
      expect(rendered.files).toHaveLength(3)

      for (const file of rendered.files) {
        const diskContent = readFileSync(join(targetDir, ...file.path.split('/')), 'utf8')
        expect(file.content).toBe(diskContent)
        expect(file.sha256).toMatch(/^[a-f0-9]{64}$/)
      }

      const modal = rendered.files.find((f) => f.path === 'src/components/SettingsModal.tsx')
      expect(modal?.content).toContain('ops-demo-backup-')
      expect(modal?.content).not.toContain('{{APP_NAME}}')

      const report = checkSettingsSource({ targetDir, appName: 'ops-demo' })
      expect(report).toMatchObject({
        ok: true,
        appName: 'ops-demo',
        template: 'web-fullstack',
        kitVersion: pkgVersion,
        summary: { total: 3, ok: 3, missing: 0, modified: 0 },
      })
      for (const entry of report.files) {
        expect(entry.status).toBe('ok')
        expect(entry.actualSha256).toBe(entry.expectedSha256)
      }
    })
  })

  it('兼容 CRLF 与 LF 换行差异，但拒绝孤立 CR 或真实内容修改', () => {
    withTempDir('mrcap-kit-source-eol-', (root) => {
      const targetDir = join(root, 'eol-app')
      scaffoldProject({ targetDir, template: 'web-fullstack', name: 'eol-app' })

      // 全部转为 LF
      for (const relPath of SETTINGS_SOURCE_FILES) {
        const p = join(targetDir, ...relPath.split('/'))
        const lf = readFileSync(p, 'utf8').replace(/\r\n/g, '\n')
        writeFileSync(p, lf, 'utf8')
      }
      expect(checkSettingsSource({ targetDir, appName: 'eol-app' }).ok).toBe(true)

      // 全部转为 CRLF
      for (const relPath of SETTINGS_SOURCE_FILES) {
        const p = join(targetDir, ...relPath.split('/'))
        const crlf = readFileSync(p, 'utf8').replace(/\r\n/g, '\n').replace(/\n/g, '\r\n')
        writeFileSync(p, crlf, 'utf8')
      }
      expect(checkSettingsSource({ targetDir, appName: 'eol-app' }).ok).toBe(true)

      // 注入孤立 \r 属于篡改，必须发现
      const ledgerPath = join(targetDir, 'server', 'usage-ledger.ts')
      const original = readFileSync(ledgerPath, 'utf8')
      writeFileSync(ledgerPath, original + '\r', 'utf8')
      const crReport = checkSettingsSource({ targetDir, appName: 'eol-app' })
      expect(crReport.ok).toBe(false)
      expect(crReport.files.find((f) => f.path === 'server/usage-ledger.ts')).toMatchObject({
        status: 'modified',
        reason: 'content-mismatch',
      })
    })
  })

  it('发现缺失、内容篡改、名称不匹配与非正则文件，且只读不输出文件内容', () => {
    withTempDir('mrcap-kit-source-drift-', (root) => {
      const targetDir = join(root, 'drift-app')
      scaffoldProject({ targetDir, template: 'web-fullstack', name: 'drift-app' })

      // 1. 名称不匹配时，含 {{APP_NAME}} 的 SettingsModal 被识别为 modified
      const wrongAppReport = checkSettingsSource({ targetDir, appName: 'other-app' })
      expect(wrongAppReport.ok).toBe(false)
      expect(wrongAppReport.summary).toEqual({ total: 3, ok: 2, missing: 0, modified: 1 })
      expect(wrongAppReport.files.find((f) => f.path === 'src/components/SettingsModal.tsx')).toMatchObject({
        status: 'modified',
        reason: 'content-mismatch',
      })

      // 2. 删除 usage-ledger.ts，篡改 UsagePanel.tsx（带敏感测试标记），保留 SettingsModal.tsx
      const ledgerPath = join(targetDir, 'server', 'usage-ledger.ts')
      const usagePath = join(targetDir, 'src', 'components', 'UsagePanel.tsx')
      unlinkSync(ledgerPath)
      const secretMarker = 'SECRET_TOKEN_MUST_NOT_APPEAR_IN_REPORT_9911'
      const tamperedContent = readFileSync(usagePath, 'utf8') + `\n// ${secretMarker}\n`
      writeFileSync(usagePath, tamperedContent, 'utf8')

      const report = checkSettingsSource({ targetDir, appName: 'drift-app' })
      expect(report.ok).toBe(false)
      expect(report.summary).toEqual({ total: 3, ok: 1, missing: 1, modified: 1 })
      expect(report.files.find((f) => f.path === 'src/components/SettingsModal.tsx')?.status).toBe('ok')
      expect(report.files.find((f) => f.path === 'src/components/UsagePanel.tsx')).toMatchObject({
        status: 'modified',
        reason: 'content-mismatch',
      })
      expect(report.files.find((f) => f.path === 'server/usage-ledger.ts')).toMatchObject({
        status: 'missing',
        reason: 'missing',
        actualSha256: null,
      })

      // 严禁输出任何源码片段、敏感内容或目标绝对路径
      const serialized = JSON.stringify(report)
      expect(serialized).not.toContain(secretMarker)
      expect(serialized).not.toContain('handleExportBackup')
      expect(serialized).not.toContain('createJsonLog')
      expect(serialized).not.toContain(targetDir)

      // 严格只读：不得恢复缺失文件或覆写篡改文件
      expect(existsSync(ledgerPath)).toBe(false)
      expect(readFileSync(usagePath, 'utf8')).toBe(tamperedContent)

      // 3. 非法二进制/非 UTF-8 字节篡改可被发现
      writeFileSync(ledgerPath, Buffer.from([0xff, 0xfe, 0x00, 0x01]))
      const binReport = checkSettingsSource({ targetDir, appName: 'drift-app' })
      expect(binReport.files.find((f) => f.path === 'server/usage-ledger.ts')).toMatchObject({
        status: 'modified',
        reason: 'content-mismatch',
      })

      // 4. 目录顶替文件 -> not-a-regular-file
      unlinkSync(ledgerPath)
      mkdirSync(ledgerPath)
      const dirReport = checkSettingsSource({ targetDir, appName: 'drift-app' })
      expect(dirReport.files.find((f) => f.path === 'server/usage-ledger.ts')).toMatchObject({
        status: 'modified',
        reason: 'not-a-regular-file',
        actualSha256: null,
      })

      // 5. 软链/目录联接逃逸 -> symlink-not-allowed（且不读取链接目标内容）
      const outsideDir = join(root, 'outside')
      mkdirSync(outsideDir, { recursive: true })
      writeFileSync(join(outsideDir, 'usage-ledger.ts'), 'OUTSIDE_SECRET_CONTENT', 'utf8')
      rmSync(join(targetDir, 'server'), { recursive: true, force: true })
      symlinkSync(outsideDir, join(targetDir, 'server'), 'junction')
      const linkReport = checkSettingsSource({ targetDir, appName: 'drift-app' })
      expect(linkReport.files.find((f) => f.path === 'server/usage-ledger.ts')).toMatchObject({
        status: 'modified',
        reason: 'symlink-not-allowed',
        actualSha256: null,
      })
      expect(JSON.stringify(linkReport)).not.toContain('OUTSIDE_SECRET_CONTENT')

      // 6. 空目录 -> 全部 missing
      const emptyDir = join(root, 'empty')
      mkdirSync(emptyDir)
      const emptyReport = checkSettingsSource({ targetDir: emptyDir, appName: 'drift-app' })
      expect(emptyReport.ok).toBe(false)
      expect(emptyReport.summary).toEqual({ total: 3, ok: 0, missing: 3, modified: 0 })
    })
  })

  it('严格拦截无效 appName 与无效 targetDir', () => {
    const validNames = ['a', 'a1', 'mrcap-ops', 'my.app_2', 'mrcap-app-0123456789abcdef']
    for (const name of validNames) {
      expect(assertValidAppName(name)).toBe(name)
    }

    const invalidNames = [
      '',
      '   ',
      null,
      undefined,
      123,
      'MyApp',
      '../evil',
      'a/b',
      'a\\b',
      'a..b',
      '.hidden',
      '-flag',
      'app.',
      'app-',
      'app`+alert(1)+`',
      'app${process.env}',
      'app"quote',
      "app'quote",
      'app\nline',
      '中文应用',
      'a'.repeat(101),
    ]
    for (const bad of invalidNames) {
      expect(() => assertValidAppName(bad)).toThrow(/无效的 appName/)
      expect(() => renderSettingsSource({ appName: bad })).toThrow(/无效的 appName/)
    }

    expect(() => renderSettingsSource(null)).toThrow()
    expect(() => checkSettingsSource(null)).toThrow()

    withTempDir('mrcap-kit-source-invalid-dir-', (root) => {
      const missingDir = join(root, 'does-not-exist')
      const aFile = join(root, 'plain.txt')
      writeFileSync(aFile, 'x', 'utf8')

      expect(() => checkSettingsSource({ targetDir: '', appName: 'demo' })).toThrow()
      expect(() => checkSettingsSource({ targetDir: missingDir, appName: 'demo' })).toThrow(/目标目录不存在/)
      expect(() => checkSettingsSource({ targetDir: aFile, appName: 'demo' })).toThrow(/不是目录/)
      expect(() => checkSettingsSource({ targetDir: root, appName: '../evil' })).toThrow(/无效的 appName/)
    })
  })

  it('npm pack 离线解包后可通过公开 ESM 子路径独立消费且通过 TS 类型解析', () => {
    withTempDir('mrcap-kit-pack-consumer-', (root) => {
      const packOut = runNpmPack(root)
      const tarball = join(root, packOut.split(/\r?\n/).at(-1).trim())

      const consumerDir = join(root, 'consumer')
      const pkgDest = join(consumerDir, 'node_modules', 'mrcap-kit')
      mkdirSync(pkgDest, { recursive: true })
      execFileSync('tar', ['-xzf', tarball, '-C', pkgDest, '--strip-components=1'], { stdio: 'pipe' })

      writeFileSync(
        join(consumerDir, 'package.json'),
        JSON.stringify({ name: 'offline-consumer', private: true, type: 'module' }, null, 2),
        'utf8',
      )

      // 1. 纯 Node 零依赖消费（node_modules 仅含解包后的 mrcap-kit）
      writeFileSync(
        join(consumerDir, 'run.mjs'),
        `import assert from 'node:assert/strict'
import { mkdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  SETTINGS_SOURCE_FILES,
  renderSettingsSource,
  checkSettingsSource,
} from 'mrcap-kit/settings-source'

assert.equal(SETTINGS_SOURCE_FILES.length, 3)
const rendered = renderSettingsSource({ appName: 'packed-ops' })
assert.equal(rendered.files.length, 3)

const projectDir = join(process.cwd(), 'app')
for (const file of rendered.files) {
  const out = join(projectDir, ...file.path.split('/'))
  mkdirSync(dirname(out), { recursive: true })
  // 混写 CRLF/LF 验证兼容性
  const text = file.path.endsWith('.tsx')
    ? file.content.replace(/\\r\\n/g, '\\n').replace(/\\n/g, '\\r\\n')
    : file.content.replace(/\\r\\n/g, '\\n')
  writeFileSync(out, text, 'utf8')
}

const okReport = checkSettingsSource({ targetDir: projectDir, appName: 'packed-ops' })
assert.equal(okReport.ok, true)
assert.deepEqual(okReport.summary, { total: 3, ok: 3, missing: 0, modified: 0 })

unlinkSync(join(projectDir, 'server', 'usage-ledger.ts'))
writeFileSync(join(projectDir, 'src', 'components', 'UsagePanel.tsx'), '// edited', 'utf8')
const driftReport = checkSettingsSource({ targetDir: projectDir, appName: 'packed-ops' })
assert.equal(driftReport.ok, false)
assert.deepEqual(driftReport.summary, { total: 3, ok: 1, missing: 1, modified: 1 })
assert.equal(JSON.stringify(driftReport).includes('// edited'), false)
`,
        'utf8',
      )
      execFileSync(process.execPath, [join(consumerDir, 'run.mjs')], { cwd: consumerDir, stdio: 'inherit' })

      // 2. 验证公开子路径 .d.ts 类型声明解析（覆盖 NodeNext 与 Bundler 两种模式，复用本仓 typescript，无网络无安装）
      writeFileSync(
        join(consumerDir, 'typecheck.ts'),
        `import {
  SETTINGS_SOURCE_FILES,
  renderSettingsSource,
  checkSettingsSource,
  type CheckSettingsSourceResult,
  type RenderSettingsSourceResult,
} from 'mrcap-kit/settings-source'

const rendered: RenderSettingsSourceResult = renderSettingsSource({ appName: 'typed-app' })
const checked: CheckSettingsSourceResult = checkSettingsSource({ targetDir: '.', appName: 'typed-app' })
const count: number = SETTINGS_SOURCE_FILES.length + rendered.files.length + checked.summary.total
void count
`,
        'utf8',
      )
      const tscBin = join(repoRoot, 'node_modules', 'typescript', 'bin', 'tsc')
      for (const [name, module, moduleResolution] of [
        ['tsconfig.nodenext.json', 'NodeNext', 'NodeNext'],
        ['tsconfig.bundler.json', 'ESNext', 'Bundler'],
      ]) {
        const cfgPath = join(consumerDir, name)
        writeFileSync(
          cfgPath,
          JSON.stringify(
            {
              compilerOptions: {
                target: 'ES2022',
                module,
                moduleResolution,
                strict: true,
                noEmit: true,
                skipLibCheck: true,
              },
              include: ['typecheck.ts'],
            },
            null,
            2,
          ),
          'utf8',
        )
        execFileSync(process.execPath, [tscBin, '-p', cfgPath], {
          cwd: consumerDir,
          stdio: 'inherit',
        })
      }
    })
  })
})
