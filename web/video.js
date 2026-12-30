// Turns one reel into a split-screen brainrot video, drawn live on a canvas.
import { beat, duck, hush, sfx } from './sound.js'

const W = 540, H = 960, MID = 520
const MONO = 'ui-monospace, Menlo, monospace', SANS = '-apple-system, system-ui, "Segoe UI", sans-serif'
const COLOR = { claude: '#d97757', codex: '#f4f4f4' }
const cap = s => s[0].toUpperCase() + s.slice(1)
const short = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n).replace(/\s\S*$/, '') + '…' : s }
const speakable = s => short(s.replace(/[`*_#>|{}[\]"\\]/g, ' ').replace(/\/(?:[\w.-]+\/)+/g, ''), 90)
const hash = id => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
const pick = (id, list) => list[hash(id) % list.length]

const OPEN = {
  command: ['Stop scrolling. {a} wants to run this INSANE command.', 'Nobody is talking about what {a} is about to run.', 'POV: {a} found your terminal.'],
  edit: ['{a} just rewrote your ENTIRE file.', 'Senior devs HATE this edit.', 'This ten thousand dollar edit needs you.'],
  question: ['99 percent of devs get this WRONG.', '{a} is frozen until you answer this.', 'Your answer says a lot about you.'],
  plan: ['{a} just dropped the FULL blueprint.', 'This plan replaced my whole team.'],
  tokens: ['You are BURNING tokens right now.'],
  money: ['The LAZIEST way to make money with {a}.'],
  done: ['{a} is DONE. It’s actually over.', 'One prompt. This is the result.'],
  fail: ['{a} just BROKE and I’m shaking.'],
  work: ['{a} is cooking. Wait for it.', 'Watch till the end.'],
  idle: ['Nobody needs you right now.']
}
const FACE = { command: '🤯', edit: '😱', question: '🛑', plan: '🗺️', tokens: '🔥', money: '💰', done: '🚨', fail: '😭', work: '🧑‍🍳', idle: '😴' }

function script(r) {
  const mood = r.id === 'idle' ? 'idle' : r.kind === 'work' ? 'work' : r.failed ? 'fail' : r.tag
  const out = [{ scene: 'face', emoji: FACE[mood], say: pick(r.id, OPEN[mood]).replaceAll('{a}', cap(r.agent)) }]
  if (r.id === 'idle') return [...out, { scene: 'face', emoji: '🌱', say: 'Go outside. Or give an agent a task.' }]
  if (r.prompt) out.push({ scene: 'chat', text: short(r.prompt, 160), say: `You asked for this: ${speakable(short(r.prompt, 60))}` })
  if (r.detail) out.push({ scene: 'term', text: r.detail, say: r.text && r.text !== r.detail ? speakable(r.text) : `It says ${speakable(r.detail)}` })
  else if (r.text) out.push({ scene: r.kind === 'question' ? 'big' : 'term', text: r.text, say: speakable(r.text) })
  if (r.options?.length) out.push({ scene: 'list', text: r.options.slice(0, 4).map(o => o.label), say: r.options.slice(0, 4).map(o => o.label).join('. Or, ') })
  if (r.kind === 'permission') out.push({ scene: 'cta', say: `LIKE to ${r.like.toLowerCase()} it. Comment NO to stop it.` })
  if (r.kind === 'question') out.push({ scene: 'cta', say: `LIKE for ${r.like ? speakable(r.like) : 'yes'}. Comment your answer.` })
  if (r.kind === 'done' && !r.mute) out.push({ scene: 'cta', say: 'Comment what it should do next.' })
  return out
}

function wrap(c, text, width) {
  const out = []
  for (const line of text.split('\n')) {
    let cur = ''
    for (const w of line.split(/(\s+)/)) {
      if (c.measureText(cur + w).width <= width) { cur += w; continue }
      if (cur.trim()) out.push(cur)
      cur = w.trimStart()
      while (c.measureText(cur).width > width) {
        let n = cur.length
        while (n > 1 && c.measureText(cur.slice(0, n)).width > width) n--
        out.push(cur.slice(0, n))
        cur = cur.slice(n)
      }
    }
    out.push(cur)
  }
  return out
}
const box = (c, x, y, w, h, r, fill) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }

const SCENES = {
  face(c, s, t) {
    const pop = Math.min(1, t * 6)
    c.save()
    c.translate(W / 2 + Math.sin(t * 31) * 5, 285 + Math.sin(t * 9) * 12)
    c.rotate(Math.sin(t * 5) * 0.09)
    c.scale(pop * (1 + t * 0.12), pop * (1 + t * 0.12))
    c.font = `190px ${SANS}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(s.emoji, 0, 0)
    c.restore()
  },
  chat(c, s, t) {
    c.font = `600 27px ${SANS}`
    const ls = wrap(c, s.text, 360).slice(0, 7), h = ls.length * 36 + 36, y = 270 - h / 2 + (1 - Math.min(1, t * 7)) * 200
    box(c, 90, y, 410, h, 28, '#3478f6')
    c.fillStyle = '#fff'
    ls.forEach((l, i) => c.fillText(l, 114, y + 46 + i * 36))
  },
  term(c, s, t, dur) {
    const z = 1 + t * 0.03
    c.save()
    c.translate(W / 2, 285); c.scale(z, z); c.translate(-W / 2, -285)
    box(c, 26, 100, W - 52, 360, 16, '#14161b')
    ;['#ff5f57', '#febc2e', '#28c840'].forEach((k, i) => { c.fillStyle = k; c.beginPath(); c.arc(50 + i * 22, 124, 7, 0, 7); c.fill() })
    c.font = `600 21px ${MONO}`
    const ls = wrap(c, s.text.slice(0, 1200), W - 100)
    let left = ls.join('').length * Math.min(1, t / (dur * 0.7))
    const typed = []
    for (const l of ls) { if (left <= 0) break; typed.push(l.slice(0, Math.ceil(left))); left -= l.length }
    typed.slice(-10).forEach((l, i, a) => {
      c.fillStyle = l.startsWith('+') ? '#5ee787' : l.startsWith('-') ? '#ff8d85' : '#e8eaee'
      c.fillText(l + (i === a.length - 1 && t % 0.4 < 0.2 ? '▌' : ''), 50, 172 + i * 29)
    })
    c.restore()
  },
  big(c, s, t) {
    c.font = `800 40px ${SANS}`
    const ls = wrap(c, s.text, W - 90).slice(0, 7)
    c.save()
    c.translate(W / 2, 285); c.scale(1 + t * 0.03, 1 + t * 0.03)
    c.textAlign = 'center'
    c.fillStyle = '#fff'
    ls.forEach((l, i) => c.fillText(l, 0, (i - (ls.length - 1) / 2) * 50 + 14))
    c.restore()
  },
  list(c, s, t, dur) {
    const on = Math.min(s.text.length - 1, Math.floor(t / dur * s.text.length))
    s.text.forEach((l, i) => {
      const y = 130 + i * 82, k = i === on
      if (t < i * 0.12) return
      box(c, k ? 34 : 50, y, k ? W - 68 : W - 100, 66, 18, k ? '#ffe600' : '#ffffff22')
      c.fillStyle = k ? '#000' : '#fff'
      c.font = `800 26px ${SANS}`
      c.fillText(short(l, 30), 72, y + 42)
    })
  },
  cta(c, s, t) {
    c.save()
    c.translate(W / 2, 280)
    c.scale(1 + Math.abs(Math.sin(t * 7)) * 0.18, 1 + Math.abs(Math.sin(t * 7)) * 0.18)
    c.fillStyle = '#ff3040'
    c.fill(new Path2D('M0 105C-82 38-117 3-117-44a58 58 0 0 1 117-24 58 58 0 0 1 117 24C117 3 82 38 0 105z'))
    c.restore()
  }
}

// The endless runner that keeps you watching.
function runner(c, t, color) {
  const top = MID, h = H - MID, speed = 9
  const at = (lane, z) => { const k = 1 / (0.22 + z * 0.16); return [W / 2 + lane * 38 * k, top + 26 + 86 * k, k] }
  const sky = c.createLinearGradient(0, top, 0, H)
  sky.addColorStop(0, '#6fc3ff'); sky.addColorStop(0.2, '#d6f0ff'); sky.addColorStop(0.21, '#58b368'); sky.addColorStop(1, '#2f7d46')
  c.save()
  c.beginPath(); c.rect(0, top, W, h); c.clip()
  c.fillStyle = sky
  c.fillRect(0, top, W, h)
  const quad = (x0, z0, x1, z1, fill) => {
    const a = at(x0, z0), b = at(x1, z0), d = at(x1, z1), e = at(x0, z1)
    c.fillStyle = fill
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]); c.lineTo(e[0], e[1]); c.fill()
  }
  quad(-1.7, 0, 1.7, 60, '#8a6f55')
  const off = t * speed
  for (let i = 40; i >= 0; i--) { const z = i - (off % 1); if (z > 0) quad(-1.6, z, 1.6, z + 0.35, '#6b5340') }
  for (const l of [-1, 0, 1]) for (const e of [-0.3, 0.3]) quad(l + e - 0.03, 0, l + e + 0.03, 60, '#d9dde3')
  const lane = n => ((Math.imul(n, 2654435761) >>> 0) >>> 8) % 3 - 1
  const row = Math.floor(off / 6)
  const safe = n => { const b = lane(n); return b === 1 ? 0 : b + 1 }
  const into = (off / 6) % 1, ease = Math.min(1, into * 4)
  const x = safe(row) + (safe(row + 1) - safe(row)) * ease * ease * (3 - 2 * ease)
  for (let n = row + 7; n > row; n--) {
    const z = n * 6 - off + 0.6
    if (z < 0) continue
    const [bx, by, k] = at(lane(n), z)
    box(c, bx - 17 * k, by - 40 * k, 34 * k, 40 * k, 3 * k, n % 2 ? '#e5484d' : '#3e63dd')
    box(c, bx - 12 * k, by - 34 * k, 24 * k, 12 * k, 2 * k, '#cfe8ff')
    for (let j = 0; j < 3; j++) {
      const [cx, cy, ck] = at(safe(n), z + j)
      c.fillStyle = '#ffd60a'
      c.beginPath(); c.ellipse(cx, cy - 10 * ck, Math.abs(Math.cos(t * 6 + j)) * 5 * ck + 0.5, 5 * ck, 0, 0, 7); c.fill()
    }
  }
  const [px, py] = at(x, 1.5), jump = Math.abs(Math.sin(t * 9)) * 14
  c.fillStyle = '#0004'
  c.beginPath(); c.ellipse(px, py, 34, 9, 0, 0, 7); c.fill()
  const step = Math.sin(t * 18) * 12
  box(c, px - 20, py - 24 - jump + step * 0.5, 13, 24, 5, '#333')
  box(c, px + 7, py - 24 - jump - step * 0.5, 13, 24, 5, '#333')
  box(c, px - 32, py - 84 - jump, 64, 64, 16, color)
  c.fillStyle = '#000'
  c.fillRect(px - 15, py - 62 - jump, 8, 14); c.fillRect(px + 7, py - 62 - jump, 8, 14)
  c.restore()
}

