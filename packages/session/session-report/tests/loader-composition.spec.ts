/**
 * REAL-composition proof: a test-only cordis.yml booted through the vendored
 * Loader composes the session-report service over a fixture persistence
 * service; collects fold, cache by revision, re-read on revision change, and
 * count unreadable logs through the composed service.
 */

import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Include from '@deepseek-ai/cordis-plugin-include'
import SessionReportPlugin from '../src/index.ts'
import { store } from './fixtures/persistence.ts'

let root: string | undefined
let context: Context | undefined

afterEach(async () => {
  await context?.fiber.dispose()
  context = undefined
  if (root !== undefined) await rm(root, { recursive: true, force: true })
  root = undefined
  store.sessions = []
  store.reads = 0
})

async function loadYaml(lines: readonly string[]): Promise<Context> {
  root = await mkdtemp(join(tmpdir(), 'dsh-session-report-loader-'))
  const configPath = join(root, 'cordis.yml')
  await writeFile(configPath, [...lines, ''].join('\n'))

  context = new Context()
  context.baseUrl = pathToFileURL(root).href + '/'
  await context.plugin(Loader)
  context.loader.builtins.include = Include
  const modules = new Map<string, unknown>([
    ['@deepseek-ai/dsh-session-report', SessionReportPlugin],
    ['@deepseek-ai/dsh-session-report-persistence-fixture', await import('./fixtures/persistence.ts')],
  ])
  context.loader.internal = {
    version: 'v2',
    async import(specifier: string) {
      if (!modules.has(specifier)) throw new Error(`unexpected Loader import: ${specifier}`)
      return modules.get(specifier)
    },
  } as unknown as NonNullable<typeof context.loader.internal>
  await context.loader.create({
    name: 'cordis:include',
    config: { path: pathToFileURL(configPath).href },
  })
  await context.loader.await()
  return context
}

/** One minimal event envelope; the fold reads only `type`, `time`, and `data`. */
function ev(type: string, time: number, data: unknown): unknown {
  return { type, seq: 0, time, data }
}

const turnEvents = [
  ev('turn/start', 1000, { turn: 1 }),
  ev('user/message', 1100, { role: 'user', id: 'u', content: [], source: { kind: 'user' } }),
  ev('step/start', 1150, { turn: 1, step: 1 }),
  ev('assistant/message', 2000, {
    turn: 1, step: 1, usage: { inputTokens: 3, outputTokens: 2 },
    message: { role: 'assistant', id: 'a', content: [], source: { kind: 'model', provider: 'p', model: 'm' } },
    stream: [],
  }),
]

describe('real Loader composition', () => {
  it('boots the session-report row and serves folded figures over the fixture store', async () => {
    const loaded = await loadYaml([
      "- name: '@deepseek-ai/dsh-session-report-persistence-fixture'",
      "- name: '@deepseek-ai/dsh-session-report'",
    ])
    store.sessions.push({ id: 'alpha', createdAt: 900, revision: 1, events: turnEvents })

    const report = await loaded.sessionReport.collect()
    expect(report.totals).toMatchObject({ sessions: 1, unreadable: 0, turns: 1, userMessages: 1, assistantMessages: 1, llmCalls: 1 })
    expect(report.sessions[0]!.models).toEqual([{ provider: 'p', model: 'm', calls: 1 }])

    const readsAfterFirst = store.reads
    await loaded.sessionReport.collect()
    expect(store.reads).toBe(readsAfterFirst)

    store.sessions[0]!.events = [...turnEvents, ev('turn/start', 3000, { turn: 2 })]
    store.sessions[0]!.revision = 2
    const refreshed = await loaded.sessionReport.collect()
    expect(refreshed.totals.turns).toBe(2)
    expect(store.reads).toBe(readsAfterFirst + 1)
  })

  it('counts unreadable logs instead of dropping them silently', async () => {
    const loaded = await loadYaml([
      "- name: '@deepseek-ai/dsh-session-report-persistence-fixture'",
      "- name: '@deepseek-ai/dsh-session-report'",
    ])
    store.sessions.push({ id: 'broken', createdAt: 1, revision: 1, events: [], failOpen: true })
    store.sessions.push({ id: 'fine', createdAt: 2, revision: 1, events: turnEvents })

    const report = await loaded.sessionReport.collect()
    expect(report.totals).toMatchObject({ sessions: 1, unreadable: 1 })
  })
})
