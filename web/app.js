import { video } from './video.js'
import { live } from './live.js'
import { ext } from './ext.js'
import { demo } from './demo.js'

const $ = (s, el = document) => el.querySelector(s)
const feed = $('#feed'), comments = $('#comments'), share = $('#share'), compose = $('#compose')
const NAME = { claude: 'claude', codex: 'codex', you: 'you' }
const FACE = { claude: '✳', codex: '>_', you: 'me' }
const HEART = '<path d="M12 21C5 15 2 12 2 8a5 5 0 0 1 10-2 5 5 0 0 1 10 2c0 4-3 7-10 13z"/>'
const ICON = {
  like: HEART,
  comment: '<path d="M21 12a9 9 0 1 0-4 7.5l4 1.5-1.5-4A9 9 0 0 0 21 12z"/>',
  send: '<path d="M22 3 11 14M22 3l-7 19-4-8-8-4z"/>',
  save: '<path d="M6 3h12v18l-6-5-6 5z"/>'
}
const other = a => (a === 'claude' ? 'codex' : 'claude')

const cap = s => s[0].toUpperCase() + s.slice(1)

function el(tag, cls, text) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text !== undefined) e.textContent = text
  return e
}
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`
const avatar = who => el('span', `av ${who}`, FACE[who])

let state = { sessions: [], reels: [], cwd: '' }, api, muted = localStorage.muted === '1', current, heading, replying
const nodes = new Map()

function build(r) {
  const n = el('section', 'reel')
  Object.assign(n, { reel: r, video: video(r) })
  const tap = el('button', 'tap')
  tap.setAttribute('aria-label', 'Sound')
  tap.onclick = onTap(n)
  const info = el('div', 'info'), rail = el('div', 'rail')
  n.append(n.video.canvas, tap, info, rail)
  for (const k of ['like', 'comment', 'send', 'save']) {
    const b = el('button', k)
    b.innerHTML = icon(k)
    b.append(el('span'))
    b.onclick = () => press(n, k)
    rail.append(b)
  }
  return n
}

function paint(n, r) {
  const sig = JSON.stringify(r)
  if (n.reel.status === 'sent' && r.status === 'answered') advance(n, 2800)
  n.reel = r
  if (n.sig === sig) return
  n.sig = sig
  n.className = `reel ${r.status}`
  const info = $('.info', n), scroll = $('pre', n)?.scrollTop ?? 0
  info.replaceChildren()
  const who = el('div', 'who')
  who.append(avatar(r.agent), el('span', '', NAME[r.agent]), el('small', '', r.where ?? ''))
  info.append(who)
  if (r.text && r.text !== r.detail) info.append(el('div', 'text', r.text))
  if (r.detail) info.append(el('pre', '', r.detail))
  const say = c => { const p = el('div', 'said'); p.append(el('b', '', NAME[c.by]), el('span', '', c.text)); info.append(p) }
  if (r.status === 'sent') say({ by: other(r.agent), text: 'typing…' })
  if (r.note) say(r.note)
  if (r.answer) say(r.answer)
  if (r.reply) say(r.reply)
  if ($('pre', n)) $('pre', n).scrollTop = scroll

  const by = r.answer?.by
  const rail = {
    like: [r.like, r.liked],
    comment: [r.kind === 'work' || r.kind === 'crash' || r.mute ? null : r.kind === 'permission' ? 'No' : r.kind === 'done' ? 'Next' : 'Answer', r.answer && !r.liked && !r.saved],
    send: [r.kind === 'work' || r.kind === 'crash' || r.mute ? null : cap(other(r.agent)), r.status === 'sent' || (by && by !== 'you')],
    save: [r.save ? 'Always' : null, r.saved]
  }
  for (const [k, [label, on]] of Object.entries(rail)) {
    const b = $(`.${k}`, n)
    b.hidden = !label
    b.style.display = label ? '' : 'none'
    b.disabled = r.status !== 'open'
    b.classList.toggle('on', !!on)
    b.lastChild.textContent = label ?? ''
    b.setAttribute('aria-label', { like: `Like: ${label}`, comment: `Comment: ${label}`, send: `Send to ${label}`, save: `Save: ${label}` }[k])
  }
}

// The last reel shows whatever the agents are doing right now.
function tail() {
  if (only) return null
  const s = state.sessions.find(s => s.busy)
  if (s) return { id: `work-${s.id}`, agent: s.agent, kind: 'work', tag: 'done', text: s.activity, status: 'open', where: s.cwd }
  if (state.reels.some(r => r.status !== 'answered')) return null
  return { id: 'idle', agent: 'claude', kind: 'work', tag: 'money', like: 'New task', status: 'open' }
}

function render(next) {
  const was = current?.reel, first = !nodes.size
  const spot = () => [...feed.children].indexOf(current), before = spot()
  state = next
  const where = Object.fromEntries(state.sessions.map(s => [s.id, s.cwd.split('/').pop()]))
  const list = state.reels.map(r => ({ ...r, where: where[r.session] }))
  const t = tail()
  if (t) list.push(t)
  const keep = new Set(list.map(r => r.id))
  for (const [id, n] of nodes) if (!keep.has(id)) { n.video.stop(); n.remove(); nodes.delete(id) }
  list.forEach((r, i) => {
    let n = nodes.get(r.id)
    if (!n) { nodes.set(r.id, (n = build(r))); watcher.observe(n) }
    if (feed.children[i] !== n) feed.insertBefore(n, feed.children[i] ?? null)
    paint(n, r)
  })
  // A new decision interrupts the waiting reel, never one being read.
  if (first || was?.kind === 'work' || (was && !keep.has(was.id))) {
    const open = list.find(r => r.status === 'open' && r.kind !== 'work') ?? t
    if (open) nodes.get(open.id).scrollIntoView()
  } else if (spot() !== before) (heading?.isConnected ? heading : current).scrollIntoView()
  if (replying && nodes.get(replying)?.reel.status !== 'open') comments.close()
}

function advance(from, ms = api.pace) {
  setTimeout(() => {
    if (current !== from) return
    let n = from.nextElementSibling
    while (n && n.reel.status !== 'open') n = n.nextElementSibling
    n ??= [...feed.children].find(c => c.reel.status === 'open')
    heading = n
    n?.scrollIntoView({ behavior: 'smooth' })
  }, ms)
}

const watcher = new IntersectionObserver(es => {
  for (const e of es) if (e.isIntersecting) play(e.target)
}, { root: feed, threshold: 0.6 })

function play(n) {
  if (current === n) return
  current?.video.stop()
  current = n
  heading = null
  n.video.play(audible())
  if (n === feed.lastElementChild || n.nextElementSibling === feed.lastElementChild) api.more?.()
}
// Browsers keep a page silent until its first click, tap or key.
const audible = () => !muted && navigator.userActivation.hasBeenActive
let silent = !navigator.userActivation.hasBeenActive, woke = -1e9
function wake() {
  if (!silent || !navigator.userActivation.hasBeenActive) return
  silent = false
  woke = performance.now()
  if (!muted) current?.video.sound(true)
}
for (const e of ['pointerup', 'keydown']) addEventListener(e, wake, true)

function onTap(n) {
  let timer
  return () => {
    if (timer) { clearTimeout(timer); timer = null; return press(n, 'like') }
    timer = setTimeout(() => { timer = null; if (!muted && performance.now() - woke < 1000) return; muted = !muted; localStorage.muted = muted ? 1 : 0; n.video.sound(!muted) }, 280)
  }
}

async function act(n, action, text) {
  try { await api.decide({ id: n.reel.id, action, text }); if (action !== 'send') advance(n) } catch (e) { toast(e.message) }
}

function press(n, k) {
  const r = n.reel
  if (r.status !== 'open') return
  if (r.id === 'idle') return k === 'like' && openCompose()
  if (k === 'like' && r.like) {
    const b = el('div')
    b.innerHTML = `<svg class="burst" viewBox="0 0 24 24">${HEART}</svg>`
    n.append(b.firstChild)
    setTimeout(() => $('.burst', n)?.remove(), 900)
    act(n, 'like')
  } else if (k === 'save' && r.save) act(n, 'save')
  else if (k === 'comment') openComments(n)
  else if (k === 'send') openShare(n)
}

function row(who, title, sub, onclick, heart) {
  const li = el('li'), b = el('button'), p = el('p', '', title)
  b.type = 'button'
  if (sub) p.append(el('small', '', sub))
  b.append(avatar(who), p)
  if (heart) b.insertAdjacentHTML('beforeend', icon('like'))
  b.onclick = () => onclick(b)
  li.append(b)
  return li
}

function openComments(n) {
  const r = n.reel, input = $('input', comments), picked = new Set()
  replying = r.id
  input.value = ''
  const options = r.kind === 'permission' ? [{ label: 'No' }, { label: 'Yes' }] : r.options ?? []
  $('ul', comments).replaceChildren(...options.map(o => row(r.agent, o.label, o.description, b => {
    if (!r.multi) { comments.close(); return act(n, 'comment', o.label) }
    picked.has(o.label) ? picked.delete(o.label) : picked.add(o.label)
    b.classList.toggle('picked')
    input.value = [...picked].join(', ')
  }, true)))
  $('form', comments).onsubmit = e => {
    e.preventDefault()
    if (!input.value.trim()) return
    comments.close()
    act(n, 'comment', input.value)
  }
  comments.showModal()
}
comments.onclose = () => (replying = null)

function openShare(n) {
  const to = other(n.reel.agent)
  $('ul', share).replaceChildren(row(to, cap(to), '', () => { share.close(); act(n, 'send') }))
  share.showModal()
}

function openCompose() {
  const f = $('form', compose)
  if (f.cwd && !f.cwd.value) f.cwd.value = state.cwd
  $('p', compose).textContent = ''
  compose.showModal()
  f.prompt.focus()
}
$('#new').onclick = openCompose
$('form', compose).onsubmit = async e => {
  e.preventDefault()
  const f = e.target, go = $('button', f)
  go.disabled = true
  try {
    await api.start({ agent: f.agent.value, prompt: f.prompt.value, cwd: f.cwd?.value })
    f.prompt.value = ''
    compose.close()
    feed.lastElementChild?.scrollIntoView()
  } catch (err) { $('p', compose).textContent = err.message }
  go.disabled = false
}

for (const d of [comments, share, compose]) d.onclick = e => {
  if (e.target !== d) return
  const b = d.getBoundingClientRect()
  if (e.clientY < b.top || e.clientX < b.left || e.clientX > b.right || e.clientY > b.bottom) d.close()
}

let toasting
function toast(text) {
  $('#toast').textContent = text
  clearTimeout(toasting)
  toasting = setTimeout(() => ($('#toast').textContent = ''), 4000)
}

const only = new URLSearchParams(location.search).get('only')
const code = new URLSearchParams(location.search).get('pair')
if (code) {
  const r = await fetch('/api/pair', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) })
  if (!r.ok) toast((await r.json()).error)
  history.replaceState(null, '', '/')
}
const isLive = !new URLSearchParams(location.search).has('demo') &&
  (await fetch('./', { method: 'HEAD' }).catch(() => null))?.headers.get('x-agent-reels') === 'live'
if (only) $('header').remove()
else if (new URLSearchParams(location.search).has('app')) { $('#new').hidden = true; $('h1').textContent = 'Reels demo' }
else if (!isLive) {
  $('h1').textContent = 'Reels demo'
  $('#repo').hidden = false
  $('form', compose).cwd.remove()
}
api = only ? ext(render, only) : isLive ? live(render, toast) : demo(render)
