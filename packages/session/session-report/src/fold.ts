/**
 * Pure folds from durable Session logs to report figures. Every value derives
 * from event types, timestamps, source kinds, and model identities; message
 * content is never read, so a report cannot carry conversation text.
 *
 * @module @deepseek-ai/dsh-session-report/fold
 */

import type { AssistantStreamRecord, MessageSource } from '@deepseek-ai/dsh-llm'
import type { SessionEvent, SessionHeader } from '@deepseek-ai/dsh-session'
import type {
  SessionReportData, SessionReportDay, SessionReportHour,
  SessionReportSession, SessionReportTotals,
} from './types.ts'

/** Mutable token accumulator; assignable to the readonly wire type. */
interface UsageAccumulator {
  uncachedInputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
}

/** Mutable day accumulator; assignable to the readonly wire type. */
interface DayRow {
  date: string
  userMessages: number
  assistantMessages: number
  outputTokens: number
}

/** Mutable message-count accumulator for one hour bucket. */
interface HourRow {
  userMessages: number
  assistantMessages: number
}

/** Zero-valued token accumulator. */
function emptyUsage(): UsageAccumulator {
  return { uncachedInputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }
}

/** The recorded stream time of one timed stream record. */
function streamRecordTime(record: AssistantStreamRecord): number {
  return record.type === 'chunk' ? record.time : record.time0
}

/** The earliest stream time across a step's stream records. */
function firstStreamTime(stream: readonly AssistantStreamRecord[]): number | undefined {
  let first: number | undefined
  for (const record of stream) {
    const time = streamRecordTime(record)
    if (first === undefined || time < first) first = time
  }
  return first
}

/** Whether a user-role message entered from the human user rather than a producer. */
function isHumanSource(source: MessageSource): boolean {
  return source.kind === 'user'
}

/** Sunday-first weekday labels projected by `Intl`. */
const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

/** Local calendar projections for one IANA zone over reused `Intl` formatters. */
class CalendarProjector {
  private readonly dateFormatter: Intl.DateTimeFormat
  private readonly hourFormatter: Intl.DateTimeFormat
  private readonly weekdayFormatter: Intl.DateTimeFormat

  /** @param zone - the IANA time zone every projection resolves in. */
  constructor(zone: string) {
    this.dateFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' })
    this.hourFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hour12: false })
    this.weekdayFormatter = new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short' })
  }

  /** Local calendar date `YYYY-MM-DD` of an epoch time. */
  dayKey(time: number): string {
    return this.dateFormatter.format(new Date(time))
  }

  /** Local hour 0–23 of an epoch time. */
  hour(time: number): number {
    return Number(this.hourFormatter.format(new Date(time)))
  }

  /** Local weekday index 0–6 (Sunday first) of an epoch time. */
  weekday(time: number): number {
    const name = this.weekdayFormatter.format(new Date(time)) as (typeof WEEKDAY_NAMES)[number]
    return WEEKDAY_NAMES.indexOf(name)
  }
}

/** Local calendar date `YYYY-MM-DD` of an epoch time in the report zone. */
export function localDate(time: number, zone: string): string {
  return new CalendarProjector(zone).dayKey(time)
}

/** One session's fold: its report row plus its contribution to the day buckets. */
export interface SessionFold {
  /** The per-session figures, including its hour and weekday buckets. */
  readonly session: SessionReportSession
  /** Per-day message counts, oldest first. */
  readonly days: readonly SessionReportDay[]
}

/**
 * Resumable fold of one stored Session. Events are applied in sequence order,
 * in any number of batches; {@link finish} snapshots the figures so far while
 * the builder stays open to a later tail batch. Only counters and bucket maps
 * are retained — never events and never message content.
 */
