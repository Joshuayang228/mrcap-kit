import { randomUUID } from 'node:crypto'
import type { Express } from 'express'
import { z } from 'zod'
import { readAppData, writeAppData } from './json-store.js'

export function registerNotes(app: Express, dataDir: string) {
  // 并发标签页仅追加当前笔记，避免客户端的旧列表覆盖其他笔记。
  let pending = Promise.resolve()
  app.post('/api/notes', async (req, res) => {
    const input = z.object({ text: z.string().trim().min(1).max(4000), summary: z.string().trim() }).safeParse(req.body)
    if (!input.success) {
      res.sendStatus(400)
      return
    }
    pending = pending.then(async () => {
      const data = await readAppData(dataDir)
      data.notes.unshift({
        id: randomUUID(), title: input.data.summary || input.data.text,
        content: input.data.text, createdAt: new Date().toISOString(),
      })
      res.json(await writeAppData(data, dataDir))
    }).catch(() => { res.sendStatus(500) })
    await pending
  })
}
