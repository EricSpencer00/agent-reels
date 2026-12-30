export function live(render, toast) {
  const post = async (path, body) => {
    const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .catch(() => { throw new Error('Server stopped') })
    if (!r.ok) throw new Error((await r.json()).error)
  }
  const events = new EventSource('/api/events')
  events.onmessage = e => render(JSON.parse(e.data))
  events.onerror = () => toast('Server stopped')
  return { pace: 1000, start: b => post('/api/start', b), decide: b => post('/api/decide', b) }
}
