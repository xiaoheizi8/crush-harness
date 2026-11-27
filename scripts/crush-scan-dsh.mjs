// Audit: list bare `dsh` word tokens that survived the rebrand under a subtree,
// excluding package names, dotted refs, and env/identifier forms.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = process.argv[2] ?? '.'
const skip = new Set(['node_modules', 'lib', 'dist', 'out', '.git', 'screenshots'])
const extOk = /\.(ts|tsx|js|mjs|cjs|ps1|sh|json|yml|yaml|md|cmd|txt)$/
const hits = []

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue
    const p = join(dir, entry.name)
    if (entry.isDirectory()) { walk(p); continue }
    if (!extOk.test(entry.name) && !/^(dsh|crush)$/.test(entry.name)) continue
    let text
    try { text = readFileSync(p, 'utf8') } catch { continue }
    text.split('\n').forEach((line, i) => {
      const scrubbed = line
        .replace(/@deepseek-ai\/dsh[-\w]*/g, '@@')
        .replace(/dsh[-\w]*\.(cmd|sh|ts|js|json|ya?ml|patch)/g, '@@')
        .replace(/\b[a-zA-Z_$]*dsh[a-zA-Z_$]*\b/g, '@@')
        .replace(/\/\.dsh\b/g, '@@')
        .replace(/dsh\/[\w-]+/g, '@@')
        .replace(/\.dsh\b/g, '@@')
        .replace(/dsh:/g, '@@')
      if (/(?<![@\w/.-])dsh(?![\w/@.-])/.test(scrubbed) || /bin\/dsh(?![\w-])/.test(line)) {
        hits.push(`${p}:${i + 1}: ${line.trim().slice(0, 150)}`)
      }
    })
  }
}
walk(root)
console.log(hits.join('\n'))
console.log('TOTAL', hits.length)
