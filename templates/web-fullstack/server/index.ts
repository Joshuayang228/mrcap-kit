import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import express, { type Request, type Response } from 'express'
import { chatComplete, classifyLLMError, listModels, maskSecret, testConnection } from 'mrcap-llm'
import { z } from 'zod'
import { AppDataSchema, AppSettingsSchema } from '../shared/types.js'
import {
  DEFAULT_DATA_DIR,
  readAppData,
  readRawSettings,
  writeAppData,
  writeRawSettings,
} from './json-store.js'
import { observeUsage, readUsage, summarizeUsage } from './usage-ledger.js'
import { loadLLMConfig, resolveLLMConfig } from './llm-config.js'

export function createApp(dataDir = DEFAULT_DATA_DIR) {
  const app = express()
  // 工作台与 API 同源。开发代理需保留 Host，拒绝其他网页发起的本地请求。
  app.use((req, res, next) => {
    const origin = req.get('origin')
    if (origin && origin !== req.protocol + '://' + req.get('host')) {
      res.sendStatus(403)
      return
    }
    next()
  })
  app.use(express.json({ limit: '4mb' }))

  app.get('/api/usage/records', async (_req: Request, res: Response) => {
    try {
      res.set('Cache-Control', 'no-store').json(await readUsage(dataDir))
    } catch {
      res.status(500).json({ error: '用量读取失败，请检查本地账本' })
    }
  })

  app.get('/api/usage/summary', async (_req: Request, res: Response) => {
    try { res.json(await summarizeUsage(dataDir)) } catch { res.status(500).json({ error: '读取用量失败' }) }
  })

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true })
  })

  // 设置读写（密钥脱敏回传，未改动掩码时保留本地已存密钥）
  app.get('/api/settings', async (_req: Request, res: Response) => {
    try {
      const raw = await readRawSettings(dataDir)
      res.json({
        settings: {
          ...raw,
          llm: { ...raw.llm, apiKey: maskSecret(raw.llm.apiKey) },
        },
        hasApiKey: Boolean(resolveLLMConfig(raw).apiKey),
      })
    } catch {
      res.status(500).json({ error: '读取配置失败' })
    }
  })

  app.put('/api/settings', async (req: Request, res: Response) => {
    try {
      const incoming = AppSettingsSchema.parse(req.body)
      const current = await readRawSettings(dataDir)
      const apiKey = incoming.llm.apiKey.includes('••••')
        ? (resolveLLMConfig(current).baseUrl === resolveLLMConfig(incoming).baseUrl ? current.llm.apiKey : '')
        : incoming.llm.apiKey.trim()
      await writeRawSettings({ llm: { ...incoming.llm, apiKey } }, dataDir)
      res.json({ ok: true })
    } catch {
      res.status(400).json({ error: '配置格式无效，请检查后重试' })
    }
  })

  app.post('/api/settings/test-llm', async (req: Request, res: Response) => {
    try {
      const incoming = AppSettingsSchema.parse(req.body)
      const current = await readRawSettings(dataDir)
      const apiKey = incoming.llm.apiKey.includes('••••')
        ? (resolveLLMConfig(current).baseUrl === resolveLLMConfig(incoming).baseUrl ? current.llm.apiKey : '')
        : incoming.llm.apiKey.trim()
      const config = resolveLLMConfig({ llm: { ...incoming.llm, apiKey } })
      const result = await testConnection(config)
      res.status(result.ok ? 200 : 400).json(result)
    } catch {
      res.status(400).json({ ok: false, error: '测试参数无效' })
    }
  })

  app.post('/api/settings/models', async (req: Request, res: Response) => {
    try {
      const incoming = AppSettingsSchema.parse(req.body)
      const current = await readRawSettings(dataDir)
      const apiKey = incoming.llm.apiKey.includes('••••')
        ? (resolveLLMConfig(current).baseUrl === resolveLLMConfig(incoming).baseUrl ? current.llm.apiKey : '')
        : incoming.llm.apiKey.trim()
      const config = resolveLLMConfig({ llm: { ...incoming.llm, apiKey } })
      const result = await listModels(config)
      res.status(result.ok ? 200 : 400).json(result)
    } catch {
      res.status(400).json({ ok: false, error: '拉取模型参数无效' })
    }
  })

  // 业务数据与一键备份导出/导入
  app.get('/api/data', async (_req: Request, res: Response) => {
    try {
      res.json(await readAppData(dataDir))
    } catch {
      res.status(500).json({ error: '读取本地数据失败，请检查文件' })
    }
  })

  app.put('/api/data', async (req: Request, res: Response) => {
    const parsed = AppDataSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({ error: '备份格式或版本无效' })
      return
    }
    try {
      res.json(await writeAppData(parsed.data, dataDir))
    } catch {
      res.status(500).json({ error: '写入本地数据失败' })
    }
  })

  // 演示 AI 调用入口（统一经 loadLLMConfig + mrcap-llm）
  app.post('/api/demo/ask', async (req: Request, res: Response) => {
    try {
      const { prompt } = z.object({ prompt: z.string().min(1).max(4000) }).parse(req.body)
      const config = await loadLLMConfig(dataDir)
      const reply = await chatComplete({
        config,
        messages: [
          { role: 'system', content: '你是简洁务实的 AI 助手，请直接给出清晰回答。' },
          { role: 'user', content: prompt },
        ],
        caller: 'demo-ask',
        onUsage: observeUsage(dataDir),
      })
      res.json({ reply })
    } catch (err) {
      const classified = classifyLLMError(err)
      res.status(classified.status ?? 400).json({ error: classified.message })
    }
  })

  app.use(express.static(resolve('dist')))
  return app
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const port = Number(process.env.PORT ?? 3080)
  const server = createApp().listen(port, '127.0.0.1', () => {
    const address = server.address()
    if (!address || typeof address === 'string') return
    console.log(`[{{APP_NAME}}] server listening on http://127.0.0.1:${address.port}`)
  })
}
