/**
 * The session-report service: folds every stored Session's durable log into a
 * cross-session {@link SessionReportData}, resuming each session's fold from
 * the events it has already applied, and serves it over the `sessionReport`
 * Remote namespace.
 *
 * @module @deepseek-ai/dsh-session-report
 */

import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import pLimit from 'p-limit'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import type { SessionId } from '@deepseek-ai/dsh-session'
import type { SessionPersistenceRevision, SessionPersistenceSnapshot } from '@deepseek-ai/dsh-session-persistence'
import { foldReport, SessionFoldBuilder, type SessionFold } from './fold.ts'
import type { SessionReportData } from './types.ts'

export * from './types.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Cross-session activity, usage, and latency report over stored Sessions. */
    sessionReport: SessionReport
  }
}

/** Collection tunables for the session-report service. */
export interface Config {
  /** Maximum stored sessions opened and folded concurrently by one collect. */
  readonly foldConcurrency: number
}

/** Default maximum number of sessions one collect folds concurrently. */
const DEFAULT_FOLD_CONCURRENCY = 4

/** Validated session-report collection configuration. */
const Config: z<Config> = z.object({
  foldConcurrency: z.natural().min(1).max(64).default(DEFAULT_FOLD_CONCURRENCY),
})

/** One session's resumable fold state, keyed by the revision it reached. */
interface CacheEntry {
  /** Revision the cached events end at; unequal revisions may carry a new tail. */
  readonly revision: SessionPersistenceRevision
  /** Calendar zone the builder bucketed its events in. */
  readonly timeZone: string
  /** Builder holding every event applied so far, ready for a tail batch. */
  readonly builder: SessionFoldBuilder
  /** Number of logical events the builder has applied. */
  readonly applied: number
  readonly fold: SessionFold
}

/** Serve the cross-session report derived from durable Session logs. */
export class SessionReport extends TypertRemoteService {
  static inject = ['sessionPersistence']
  static Config = Config

  /** Folds keyed by session id, retained across collects and dropped on dispose with the instance. */
  private readonly cache = new Map<SessionId, CacheEntry>()

  constructor(ctx: Context, private readonly config: Config) {
    super(ctx, 'sessionReport')
  }

  /**
   * Fold every stored session visible to this process. Sessions whose log
   * cannot be opened or read are counted in `totals.unreadable` rather than
   * dropped silently. Unchanged sessions reuse their cached fold; changed
   * sessions resume from their cached prefix and read only the tail, relying on
   * the persistence seam that committed events are never rewritten.
   * @returns the complete report, stamped with the host's local time zone.
   */
  @Remote
  async collect(): Promise<SessionReportData> {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const snapshots = await this.ctx.sessionPersistence.list()
    const limit = pLimit(this.config.foldConcurrency)
    const folds: (SessionFold | undefined)[] = new Array<SessionFold | undefined>(snapshots.length).fill(undefined)
    let unreadable = 0
    await Promise.all(snapshots.map((snapshot, index) => limit(async () => {
      try {
        folds[index] = await this.foldOne(snapshot, timeZone)
      } catch (error) {
        unreadable++
        this.ctx.logger.warn(`session-report: unreadable session log: ${String(error)}`)
      }
    })))
    const listed = new Set(snapshots.map(snapshot => snapshot.header.id))
    for (const id of this.cache.keys()) {
      if (!listed.has(id)) this.cache.delete(id)
    }
    return foldReport(folds.filter((fold): fold is SessionFold => fold !== undefined), { generatedAt: Date.now(), timeZone, unreadable })
  }

  /**
   * Return one session's current fold: the cached snapshot while its revision
   * and zone are unchanged, otherwise the cached builder extended with the
   * stored tail.
   * @param snapshot - the listed session and the revision it was seen at.
   * @param timeZone - the report's calendar zone.
   * @returns the session's fold at the listed revision.
   */
  private async foldOne(snapshot: SessionPersistenceSnapshot, timeZone: string): Promise<SessionFold> {
    const id = snapshot.header.id
    const cached = this.cache.get(id)
    if (cached !== undefined && cached.revision === snapshot.revision && cached.timeZone === timeZone) {
      return cached.fold
    }
    const handle = await this.ctx.sessionPersistence.open(id, 'read')
    try {
      const resumable = cached !== undefined && cached.timeZone === timeZone
      const { events } = await handle.read(resumable ? cached.applied : 0)
      const builder = resumable ? cached.builder : new SessionFoldBuilder(snapshot.header, timeZone)
      builder.apply(events)
      const fold = builder.finish()
      this.cache.set(id, {
        revision: snapshot.revision,
        timeZone,
        builder,
        applied: (resumable ? cached.applied : 0) + events.length,
        fold,
      })
      return fold
    } finally {
      await handle.close()
    }
  }
}

export default SessionReport