export class SessionFoldBuilder {
  private readonly usage = emptyUsage()
  private readonly models = new Map<string, { provider: string; model: string; calls: number }>()
  private readonly stepStarts = new Map<string, number>()
  private readonly callStarts = new Map<string, number>()
  private readonly userTurns = new Set<number>()
  private readonly days = new Map<string, DayRow>()
  private readonly hourBuckets = new Map<number, HourRow>()
  private readonly weekdays = new Map<number, number>()
  private turns = 0
  private userMessages = 0
  private injectedMessages = 0
  private assistantMessages = 0
  private toolCalls = 0
  private toolFailures = 0
  private llmCalls = 0
  private llmMs = 0
  private toolMs = 0
  private ttftMs = 0
  private ttftSteps = 0
  private decodeMs = 0
  private decodeTokens = 0
  private firstActiveAt: number | undefined
  private lastActiveAt: number | undefined
  private curTurn = 0
  private readonly calendar: CalendarProjector

  /** @param header - the stored session header supplying id and creation time. @param timeZone - IANA zone for the calendar buckets. */
  constructor(
    private readonly header: Pick<SessionHeader, 'id' | 'createdAt'>,
    timeZone: string,
  ) {
    this.calendar = new CalendarProjector(timeZone)
  }

  /** Add one message event to the calendar buckets. */
  private bucket(time: number, human: boolean, outputTokens: number): void {
    const date = this.calendar.dayKey(time)
    const day = this.days.get(date) ?? { date, userMessages: 0, assistantMessages: 0, outputTokens: 0 }
    if (human) day.userMessages++
    else { day.assistantMessages++; day.outputTokens += outputTokens }
    this.days.set(date, day)
    const hour = this.calendar.hour(time)
    const hourRow = this.hourBuckets.get(hour) ?? { userMessages: 0, assistantMessages: 0 }
    if (human) hourRow.userMessages++
    else hourRow.assistantMessages++
    this.hourBuckets.set(hour, hourRow)
    const weekday = this.calendar.weekday(time)
    this.weekdays.set(weekday, (this.weekdays.get(weekday) ?? 0) + 1)
  }

  /**
   * Fold one batch of events; each batch MUST continue the previously applied
   * sequence, so applying the stored log's tail resumes an earlier batch.
   * @param events - the events to apply, in sequence order.
   */
  apply(events: readonly SessionEvent[]): void {
    for (const event of events) {
      if (this.firstActiveAt === undefined || event.time < this.firstActiveAt) this.firstActiveAt = event.time
      if (this.lastActiveAt === undefined || event.time > this.lastActiveAt) this.lastActiveAt = event.time
      switch (event.type) {
        case 'turn/start':
          this.turns++
          this.curTurn = event.data.turn
          break
        case 'step/start':
          this.stepStarts.set(`${event.data.turn}:${event.data.step}`, event.time)
          break
        case 'user/message':
          if (isHumanSource(event.data.source)) {
            this.userMessages++
            this.userTurns.add(this.curTurn)
            this.bucket(event.time, true, 0)
          } else this.injectedMessages++
          break
        case 'assistant/message': {
          this.assistantMessages++
          this.bucket(event.time, false, event.data.usage?.outputTokens ?? 0)
          const { turn, step, message, stream, usage: messageUsage } = event.data
          const start = this.stepStarts.get(`${turn}:${step}`)
          if (start !== undefined && event.time >= start) {
            this.llmMs += event.time - start
            this.stepStarts.delete(`${turn}:${step}`)
            const first = firstStreamTime(stream)
            if (first !== undefined && first >= start) {
              this.ttftMs += first - start
              this.ttftSteps++
              if (messageUsage?.outputTokens && event.time >= first) {
                this.decodeMs += event.time - first
                this.decodeTokens += messageUsage.outputTokens
              }
            }
          }
          if (messageUsage) {
            this.llmCalls++
            this.usage.uncachedInputTokens += messageUsage.inputTokens
            this.usage.outputTokens += messageUsage.outputTokens
            this.usage.cacheReadTokens += messageUsage.cacheReadTokens ?? 0
            this.usage.cacheWriteTokens += messageUsage.cacheWriteTokens ?? 0
          }
          const source = message.source
          const key = `${source.provider}/${source.model}`
          const row = this.models.get(key) ?? { provider: source.provider, model: source.model, calls: 0 }
          row.calls++
          this.models.set(key, row)
          break
        }
        case 'tool/call':
          this.toolCalls++
          this.callStarts.set(event.data.callId, event.time)
          break
        case 'tool/result': {
          if (event.data.message.isError === true) this.toolFailures++
          const source = event.data.message.source
          const start = this.callStarts.get(source.callId)
          if (start !== undefined && event.time >= start) {
            this.toolMs += event.time - start
            this.callStarts.delete(source.callId)
          }
          break
        }
        default:
          break
      }
    }
  }

