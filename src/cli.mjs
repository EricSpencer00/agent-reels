import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'

// API keys never reach the CLIs, so they fall back to the subscription login.
const DROP = /^(ANTHROPIC_|OPENAI_|CODEX_API|CODEX_ACCESS|CLAUDE_CODE_USE_|CLAUDECODE$|CLAUDE_CODE_ENTRYPOINT$|CLAUDE_CODE_SESSION|CLAUDE_CODE_CHILD)/
// AGENT_REELS tells the hooks to stay quiet in sessions the server already drives.
export const env = () => ({ ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !DROP.test(k))), AGENT_REELS: '1' })

export const start = (cmd, args, cwd) =>
  spawn(cmd, args, { cwd, env: env(), shell: process.platform === 'win32' })

export function lines(stream, onLine) {
  let buf = ''
  stream.setEncoding('utf8')
  stream.on('data', d => {
    buf += d
    const parts = buf.split('\n')
    buf = parts.pop()
    for (const p of parts) {
      let msg
      try { msg = JSON.parse(p) } catch { continue }
      onLine(msg)
    }
  })
}

function run(cmd, args, input = '', timeout = 120_000) {
  return new Promise((resolve, reject) => {
    const p = start(cmd, args, tmpdir())
    let out = '', err = ''
    const timer = setTimeout(() => p.kill(), timeout)
    p.stdout.on('data', d => (out += d))
    p.stderr.on('data', d => (err += d))
    p.on('error', e => { clearTimeout(timer); reject(e.code === 'ENOENT' ? new Error(`${cmd} is not installed`) : e) })
    p.on('close', code => { clearTimeout(timer); resolve({ code, out: out.trim(), err: err.trim() }) })
    p.stdin.on('error', () => {})
    p.stdin.end(input)
  })
}

export async function requireSubscription(agent) {
  if (agent === 'claude') {
    const { out } = await run('claude', ['auth', 'status'], '', 20_000)
    let s = {}
    try { s = JSON.parse(out) } catch {}
    if (!s.loggedIn) throw new Error('Claude Code is logged out. Run: claude auth login')
    if (!['claude.ai', 'oauth_token'].includes(s.authMethod)) throw new Error('Claude Code is on an API key. Run: claude auth login')
  } else {
    const { out, err } = await run('codex', ['login', 'status'], '', 20_000)
    if (!/ChatGPT/i.test(out + err)) throw new Error('Codex has no ChatGPT login. Run: codex login')
  }
}

// One tool-less turn from the other agent, used when a reel is sent to it.
export async function opinion(agent, prompt) {
  await requireSubscription(agent)
  const r = agent === 'claude'
    ? await run('claude', ['-p', '--tools', '', '--strict-mcp-config', '--no-session-persistence'], prompt)
    : await run('codex', ['exec', '--skip-git-repo-check', '--ephemeral', '--sandbox', 'read-only', '-'], prompt)
  if (r.code !== 0 || !r.out) throw new Error(r.err.split('\n').pop() || `${agent} left you on read`)
  return r.out
}
