# Agent Reels

Every decision Claude Code and Codex need, as a Reel.

[Demo](https://ericspencer00.github.io/agent-reels/) (simulated, runs nothing)

## Run it for real

```bash
npx github:EricSpencer00/agent-reels
```

Open http://localhost:4747, tap **+** and give an agent a task.

Needs Node 20+ and the [`claude`](https://code.claude.com/docs) or [`codex`](https://developers.openai.com/codex/cli) CLI, logged in with your subscription. API keys are stripped from the environment and API-key logins are refused.

| On a reel | A permission | A question | A finished turn |
| --- | --- | --- | --- |
| Like or double-tap | Allow | First option | End the session |
| Comment | Deny, with your feedback | Your answer | Next instruction |
| Send | The other agent decides | The other agent answers | The other agent picks what's next |
| Save | Allow for the session | | |

**A like runs the command on your machine.** The server listens on localhost only.

## How it works

- `src/claude.mjs` runs `claude -p` over stream-json and answers its permission requests.
- `src/codex.mjs` runs `codex app-server` and answers its approval requests.
- `web/` is the feed. `live.js` talks to the local server, `demo.js` fakes it.

`npm test` runs against stand-in CLIs and spends no usage.

The videos are real Shorts embedded from YouTube and belong to their creators, credited on each reel. The list is `web/slop.js`. Not affiliated with Anthropic, OpenAI, Instagram or YouTube.
