import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { scaffoldProject, toPackageName } from '../src/scaffold.mjs'

describe('mrcap-kit 脚手架生成器', () => {
  it('toPackageName 规范化中英文项目名为合法包名', () => {
    expect(toPackageName('My Cool App')).toBe('my-cool-app')
    expect(toPackageName('中文.工具')).toMatch(/^[a-z0-9]/)
    expect(toPackageName('记账2')).not.toBe(toPackageName('英语2'))
    expect(toPackageName(' 记账2 ')).toBe(toPackageName('记账2'))
    expect(toPackageName('极简记账')).not.toBe(toPackageName('英语学习'))
    expect(toPackageName('极简记账')).toMatch(/^mrcap-app-[a-f0-9]{16}$/)
  })

  it('生成 web-fullstack 项目并替换占位符、还原 .gitignore 且支持 --vault', () => {
    const root = mkdtempSync(join(tmpdir(), 'mrcap-kit-unit-'))
    const target = join(root, 'demo-ai-app')
    try {
      const res = scaffoldProject({
        targetDir: target,
        template: 'web-fullstack',
        title: '演示助手',
        description: '测试 "引号" $& {{APP_NAME}} \\ \n换行',
        vault: true,
      })
      expect(res.fileCount).toBeGreaterThanOrEqual(15)
      expect(existsSync(join(target, '.gitignore'))).toBe(true)
      expect(existsSync(join(target, 'AGENTS.md'))).toBe(true)
      expect(existsSync(join(target, 'docs', 'progress.md'))).toBe(true)

      const pkg = JSON.parse(readFileSync(join(target, 'package.json'), 'utf8'))
      expect(pkg.name).toBe('demo-ai-app')
      expect(pkg.description).toBe('测试 "引号" $& {{APP_NAME}} \\ \n换行')
      expect(readFileSync(join(target, 'src/App.tsx'), 'utf8')).toContain('subtitle={' + JSON.stringify(pkg.description) + '}')
      expect(pkg.dependencies['mrcap-ui']).toContain('Joshuayang228/mrcap-ui')
      expect(pkg.dependencies['mrcap-llm']).toContain('Joshuayang228/mrcap-llm')

      const html = readFileSync(join(target, 'index.html'), 'utf8')
      expect(html).toContain('<title>演示助手</title>')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('拒绝覆盖非空目录且拒绝未知模板', () => {
    const root = mkdtempSync(join(tmpdir(), 'mrcap-kit-guard-'))
    try {
      writeFileSync(join(root, 'keep.txt'), 'hi', 'utf8')
      expect(() => scaffoldProject({ targetDir: root, template: 'web-fullstack' })).toThrow('非空')
      expect(() => scaffoldProject({ targetDir: join(root, 'new'), template: 'unknown' })).toThrow('未知模板')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
