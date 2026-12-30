import { start, lines } from './cli.mjs'

const clean = s => String(s ?? '')

export function describe(name, input, description) {
  if (name === 'Bash') return { tag: 'command', text: clean(description), detail: clean(input.command) }
  if (name === 'Write') return { tag: 'edit', text: input.file_path, detail: clean(input.content) }
  if (name === 'Edit') {
    const mark = (s, c) => clean(s).split('\n').map(l => c + l).join('\n')
    return { tag: 'edit', text: input.file_path, detail: `${mark(input.old_string, '- ')}\n${mark(input.new_string, '+ ')}` }
  }
  return { tag: 'command', text: name, detail: JSON.stringify(input, null, 2) }
}

// Turns a permission request into reels and the answers into Claude's decision object.
export async function respond(req, ask) {
  const { tool_name: name, tool_input: input = req.input } = req
  if (name === 'AskUserQuestion') {
    const got = await Promise.all(input.questions.map((q, i) => ask(`:${i}`, {
      kind: 'question', tag: 'question', text: q.question, options: q.options, multi: q.multiSelect, like: q.options[0]?.label
    })))
    const answers = Object.fromEntries(input.questions.map((q, i) =>
      [q.question, got[i].action === 'like' ? q.options[0].label : got[i].text]))
    return { behavior: 'allow', updatedInput: { ...input, answers } }
  }
  const rules = (req.permission_suggestions ?? []).filter(s => s.type === 'addRules' && s.behavior === 'allow')
    .map(s => ({ ...s, destination: 'session' }))
  const a = await ask('', name === 'ExitPlanMode'
    ? { kind: 'permission', tag: 'plan', text: 'The plan', detail: clean(input.plan), like: 'Approve' }
    : { kind: 'permission', ...describe(name, input, req.description ?? input.description), like: 'Allow', save: rules.length > 0 })
  if (a.action === 'comment') return { behavior: 'deny', message: a.text }
  return { behavior: 'allow', updatedInput: input, ...(a.action === 'save' && { updatedPermissions: rules }) }
}

export function claude({ cwd, prompt, ask, cancel, activity, finished, exited }) {
  const p = start('claude', ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
    '--permission-prompt-tool', 'stdio', '--permission-mode', 'manual'], cwd)
  const send = o => p.stdin.writable && p.stdin.write(JSON.stringify(o) + '\n')
  const say = text => send({ type: 'user', message: { role: 'user', content: text } })
  let err = ''

  const decide = async (id, req) => send({
    type: 'control_response',
    response: { subtype: 'success', request_id: id, response: await respond(req, (key, reel) => ask(id + key, reel)) }
  })

  lines(p.stdout, m => {
    if (m.type === 'control_request') {
      if (m.request.subtype === 'can_use_tool') decide(m.request_id, m.request).catch(() => {})
      else send({ type: 'control_response', response: { subtype: 'error', request_id: m.request_id, error: 'unsupported' } })
    } else if (m.type === 'control_cancel_request') cancel(m.request_id)
    else if (m.type === 'assistant') {
      for (const b of m.message.content) {
        if (b.type === 'text' && b.text.trim()) activity(b.text)
        if (b.type === 'tool_use') activity(clean(b.input.command ?? b.input.file_path ?? b.name))
      }
    } else if (m.type === 'result') finished(m.result || m.errors?.join('\n') || m.subtype, m.is_error)
  })
  p.stderr.on('data', d => (err = (err + d).slice(-500)))
  p.stdin.on('error', () => {})
  p.on('error', e => exited(e.message))
  p.on('close', code => exited(code ? err || `claude exited with ${code}` : ''))
  say(prompt)
  return { say, stop: () => p.kill() }
}
