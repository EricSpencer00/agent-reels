import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Stand-in CLIs speaking the real protocols, so tests spend no usage.
const FAKE = {
  claude: `
if (process.env.ANTHROPIC_API_KEY) { console.log('{"loggedIn":true,"authMethod":"api_key"}'); process.exit() }
if (process.argv[2] === 'auth') { console.log('{"loggedIn":true,"authMethod":"claude.ai"}'); process.exit() }
if (process.argv.includes('--tools')) { console.log('NO\\nToo spicy.'); process.exit() }
const out = o => console.log(JSON.stringify(o))
require('readline').createInterface({ input: process.stdin }).on('line', l => {
  const m = JSON.parse(l)
  if (m.type === 'user') out({ type: 'control_request', request_id: 'r1', request: { subtype: 'can_use_tool', tool_name: 'Bash', input: { command: 'ls' } } })
  else out({ type: 'result', result: JSON.stringify(m.response.response) })
})`,
  codex: `
if (process.argv[2] === 'login') { console.log('Logged in using ChatGPT'); process.exit() }
const out = o => console.log(JSON.stringify(o))
require('readline').createInterface({ input: process.stdin }).on('line', l => {
  const m = JSON.parse(l)
  if (m.method === 'initialize') out({ id: m.id, result: {} })
  if (m.method === 'thread/start') out({ id: m.id, result: { thread: { id: 't' } } })
  if (m.method === 'turn/start') { out({ id: m.id, result: {} }); out({ id: 'a1', method: 'item/commandExecution/requestApproval', params: { threadId: 't', command: 'ls' } }) }
  if (m.id === 'a1') { out({ method: 'item/completed', params: { threadId: 't', item: { type: 'agentMessage', text: m.result.decision } } }); out({ method: 'turn/completed', params: { threadId: 't', turn: {} } }) }
})`
}

const PORT = 4799, BASE = `http://localhost:${PORT}`
let server
const post = (path, body, headers = {}) => fetch(BASE + path, {
  method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', ...headers }, body: JSON.stringify(body)
})

async function until(match) {
  const r = await fetch(BASE + '/api/events', { signal: AbortSignal.timeout(8000) })
  let buf = ''
  for await (const c of r.body) {
    buf += Buffer.from(c)
    const parts = buf.split('\n\n')
    buf = parts.pop()
    for (const p of parts) {
      const hit = JSON.parse(p.slice(6)).reels.find(match)
      if (hit) return hit
    }
  }
}

before(async () => {
  const bin = mkdtempSync(join(tmpdir(), 'reels-'))
  for (const [name, code] of Object.entries(FAKE)) {
    writeFileSync(join(bin, name), `#!/usr/bin/env node\n${code}`)
    chmodSync(join(bin, name), 0o755)
  }
  server = spawn(process.execPath, ['src/server.mjs'], { env: { ...process.env, PORT, PATH: `${bin}:${process.env.PATH}`, ANTHROPIC_API_KEY: 'x' } })
  await new Promise(r => server.stdout.once('data', r))
})
after(() => server.kill())

async function decision(agent, action, text) {
  assert.equal((await post('/api/start', { agent, prompt: `${agent} ${action} ${text}` })).status, 200)
  const reel = await until(r => r.agent === agent && r.kind === 'permission' && r.status === 'open')
  assert.equal(reel.detail, 'ls')
  assert.equal((await post('/api/decide', { id: reel.id, action, text })).status, 200)
  const done = await until(r => r.session === reel.session && r.kind === 'done' && r.status === 'open')
  await post('/api/decide', { id: done.id, action: 'like' })
  return done.text
}

test('liking lets Claude run it, without the API key', async () =>
  assert.equal(JSON.parse(await decision('claude', 'like')).behavior, 'allow'))
test('commenting denies with feedback', async () =>
  assert.deepEqual(JSON.parse(await decision('claude', 'comment', 'use pnpm')), { behavior: 'deny', message: 'use pnpm' }))
test('liking accepts for Codex', async () => assert.equal(await decision('codex', 'like'), 'accept'))
test('saving accepts for the session', async () => assert.equal(await decision('codex', 'save'), 'acceptForSession'))
test('sending lets the other agent decide', async () => assert.equal(await decision('codex', 'send'), 'decline'))

test('other origins and hosts are refused', async () => {
  assert.equal((await post('/api/start', {}, { origin: 'https://evil.example' })).status, 403)
  const status = await new Promise(res => http.get({ port: PORT, host: '127.0.0.1', path: '/api/events', headers: { host: 'evil.example' } }, r => { res(r.statusCode); r.destroy() }))
  assert.equal(status, 403)
})
