// Fifth repair pass: profile-manifest name template, docs examples, and the
// session-snapshot dot-file names (producer/consumer pairs move together).
import { readFileSync, writeFileSync } from 'node:fs'

const jobs = [
  ['packages/boot/app-boot/src/profile.ts', [['`dsh-profile-${', '`crush-profile-${']]],
  ['docs/user/develop/basic/publish.md', [['dsh-profile-demo', 'crush-profile-demo']]],
  ['docs/user/develop/basic/publish.zh.md', [['dsh-profile-demo', 'crush-profile-demo']]],
  ['packages/experimental/cua-mcp/README.md', [['dsh-profile-cua-mcp', 'crush-profile-cua-mcp']]],
  ['packages/experimental/cua-mcp/README.zh.md', [['dsh-profile-cua-mcp', 'crush-profile-cua-mcp']]],
  ['packages/test-support/session-snapshot/tests/harness.spec.ts', [['.dsh-profile-patches', '.crush-profile-patches']]],
  ['packages/test-support/session-snapshot/src/launcher.ts', [['.dsh-profile-patches', '.crush-profile-patches']]],
  ['packages/test-support/session-snapshot/src/harness.ts', [['.dsh-profile-patches', '.crush-profile-patches'], ['.dsh-snapshot-stream-ready', '.crush-snapshot-stream-ready']]],
  ['snapshots/acp/cancel/replay.override.json', [['.dsh-snapshot-stream-ready', '.crush-snapshot-stream-ready']]],
  ['snapshots/acp/cancel/input.json', [['.dsh-snapshot-stream-ready', '.crush-snapshot-stream-ready']]],
]
for (const [file, pairs] of jobs) {
  const before = readFileSync(file, 'utf8')
  let text = before
  for (const [from, to] of pairs) text = text.split(from).join(to)
  if (text === before) { console.log('NO-MATCH', file); continue }
  writeFileSync(file, text)
  console.log('ok', file)
}
