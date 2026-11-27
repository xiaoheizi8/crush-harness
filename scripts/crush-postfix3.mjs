// Third repair pass: unify the desktop command-name cluster (`dsh` -> `crush`)
// across producer, consumers, fixtures, locale stragglers, and stale expected
// snapshots, matching the renamed launcher files.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.cwd()
const D = 'apps/desktop'

const files = [
  `${D}/src/command-manager-entry.ts`,
  `${D}/src/command-management.ts`,
  `${D}/src/locale.ts`,
  `${D}/scripts/command-path.ps1`,
  `${D}/tests/fixtures/command-path.ps1`,
  `${D}/tests/cli-launcher.spec.ts`,
  `${D}/tests/runtime-preparation.spec.ts`,
  `${D}/tests/command-manager-flow.spec.ts`,
  `${D}/tests/command-management.spec.ts`,
  `${D}/tests/expected/command-management-darwin-en-US.json`,
  `${D}/tests/expected/command-management-darwin-zh-CN.json`,
  `${D}/tests/expected/command-management-win32-en-US.json`,
  `${D}/tests/expected/command-management-win32-zh-CN.json`,
  `${D}/README.md`,
  `${D}/README.zh.md`,
]

const subs = [
  // Command names the shell and installer see.
  ['/usr/local/bin/dsh', '/usr/local/bin/crush'],
  ['/opt/homebrew/bin/dsh', '/opt/homebrew/bin/crush'],
  ['dsh.cmd', 'crush.cmd'],
  ["'other-dsh'", "'other-crush'"],
  // Product copy stragglers.
  ['Aktueller dsh-Befehl', 'Aktueller crush-Befehl'],
  ['Текущая команда dsh', 'Текущая команда crush'],
  ['Current dsh command', 'Current crush command'],
  ['Another dsh takes precedence', 'Another crush takes precedence'],
  ['another dsh installation', 'another crush installation'],
  ['当前 dsh 命令', '当前 crush 命令'],
  ['另一个 dsh 的优先级更高', '另一个 crush 的优先级更高'],
  ['另一个 dsh 安装', '另一个 crush 安装'],
  // README prose: the installed dispatcher script itself.
  ['runtime/cli/bin/dsh`', 'runtime/cli/bin/crush`'],
  ['runtime\\cli\\bin\\dsh', 'runtime\\cli\\bin\\crush'],
]

let report = []
for (const rel of files) {
  const file = join(ROOT, rel)
  let text = readFileSync(file, 'utf8')
  for (const [from, to] of subs) {
    if (text.includes(from)) {
      const n = text.split(from).length - 1
      text = text.split(from).join(to)
      report.push(`${rel}: ${from} x${n}`)
    }
  }
  writeFileSync(file, text)
}
console.log(report.join('\n') || 'no changes')
