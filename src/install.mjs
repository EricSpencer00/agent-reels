import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HOME = join(homedir(), '.agent-reels')
const HOOK = join(HOME, 'hook.mjs')
const FILES = {
  claude: join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'settings.json'),
  codex: join(process.env.CODEX_HOME ?? join(homedir(), '.codex'), 'hooks.json')
}
const command = agent => `"${process.execPath}" "${HOOK}" ${agent}`

export function hooks(agent) {
  const h = extra => [{ hooks: [{ type: 'command', command: command(agent), ...extra }] }]
  return agent === 'claude'
    ? { PermissionRequest: h({ timeout: 3600 }), Stop: h({ timeout: 5 }), UserPromptSubmit: h({ timeout: 5 }), SessionEnd: h({ timeout: 5 }) }
    : { PermissionRequest: h({ timeout: 120 }), Stop: h({ timeout: 5 }), UserPromptSubmit: h({ timeout: 5 }) }
}

function edit(agent, add) {
  const file = FILES[agent]
  if (!existsSync(dirname(file))) return
  const had = existsSync(file)
  const config = had ? JSON.parse(readFileSync(file, 'utf8')) : {}
  if (had) copyFileSync(file, `${file}.before-agent-reels`)
  const all = (config.hooks ??= {})
  for (const event of Object.keys(all)) {
    all[event] = all[event].filter(g => !g.hooks?.some(h => h.command?.includes('.agent-reels')))
    if (!all[event].length) delete all[event]
  }
  if (add) for (const [event, groups] of Object.entries(hooks(agent))) all[event] = [...(all[event] ?? []), ...groups]
  writeFileSync(file, JSON.stringify(config, null, 2) + '\n')
  console.log(`${add ? 'Hooked' : 'Unhooked'} ${file}`)
}

export function install() {
  mkdirSync(HOME, { recursive: true })
  copyFileSync(fileURLToPath(new URL('./hook.mjs', import.meta.url)), HOOK)
  cpSync(fileURLToPath(new URL('../web', import.meta.url)), join(HOME, 'extension'), { recursive: true })
  for (const agent of Object.keys(FILES)) edit(agent, true)
  console.log(`Codex: run /hooks once and trust them\nInstagram: load ${join(HOME, 'extension')} at chrome://extensions`)
}
export const uninstall = () => { for (const agent of Object.keys(FILES)) edit(agent, false) }
