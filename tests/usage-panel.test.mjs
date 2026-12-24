// @vitest-environment jsdom
import { fireEvent, waitFor, within } from '@testing-library/dom'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { estimate, UsagePanel } from '../templates/web-fullstack/src/components/UsagePanel.tsx'

function makeRecord(overrides = {}) {
  return {
    timestamp: new Date().toISOString(),
    provider: 'openai',
    vendor: 'OpenAI',
    model: 'gpt-4o-mini',
    caller: 'chat',
    durationMs: 120,
    ok: true,
    failoverUsed: false,
    usage: {
      promptTokens: 32,
      completionTokens: 8,
      cacheReadTokens: 0,
      cacheCreationTokens: 0,
    },
    ...overrides,
  }
}

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const flush = () => new Promise(resolve => setTimeout(resolve, 20))

describe('UsagePanel 多端用量读取与默认 Web 兼容', () => {
  let container
  let root
  let originalFetch

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    localStorage.clear()
    originalFetch = globalThis.fetch
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
    globalThis.fetch = originalFetch
    localStorage.clear()
    vi.restoreAllMocks()
  })

  function renderPanel(props) {
    return act(async () => {
      root.render(createElement(UsagePanel, props))
    })
  }

  it('未传 loadRecords 时保持默认请求 /api/usage/records、费用估算与刷新旧行为', async () => {
    const first = makeRecord({ caller: 'web-init' })
    const second = makeRecord({ caller: 'web-refreshed', usage: { promptTokens: 64, completionTokens: 16 } })
    let calls = 0
    const signals = []
    const fetchMock = vi.fn(async (url, init) => {
      expect(url).toBe('/api/usage/records')
      expect(init?.signal).toBeInstanceOf(AbortSignal)
      signals.push(init.signal)
      calls += 1
      if (calls === 3) return new Response('gateway error', { status: 502 })
      return Response.json(calls === 1 ? [first] : [first, second])
    })
    globalThis.fetch = fetchMock

    localStorage.setItem('usage-rates-v1:OpenAI / gpt-4o-mini · openai 协议', JSON.stringify(['1', '2', '', '']))
    expect(estimate(first, ['1', '2', '', ''])).toBeCloseTo(0.000048, 9)

    await renderPanel()
    const view = within(container)

    await waitFor(() => {
      expect(view.getByText(/输入 32（含缓存 0） · 输出 8/)).toBeTruthy()
    })
    expect(view.getByText(/文本预估 ¥0\.000048 · 覆盖 1\/1 次/)).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await act(async () => {
      fireEvent.click(view.getByRole('button', { name: '刷新' }))
    })
    await waitFor(() => {
      expect(view.getByText(/输入 96（含缓存 0） · 输出 24/)).toBeTruthy()
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(signals[0].aborted).toBe(true)
    expect(signals[1].aborted).toBe(false)

    await act(async () => {
      fireEvent.click(view.getByRole('button', { name: '刷新' }))
    })
    await waitFor(() => {
      expect(view.getByText('读取失败，请检查本地服务及账本文件。')).toBeTruthy()
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(signals[1].aborted).toBe(true)
  })

  it('注入本地 loadRecords 后完全离线读取、不发网且支持保存单价与刷新', async () => {
    const fetchMock = vi.fn(() => {
      throw new Error('should not call fetch when loadRecords is provided')
    })
    globalThis.fetch = fetchMock

    const rec = makeRecord({ caller: 'desktop-ipc', model: 'deepseek-chat', vendor: 'DeepSeek', provider: 'deepseek' })
    const loadRecords = vi.fn(async (signal) => {
      expect(signal).toBeInstanceOf(AbortSignal)
      expect(signal.aborted).toBe(false)
      return [rec]
    })

    await renderPanel({ loadRecords })
    const view = within(container)

    await waitFor(() => {
      expect(view.getByText(/输入 32（含缓存 0） · 输出 8/)).toBeTruthy()
    })
    expect(loadRecords).toHaveBeenCalledTimes(1)
    expect(fetchMock).not.toHaveBeenCalled()

    // 筛选状态变更不会重复触发稳定 loadRecords
    await act(async () => {
      fireEvent.change(view.getByLabelText('调用来源', { selector: 'select' }), { target: { value: 'desktop-ipc' } })
      fireEvent.change(view.getByLabelText('统计模型', { selector: 'select' }), { target: { value: 'DeepSeek / deepseek-chat · deepseek 协议' } })
    })
    expect(loadRecords).toHaveBeenCalledTimes(1)

    // 保存单价会触发刷新，但依然走 loadRecords 而非 fetch
    const inputs = container.querySelectorAll('input[type="number"]')
    await act(async () => {
      fireEvent.change(inputs[0], { target: { value: '1' } })
      fireEvent.change(inputs[1], { target: { value: '2' } })
    })
    await act(async () => {
      fireEvent.click(view.getByRole('button', { name: '单独保存单价' }))
    })
    await waitFor(() => {
      expect(view.getByText(/文本预估 ¥0\.000048 · 覆盖 1\/1 次/)).toBeTruthy()
    })
    expect(loadRecords).toHaveBeenCalledTimes(2)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('loadRecords 异步拒绝、同步抛错或返回非数组时展示失败提示，严禁回退发网，且刷新可恢复', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    let attempt = 0
    const loadRecords = vi.fn((signal) => {
      expect(signal).toBeInstanceOf(AbortSignal)
      attempt += 1
      if (attempt === 1) return Promise.reject(new Error('local db locked'))
      if (attempt === 2) throw new Error('sync bridge error')
      if (attempt === 3) return Promise.resolve(null)
      return Promise.resolve([makeRecord({ caller: 'recovered' })])
    })

    await renderPanel({ loadRecords })
    const view = within(container)

    await waitFor(() => {
      expect(view.getByText('读取失败，请检查本地服务及账本文件。')).toBeTruthy()
    })
    expect(fetchMock).not.toHaveBeenCalled()

    await act(async () => {
      fireEvent.click(view.getByRole('button', { name: '刷新' }))
    })
    await waitFor(() => {
      expect(view.getByText('读取失败，请检查本地服务及账本文件。')).toBeTruthy()
    })
    expect(loadRecords).toHaveBeenCalledTimes(2)
    expect(fetchMock).not.toHaveBeenCalled()

    await act(async () => {
      fireEvent.click(view.getByRole('button', { name: '刷新' }))
    })
    await waitFor(() => {
      expect(view.getByText('读取失败，请检查本地服务及账本文件。')).toBeTruthy()
    })
    expect(loadRecords).toHaveBeenCalledTimes(3)
    expect(fetchMock).not.toHaveBeenCalled()

    await act(async () => {
      fireEvent.click(view.getByRole('button', { name: '刷新' }))
    })
    await waitFor(() => {
      expect(view.getByText(/输入 32（含缓存 0） · 输出 8/)).toBeTruthy()
    })
    expect(loadRecords).toHaveBeenCalledTimes(4)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('刷新与切换 loadRecords 时中止旧请求并丢弃过期成功/失败响应', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const d1 = deferred()
    const d2 = deferred()
    const d3 = deferred()
    const signals = []
    let abortedEvents = 0

    const loaderA = vi.fn((signal) => {
      signals.push(signal)
      signal.addEventListener('abort', () => { abortedEvents += 1 })
      return signals.length === 1 ? d1.promise : d2.promise
    })
    const loaderB = vi.fn((signal) => {
      signals.push(signal)
      return d3.promise
    })

    await renderPanel({ loadRecords: loaderA })
    const view = within(container)
    expect(view.getByText('读取中…')).toBeTruthy()

    // 第一次仍在 pending 时点击刷新：旧 signal 被中止，发起第二次请求
    await act(async () => {
      fireEvent.click(view.getByRole('button', { name: '刷新' }))
    })
    expect(signals[0].aborted).toBe(true)
    expect(abortedEvents).toBe(1)
    expect(signals[1].aborted).toBe(false)

    // 第二次请求先返回新数据
    await act(async () => {
      d2.resolve([makeRecord({ caller: 'fresh-caller', usage: { promptTokens: 200, completionTokens: 50 } })])
      await flush()
    })
    await waitFor(() => {
      expect(view.getByText(/输入 200（含缓存 0） · 输出 50/)).toBeTruthy()
    })

    // 第一次过期响应滞后返回（忽略了 abort signal），不得覆盖新结果
    await act(async () => {
      d1.resolve([makeRecord({ caller: 'stale-caller', usage: { promptTokens: 1, completionTokens: 1 } })])
      await flush()
    })
    expect(view.getByText(/输入 200（含缓存 0） · 输出 50/)).toBeTruthy()
    expect(container.textContent).not.toContain('stale-caller')

    // 切换 loadRecords 引用：中止 loaderA 并切到 loaderB
    await renderPanel({ loadRecords: loaderB })
    expect(signals[1].aborted).toBe(true)
    expect(view.getByText('读取中…')).toBeTruthy()

    await act(async () => {
      d3.resolve([makeRecord({ caller: 'switched-loader', usage: { promptTokens: 500, completionTokens: 100 } })])
      await flush()
    })
    await waitFor(() => {
      expect(view.getByText(/输入 500（含缓存 0） · 输出 100/)).toBeTruthy()
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('旧请求在刷新后滞后失败不会把最新成功结果覆盖为错误态', async () => {
    const d1 = deferred()
    const d2 = deferred()
    let n = 0
    const loadRecords = vi.fn(() => {
      n += 1
      return n === 1 ? d1.promise : d2.promise
    })

    await renderPanel({ loadRecords })
    const view = within(container)

    await act(async () => {
      fireEvent.click(view.getByRole('button', { name: '刷新' }))
    })
    await act(async () => {
      d2.resolve([makeRecord({ caller: 'latest-ok', usage: { promptTokens: 88, completionTokens: 12 } })])
      await flush()
    })
    await waitFor(() => {
      expect(view.getByText(/输入 88（含缓存 0） · 输出 12/)).toBeTruthy()
    })

    await act(async () => {
      d1.reject(new Error('late stale failure'))
      await flush()
    })
    expect(view.queryByText('读取失败，请检查本地服务及账本文件。')).toBeNull()
    expect(view.getByText(/输入 88（含缓存 0） · 输出 12/)).toBeTruthy()
  })

  it('卸载时中止在途请求并安全忽略后续成功与失败回调', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

    const d1 = deferred()
    let signal1
    let abortFired = 0
    const loadRecords = vi.fn((signal) => {
      signal1 = signal
      signal.addEventListener('abort', () => { abortFired += 1 })
      return d1.promise
    })

    await renderPanel({ loadRecords })
    expect(signal1.aborted).toBe(false)

    await act(async () => {
      root.unmount()
    })
    expect(signal1.aborted).toBe(true)
    expect(abortFired).toBe(1)

    await act(async () => {
      d1.resolve([makeRecord()])
      await flush()
    })

    // 再测卸载后 reject 的场景
    root = createRoot(container)
    const d2 = deferred()
    let signal2
    await renderPanel({
      loadRecords: (signal) => {
        signal2 = signal
        return d2.promise
      },
    })
    await act(async () => {
      root.unmount()
    })
    expect(signal2.aborted).toBe(true)
    await act(async () => {
      d2.reject(new Error('rejected after unmount'))
      await flush()
    })

    expect(consoleError).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
