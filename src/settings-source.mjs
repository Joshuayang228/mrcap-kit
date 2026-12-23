import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderPlaceholders, TEMPLATES_ROOT } from './scaffold.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const KIT_VERSION = JSON.parse(readFileSync(resolve(__dirname, '..', 'package.json'), 'utf8')).version

export const SETTINGS_SOURCE_TEMPLATE = 'web-fullstack'

// 固定允许列表：仅受管这三份全栈设置与用量源文件，不接受任意路径。
export const SETTINGS_SOURCE_FILES = Object.freeze([
  'src/components/SettingsModal.tsx',
  'src/components/UsagePanel.tsx',
  'server/usage-ledger.ts',
])

const APP_NAME_PATTERN = /^[a-z0-9](?:[a-z0-9._-]{0,98}[a-z0-9])?$/

export function assertValidAppName(appName) {
  if (typeof appName !== 'string' || !APP_NAME_PATTERN.test(appName) || appName.includes('..')) {
    throw new Error('无效的 appName：仅允许小写字母、数字、点、下划线或连字符，以字母或数字起止，不含 ".."，长度 1–100')
  }
  return appName
}

function normalizeCrlfBuffer(buf) {
  // UTF-8 多字节序列均 >= 0x80，按字节将 CRLF (0x0d 0x0a) 归为 LF (0x0a) 既兼容换行差异又保留对非 UTF-8 篡改的敏感度。
  const out = Buffer.allocUnsafe(buf.length)
  let w = 0
  for (let i = 0; i < buf.length; i += 1) {
    if (buf[i] === 0x0d && i + 1 < buf.length && buf[i + 1] === 0x0a) continue
    out[w++] = buf[i]
  }
  return out.subarray(0, w)
}

function sha256Normalized(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input, 'utf8')
  return createHash('sha256').update(normalizeCrlfBuffer(buf)).digest('hex')
}

function assertTargetDir(targetDir) {
  if (typeof targetDir !== 'string' || !targetDir.trim()) {
    throw new Error('请提供有效的 targetDir 目录路径')
  }
  const resolved = resolve(targetDir)
  let st
  try {
    st = statSync(resolved)
  } catch {
    throw new Error('目标目录不存在或无法访问')
  }
  if (!st.isDirectory()) {
    throw new Error('目标路径不是目录')
  }
  try {
    return realpathSync(resolved)
  } catch {
    throw new Error('目标目录不存在或无法访问')
  }
}

/**
 * 使用脚手架现有占位符渲染逻辑，返回固定允许列表的 3 份受管源文件。
 * 纯只读：不写入任何文件。
 */
export function renderSettingsSource(options) {
  if (!options || typeof options !== 'object') {
    throw new Error('缺少参数对象，必须提供 { appName }')
  }
  const appName = assertValidAppName(options.appName)
  const templateRoot = join(TEMPLATES_ROOT, SETTINGS_SOURCE_TEMPLATE)
  const vars = { appName, appTitle: appName, appDescription: '' }

  const files = SETTINGS_SOURCE_FILES.map((relPath) => {
    const srcPath = join(templateRoot, ...relPath.split('/'))
    const raw = readFileSync(srcPath, 'utf8')
    const content = renderPlaceholders(raw, vars, basename(relPath))
    return {
      path: relPath,
      content,
      sha256: sha256Normalized(content),
    }
  })

  return {
    appName,
    template: SETTINGS_SOURCE_TEMPLATE,
    kitVersion: KIT_VERSION,
    files,
  }
}

function inspectTargetFile(realTargetRoot, relPath, expectedBuf, expectedSha256) {
  const segments = relPath.split('/')
  let cur = realTargetRoot

  for (let i = 0; i < segments.length; i += 1) {
    cur = join(cur, segments[i])
    let lst
    try {
      lst = lstatSync(cur)
    } catch (err) {
      if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
        return { path: relPath, status: 'missing', reason: 'missing', expectedSha256, actualSha256: null }
      }
      throw new Error(`读取受管文件状态失败：${relPath}`)
    }
    if (lst.isSymbolicLink()) {
      return { path: relPath, status: 'modified', reason: 'symlink-not-allowed', expectedSha256, actualSha256: null }
    }
    const isLast = i === segments.length - 1
    if (isLast) {
      if (!lst.isFile()) {
        return { path: relPath, status: 'modified', reason: 'not-a-regular-file', expectedSha256, actualSha256: null }
      }
    } else if (!lst.isDirectory()) {
      return { path: relPath, status: 'missing', reason: 'missing', expectedSha256, actualSha256: null }
    }
  }

  let realFile
  try {
    realFile = realpathSync(cur)
  } catch (err) {
    if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
      return { path: relPath, status: 'missing', reason: 'missing', expectedSha256, actualSha256: null }
    }
    throw new Error(`读取受管文件状态失败：${relPath}`)
  }
  const rel = relative(realTargetRoot, realFile)
  if (rel.startsWith('..') || isAbsolute(rel)) {
    return { path: relPath, status: 'modified', reason: 'path-escapes-target-dir', expectedSha256, actualSha256: null }
  }

  let actualRaw
  try {
    actualRaw = readFileSync(cur)
  } catch (err) {
    if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
      return { path: relPath, status: 'missing', reason: 'missing', expectedSha256, actualSha256: null }
    }
    throw new Error(`读取受管文件失败：${relPath}`)
  }

  const actualNorm = normalizeCrlfBuffer(actualRaw)
  const actualSha256 = createHash('sha256').update(actualNorm).digest('hex')
  if (actualNorm.equals(expectedBuf)) {
    return { path: relPath, status: 'ok', expectedSha256, actualSha256 }
  }
  return { path: relPath, status: 'modified', reason: 'content-mismatch', expectedSha256, actualSha256 }
}

/**
 * 只读比对目标项目目录中的固定 3 份受管文件与当前 Kit 渲染源是否一致。
 * - 不写入或覆盖目标文件；
 * - CRLF 与 LF 视为等价；
 * - 返回结果仅包含状态、原因与 SHA-256，不输出任何文件内容或本地绝对路径。
 */
export function checkSettingsSource(options) {
  if (!options || typeof options !== 'object') {
    throw new Error('缺少参数对象，必须提供 { targetDir, appName }')
  }
  const realTargetRoot = assertTargetDir(options.targetDir)
  const rendered = renderSettingsSource({ appName: options.appName })

  const files = rendered.files.map((item) => {
    const expectedBuf = normalizeCrlfBuffer(Buffer.from(item.content, 'utf8'))
    return inspectTargetFile(realTargetRoot, item.path, expectedBuf, item.sha256)
  })

  let ok = 0
  let missing = 0
  let modified = 0
  for (const entry of files) {
    if (entry.status === 'ok') ok += 1
    else if (entry.status === 'missing') missing += 1
    else modified += 1
  }

  return {
    ok: missing === 0 && modified === 0,
    appName: rendered.appName,
    template: rendered.template,
    kitVersion: rendered.kitVersion,
    summary: {
      total: files.length,
      ok,
      missing,
      modified,
    },
    files,
  }
}
