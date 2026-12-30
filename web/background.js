chrome.runtime.onMessage.addListener(({ path, body }, _, reply) => {
  fetch('http://localhost:4747' + path, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    .then(r => r.json()).then(reply, () => reply({ error: 'Server stopped' }))
  return true
})
