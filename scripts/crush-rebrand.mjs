// One-shot fork rebrand: DeepSeek Harness product surfaces -> Crush.
//
// Renames user-visible and model-visible literals consistently across the
// source plane: the `DSH_` environment prefix, the `~/.dsh` home directory,
// the `dsh` command word in strings and docs, the `DeepSeek Harness` / `DSH`
// display name, and the `deepseek-harness` slug. Internal package names
// (`@deepseek-ai/dsh-*`), manifest field keys (`dsh: {...}`), and code
// identifiers that are not user-visible stay untouched.
//
// Usage: node scripts/crush-rebrand.mjs [--apply]
// Without --apply it reports per-rule match counts and the files it would
// change.

import { readdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { argv, cwd, exit, stdout } from 'node:process'

const ROOT = join(import.meta.dirname, '..')
const APPLY = argv.includes('--apply')

/** Directory names never walked. */
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'out', 'build', '.agents', '.pnpm-store', 'coverage', '.vscode', '.idea'])
/** Top-level path prefixes excluded wholesale (relative, posix separators). */
const SKIP_PATHS = new Set(['LICENSE', 'THIRD_PARTY_NOTICES.md', 'pnpm-lock.yaml', 'vendor', '.agents', 'scripts/crush-rebrand.mjs'])
/** Built type/bundle outputs that regenerate from src. */
function isGenerated(rel) {
  return rel.split('/').includes('lib') && rel.startsWith('packages/') || rel.startsWith('native/system/node_modules')
}
/** Extensions treated as text. */
const TEXT_EXT = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.mjs', '.cjs', '.jsx', '.json', '.yml', '.yaml', '.md', '.html', '.css', '.scss', '.toml', '.py', '.txt', '.svg', '.ps1', '.sh', '.bash', '.zsh', '.nu'])
const NO_EXT_NAMES = new Set(['Makefile', 'Dockerfile', 'LICENSE.fork', '.gitignore', '.gitattributes', '.editorconfig', '.rgignore', '.npmrc', '.jscpd.json'])

/** Ordered common rules: apply to every text file class. */
const COMMON = [
  ['repo-url-rewrite', /deepseek-ai\/deepseek-harness/g, 'xiaoheizi8/crush-harness'],
  ['env-prefix', /DSH_/g, 'CRUSH_'],
  ['product-phrase', /DeepSeek Harness/g, 'Crush Harness'],
  ['product-abbrev', /\bDSH\b/g, 'Crush'],
  ['home-dir', /(?<=[/'"\\])\.dsh(?![\w-])/g, '.crush'],
  ['slug', /deepseek-harness/g, 'crush-harness'],
]

/** Word rules for code/markdown/yaml; not applied to .json. */
const CODE = [
  // Path-segment values like 'dsh/' or 'dsh\' name the packaged runtime
  // folder the renamed bin produces; the quote must sit directly before the
  // word so specifiers such as @deepseek-ai/dsh/lib stay.
  ['path-segment', /(['"])dsh(?=[/\\])/g, '$1crush'],
  // Full quoted 'dsh' literals are the command word — except bracket property
  // reads (manifest['dsh']) and quoted object keys ('dsh':).
  ['quoted-bin', /(?<![\w)\]]\[\s*)(['"`])dsh\1(?![.:])/g, '$1crush$1'],
  // Error-message prefixes such as `dsh: profile startup failed`.
  ['error-prefix', /(?<=['"`])dsh(?=: )/g, 'crush'],
  // Trailing punctuation that continues an identifier, specifier, manifest
  // field reference, regex alternative, or npm alias keeps the word intact.
  ['command-word', /(?<![@\w./:-])dsh(?![\w:/@|?"\\-])(?!\.[a-zA-Z])/g, 'crush'],
]

const perRule = new Map()
const changedFiles = []
const skippedKeyFiles = new Set()

function classify(rel) {
  const ext = rel.slice(rel.lastIndexOf('.'))
  if (rel.endsWith('.json')) return 'json'
  if (TEXT_EXT.has(ext) || NO_EXT_NAMES.has(rel.split('/').pop())) return 'code'
  return null
}

async function* walk(dir) {
  const stack = [dir]
  while (stack.length > 0) {
    const current = stack.pop()
    let entries
    try { entries = await readdir(current, { withFileTypes: true }) } catch { continue }
    for (const entry of entries) {
      const abs = join(current, entry.name)
      const rel = relative(ROOT, abs).split(sep).join('/')
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue
        if (SKIP_PATHS.has(rel)) continue
        stack.push(abs)
        continue
      }
      if (!entry.isFile()) continue
      if (SKIP_PATHS.has(rel) || isGenerated(rel)) continue
      yield { abs, rel }
    }
  }
}

async function main() {
  const diffIndex = argv.indexOf('--diff')
  if (diffIndex !== -1) {
    const rel = argv[diffIndex + 1]
    const raw = await readFile(join(ROOT, rel), 'utf8')
    const rules = rel.endsWith('.json') ? COMMON : [...COMMON, ...CODE]
    let text = raw
    for (const [, pattern, replacement] of rules) text = text.replace(pattern, replacement)
    const before = raw.split('\n')
    const after = text.split('\n')
    for (let i = 0; i < before.length; i++) {
      if (before[i] !== after[i]) stdout.write(`- ${before[i]}\n+ ${after[i]}\n`)
    }
    return
  }
  for await (const { abs, rel } of walk(ROOT)) {
    let raw
    try { raw = await readFile(abs, 'utf8') } catch { continue }
    if (!raw.includes('dsh') && !raw.includes('DSH') && !raw.includes('DeepSeek Harness')) continue
    const kind = classify(rel)
    if (kind === null) continue
    const rules = kind === 'code' ? [...COMMON, ...CODE] : COMMON
    let text = raw
    let touched = false
    for (const [name, pattern, replacement] of rules) {
      const hits = text.match(pattern)
      if (hits === null) continue
      perRule.set(name, (perRule.get(name) ?? 0) + hits.length)
      text = text.replace(pattern, replacement)
      touched = true
    }
    if (kind === 'json' && /(^|[\s,{])"dsh"\s*:/.test(text)) skippedKeyFiles.add(rel)
    if (touched && text !== raw) {
      changedFiles.push(rel)
      if (APPLY) await writeFile(abs, text, 'utf8')
    }
  }
  const label = APPLY ? 'applied' : 'dry-run'
  stdout.write(`${label}: ${changedFiles.length} files\n`)
  for (const [name, count] of [...perRule].sort((a, b) => b[1] - a[1])) stdout.write(`  ${name.padEnd(16)} ${count}\n`)
  stdout.write(`json files keeping a "dsh": manifest key: ${skippedKeyFiles.size}\n`)
  for (const f of [...skippedKeyFiles].slice(0, 40)) stdout.write(`  key ${f}\n`)
  if (!APPLY && changedFiles.length > 0) {
    stdout.write('\nsample changed files:\n')
    for (const f of changedFiles.slice(0, 30)) stdout.write(`  ${f}\n`)
  }
  if (changedFiles.length === 0) exit(1)
}

await main()
