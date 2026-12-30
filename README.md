# Agent Reels

Every decision Claude Code and Codex need, as a Reel.

[Demo](https://ericspencer.us/agent-reels/) (simulated, runs nothing)

When a Claude Code or Codex session on your machine needs you, it becomes a video in the feed. Answer it there or in the terminal.

## Run it for real

```bash
npx github:EricSpencer00/agent-reels install
```

```bash
npx github:EricSpencer00/agent-reels
```

Open http://localhost:4747. `install` adds hooks to `~/.claude/settings.json` and `~/.codex/hooks.json`, keeping a backup of each. In Codex, run `/hooks` once to trust them. `uninstall` removes them.

**+** starts a new session from the feed.

## In your actual Instagram feed

After `install`, open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick `~/.agent-reels/extension`. Scroll [instagram.com/reels](https://www.instagram.com/reels/) with the server running. The next reel is your agent. Nothing is posted to Instagram.

Needs Node 20+ and the [`claude`](https://code.claude.com/docs) or [`codex`](https://developers.openai.com/codex/cli) CLI, logged in with your subscription. API keys are stripped from the environment and API-key logins are refused.

| On a reel | A permission | A question | A finished turn |
| --- | --- | --- | --- |
| Like or double-tap | Allow | First option | Dismiss |
| Comment | Deny, with your feedback | Your answer | Next instruction* |
| Send | The other agent decides | The other agent answers | The other agent picks what's next* |
| Save | Allow for the session | | |

\* Sessions started from the feed only.

**A like runs the command on your machine.** The server listens on localhost only.

## How it works

- `src/hook.mjs` runs inside your sessions and holds a permission request open until the feed or the terminal answers. Codex shows its own prompt after two minutes, or at once if nobody is watching the feed.
- `src/claude.mjs` and `src/codex.mjs` drive sessions started from the feed.
- `web/video.js` turns a request into a video, drawn in the browser and read aloud by its built-in voice.
- `web/` is the feed and also the browser extension.

`npm test` runs against stand-in CLIs and spends no usage.

Not affiliated with Anthropic, OpenAI or Instagram.
