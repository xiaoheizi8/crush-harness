/**
 * The session-report service: folds every stored Session's durable log into a
 * cross-session {@link SessionReportData}, cached per session by storage
 * revision, and serves it over the `sessionReport` Remote namespace.
 *
 * @module @deepseek-ai/dsh-session-report
 */

import type { Context } from '@deepseek-ai/cordis'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import type { SessionPersistenceRevision } from '@deepseek-ai/dsh-session-persistence'
import { foldReport, foldSession, type SessionFold } from './fold.ts'
import type { SessionReportData } from './types.ts'

export * from './fold.ts'
export * from './types.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Cross-session activity, usage, and latency report over stored Sessions. */
    sessionReport: SessionReport
  }
}

/** One cached session fold with the storage revision it was folded at. */
interface CacheEntry {
  /** Revision the fold was read at; unequal revisions may be stale. */
  readonly revision: SessionPersistenceRevision
  readonly fold: SessionFold
}

/** Serve the cross-session report derived from durable Session logs. */
export class SessionReport extends TypertRemoteService {
  static inject = ['sessionPersistence']

  /** Folds keyed by session id, retained across collects and dropped on dispose with the instance. */
  private readonly cache = new Map<string, CacheEntry>()

  constructor(ctx: Context) {
    super(ctx, 'sessionReport')
  }

  /**
   * Fold every stored session visible to this process. Sessions whose log
   * cannot be opened or read are counted in `totals.unreadable` rather than
   * dropped silently. Unchanged sessions reuse their cached fold.
   * @returns the complete report, stamped with the host's local time zone.
   */
  @Remote
  async collect(): Promise<SessionReportData> {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const snapshots = await this.ctx.sessionPersistence.list()
    const folds: SessionFold[] = []
    let unreadable = 0
    for (const snapshot of snapshots) {
      const cached = this.cache.get(snapshot.header.id)
      if (cached !== undefined && cached.revision === snapshot.revision) {
        folds.push(cached.fold)
        continue
      }
      try {
        const handle = await this.ctx.sessionPersistence.open(snapshot.header.id, 'read')
        try {
          const { events } = await handle.read()
          const fold = foldSession(snapshot.header, events, timeZone)
          this.cache.set(snapshot.header.id, { revision: snapshot.revision, fold })
          folds.push(fold)
        } finally {
          await handle.close()
        }
      } catch (error) {
        unreadable++
        this.ctx.logger.warn(`session-report: unreadable session log: ${String(error)}`)
      }
    }
    return foldReport(folds, { generatedAt: Date.now(), timeZone, unreadable })
  }
}

export default SessionReport
