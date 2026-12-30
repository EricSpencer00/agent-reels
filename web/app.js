import { SLOP } from './slop.js'
import { live } from './live.js'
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

const HOOKS = {
  command: ['{a} wants to run this INSANE command 🤯', 'This ONE command changes EVERYTHING', 'Nobody is talking about this command 🤫', 'POV: {a} found your terminal 💀'],
  edit: ['{a} just rewrote my ENTIRE file 😱', 'Senior devs HATE this edit', 'I let {a} touch my code. Watch this 👀', '$10,000 edit. Zero coding.'],
  question: ['99% of devs get this WRONG ❌', '{a} asked me THIS and I froze 🥶', 'Your answer says a lot about you 👇', 'STOP scrolling. {a} needs you 🛑'],
  plan: ['{a} just dropped the FULL blueprint 🗺️', 'Steal my exact plan (free) 👇', 'This plan replaced my whole team'],
  tokens: ['You are BURNING tokens 🔥', 'This saves 90% of your tokens (not clickbait)'],
  money: ['Type this into {a} and make $1,000 this weekend 💰', 'The LAZIEST way to make money with {a}'],
  done: ['{a} is DONE. It’s actually over 🚨', 'One prompt. This is the result 🤯', 'I can’t believe {a} built this'],
  fail: ['{a} just BROKE and I’m shaking 😭'],
  work: ['{a} is cooking 🧑‍🍳', 'Wait for it… ⏳', 'Watch till the end 👀']
}
const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
const cap = s => s[0].toUpperCase() + s.slice(1)
const turns = {}
function dress(r) {
  const pool = SLOP[r.tag] ?? SLOP.money
  const n = (turns[r.tag] = (turns[r.tag] ?? hash(r.tag + Date.now()) % pool.length) + 1)
  const hooks = HOOKS[r.failed ? 'fail' : r.tag]
  return { video: pool[n % pool.length], hook: (r.hook ?? hooks[n % hooks.length]).replaceAll('{a}', cap(r.agent)) }
}

function el(tag, cls, text) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text !== undefined) e.textContent = text
  return e
}
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`
const avatar = who => el('span', `av ${who}`, FACE[who])

let state = { sessions: [], reels: [], cwd: '' }, api, muted = true, current, heading, replying
const nodes = new Map()

function build(r) {
  const d = dress(r), n = el('section', 'reel')
  Object.assign(n, { d, reel: r })
  n.style.backgroundImage = `url(https://i.ytimg.com/vi/${d.video[0]}/oar2.jpg), url(https://i.ytimg.com/vi/${d.video[0]}/hqdefault.jpg)`
  const tap = el('button', 'tap')
  tap.setAttribute('aria-label', 'Sound')
  tap.onclick = onTap(n)
  const info = el('div', 'info'), rail = el('div', 'rail')
  n.append(tap, info, rail)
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
  info.append(who, el('div', 'hook', n.d.hook))
  if (r.text && r.text !== r.detail) info.append(el('div', 'text', r.text))
  if (r.detail) info.append(el('pre', '', r.detail))
  const say = c => { const p = el('div', 'said'); p.append(el('b', '', NAME[c.by]), el('span', '', c.text)); info.append(p) }
  if (r.status === 'sent') say({ by: other(r.agent), text: 'typing…' })
  if (r.note) say(r.note)
  if (r.answer) say(r.answer)
  if (r.reply) say(r.reply)
  const audio = el('a', 'audio', `♫ Original audio · ${n.d.video[1]}`)
  Object.assign(audio, { href: `https://www.youtube.com/shorts/${n.d.video[0]}`, target: '_blank', rel: 'noopener' })
  info.append(audio)
  if ($('pre', n)) $('pre', n).scrollTop = scroll

  const by = r.answer?.by
  const rail = {
    like: [r.like, r.liked],
    comment: [r.kind === 'work' || r.kind === 'crash' ? null : r.kind === 'permission' ? 'No' : r.kind === 'done' ? 'Next' : 'Answer', r.answer && !r.liked && !r.saved],
    send: [r.kind === 'work' || r.kind === 'crash' ? null : cap(other(r.agent)), r.status === 'sent' || (by && by !== 'you')],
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
  const s = state.sessions.find(s => s.busy)
  if (s) return { id: `work-${s.id}`, agent: s.agent, kind: 'work', tag: 'done', hook: HOOKS.work[hash(s.id) % 3], text: s.activity, status: 'open', where: s.cwd }
  if (state.reels.some(r => r.status !== 'answered')) return null
  return { id: 'idle', agent: 'claude', kind: 'work', tag: 'money', hook: 'POV: {a} has nothing to do 😴', like: 'New task', status: 'open' }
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
  for (const [id, n] of nodes) if (!keep.has(id)) { n.remove(); nodes.delete(id) }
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
  $('iframe', current ?? n)?.remove()
  current = n
  heading = null
  const [id] = n.d.video, f = el('iframe')
  f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&controls=0&loop=1&playlist=${id}&playsinline=1&rel=0&disablekb=1&enablejsapi=1`
  f.allow = 'autoplay; encrypted-media'
  f.title = `Short by ${n.d.video[1]}`
  f.tabIndex = -1
  f.onload = () => f.contentWindow.postMessage('{"event":"listening"}', YT)
  n.prepend(f)
  if (n === feed.lastElementChild || n.nextElementSibling === feed.lastElementChild) api.more?.()
}
const YT = 'https://www.youtube-nocookie.com'
const sound = () => $('iframe', current)?.contentWindow.postMessage(
  JSON.stringify({ event: 'command', func: muted ? 'mute' : 'unMute', args: [] }), YT)
// The poster stays up until the Short plays and YouTube's controls fade.
addEventListener('message', e => {
  const f = current && $('iframe', current)
  if (e.origin !== YT || e.source !== f?.contentWindow || f.dataset.playing) return
  let m
  try { m = JSON.parse(e.data) } catch { return }
  if ((m.info?.playerState ?? m.info) !== 1) return
  f.dataset.playing = 1
  setTimeout(() => f.classList.add('on'), 2600)
  if (!muted) sound()
})

function onTap(n) {
  let timer
  return () => {
    if (timer) { clearTimeout(timer); timer = null; return press(n, 'like') }
    timer = setTimeout(() => { timer = null; muted = !muted; sound() }, 280)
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

const isLive = !new URLSearchParams(location.search).has('demo') &&
  (await fetch('./', { method: 'HEAD' }).catch(() => null))?.headers.get('x-agent-reels') === 'live'
if (!isLive) {
  $('h1').textContent = 'Reels demo'
  $('#repo').hidden = false
  $('form', compose).cwd.remove()
}
api = isLive ? live(render, toast) : demo(render)
