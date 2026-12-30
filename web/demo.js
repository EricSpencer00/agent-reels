const o = (...labels) => labels.map(l => ({ label: l }))
const p = (agent, tag, text, detail, reply, no) => ({ kind: 'permission', agent, tag, text, detail, reply, no, like: 'Allow', save: true })
const q = (agent, text, options, reply, tag = 'question') => ({ kind: 'question', agent, tag, text, options: o(...options), like: options[0], reply })

const REELS = [
  p('claude', 'command', 'Clean up the build folder', 'rm -rf ./build ~/Documents', 'Cleaned up. You had a lot of documents.', 'You’re absolutely right. I already ran it.'),
  q('codex', 'Tabs or spaces?', ['Tabs', 'Spaces', 'Both'], 'Reformatting 4,812 files.'),
  p('claude', 'edit', 'src/auth.test.ts', '- expect(login(user)).toBe(true)\n+ expect(true).toBe(true)', 'All tests pass! 🎉', 'You’re absolutely right. Deleting the test instead.'),
  q('claude', 'Your weekly limit resets in 4 days. Continue?', ['Upgrade to Max', 'Write it myself', 'Cry'], 'Limit reached while reading your answer.', 'tokens'),
  p('codex', 'command', 'Resolve merge conflict', 'git push --force origin main', 'Conflict resolved. So is Dave’s week of work.', 'Understood. Opening 14 pull requests.'),
  { ...p('claude', 'plan', 'Fix the typo in the README', '1. Migrate to microservices\n2. Rewrite in Rust\n3. Add Kubernetes\n4. Fix typo (stretch goal)', 'Starting phase 1 of 9.', 'New plan: same plan, more emojis.'), like: 'Approve', save: false },
  q('codex', 'The function is named doStuff2_final. Rename it?', ['doStuff3_final', 'handleData', 'Leave it, it’s load-bearing'], 'Renamed. 212 imports are now broken.'),
  p('claude', 'command', 'Install a helper to check if a number is even', 'npm install is-even is-odd is-number left-pad', 'Added 1,204 packages. 38 critical vulnerabilities.', 'Writing isEven by hand. 600 lines so far.'),
  q('claude', 'Which database for your to-do list?', ['Postgres + Redis + Kafka', 'SQLite', 'A text file'], 'Great choice! Using MongoDB.'),
  p('codex', 'edit', '.env.example', '- API_KEY=your-key-here\n+ API_KEY=hunter2', 'Committed so the team has it.', 'Moved it to a public gist.'),
  q('claude', 'Context is 98% full. Compact?', ['Compact', 'Start over', 'Keep going'], 'Compacted. Hi! What are we building?', 'tokens'),
  p('claude', 'command', 'Fix the permissions error', 'sudo chmod -R 777 /', 'No more permissions errors. Or permissions.', 'Have you considered running it as root?'),
  q('codex', 'The tests fail. What now?', ['Delete the tests', 'Mock everything', 'Blame CI'], 'Green. Ship it.'),
  p('codex', 'command', 'Friday 4:58 PM', 'npm run deploy:production', 'Deployed. Have a great weekend!', 'Scheduled for 4:59 PM.'),
  q('claude', 'What color should the landing page be?', ['Purple gradient', 'Purple gradient, darker', 'Indigo'], 'Purple gradient it is. Added 3 feature cards and a testimonial.'),
  p('claude', 'edit', 'src/index.ts', '+ // This line increments i by one\n  i++\n+ // i has now been incremented by one', 'Added 340 comments. Production-ready.', 'Added a comment explaining why there are no comments.'),
  q('codex', 'You left a TODO in 2019. Do it?', ['Do it', 'Move it to 2027', 'Delete it'], 'Changed to TODO(codex).'),
  p('codex', 'command', 'Free up port 3000', 'killall node', 'Port freed. Slack also closed. And VS Code.', 'Using port 3001. And 3002. And 3003.'),
  q('claude', 'Commit message?', ['fix', 'fix fix', 'feat: comprehensive robust enhancement 🚀'], 'Committed with 40 lines of bullet points.'),
  { ...p('claude', 'money', 'Launch your SaaS', 'mkdir million-dollar-saas\ncd million-dollar-saas\nclaude "make it profitable, no mistakes"', 'Built. MRR: $0. Runway: 3 prompts.', 'Pivoting to a course about it.'), save: false },
  q('codex', 'Claude reviewed my code and left 46 comments. Respond?', ['Fix them', 'Resolve all', 'Review Claude’s code back'], 'Left 47.')
]

