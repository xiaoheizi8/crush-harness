// One-shot repairs after the bulk rebrand: package-directory strings and an audit report.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = process.cwd()

const fixes = [
  ['apps/desktop/tests/development-project.spec.ts', [
    ["join(dependencies, '@deepseek-ai', 'crush')", "join(dependencies, '@deepseek-ai', 'dsh')"],
    ["join(project, 'node_modules', '@deepseek-ai', 'crush')", "join(project, 'node_modules', '@deepseek-ai', 'dsh')"],
  ]],
  ['packages/boot/plugin-manager/tests/official-install-target.spec.ts', [
    ["'@deepseek-ai', 'crush'", "'@deepseek-ai', 'dsh'"],
  ]],
  ['packages/boot/app-boot/tests/profile-resolution.spec.ts', [
    ["'@deepseek-ai', 'crush'", "'@deepseek-ai', 'dsh'"],
  ]],
  ['packages/boot/app-boot/tests/linked-resolution-matrix.spec.ts', [
    ["'@deepseek-ai', 'crush'", "'@deepseek-ai', 'dsh'"],
  ]],
  ['apps/cli/tests/desktop-host.e2e.ts', [
    ["join(modules, 'crush', 'package.json')", "join(modules, 'dsh', 'package.json')"],
    ["join(modules, 'crush', 'profile-boot.js')", "join(modules, 'dsh', 'profile-boot.js')"],
  ]],
]

for (const [rel, subs] of fixes) {
  const file = join(ROOT, rel)
  let text = readFileSync(file, 'utf8')
  let count = 0
  for (const [from, to] of subs) {
    const hits = text.split(from).length - 1
    text = text.split(from).join(to)
    count += hits
  }
  writeFileSync(file, text)
  console.log(`fixed ${rel}: ${count} replacements`)
}

const SKIP = new Set(['node_modules', '.git', 'dist', 'out', 'build', '.agents', '.pnpm-store', 'vendor', 'coverage'])
const files = []
;(function collect(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    if (entry.isDirectory()) { if (!SKIP.has(entry.name)) collect(p) }
    else if (/\.(ts|tsx|js|mjs|cjs|yml|yaml)$/.test(entry.name)) files.push(p)
  }
})(ROOT)

let report = 0
for (const p of files) {
  const lines = readFileSync(p, 'utf8').split('\n')
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/['"]crush[\\/]/)
    if (m) { console.log(`PATHSEG ${relative(ROOT, p)}:${i + 1}: ${lines[i].trim().slice(0, 140)}`); report++ }
  }
}
console.log(`path-segment audit hits: ${report}`)

let quoted = 0
for (const p of files) {
  const lines = readFileSync(p, 'utf8').split('\n')
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/(?<![\w)\]]\[\s*)['"]dsh['"](?![.:])/g)
    if (m) { console.log(`QUOTED-DASH ${relative(ROOT, p)}:${i + 1}: ${lines[i].trim().slice(0, 140)}`); quoted++ }
  }
}
console.log(`remaining quoted 'dsh' literals: ${quoted}`)
