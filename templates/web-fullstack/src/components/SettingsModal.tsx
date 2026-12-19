import { useEffect, useState, type ChangeEvent } from 'react'
import { Download, RefreshCw, Sparkles, Upload, X } from 'lucide-react'
import {
  detectPresetIdFromBaseUrl,
  PROVIDER_PRESET_GROUPS,
  PROVIDER_PRESETS,
} from 'mrcap-llm'
import {
  ActionButton,
  applyMrcapFontScale,
  applyMrcapTheme,
  DESIGN_THEME_ASSETS,
  FormField,
  IconButton,
  InlineNotice,
  ModalShell,
  normalizeThemeId,
  SegmentedControl,
  SelectField,
  TextField,
  useToast,
  type FontScaleId,
  type ThemeId,
} from 'mrcap-ui'
import type { AppSettings } from '../../shared/types'

export interface SettingsModalProps {
  open: boolean
  onClose: () => void
  onBackupImported?: () => void
}

/**
 * 开箱即用的「外观 + 模型 + 备份」设置弹窗（由 mrcap-ui 与 mrcap-llm 联合驱动）。
 */
export function SettingsModal({ open, onClose, onBackupImported }: SettingsModalProps) {
  const { toast } = useToast()
  const [theme, setTheme] = useState<ThemeId>(() =>
    normalizeThemeId(typeof document !== 'undefined' ? document.documentElement.dataset.theme : undefined),
  )
  const [fontScale, setFontScale] = useState<FontScaleId>(() => {
    const saved = typeof document !== 'undefined' ? document.documentElement.dataset.fontScale : undefined
    return saved === 'sm' || saved === 'lg' ? saved : 'md'
  })
  const [form, setForm] = useState<AppSettings | null>(null)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [fetchingModels, setFetchingModels] = useState(false)
  const [fetchedModels, setFetchedModels] = useState<string[]>([])
  const [notice, setNotice] = useState<{ tone: 'info' | 'danger'; text: string } | null>(null)

  useEffect(() => {
    if (!open) return
    setNotice(null)
    fetch('/api/settings')
      .then((res) => res.json())
      .then((data: { settings: AppSettings }) => setForm(data.settings))
      .catch(() => setNotice({ tone: 'danger', text: '读取本地设置失败' }))
  }, [open])

  if (!open) return null

  const currentPresetId = form ? detectPresetIdFromBaseUrl(form.llm.baseUrl) : 'custom'

  function handleThemeChange(next: ThemeId) {
    setTheme(next)
    applyMrcapTheme(next)
  }

  function handleFontScaleChange(next: FontScaleId) {
    setFontScale(next)
    applyMrcapFontScale(next)
  }

  function handlePresetChange(presetId: string) {
    if (!form) return
    const preset = PROVIDER_PRESETS.find((p) => p.id === presetId)
    if (!preset) return
    setNotice(null)
    setFetchedModels([])
    setForm({
      ...form,
      llm: {
        ...form.llm,
        provider: preset.provider,
        baseUrl: preset.baseUrl,
        model: preset.suggestedModel || form.llm.model,
      },
    })
  }

  async function handleFetchModels() {
    if (!form) return
    setFetchingModels(true)
    setNotice(null)
    try {
      const res = await fetch('/api/settings/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = (await res.json()) as { ok: boolean; models?: string[]; error?: string }
      if (!data.ok) {
        setNotice({ tone: 'danger', text: data.error || '获取模型列表失败' })
        return
      }
      const list = data.models ?? []
      setFetchedModels(list)
      if (list.length === 0) {
        setNotice({ tone: 'info', text: '该接口未返回模型列表，请手动填写模型名' })
      } else {
        if (!form.llm.model || !list.includes(form.llm.model)) {
          setForm({ ...form, llm: { ...form.llm, model: list[0] } })
        }
        setNotice({ tone: 'info', text: `已获取 ${list.length} 个可用模型` })
      }
    } catch {
      setNotice({ tone: 'danger', text: '拉取模型列表失败，请检查网络或服务状态' })
    } finally {
      setFetchingModels(false)
    }
  }

  async function handleTestConnection() {
    if (!form) return
    setTesting(true)
    setNotice(null)
    try {
      const res = await fetch('/api/settings/test-llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = (await res.json()) as { ok: boolean; latencyMs?: number; error?: string }
      if (data.ok) {
        setNotice({ tone: 'info', text: `连接成功（耗时 ${data.latencyMs ?? 0}ms）` })
      } else {
        setNotice({ tone: 'danger', text: data.error || '连接失败' })
      }
    } catch {
      setNotice({ tone: 'danger', text: '无法连接到本地服务端' })
    } finally {
      setTesting(false)
    }
  }

  async function handleSave() {
    if (!form) return
    setSaving(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (!res.ok) throw new Error('保存失败')
      toast('设置已保存', 'success')
      onClose()
    } catch {
      setNotice({ tone: 'danger', text: '保存设置失败，请重试' })
    } finally {
      setSaving(false)
    }
  }

  async function handleExportBackup() {
    const res = await fetch('/api/data')
    const data = await res.json()
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `{{APP_NAME}}-backup-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
    toast('已导出本地备份', 'success')
  }

  async function handleImportBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text())
      const res = await fetch('/api/data', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      })
      if (!res.ok) throw new Error('格式无效')
      toast('已导入备份数据', 'success')
      onBackupImported?.()
    } catch {
      setNotice({ tone: 'danger', text: '备份文件格式无效，导入失败' })
    }
  }

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      ariaLabel="应用设置"
      panelClassName="max-w-lg max-h-[86dvh] flex flex-col overflow-hidden"
    >
      <div
        className="flex items-center justify-between border-b px-5 py-4"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <h2 className="text-[length:var(--type-title)] font-semibold" style={{ color: 'var(--text-primary)' }}>
          应用设置
        </h2>
        <IconButton label="关闭设置" title="关闭" onClick={onClose}>
          <X size={16} />
        </IconButton>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 scrollbar-hover">
        <section className="space-y-3">
          <div className="text-[length:var(--type-caption)] font-medium" style={{ color: 'var(--text-muted)' }}>
            外观
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DESIGN_THEME_ASSETS.map((item) => {
              const active = item.id === theme
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleThemeChange(item.id)}
                  className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-md)] border px-3 py-2 text-left transition"
                  style={{
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    background: active ? 'var(--accent-subtle)' : 'var(--bg-primary)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full"
                    style={{ background: item.representativeColor }}
                    aria-hidden="true"
                  />
                  <span className="truncate text-[length:var(--type-control)] font-medium">{item.labelZh}</span>
                </button>
              )
            })}
          </div>
          <SegmentedControl
            ariaLabel="字号大小"
            value={fontScale}
            onChange={(val) => handleFontScaleChange(val as FontScaleId)}
            items={[
              { id: 'sm', label: '偏小' },
              { id: 'md', label: '标准' },
              { id: 'lg', label: '偏大' },
            ]}
          />
        </section>

        {form ? (
          <section className="space-y-3">
            <div className="text-[length:var(--type-caption)] font-medium" style={{ color: 'var(--text-muted)' }}>
              大模型连接
            </div>

            <FormField label="服务商预设">
              <SelectField
                aria-label="服务商预设"
                value={currentPresetId}
                onChange={(e) => handlePresetChange(e.target.value)}
              >
                {PROVIDER_PRESET_GROUPS.map((group) => (
                  <optgroup key={group.group} label={group.group}>
                    {group.items.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
                <option value="custom">自定义端点</option>
              </SelectField>
            </FormField>

            <FormField label="Base URL">
              <TextField
                value={form.llm.baseUrl}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, llm: { ...form.llm, baseUrl: e.target.value } })}
                placeholder="https://api.deepseek.com"
              />
            </FormField>

            <FormField label="API Key" hint="仅保存在本机 data/settings.json，不上传第三方。">
              <TextField
                type="password"
                value={form.llm.apiKey}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, llm: { ...form.llm, apiKey: e.target.value } })}
                placeholder="输入 API Key（本机 Ollama 可留空）"
              />
            </FormField>

            <FormField label="模型名称">
              <div className="flex items-center gap-2">
                {fetchedModels.length > 0 ? (
                  <SelectField
                    aria-label="选择已拉取模型"
                    value={form.llm.model}
                    onChange={(e) => setForm({ ...form, llm: { ...form.llm, model: e.target.value } })}
                  >
                    {fetchedModels.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </SelectField>
                ) : (
                  <TextField
                    value={form.llm.model}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, llm: { ...form.llm, model: e.target.value } })}
                    placeholder="deepseek-chat"
                  />
                )}
                <ActionButton busy={fetchingModels} busyLabel="拉取中" onClick={handleFetchModels}>
                  <RefreshCw size={14} />
                  <span>拉取模型</span>
                </ActionButton>
              </div>
            </FormField>

            <div className="flex items-center gap-2">
              <ActionButton busy={testing} busyLabel="测试中" onClick={handleTestConnection}>
                <Sparkles size={14} />
                <span>测试连接</span>
              </ActionButton>
            </div>
          </section>
        ) : null}

        <section className="space-y-2.5">
          <div className="text-[length:var(--type-caption)] font-medium" style={{ color: 'var(--text-muted)' }}>
            本地备份
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ActionButton onClick={handleExportBackup}>
              <Download size={14} />
              <span>导出 JSON</span>
            </ActionButton>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border px-3.5 min-h-8 text-[length:var(--type-control)] font-medium transition hover:bg-[var(--hover-overlay)]"
              style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
            >
              <Upload size={14} />
              <span>导入 JSON</span>
              <input type="file" accept="application/json" className="hidden" onChange={handleImportBackup} />
            </label>
          </div>
        </section>

        {notice ? <InlineNotice tone={notice.tone}>{notice.text}</InlineNotice> : null}
      </div>

      <div
        className="flex items-center justify-end gap-2 border-t px-5 py-3.5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <ActionButton variant="plain" onClick={onClose}>取消</ActionButton>
        <ActionButton variant="solid" tone="accent" busy={saving} busyLabel="保存中" onClick={handleSave}>
          保存设置
        </ActionButton>
      </div>
    </ModalShell>
  )
}
