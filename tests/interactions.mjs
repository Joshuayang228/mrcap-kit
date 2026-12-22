import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { JSDOM } from 'jsdom'

// 在独立进程挂载生成项目的生产包，避免测试共享存储和网络状态。
const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true })
const { window } = dom
globalThis.window = window
for (const key of ['document', 'Node', 'Element', 'HTMLElement', 'HTMLSelectElement', 'Event',
  'MouseEvent', 'KeyboardEvent', 'localStorage', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
  globalThis[key] = window[key]
}
const { screen, fireEvent } = await import('@testing-library/dom')
const [, , entry, mode, appName] = process.argv
const key = appName + ':items'
let complete
let writes = 0
globalThis.fetch = async (url, options) => {
  if (url === '/api/usage/records') return Response.json([])
  if (url === '/api/settings/models') return new Promise(resolve => { complete = resolve })
  if (url === '/api/settings') return Response.json({ settings: { llm: {} } })
  if (url === '/api/data' && options?.method === 'PUT') writes++
  return Response.json({})
}
const tick = () => new Promise(resolve => setTimeout(resolve, 40))
try {
  if (mode === 'broken') localStorage.setItem(key, '{bad')
  await import(pathToFileURL(entry).href)
  if (mode === 'broken') {
    await screen.findByRole('alert')
    assert.equal(localStorage.getItem(key), '{bad')
  } else if (mode === 'quota') {
    const input = await screen.findByPlaceholderText(/输入内容/)
    window.Storage.prototype.setItem = () => { throw new Error('quota') }
    fireEvent.input(input, { target: { value: '草稿' } })
    fireEvent.click(screen.getByText('添加'))
    await screen.findByText(/本地保存失败/)
    assert.equal(input.value, '草稿')
    assert.equal(localStorage.getItem(key), null)
  } else {
    fireEvent.click(await screen.findByLabelText('打开应用设置'))
    const dark = await screen.findByRole('button', { name: /曜石/ })
    fireEvent.click(dark)
    await screen.findByRole('button', { name: /曜石/, pressed: true })
    assert.equal(document.documentElement.dataset.theme, 'yao-stone')
    fireEvent.click(screen.getByRole('button', { name: /瓷青/ }))
    await screen.findByRole('button', { name: /瓷青/, pressed: true })
    assert.equal(document.documentElement.dataset.theme, 'porcelain-blue')
    const model = await screen.findByPlaceholderText('deepseek-chat')
    fireEvent.click(screen.getByText('拉取模型'))
    fireEvent.input(model, { target: { value: 'new-model' } })
    complete(Response.json({ ok: true, models: ['old-model'] }))
    await tick()
    assert.equal(screen.getByPlaceholderText('deepseek-chat').value, 'new-model')
    assert.equal(screen.queryByText('old-model'), null)
    const input = document.querySelector('input[type=file]')
    const load = () => fireEvent.change(input, { target: { files: [{ text: async () => '{"version":1,"notes":[]}' }] } })
    load()
    fireEvent.click(await screen.findByText('取消导入'))
    assert.equal(writes, 0)
    load()
    fireEvent.click(await screen.findByText('确认替换'))
    assert.equal(writes, 1)
  }
  console.log('生产包交互通过', mode)
} finally {
  window.close()
}
