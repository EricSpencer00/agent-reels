// Slips a reel in right after the one you are watching.
const slides = new Map()

function watching() {
  const mid = innerHeight / 2
  return [...document.querySelectorAll('video')].filter(v => v.offsetHeight > 200)
    .map(v => { const b = v.getBoundingClientRect(); return [Math.abs(b.top + b.height / 2 - mid), v] })
    .sort((a, b) => a[0] - b[0])[0]?.[1]
}
// A slide is the biggest box around a video that holds no other video.
function slideOf(video) {
  let el = video
  while (el.parentElement && el.parentElement !== document.body && el.parentElement.querySelectorAll('video, [data-agent-reel]').length < 2) el = el.parentElement
  return el.parentElement === document.body ? null : el
}

function inject(id) {
  const video = watching(), slide = video && slideOf(video)
  if (!slide) return
  const look = getComputedStyle(slide), box = slide.getBoundingClientRect(), seen = video.getBoundingClientRect()
  const host = document.createElement('div'), frame = document.createElement('iframe')
  host.dataset.agentReel = id
  host.style.cssText = `flex:none;width:100%;height:${box.height}px;display:flex;justify-content:center;align-items:center;margin:${look.margin};scroll-snap-align:${look.scrollSnapAlign};scroll-snap-stop:${look.scrollSnapStop}`
  frame.src = chrome.runtime.getURL(`index.html?only=${encodeURIComponent(id)}`)
  frame.style.cssText = `border:0;border-radius:8px;width:${Math.min(seen.width, seen.height * 9 / 16)}px;height:${seen.height}px`
  host.append(frame)
  slide.after(host)
  slides.set(id, host)
}

setInterval(async () => {
  if (!/^\/reels?(\/|$)/.test(location.pathname)) return
  let state
  try { state = await chrome.runtime.sendMessage({ path: '/api/state' }) } catch { return }
  if (!state?.reels) return
  for (const [id, el] of slides) {
    if (!el.isConnected) { slides.delete(id); continue }
    const r = state.reels.find(r => r.id === id)
    if (r && r.status !== 'answered') continue
    if (el.dataset.done) continue
    el.dataset.done = 1
    setTimeout(() => el.nextElementSibling?.scrollIntoView({ behavior: 'smooth' }), 1200)
  }
  const next = state.reels.find(r => r.status === 'open' && !slides.has(r.id))
  if (next) inject(next.id)
}, 1500)
