import { start, lines } from './cli.mjs'

export function codex({ cwd, prompt, ask, cancel, activity, finished, exited }) {
  const p = start('codex', ['app-server'], cwd)
  const send = o => p.stdin.writable && p.stdin.write(JSON.stringify(o) + '\n')
  const calls = new Map(), diffs = new Map()
  let n = 0, thread, turn, last = '', err = ''

  const call = (method, params) => new Promise((resolve, reject) => {
    calls.set(++n, { resolve, reject })
    send({ id: n, method, params })
  })
  const input = text => [{ type: 'text', text, text_elements: [] }]
  const say = async text => {
    try {
      if (turn) await call('turn/steer', { threadId: thread, expectedTurnId: turn, input: input(text) })
      else { last = ''; await call('turn/start', { threadId: thread, input: input(text) }) }
    } catch (e) { finished(e.message, true) }
  }

  const approve = async (id, reel) => {
    const a = await ask(id, { kind: 'permission', like: 'Allow', save: true, ...reel })
    if (a.action === 'comment' && !a.bare) say(a.text)
    return a
  }
  const decision = a => ({ decision: { like: 'accept', save: 'acceptForSession', comment: 'decline' }[a.action] })

  const handlers = {
    'item/commandExecution/requestApproval': async (id, q) =>
      decision(await approve(id, { tag: 'command', text: q.reason ?? '', detail: q.command ?? JSON.stringify(q.networkApprovalContext ?? {}, null, 2) })),
    'item/fileChange/requestApproval': async (id, q) =>
      decision(await approve(id, { tag: 'edit', text: q.reason ?? '', detail: diffs.get(q.itemId) ?? q.grantRoot ?? '' })),
    'item/permissions/requestApproval': async (id, q) => {
      const a = await approve(id, { tag: 'command', text: q.reason ?? '', detail: JSON.stringify(q.permissions, null, 2) })
      return a.action === 'comment' ? { permissions: {} } : { permissions: q.permissions, scope: a.action === 'save' ? 'session' : 'turn' }
    },
    'item/tool/requestUserInput': async (id, q) => {
      const got = await Promise.all(q.questions.map((x, i) => ask(`${id}:${i}`, {
        kind: 'question', tag: 'question', text: x.question, options: x.options ?? [], like: x.options?.[0]?.label
      })))
      return { answers: Object.fromEntries(q.questions.map((x, i) =>
        [x.id, { answers: [got[i].action === 'like' ? x.options[0].label : got[i].text] }])) }
    },
    'mcpServer/elicitation/request': async (id, q) => {
      const fields = Object.keys(q.requestedSchema?.properties ?? {})
      if (fields.length > 1) return { action: 'decline', content: null }
      if (fields.length === 1) {
        const f = q.requestedSchema.properties[fields[0]]
        const options = (f.enum ?? []).map(label => ({ label }))
        const a = await ask(id, { kind: 'question', tag: 'question', text: q.message, options, like: options[0]?.label })
        const raw = a.action === 'like' ? options[0].label : a.text
        const value = f.type === 'boolean' ? /^(y|true)/i.test(raw) : /number|integer/.test(f.type) ? Number(raw) : raw
        return { action: 'accept', content: { [fields[0]]: value } }
      }
      const a = await approve(id, { tag: 'command', text: q.message, detail: q.url ?? '', save: false })
      return a.action === 'comment' ? { action: 'decline', content: null } : { action: 'accept', content: {} }
    }
  }

  lines(p.stdout, async m => {
    if (m.method && m.id !== undefined) {
      const h = handlers[m.method]
      if (!h) return send({ id: m.id, error: { code: -32601, message: 'unsupported' } })
      try { send({ id: m.id, result: await h(String(m.id), m.params) }) } catch {}
    } else if (m.id !== undefined) {
      const c = calls.get(m.id)
      calls.delete(m.id)
      m.error ? c?.reject(new Error(m.error.message)) : c?.resolve(m.result)
    } else if (m.method === 'serverRequest/resolved') cancel(String(m.params.requestId))
    else if (m.params?.threadId && thread && m.params.threadId !== thread) return
    else if (m.method === 'turn/started') turn = m.params.turn.id
    else if (m.method === 'turn/completed') {
      turn = undefined
      const e = m.params.turn.error
      finished(e?.message || last || 'Done.', !!e)
    } else if (m.method === 'item/started' || m.method === 'item/completed') {
      const { item } = m.params
      if (item.type === 'agentMessage' && item.text) activity(last = item.text)
      if (item.type === 'commandExecution' && m.method === 'item/started') activity(item.command)
      if (item.type === 'fileChange') diffs.set(item.id, item.changes.map(c => `${c.path}\n${c.diff}`).join('\n\n'))
    }
  })
  p.stderr.on('data', d => (err = (err + d).slice(-500)))
  p.stdin.on('error', () => {})
  p.on('error', e => exited(e.message))
  p.on('close', code => exited(code ? err || `codex exited with ${code}` : ''))

  ;(async () => {
    try {
      await call('initialize', { clientInfo: { name: 'agent_reels', title: 'Agent Reels', version: '0.1.0' }, capabilities: { experimentalApi: true } })
      send({ method: 'initialized' })
      thread = (await call('thread/start', { cwd, approvalPolicy: 'untrusted', approvalsReviewer: 'user', sandbox: 'workspace-write' })).thread.id
      await say(prompt)
    } catch (e) { exited(e.message); p.kill() }
  })()
  return { say, stop: () => p.kill() }
}
