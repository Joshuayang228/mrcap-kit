import { useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { Send, Settings } from 'lucide-react'
import {
  ActionButton,
  IconButton,
  InlineNotice,
  PageHeader,
  SurfaceCard,
  TextField,
  useToast,
} from 'mrcap-ui'
import { SettingsModal } from './components/SettingsModal'

export function App() {
  const { toast } = useToast()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [reply, setReply] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleAsk() {
    const trimmed = prompt.trim()
    if (!trimmed) return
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
          title="{{APP_TITLE}}"
          subtitle="{{APP_DESCRIPTION}}"
          actions={
            <IconButton label="打开应用设置" title="设置" onClick={() => setSettingsOpen(true)}>
              <Settings size={17} />
            </IconButton>
          }
        />

        <SurfaceCard className="space-y-3 p-4">
          <TextField
            multiline
            rows={3}
            value={prompt}
            onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setPrompt(e.target.value)}
            onKeyDown={(e: KeyboardEvent<HTMLTextAreaElement>) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                void handleAsk()
              }
            }}
            placeholder="输入任意问题（Ctrl / ⌘ + Enter 发送）…"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[length:var(--type-caption)]" style={{ color: 'var(--text-muted)' }}>
              已接入 mrcap-ui 与 mrcap-llm
            </span>
            <ActionButton
              variant="solid"
              tone="accent"
              busy={loading}
              busyLabel="生成中…"
              disabled={!prompt.trim()}
              onClick={handleAsk}
            >
              <Send size={14} />
              <span>发送</span>
            </ActionButton>
          </div>
          {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}
          {reply ? (
            <div
              className="whitespace-pre-wrap rounded-[var(--radius-md)] border p-3.5 text-[length:var(--type-body)] leading-relaxed"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-primary)' }}
            >
              {reply}
            </div>
          ) : null}
        </SurfaceCard>
      </div>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  )
}
