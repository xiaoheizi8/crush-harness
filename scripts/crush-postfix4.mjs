// Fourth repair pass: rename the user-visible error-prefix string class
// (`dsh: <message>`) that the bulk error-prefix rule missed when `dsh` sat
// after a `\n` escape, a `^` regex anchor, or a line start. Manifest field
// objects (`dsh: {`) and type annotations are out of scope by construction.
// Idempotent: after one run the patterns no longer occur.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.cwd()
const skip = new Set(['node_modules', 'lib', 'dist', 'out', '.git'])
const extOk = /\.(ts|tsx|js|mjs|cjs|txt|json|yml|yaml|md|snap)$/
const rules = [
  [/\\ndsh: /g, '\\ncrush: '],
  [/\^dsh: /g, '^crush: '],
  [/^dsh: (?!\{)/gm, 'crush: '],
]
const files = []
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue
    const p = join(dir, entry.name)
    if (entry.isDirectory()) { walk(p); continue }
    if (!extOk.test(entry.name)) continue
    if (entry.name.startsWith('crush-postfix') || entry.name.startsWith('crush-rebrand') || entry.name.startsWith('crush-scan')) continue
    files.push(p)
  }
}

walk('.')
let changed = 0
for (const rel of files) {
  let text
  try { text = readFileSync(rel, 'utf8') } catch { continue }
  let out = text
  for (const [re, to] of rules) if (re instanceof RegExp) out = out.replace(re, to)
  if (out === text) continue
  writeFileSync(rel, out)
  changed++
  console.log('fixed', rel)
}
console.log('changed files:', changed)