  /**
   * Snapshot the figures accumulated so far. The returned fold is fully
   * detached: later {@link apply} calls never mutate it.
   * @returns the session's fold.
   */
  finish(): SessionFold {
    const hours: SessionReportHour[] = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      userMessages: this.hourBuckets.get(hour)?.userMessages ?? 0,
      assistantMessages: this.hourBuckets.get(hour)?.assistantMessages ?? 0,
    }))
    const weekdayAt = (index: 0 | 1 | 2 | 3 | 4 | 5 | 6): number => this.weekdays.get(index) ?? 0
    const weekdayCounts: SessionReportSession['weekdays'] = [
      weekdayAt(0), weekdayAt(1), weekdayAt(2), weekdayAt(3), weekdayAt(4), weekdayAt(5), weekdayAt(6),
    ]
    return {
      session: {
        id: this.header.id,
        createdAt: this.header.createdAt,
        firstActiveAt: this.firstActiveAt ?? this.header.createdAt,
        lastActiveAt: this.lastActiveAt ?? this.header.createdAt,
        turns: this.turns,
        turnsUserStarted: this.userTurns.size,
        userMessages: this.userMessages,
        injectedMessages: this.injectedMessages,
        assistantMessages: this.assistantMessages,
        toolCalls: this.toolCalls,
        toolFailures: this.toolFailures,
        llmCalls: this.llmCalls,
        usage: { ...this.usage },
        models: [...this.models.values()].map(row => ({ ...row }))
          .sort((a, b) => b.calls - a.calls || a.model.localeCompare(b.model)),
        llmMs: this.llmMs,
        toolMs: this.toolMs,
        ttftMs: this.ttftMs,
        ttftSteps: this.ttftSteps,
        decodeMs: this.decodeMs,
        decodeTokens: this.decodeTokens,
        hours,
        weekdays: weekdayCounts,
      },
      days: [...this.days.values()].map(day => ({ ...day })).sort((a, b) => a.date.localeCompare(b.date)),
    }
  }
}

/**
 * Fold one stored Session's events into its report row and bucket counts.
 * @param header - the stored session header supplying id and creation time.
 * @param events - the complete validated event log, in sequence order.
 * @param timeZone - IANA zone for the calendar buckets.
 * @returns the session's fold.
 */
export function foldSession(header: Pick<SessionHeader, 'id' | 'createdAt'>, events: readonly SessionEvent[], timeZone: string): SessionFold {
  const builder = new SessionFoldBuilder(header, timeZone)
  builder.apply(events)
  return builder.finish()
}

