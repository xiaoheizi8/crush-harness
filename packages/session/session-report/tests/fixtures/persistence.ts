/**
 * Test-only `sessionPersistence` provider: an in-memory store the composition
 * spec mutates between collects, standing in for the JSONL backend.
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
}

/** The mutable store shared between this spec file and the loaded fixture. */
export const store: { sessions: StoredSession[]; reads: number } = { sessions: [], reads: 0 }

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
      return {
        header: { id: session.id, createdAt: session.createdAt },
        async read() {
          store.reads++
          return { events: session.events, eventState: 'complete' as const }
        },
        async close() {},
      }
    },
  } as never)
}
