/**
 * Test-only `sessionPersistence` provider: an in-memory store the composition
 * spec mutates between collects, standing in for the JSONL backend. `slow`
 * sessions hold their open handle for a timer tick so concurrency probes see
 * overlapping activity.
 */

import type { Context } from '@deepseek-ai/cordis'

export const name = 'persistence-fixture'
export const inject: readonly string[] = []

/** One stored session log; `failOpen` makes `open` reject like an unreadable file. */
export interface StoredSession {
  readonly id: string
  readonly createdAt: number
  revision: number
  events: readonly unknown[]
  failOpen?: boolean
  slow?: boolean
}

/** The mutable store shared between this spec file and the loaded fixture. */
export const store: {
  sessions: StoredSession[]
  reads: number
  readOffsets: number[]
  active: number
  maxActive: number
} = { sessions: [], reads: 0, readOffsets: [], active: 0, maxActive: 0 }

/** Reset every probe counter and the stored logs. */
export function resetStore(): void {
  store.sessions = []
  store.reads = 0
  store.readOffsets = []
  store.active = 0
  store.maxActive = 0
}

export function apply(ctx: Context): void {
  ctx.provide('sessionPersistence', {
    async list() {
      return store.sessions.map(session => ({
        header: { id: session.id, createdAt: session.createdAt },
        revision: session.revision,
      }))
    },
    async open(id: string) {
      const session = store.sessions.find(row => row.id === id)
      if (session === undefined || session.failOpen === true) throw new Error(`fixture: no log for ${id}`)
      store.active++
      store.maxActive = Math.max(store.maxActive, store.active)
      return {
        header: { id: session.id, createdAt: session.createdAt },
        async read(offset = 0) {
          if (session.slow === true) await new Promise(resolve => setTimeout(resolve, 5))
          store.reads++
          store.readOffsets.push(offset)
          return { events: session.events.slice(offset), eventState: 'complete' as const }
        },
        async close() {
          store.active--
        },
      }
    },
  } as never)
}
