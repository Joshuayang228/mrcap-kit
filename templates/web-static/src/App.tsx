import { useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import {
  ActionButton,
  applyMrcapFontScale,
  applyMrcapTheme,
  DESIGN_THEME_ASSETS,
  EmptyState,
  IconButton,
  InlineNotice,
  normalizeThemeId,
  PageHeader,
  SegmentedControl,
  SurfaceCard,
  TextField,
  useToast,
  type FontScaleId,
  type ThemeId,
} from 'mrcap-ui'

interface LocalItem {
  id: string
  text: string
  createdAt: string
}

const STORAGE_KEY = '{{APP_NAME}}:items'

function readLocalItems(): LocalItem[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw === null ? [] : JSON.parse(raw)
    return Array.isArray(parsed) && parsed.every(item =>
      item && typeof item.id === 'string' && typeof item.text === 'string' && typeof item.createdAt === 'string'
    ) ? parsed : null
  } catch {
    return null
  }
}

export function App() {
  const { toast } = useToast()
  const [theme, setTheme] = useState<ThemeId>(() =>
    normalizeThemeId(typeof document !== 'undefined' ? document.documentElement.dataset.theme : undefined),
  )
  const [fontScale, setFontScale] = useState<FontScaleId>(() => {
    const saved = typeof document !== 'undefined' ? document.documentElement.dataset.fontScale : undefined
    return saved === 'sm' || saved === 'lg' ? saved : 'md'
  })
  const [items, setItems] = useState(readLocalItems)
  const [draft, setDraft] = useState('')

  // 仅用户操作触发写入。读失败时保留原文，写失败时保留草稿和已显示的列表。
  function persist(next: LocalItem[]) {
    if (!items) return false
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      setItems(next)
      return true
    } catch {
      toast('本地保存失败，请检查存储空间和权限', 'error')
      return false
    }
  }

  function handleAdd() {
    const text = draft.trim()
    if (!text || !items) return
    if (!persist([{ id: crypto.randomUUID(), text, createdAt: new Date().toISOString() }, ...items])) return
    setDraft('')
    toast('已记录到本地', 'success')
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
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5" role="group" aria-label="切换主题">
                {DESIGN_THEME_ASSETS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={item.labelZh}
                    title={item.labelZh}
                    onClick={() => {
                      setTheme(item.id)
                      applyMrcapTheme(item.id)
                    }}
                    className="h-5 w-5 cursor-pointer rounded-full border transition"
                    style={{
                      background: item.representativeColor,
                      borderColor: item.id === theme ? 'var(--text-primary)' : 'transparent',
                    }}
                  />
                ))}
              </div>
              <SegmentedControl
                ariaLabel="字号"
                value={fontScale}
                onChange={(val) => {
                  const next = val as FontScaleId
                  setFontScale(next)
                  applyMrcapFontScale(next)
                }}
                items={[
                  { id: 'sm', label: '小' },
                  { id: 'md', label: '中' },
                  { id: 'lg', label: '大' },
                ]}
              />
            </div>
          }
        />

        <SurfaceCard className="space-y-3 p-4">
          <div className="flex items-center gap-2">
            <TextField
              value={draft}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setDraft(e.target.value)}
              onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                if (e.nativeEvent.isComposing) return
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleAdd()
                }
              }}
              placeholder="输入内容并按回车添加…"
            />
            <ActionButton variant="solid" tone="accent" disabled={!items || !draft.trim()} onClick={handleAdd}>
              <Plus size={15} />
              <span>添加</span>
            </ActionButton>
          </div>
        </SurfaceCard>

        {!items ? (
          <InlineNotice tone="danger">
            本地记录读取失败，已暂停写入。请检查原数据或浏览器权限后刷新。
          </InlineNotice>
        ) : items.length === 0 ? (
          <EmptyState title="还没有记录" description="在上方输入第一条内容即可开始，数据仅保存在本机浏览器。" />
        ) : (
          <SurfaceCard className="divide-y divide-[var(--border-subtle)] overflow-hidden">
            {items.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0 flex-1 text-[length:var(--type-body)]">{item.text}</span>
                <IconButton
                  label={`删除 ${item.text}`}
                  title="删除"
                  onClick={() => persist(items.filter((x) => x.id !== item.id))}
                >
                  <Trash2 size={15} />
                </IconButton>
              </div>
            ))}
          </SurfaceCard>
        )}
      </div>
    </div>
  )
}