export function video(reel) {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const c = canvas.getContext('2d')
  const parts = script(reel).map(s => ({ ...s, words: s.say.split(/\s+/) }))
  let i = 0, t = 0, clock = 0, last = 0, raf = 0, on = false, sound = false, word = 0, speaking = false, turn = 0, typed = 0

  const seconds = p => Math.max(1.3, p.words.length / 4.6)
  const HIT = { face: 'boom', cta: 'ding' }
  function speak() {
    const mine = ++turn
    speechSynthesis.cancel()
    speaking = false
    typed = 0
    if (!sound || !on) return
    sfx[HIT[parts[i].scene] ?? 'whoosh']()
    const u = new SpeechSynthesisUtterance(parts[i].say)
    u.rate = 1.35
    u.lang = 'en-US'
    u.onstart = () => { if (mine === turn) { speaking = true; duck(true) } }
    u.onboundary = e => { if (mine === turn) word = parts[i].say.slice(0, e.charIndex).split(/\s+/).length - 1 }
    u.onend = u.onerror = () => { if (mine === turn) { speaking = false; duck(false) } }
    speechSynthesis.speak(u)
  }
  function draw() {
    const p = parts[i], dur = seconds(p)
    const hue = (clock * 40) % 360, bg = c.createLinearGradient(0, 0, W, MID)
    bg.addColorStop(0, `hsl(${hue} 70% 22%)`)
    bg.addColorStop(1, `hsl(${(hue + 70) % 360} 80% 12%)`)
    c.fillStyle = bg
    c.fillRect(0, 0, W, H)
    c.textAlign = 'left'
    c.textBaseline = 'alphabetic'
    SCENES[p.scene](c, p, t, dur)
    runner(c, clock, COLOR[reel.agent])
    if (!speaking) word = Math.min(p.words.length - 1, Math.floor(t / dur * p.words.length))
    const from = word - (word % 2), pair = p.words.slice(from, from + 2)
    c.font = `900 54px ${SANS}`
    c.lineJoin = 'round'
    c.lineWidth = 14
    c.strokeStyle = '#000'
    const size = pair.map(w => c.measureText(w.toUpperCase() + ' ').width), all = size.reduce((a, b) => a + b, 0)
    c.save()
    c.translate(W / 2, MID + 10)
    c.scale(Math.min(1, (W - 40) / all), Math.min(1, (W - 40) / all))
    let x = -all / 2
    pair.forEach((w, k) => {
      c.strokeText(w.toUpperCase(), x, 0)
      c.fillStyle = from + k === word ? '#ffe600' : '#fff'
      c.fillText(w.toUpperCase(), x, 0)
      x += size[k]
    })
    c.restore()
  }
  function frame(now) {
    if (!on) return
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    t += dt
    clock += dt
    if (t >= seconds(parts[i]) && !speaking) { i = (i + 1) % parts.length; t = 0; word = 0; speak() }
    if (sound && parts[i].scene === 'term') {
      const n = Math.floor(Math.min(t, seconds(parts[i]) * 0.7) * 14)
      if (n > typed) { typed = n; sfx.key() }
    }
    draw()
    raf = requestAnimationFrame(frame)
  }
  t = 0.5
  draw()
  return {
    canvas,
    play(withSound) { on = true; sound = withSound; i = 0; t = 0; last = performance.now(); if (sound) beat(hash(reel.id + reel.agent)); speak(); raf = requestAnimationFrame(frame) },
    stop() { on = false; turn++; hush(); speechSynthesis.cancel(); cancelAnimationFrame(raf) },
    sound(v) { sound = v; i = 0; t = 0; word = 0; if (v) beat(hash(reel.id + reel.agent)); else hush(); speak() }
  }
}
