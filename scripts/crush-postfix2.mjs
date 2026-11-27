// Second repair pass: restore internal `dsh` identifiers whose point-adjacent
// references survived the bulk rename, keeping string values on the new brand.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.cwd()

const fixes = [
  ['scripts/release/families.spec.ts', [
    ["const crush = releaseFamily('crush')", "const dsh = releaseFamily('crush')"],
  ]],
  ['scripts/local-bundle-registry.ts', [
    ['const crush = member.manifest.dsh', 'const dsh = member.manifest.dsh'],
    ['if (!isRecord(crush) || !isRecord(dsh.bundle)) throw', 'if (!isRecord(dsh) || !isRecord(dsh.bundle)) throw'],
    ['const crush = manifest.dsh', 'const dsh = manifest.dsh'],
    ['if (!isRecord(crush) || !isRecord(dsh.bundle)) return []', 'if (!isRecord(dsh) || !isRecord(dsh.bundle)) return []'],
  ]],
  ['scripts/verify-client-packages.ts', [
    ['const crush = isRecord(target.manifest.dsh) ? target.manifest.dsh : undefined', 'const dsh = isRecord(target.manifest.dsh) ? target.manifest.dsh : undefined'],
    ['const crush = isRecord(manifest.dsh) ? manifest.dsh : undefined', 'const dsh = isRecord(manifest.dsh) ? manifest.dsh : undefined'],
  ]],
  ['apps/desktop/tests/core-package-set.spec.ts', [
    ["const crush = record('@deepseek-ai/dsh', 'dsh.tgz', dshBody)", "const dsh = record('@deepseek-ai/dsh', 'dsh.tgz', dshBody)"],
    ['packages: [crush, base, host],', 'packages: [dsh, base, host],'],
    ['return { root, crush, base, host }', 'return { root, dsh, base, host }'],
    ['const { root, crush, base, host } = packageSetProject()', 'const { root, dsh, base, host } = packageSetProject()'],
    ['packages: [crush, base, { ...host, version: ', 'packages: [dsh, base, { ...host, version: '],
    ['packages: [base, crush, host]', 'packages: [base, dsh, host]'],
    ["const crush = record('@deepseek-ai/dsh', 'dsh.tgz', Buffer.from('crush'))", "const dsh = record('@deepseek-ai/dsh', 'dsh.tgz', Buffer.from('crush'))"],
    ['packages: [crush, host]', 'packages: [dsh, host]'],
  ]],
  ['apps/desktop/tests/desktop-build-paths.spec.ts', [
    ["  'crush',\n", "  'dsh',\n"],
  ]],
  ['apps/desktop/tests/project-manager.spec.ts', [
    ["const crush = join(root, 'resources', 'crush')", "const dsh = join(root, 'resources', 'crush')"],
    ['{ crush })', '{ dsh })'],
    ['{ ...manager.runtime, crush }', '{ ...manager.runtime, dsh }'],
  ]],
  ['packages/boot/app-boot/tests/plugin-compatibility.spec.ts', [
    ['engines: { crush },', 'engines: { dsh },'],
  ]],
  ['packages/sdk/client/tests/launch.spec.ts', [
    ['writeFileSync(dshPath, JSON.stringify(crush))', 'writeFileSync(dshPath, JSON.stringify(dsh))'],
  ]],
]

for (const [rel, subs] of fixes) {
  const file = join(ROOT, rel)
  let text = readFileSync(file, 'utf8')
  for (const [from, to] of subs) {
    const hits = text.split(from).length - 1
    if (hits === 0) console.log(`MISS ${rel}: ${from.slice(0, 70)}`)
    text = text.split(from).join(to)
  }
  writeFileSync(file, text)
  console.log(`done ${rel}`)
}
