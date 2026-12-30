import { spawnSync } from 'node:child_process'
import { createHash, createPrivateKey, randomBytes, sign } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import http2 from 'node:http2'
import { homedir } from 'node:os'
import { join } from 'node:path'

const HOME = process.env.AGENT_REELS_HOME ?? join(homedir(), '.agent-reels')
const FILE = join(HOME, 'phone.json')
const hash = s => createHash('sha256').update(String(s)).digest('hex')
const load = () => { try { return { devices: [], ...JSON.parse(readFileSync(FILE, 'utf8')) } } catch { return { devices: [] } } }
const save = c => { mkdirSync(HOME, { recursive: true }); writeFileSync(FILE, JSON.stringify(c, null, 2), { mode: 0o600 }) }

export const host = () => load().host
export function invite(host) {
  const code = randomBytes(16).toString('base64url')
  save({ ...load(), host, code: hash(code), until: Date.now() + 10 * 60_000 })
  return `https://${host}/?pair=${code}`
}
// A code works once, for ten minutes. Only hashes are stored.
export function pair(code) {
  const c = load()
  if (!c.code || Date.now() > c.until || hash(code) !== c.code) throw new Error('This link expired. Run: agent-reels phone')
  const token = randomBytes(32).toString('base64url')
  save({ ...c, code: undefined, until: undefined, devices: [...c.devices, { token: hash(token) }] })
  return token
}
export const known = token => !!token && load().devices.some(d => d.token === hash(token))
export function setPush(token, push) {
  const c = load()
  for (const d of c.devices) if (d.token === hash(token)) d.push = push
  save(c)
}

export function phone(port) {
  const ts = (...a) => spawnSync('tailscale', a, { encoding: 'utf8' })
  const name = (() => { try { return JSON.parse(ts('status', '--json').stdout).Self.DNSName.replace(/\.$/, '') } catch {} })()
  if (!name) { console.error('Tailscale is not running here'); process.exit(1) }
  const r = ts('serve', '--bg', `--https=${port}`, `http://127.0.0.1:${port}`)
  if (r.status) { console.error(r.stderr || r.stdout); process.exit(1) }
  const url = invite(`${name}:${port}`)
  spawnSync('npx', ['--yes', 'qrcode-terminal@0.12.0', url], { stdio: 'inherit' })
  console.log(url)
}
export function unpair() {
  const { host } = load()
  if (host) spawnSync('tailscale', ['serve', `--https=${host.split(':')[1]}`, 'off'])
  save({ devices: [] })
  console.log('All phones unpaired')
}

// Push through Apple. apns.json: { "key": "/path/AuthKey_X.p8", "keyId", "teamId", "topic", "sandbox" }
let jwt, made = 0
function bearer(a) {
  if (Date.now() - made < 45 * 60_000) return jwt
  const part = o => Buffer.from(JSON.stringify(o)).toString('base64url')
  const head = `${part({ alg: 'ES256', kid: a.keyId })}.${part({ iss: a.teamId, iat: Math.floor(Date.now() / 1000) })}`
  made = Date.now()
  return (jwt = `${head}.${sign('sha256', Buffer.from(head), { key: createPrivateKey(readFileSync(a.key)), dsaEncoding: 'ieee-p1363' }).toString('base64url')}`)
}
export function push(reel) {
  let a
  try { a = JSON.parse(readFileSync(join(HOME, 'apns.json'), 'utf8')) } catch { return }
  const to = load().devices.map(d => d.push).filter(Boolean)
  if (!to.length) return
  const name = reel.agent[0].toUpperCase() + reel.agent.slice(1)
  const body = [reel.text, reel.detail].filter(Boolean).join('\n')
  // Buttons only when the whole request fits, so nothing hidden gets approved.
  const category = reel.kind === 'permission' && body.length <= 220 ? 'PERMISSION' : 'OPEN'
  const payload = JSON.stringify({
    aps: { alert: { title: reel.kind === 'done' ? `${name} is done` : `${name} needs you`, body: body.length > 220 ? body.slice(0, 220) + '…' : body }, sound: 'default', category },
    id: reel.id
  })
  try {
    const session = http2.connect(`https://api.${a.sandbox ? 'sandbox.' : ''}push.apple.com`)
    session.on('error', e => console.error('push:', e.message))
    let left = to.length
    for (const token of to) {
      const r = session.request({ ':method': 'POST', ':path': `/3/device/${token}`, authorization: `bearer ${bearer(a)}`, 'apns-topic': a.topic, 'apns-push-type': 'alert' })
      let out = ''
      r.on('data', d => (out += d)).on('error', () => {}).on('close', () => { if (out) console.error('push:', out); if (!--left) session.close() })
      r.end(payload)
    }
  } catch (e) { console.error('push:', e.message) }
}
