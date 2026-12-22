import { verifyUsage } from './model-contract.mjs'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { execFileSync, spawn } from 'node:child_process'
import { readdirSync, writeFileSync, readFileSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { AVAILABLE_TEMPLATES, scaffoldProject } from '../src/scaffold.mjs'

const repoRoot = resolve(import.meta.dirname, '..')
const tempRoot = mkdtempSync(join(tmpdir(), 'mrcap-kit-e2e-'))
async function verifyService(cwd) {
  const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, PORT: '0', LLM_MODEL: 'test-model', LLM_BASE_URL: 'http://localhost:8080' },
  })
  const closed = once(child, 'close')
  let timer
  try {
    const url = await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('服务启动超时')), 15000)
      child.once('exit', code => reject(new Error('服务提前退出 ' + code)))
      let log = ''
      child.stdout.on('data', chunk => {
        log += chunk
        const match = log.match(/http:\/\/127\.0\.0\.1:\d+\s/)
        if (match) resolve(match[0].trim())
      })
    })
    assert.match(await (await fetch(url)).text(), /<div id="root"/)
    assert.deepEqual(await (await fetch(url + '/api/health')).json(), { ok: true })
    assert.equal((await fetch(url + '/api/settings', { headers: { Origin: 'https://other.invalid' } })).status, 403)
    const settings = async () => (await (await fetch(url + '/api/settings')).json()).settings.llm
    assert.equal((await settings()).model, 'test-model')
    assert.equal((await settings()).baseUrl, 'http://localhost:8080')
    const put = (path, data) => fetch(url + '/api/' + path, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    })
    assert.equal((await put('settings', { llm: { model: 'saved', baseUrl: 'http://localhost:8888' } })).status, 200)
    assert.equal((await settings()).model, 'saved')
    assert.equal((await settings()).baseUrl, 'http://localhost:8888')
    await verifyUsage(url)
    const notes = [{ id: '1', title: '保留', content: 'abc', createdAt: new Date().toISOString() }]
    assert.equal((await put('data', { version: 1, notes })).status, 200)
    const file = join(cwd, 'data/app-data.json')
    const saved = readFileSync(file, 'utf8')
    for (const bad of [{}, { llm: {} }, { version: 1 }, { version: 2, notes }, { version: 1, notes: [{}] }]) {
      assert.equal((await put('data', bad)).status, 400)
      assert.equal(readFileSync(file, 'utf8'), saved)
    }
    assert.equal((await put('data', { version: 1, notes: [] })).status, 200)
    assert.equal((await put('data', JSON.parse(saved))).status, 200)
    assert.deepEqual((await (await fetch(url + '/api/data')).json()).notes, notes)
    writeFileSync(file, '{broken')
    assert.equal((await fetch(url + '/api/data')).status, 500)
    assert.equal(readFileSync(file, 'utf8'), '{broken')
    console.log('服务进程、首页、配置优先级、备份与损坏数据检查通过')
  } finally {
    clearTimeout(timer)
    child.kill()
    await closed
  }
}

try {
  for (const template of AVAILABLE_TEMPLATES) {
    const projectDir = join(tempRoot, `smoke-${template}`)
    scaffoldProject({
      targetDir: projectDir,
      template,
      name: `smoke-${template}`,
      title: `测试 "A" & <B> ${template}`,
      description: `中文 "A" \\ $& {{APP_NAME}}\nverification for ${template}`,
      vault: true,
    })

    const modules = join(projectDir, 'node_modules')
    if (process.env.KIT_CLEAN_INSTALL === '1') {
      execFileSync(process.execPath, [process.env.npm_execpath, 'install', '--no-audit', '--no-fund', '--prefer-offline'], {
        cwd: projectDir, stdio: 'inherit',
      })
    } else {
      symlinkSync(join(repoRoot, 'node_modules'), modules, 'junction')
    }
    const pkg = JSON.parse(readFileSync(join(projectDir, 'package.json'), 'utf8'))
    if (template === 'web-fullstack') assert.ok(pkg.dependencies['mrcap-data'])
    else assert.equal(pkg.dependencies['mrcap-data'], undefined)
    for (const name of ['mrcap-ui', 'mrcap-llm', 'mrcap-data']) {
      if (!pkg.dependencies[name]) continue
      const installed = JSON.parse(readFileSync(join(modules, name, 'package.json'), 'utf8'))
      assert.ok(pkg.dependencies[name].endsWith('#v' + installed.version))
    }
    const tscBin = join(modules, 'typescript/bin/tsc')
    const vitestBin = join(modules, 'vitest/vitest.mjs')
    const viteBin = join(modules, 'vite/bin/vite.js')

    console.log(`\n▶ 校验模板：${template}`)
    execFileSync(process.execPath, [tscBin, '--noEmit'], { cwd: projectDir, stdio: 'inherit' })
    execFileSync(process.execPath, [vitestBin, 'run'], { cwd: projectDir, stdio: 'inherit' })
    execFileSync(process.execPath, [viteBin, 'build'], { cwd: projectDir, stdio: 'inherit' })
    const assets = join(projectDir, 'dist/assets')
    const entry = join(assets, readdirSync(assets).find(name => /^index-.*[.]js$/.test(name)))
    for (const mode of template === 'web-static' ? ['broken', 'quota'] : ['settings']) {
      execFileSync(process.execPath, [join(repoRoot, 'tests/interactions.mjs'), entry, mode, pkg.name], {
        cwd: projectDir, stdio: 'inherit',
      })
    }
    if (template === 'web-fullstack') await verifyService(projectDir)
    console.log(`✅ 模板通过：${template}（tsc + 双/UI AST 门禁 + vite build）`)
  }
} finally {
  rmSync(tempRoot, { recursive: true, force: true })
}
