// Inside the browser extension the background worker does the talking.
const call = async msg => {
  const r = await chrome.runtime.sendMessage(msg)
  if (r.error) throw new Error(r.error)
  return r
}
export function ext(render, only) {
  const poll = async () => {
    try {
      const s = await call({ path: '/api/state' })
      render({ ...s, reels: s.reels.filter(r => r.id === only) })
    } catch {}
  }
  poll()
  setInterval(poll, 1000)
  return { pace: 0, start: body => call({ path: '/api/start', body }), decide: async body => { await call({ path: '/api/decide', body }); poll() } }
}