/** Consecutive-day streaks over a set of `YYYY-MM-DD` keys, ending at `today`. */
function streaks(dayKeys: ReadonlySet<string>, today: string): SessionReportData['streak'] {
  const sorted = [...dayKeys].sort()
  let longest = 0, run = 0, previous: string | undefined
  for (const key of sorted) {
    run = previous !== undefined && Date.parse(key) - Date.parse(previous) === 86400000 ? run + 1 : 1
    if (run > longest) longest = run
    previous = key
  }
  let current = 0
  for (let day = today; dayKeys.has(day); day = new Date(Date.parse(day + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10)) current++
  return { current, longest }
}

/** Options for {@link foldReport}. */
export interface FoldReportOptions {
  /** Wall time to stamp the report with, epoch milliseconds. */
  readonly generatedAt: number
  /** IANA time zone the calendar buckets were computed in. */
  readonly timeZone: string
  /** Sessions whose logs could not be read or folded, counted in `totals.unreadable`. */
  readonly unreadable?: number
}

/**
 * Merge per-session folds into the complete report.
 * @param folds - one fold per readable session, in any order.
 * @param options - generation stamp, bucketing zone, and unreadable count.
 * @returns the report payload.
 */
export function foldReport(folds: readonly SessionFold[], options: FoldReportOptions): SessionReportData {
  const { generatedAt, timeZone } = options
  const sessions = folds.map(fold => fold.session).sort((a, b) => b.createdAt - a.createdAt)
  const dayMap = new Map<string, DayRow>()
  for (const fold of folds) {
    for (const day of fold.days) {
      const merged = dayMap.get(day.date) ?? { date: day.date, userMessages: 0, assistantMessages: 0, outputTokens: 0 }
      merged.userMessages += day.userMessages
      merged.assistantMessages += day.assistantMessages
      merged.outputTokens += day.outputTokens
      dayMap.set(day.date, merged)
    }
  }
  const hours = Array.from({ length: 24 }, (_, hour) => {
    let userMessages = 0
    let assistantMessages = 0
    for (const fold of folds) {
      for (const row of fold.session.hours) {
        if (row.hour !== hour) continue
        userMessages += row.userMessages
        assistantMessages += row.assistantMessages
      }
    }
    return { hour, userMessages, assistantMessages }
  })
  const weekdayTotal = (index: 0 | 1 | 2 | 3 | 4 | 5 | 6): number =>
    folds.reduce((total, fold) => total + fold.session.weekdays[index], 0)
  const totals = {
    sessions: sessions.length,
    unreadable: options.unreadable ?? 0,
    turns: 0, turnsUserStarted: 0, userMessages: 0, injectedMessages: 0,
    assistantMessages: 0, toolCalls: 0, toolFailures: 0, llmCalls: 0,
    llmMs: 0, toolMs: 0, ttftMs: 0, ttftSteps: 0, decodeMs: 0, decodeTokens: 0,
    ...emptyUsage(),
  }
  for (const session of sessions) {
    totals.turns += session.turns
    totals.turnsUserStarted += session.turnsUserStarted
    totals.userMessages += session.userMessages
    totals.injectedMessages += session.injectedMessages
    totals.assistantMessages += session.assistantMessages
    totals.toolCalls += session.toolCalls
    totals.toolFailures += session.toolFailures
    totals.llmCalls += session.llmCalls
    totals.llmMs += session.llmMs
    totals.toolMs += session.toolMs
    totals.ttftMs += session.ttftMs
    totals.ttftSteps += session.ttftSteps
    totals.decodeMs += session.decodeMs
    totals.decodeTokens += session.decodeTokens
    totals.uncachedInputTokens += session.usage.uncachedInputTokens
    totals.outputTokens += session.usage.outputTokens
    totals.cacheReadTokens += session.usage.cacheReadTokens
    totals.cacheWriteTokens += session.usage.cacheWriteTokens
  }
  return {
    generatedAt,
    timeZone,
    sessions,
    days: [...dayMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
    hours,
    weekdays: [
      weekdayTotal(0), weekdayTotal(1), weekdayTotal(2), weekdayTotal(3),
      weekdayTotal(4), weekdayTotal(5), weekdayTotal(6),
    ],
    streak: streaks(new Set(dayMap.keys()), localDate(generatedAt, timeZone)),
    totals: totals satisfies SessionReportTotals,
  }
}
