import { createServer } from 'node:http'
import { once } from 'node:events'
import assert from 'node:assert/strict'

// 本机 SSE 服务走真实 SDK 协议和应用路由，不读取开发者的模型配置。
export async function verifyUsage(url) {
  let fail = false
  const server = createServer((_req, res) => {
    if (fail) {
      res.writeHead(401).end('fixture error')
      return
    }
    const frame = { choices: [{ delta: { content: 'fixture reply' } }], usage: { prompt_tokens: 32, completion_tokens: 8 } }
    res.end('data: ' + JSON.stringify(frame) + '\n\ndata: [DONE]\n\n')
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const send = (path, method, body) => fetch(url + '/api/' + path, {
      method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    const baseUrl = 'http://127.0.0.1:' + server.address().port + '/v1'
    assert.ok((await send('settings', 'PUT', { llm: { provider: 'openai', baseUrl, model: 'fixture', apiKey: 'fixture-only' } })).ok)
    const ask = () => send('demo/ask', 'POST', { prompt: 'private input' })
    assert.equal((await (await ask()).json()).reply, 'fixture reply')
    fail = true
    assert.equal((await ask()).ok, false)
    const records = await (await fetch(url + '/api/usage/records')).json()
    assert.equal(records.length, 2)
    assert.equal(records[0].usage.promptTokens, 32)
    assert.equal(records[0].vendor, '自定义服务')
    assert.equal(records[0].usage.completionTokens, 8)
    assert.equal(records[1].ok, false)
    assert.equal(records[1].usage, null)
    assert.doesNotMatch(JSON.stringify(records), /fixture-only|private input|fixture reply/)
    console.log('模型成功、鉴权失败和用量核对通过')
  } finally {
    server.close()
  }
}
