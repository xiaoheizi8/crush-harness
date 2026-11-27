// Audit: error-prefix strings `dsh: ` that survived the rename inside test
// expectations and snapshots (the bulk rules protected mid-string occurrences).
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const skip = new Set(['node_modules', 'lib', 'dist', 'out', '.git'])
const extOk = /\.(ts|tsx|js|txt|json|yml|yaml|md|snap|expected)$/
const hits = []

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue
    const p = join(dir, entry.name)
    if (entry.isDirectory()) { walk(p); continue }
    if (!extOk.test(entry.name)) continue
    let text
    try { text = readFileSync(p, 'utf8') } catch { continue }
    text.split('\n').forEach((line, i) => {
      if (/dsh: /.test(line)) hits.push(`${p}:${i + 1}: ${line.trim().slice(0, 130)}`)
    })
  }
}
for (const root of process.argv.slice(2)) walk(root)
console.log(hits.slice(0, 60).join('\n'))
console.log('TOTAL', hits.length)