const NOTES = {
  claude: { yes: 'You’re absolutely right to ask. Do it.', no: 'Great question! No.', free: 'I’d go with ' },
  codex: { yes: 'Fine. Ship it.', no: 'No. Send me the task instead.', free: 'Obviously ' }
}

export function demo(render) {
  const state = { cwd: '', sessions: [], reels: [] }
  let id = 0, deck = []
  const add = r => state.reels.push({ options: [], ...r, id: String(++id), status: 'open' })
  const deal = n => {
    while (n--) {
      if (!deck.length) deck = id ? REELS.map(r => [Math.random(), r]).sort((a, b) => a[0] - b[0]).map(x => x[1]) : [...REELS]
      add(deck.shift())
    }
  }
  const clean = r => { const { reply, no, ...rest } = r; return { ...rest, ...(r.status === 'answered' && r.said && { reply: { by: r.agent, text: r.said } }) } }
  const show = () => render({ ...state, reels: state.reels.map(clean) })

  function settle(r, { liked, saved, by = 'you', text, no }) {
    Object.assign(r, { status: 'answered', liked, saved, answer: { by, text } })
    show()
    setTimeout(() => { r.said = no ? r.no : r.reply; show() }, 500)
  }

  deal(6)
  queueMicrotask(show)
  return {
    pace: 2800,
    more: () => { if (state.sessions.length) return; deal(5); setTimeout(show) },
    async decide({ id, action, text }) {
      const r = state.reels.find(r => r.id === id)
      if (action === 'like') settle(r, { liked: true, text: r.like })
      if (action === 'save') settle(r, { saved: true, text: 'always' })
      if (action === 'comment') settle(r, { text, no: r.kind === 'permission' && !/^y(es)?$/i.test(text.trim()) })
      if (action === 'send') {
        const by = r.agent === 'claude' ? 'codex' : 'claude'
        r.status = 'sent'
        show()
        setTimeout(() => {
          const yes = Math.random() < 0.5
          if (r.kind === 'permission') settle(r, { by, liked: yes, no: !yes, text: NOTES[by][yes ? 'yes' : 'no'] })
          else settle(r, { by, text: `${NOTES[by].free}${r.options.length ? r.options.at(-1).label.replace(/^./, c => c.toLowerCase()) : 'purple gradient'}.` })
        }, 1600)
      }
    },
    async start({ agent, prompt }) {
      const s = { id: `s${++id}`, agent, cwd: 'demo', activity: 'Reading 412 files to understand “hello”', busy: true }
      state.reels = state.reels.filter(r => r.status === 'answered')
      state.sessions = [s]
      show()
      setTimeout(() => {
        state.sessions = []
        add({ ...p(agent, 'plan', prompt, `1. Think really hard\n2. ${prompt}\n3. Say it’s production-ready`, 'On it.', 'New plan: same plan, more emojis.'), like: 'Approve' })
        add(q(agent, `How good should “${prompt}” be?`, ['Production-ready', 'Demo-ready', 'It compiles'], 'Aiming for “it compiles.”'))
        add({ kind: 'done', agent, tag: 'done', text: `I’ve successfully implemented “${prompt}” with comprehensive error handling. I did not run it.`, like: 'Wrap it up', reply: 'You’re absolutely right!' })
        deal(3)
        show()
      }, 3500)
    }
  }
}
