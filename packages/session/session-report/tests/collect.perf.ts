/**
 * Threshold-free, built-runtime measurements of `sessionReport.collect()`:
 * cold fold, warm reuse, and incremental tail resumes over a 200-session
 * synthetic corpus, plus retained-heap probes. The persistence service is an
 * in-memory stand-in with the handle contract's `read(offset)` semantics, so
 * the numbers isolate collect orchestration and fold work; backend decode
 * cost is excluded here and tracked with its own owner.
 *
 * Run against built `lib/` from the package root:
 * `node tests/collect.perf.ts` (children re-exec with `--expose-gc`).
 */

import { spawnSync } from 'node:child_process'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import SessionReportPlugin from '@deepseek-ai/dsh-session-report'

const SESSIONS = 200
const EVENTS_PER_SESSION = 498
const TAIL_APPEND_SESSIONS = 20
const TAIL_BLOCKS = 2
const SAMPLES = 3

/** One turn block: six events folded by every report counter. */
function turnBlock(turn: number, base: number): unknown[] {
  return [
    { type: 'turn/start', seq: 0, time: base, data: { turn } },
    { type: 'user/message', seq: 0, time: base + 50, data: { role: 'user', id: `u${turn}`, content: [], source: { kind: 'user' } } },
    { type: 'step/start', seq: 0, time: base + 100, data: { turn, step: 1 } },
    {
      type: 'assistant/message', seq: 0, time: base + 900,
      data: {
        turn, step: 1, usage: { inputTokens: 800, outputTokens: 320, cacheReadTokens: 400 },
        message: { role: 'assistant', id: `a${turn}`, content: [], source: { kind: 'model', provider: 'deepseek', model: 'v4' } },
        stream: [],
      },
    },
    { type: 'tool/call', seq: 0, time: base + 950, data: { turn, step: 1, callId: `c${turn}`, name: 'read', arguments: '{}' } },
    {
      type: 'tool/result', seq: 0, time: base + 1000,
      data: { message: { role: 'tool', id: `r${turn}`, content: [], isError: false, source: { kind: 'tool', callId: `c${turn}` } } },
    },
  ]
}

function buildLog(sessionIndex: number): unknown[] {
  const events: unknown[] = []
  for (let block = 0; block < EVENTS_PER_SESSION / 6; block += 1) {
    events.push(...turnBlock(block + 1, 1_700_000_000_000 + sessionIndex * 86_400_000 + block * 4_000))
  }
  return events
}

async function measure(): Promise<Record<string, number>> {
  const logs = new Map<string, unknown[]>()
  for (let index = 0; index < SESSIONS; index += 1) {
    logs.set(`synthetic-${index}`, buildLog(index))
  }
  const ctx = new Context()
  ctx.provide('sessionPersistence', {
    async list() {
      return [...logs.entries()].map(([id, events], index) => ({
        header: { id, createdAt: 1_700_000_000_000 + index * 86_400_000 },
        revision: events.length,
      }))
    },
    async open(id: string) {
      const events = logs.get(id) ?? []
      return {
        header: { id, createdAt: 0 },
        async read(offset = 0) {
          return { events: events.slice(offset), eventState: 'complete' as const }
        },
        async close() {},
      }
    },
  } as never)
  try {
    await ctx.plugin(SessionReportPlugin, { foldConcurrency: 4 })
    const timed = async (operation: () => Promise<unknown>): Promise<number> => {
      const start = performance.now()
      await operation()
      return performance.now() - start
    }
    const gc = (globalThis as { gc?: () => void }).gc
    const heap = (): number => {
      gc?.()
      return process.memoryUsage().heapUsed
    }
    const baseHeap = heap()
    const coldMs = await timed(() => ctx.sessionReport.collect())
    const coldHeap = heap()
    const warmMs = await timed(() => ctx.sessionReport.collect())
    for (let index = 0; index < TAIL_APPEND_SESSIONS; index += 1) {
      const events = logs.get(`synthetic-${index}`)!
      for (let block = 0; block < TAIL_BLOCKS; block += 1) {
        events.push(...turnBlock(EVENTS_PER_SESSION / 6 + block + 1, 1_790_000_000_000 + index * 60_000 + block * 4_000))
      }
    }
    const tailMs = await timed(() => ctx.sessionReport.collect())
    const tailHeap = heap()
    const repeatedMs = await timed(async () => {
      for (let round = 0; round < 10; round += 1) await ctx.sessionReport.collect()
    })
    const steadyHeap = heap()
    return {
      sessions: SESSIONS,
      eventsPerSession: EVENTS_PER_SESSION,
      coldMs,
      warmMs,
      tailMs,
      repeatedMs,
      coldHeapMb: Math.round((coldHeap - baseHeap) / 1024 / 1024 * 10) / 10,
      tailHeapMb: Math.round((tailHeap - baseHeap) / 1024 / 1024 * 10) / 10,
      steadyHeapMb: Math.round((steadyHeap - baseHeap) / 1024 / 1024 * 10) / 10,
    }
  } finally {
    await ctx.fiber.dispose()
  }
}

if (process.argv[2] === '--sample') {
  process.stdout.write(JSON.stringify(await measure()) + '\n')
} else {
  const samples: Record<string, number>[] = []
  for (let sample = 0; sample < SAMPLES; sample += 1) {
    const result = spawnSync(process.execPath, ['--expose-gc', fileURLToPath(import.meta.url), '--sample'], {
      encoding: 'utf8', timeout: 120_000,
    })
    if (result.error !== undefined) throw result.error
    if (result.signal !== null || result.status !== 0) throw new Error(`measurement failed: ${result.signal ?? result.status}: ${result.stderr}`)
    samples.push(JSON.parse(result.stdout) as Record<string, number>)
  }
  const median = (pick: (sample: Record<string, number>) => number): number =>
    samples.map(pick).toSorted((a, b) => a - b)[Math.floor(samples.length / 2)]!
  process.stdout.write(JSON.stringify({
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    samples,
    medians: Object.fromEntries(['coldMs', 'warmMs', 'tailMs', 'repeatedMs', 'coldHeapMb', 'tailHeapMb', 'steadyHeapMb']
      .map(key => [key, median(sample => sample[key]!)])),
  }, null, 2) + '\n')
}
