#!/usr/bin/env node
// Runs inside Claude Code and Codex. Silent whenever the reels server is down.
import http from 'node:http'
import { readFileSync } from 'node:fs'

const agent = process.argv[2], port = process.env.AGENT_REELS_PORT ?? 4747
const quiet = () => process.exit(0)
if (process.env.AGENT_REELS) quiet()

const input = JSON.parse(readFileSync(0, 'utf8'))
// Headless runs have nobody to answer a finished turn.
if (input.hook_event_name === 'Stop' && /^sdk/.test(process.env.CLAUDE_CODE_ENTRYPOINT ?? '')) quiet()

let prompt = ''
try {
  const last = readFileSync(input.transcript_path, 'utf8').split('\n').findLast(l => l.includes('"type":"last-prompt"'))
  prompt = JSON.parse(last).lastPrompt
} catch {}

const body = JSON.stringify({ agent, input, prompt })
const req = http.request({
  host: '127.0.0.1', port, path: '/api/hook', method: 'POST',
  headers: { host: `localhost:${port}`, origin: `http://localhost:${port}`, 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) }
}, res => {
  let s = ''
  res.on('data', d => (s += d)).on('error', quiet).on('end', () => {
    if (res.statusCode !== 200) quiet()
    const { out } = JSON.parse(s)
    if (out) process.stdout.write(JSON.stringify(out))
  })
})
req.on('error', quiet)
req.end(body)
