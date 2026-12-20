import { useEffect, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { Sparkles, Settings } from 'lucide-react'
import {
  ActionButton,
  IconButton,
  InlineNotice,
  PageHeader,
  SurfaceCard,
  TextField,
  useToast,
} from 'mrcap-ui'
import { AppDataSchema, type AppData } from '../shared/types'
import { SettingsModal } from './components/SettingsModal'

export function App() {
  const { toast } = useToast()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [reply, setReply] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const [data, setData] = useState<AppData | null>(null)
  const [saving, setSaving] = useState(false)
  const [query, setQuery] = useState('')
  const [loadError, setLoadError] = useState(false)

  async function refresh() {
    setData(null)
    setLoadError(false)
    try {
      const res = await fetch('/api/data')
      if (!res.ok) throw new Error()
      setData(AppDataSchema.parse(await res.json()))
    } catch {
      setLoadError(true)
    }
  }
  useEffect(() => { void refresh() }, [])

  async function save() {
    if (!data || !prompt.trim() || saving) return
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: prompt.trim(), summary: reply }),
      })
      if (!res.ok) throw new Error()
      setData(AppDataSchema.parse(await res.json()))
      setQuery('')
      setPrompt('')
      setReply('')
      toast('已保存到本机', 'success')
    } catch {
      setError('未能保存，草稿已保留。请检查本地服务。')
    } finally {
      setSaving(false)
    }
  }

  async function handleAsk() {
    const trimmed = prompt.trim()
    if (!trimmed || loading || saving) return
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/demo/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmed }),
      })
      const data = (await res.json()) as { reply?: string; error?: string }
      if (!res.ok) {
        setError(data.error || '请求失败，请先在右上角设置中配置模型')
        return
      }
      setReply(data.reply ?? '')
      toast('已收到模型回复', 'success')
    } catch {
      setError('无法连接本地服务端，请确认 npm run dev 已启动')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="flex min-h-dvh flex-col"
      style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)' }}
    >
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
        <PageHeader
          title={"拾页"}
          subtitle="随手记下，留在本机"
          actions={
            <IconButton label="打开应用设置" title="设置" onClick={() => setSettingsOpen(true)}>
              <Settings size={17} />
            </IconButton>
          }
        />

        <SurfaceCard className="space-y-3">
          <TextField multiline rows={5} aria-label="笔记正文" maxLength={4000}
            disabled={saving || loading} value={prompt}
            onChange={(e: ChangeEvent<HTMLTextAreaElement>) => {
              setPrompt(e.target.value)
              setReply('')
              setError('')
            }}
            onKeyDown={(e: KeyboardEvent<HTMLTextAreaElement>) => {
              if (!e.nativeEvent.isComposing && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault()
                void save()
              }
            }}
            placeholder="今天有哪些想留下的想法？"
          />
          {reply && <div className="space-y-1 break-words text-[length:var(--type-body)]">
            <strong>AI 摘要</strong><p>{reply}</p>
            <ActionButton variant="plain" onClick={() => setReply('')} disabled={saving || loading}>移除摘要</ActionButton>
          </div>}
          {error && <InlineNotice tone="danger">{error}</InlineNotice>}
          <div className="flex flex-wrap justify-end gap-2">
            <ActionButton busy={loading} busyLabel="整理中" disabled={!prompt.trim() || saving} onClick={handleAsk}>
              <Sparkles size={15} /> AI 整理
            </ActionButton>
            <ActionButton variant="solid" tone="accent" busy={saving} busyLabel="保存中"
              disabled={!prompt.trim() || !data || loading} onClick={save}>保存笔记</ActionButton>
          </div>
          <p className="text-[length:var(--type-caption)]" style={{ color: 'var(--text-muted)' }}>
            仅点击 AI 整理时将正文发给配置的模型。Ctrl / ⌘ + Enter 保存原文和摘要。
          </p>
        </SurfaceCard>
        {loadError && <InlineNotice tone="danger">读取失败，已暂停保存。<ActionButton onClick={refresh}>重试</ActionButton></InlineNotice>}
        {data && <>
          <div className="flex items-center justify-between gap-4">
            <h2 className="shrink-0 font-semibold">笔记 · {data.notes.length}</h2>
            <TextField aria-label="搜索笔记" placeholder="搜索正文或摘要" className="max-w-60"
              value={query} onChange={(e: ChangeEvent<HTMLInputElement>) => setQuery(e.target.value)} />
          </div>
          {data.notes.length === 0 && <p className="text-center text-[length:var(--type-body)]">保存第一条笔记后，会在这里按时间排列。</p>}
          {data.notes.filter(n => (n.title + n.content).toLowerCase().includes(query.trim().toLowerCase())).map(n =>
            <SurfaceCard key={n.id} as="article" className="space-y-2 break-words">
              <time className="text-[length:var(--type-caption)]" style={{ color: 'var(--text-muted)' }}>{new Date(n.createdAt).toLocaleString()}</time>
              {n.title !== n.content && <h3 className="font-semibold">{n.title}</h3>}
              <p className="whitespace-pre-wrap text-[length:var(--type-body)]">{n.content}</p>
            </SurfaceCard>)}
        </>}
      </div>
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} onBackupImported={refresh} />
    </div>
  )
}
