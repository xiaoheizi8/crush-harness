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

/** Local calendar date `YYYY-MM-DD` of an epoch time in the report zone. */
export function localDate(time: number, zone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(time))
}

/** Local hour 0–23 of an epoch time in the report zone. */
function localHour(time: number, zone: string): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hour12: false }).format(new Date(time)))
}

/** Local weekday index 0–6 (Sunday first) of an epoch time in the report zone. */
function localWeekday(time: number, zone: string): number {
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
  const name = new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short' }).format(new Date(time)) as (typeof names)[number]
  return names.indexOf(name)
}

/** One session's fold: its report row plus its contribution to the day buckets. */
export interface SessionFold {
  /** The per-session figures, including its hour and weekday buckets. */
  readonly session: SessionReportSession
  /** Per-day message counts, oldest first. */
  readonly days: readonly SessionReportDay[]
}

/**
 * Fold one stored Session's events into its report row and bucket counts.
 * @param header - the stored session header supplying id and creation time.
 * @param events - the complete validated event log, in sequence order.
 * @param timeZone - IANA zone for the calendar buckets.
 * @returns the session's fold.
 */
export function foldSession(header: Pick<SessionHeader, 'id' | 'createdAt'>, events: readonly SessionEvent[], timeZone: string): SessionFold {
  const usage = emptyUsage()
  const models = new Map<string, { provider: string; model: string; calls: number }>()
  const stepStarts = new Map<string, number>()
  const callStarts = new Map<string, number>()
  const userTurns = new Set<number>()
  const days = new Map<string, DayRow>()
  const hourBuckets = new Map<number, HourRow>()
  const weekdays = new Map<number, number>()
  let turns = 0, userMessages = 0, injectedMessages = 0, assistantMessages = 0
  let toolCalls = 0, toolFailures = 0, llmCalls = 0
  let llmMs = 0, toolMs = 0, ttftMs = 0, ttftSteps = 0, decodeMs = 0, decodeTokens = 0
  let firstActiveAt: number | undefined, lastActiveAt: number | undefined
  let curTurn = 0
  /** Add one message event to the calendar buckets. */
  const bucket = (time: number, human: boolean, outputTokens: number): void => {
    const date = localDate(time, timeZone)
    const day = days.get(date) ?? { date, userMessages: 0, assistantMessages: 0, outputTokens: 0 }
    if (human) day.userMessages++
    else { day.assistantMessages++; day.outputTokens += outputTokens }
    days.set(date, day)
    const hour = localHour(time, timeZone)
    const hourRow = hourBuckets.get(hour) ?? { userMessages: 0, assistantMessages: 0 }
    if (human) hourRow.userMessages++
    else hourRow.assistantMessages++
    hourBuckets.set(hour, hourRow)
    const weekday = localWeekday(time, timeZone)
    weekdays.set(weekday, (weekdays.get(weekday) ?? 0) + 1)
  }
  for (const event of events) {
    if (firstActiveAt === undefined || event.time < firstActiveAt) firstActiveAt = event.time
    if (lastActiveAt === undefined || event.time > lastActiveAt) lastActiveAt = event.time
    switch (event.type) {
      case 'turn/start':
        turns++
        curTurn = event.data.turn
        break
      case 'step/start':
        stepStarts.set(`${event.data.turn}:${event.data.step}`, event.time)
        break
      case 'user/message':
        if (isHumanSource(event.data.source)) {
          userMessages++
          userTurns.add(curTurn)
          bucket(event.time, true, 0)
        } else injectedMessages++
        break
      case 'assistant/message': {
        assistantMessages++
        bucket(event.time, false, event.data.usage?.outputTokens ?? 0)
        const { turn, step, message, stream, usage: messageUsage } = event.data
        const start = stepStarts.get(`${turn}:${step}`)
        if (start !== undefined && event.time >= start) {
          llmMs += event.time - start
          stepStarts.delete(`${turn}:${step}`)
          const first = firstStreamTime(stream)
          if (first !== undefined && first >= start) {
            ttftMs += first - start
            ttftSteps++
            if (messageUsage?.outputTokens && event.time >= first) {
              decodeMs += event.time - first
              decodeTokens += messageUsage.outputTokens
            }
          }
        }
        if (messageUsage) {
          llmCalls++
          usage.uncachedInputTokens += messageUsage.inputTokens
          usage.outputTokens += messageUsage.outputTokens
          usage.cacheReadTokens += messageUsage.cacheReadTokens ?? 0
          usage.cacheWriteTokens += messageUsage.cacheWriteTokens ?? 0
        }
        const source = message.source
        const key = `${source.provider}/${source.model}`
        const row = models.get(key) ?? { provider: source.provider, model: source.model, calls: 0 }
        row.calls++
        models.set(key, row)
        break
      }
      case 'tool/call':
        toolCalls++
        callStarts.set(event.data.callId, event.time)
        break
      case 'tool/result': {
        if (event.data.message.isError === true) toolFailures++
        const source = event.data.message.source
        const start = callStarts.get(source.callId)
        if (start !== undefined && event.time >= start) {
          toolMs += event.time - start
          callStarts.delete(source.callId)
        }
        break
      }
      default:
        break
    }
  }
  const hours: SessionReportHour[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    userMessages: hourBuckets.get(hour)?.userMessages ?? 0,
    assistantMessages: hourBuckets.get(hour)?.assistantMessages ?? 0,
  }))
  const weekdayAt = (index: 0 | 1 | 2 | 3 | 4 | 5 | 6): number => weekdays.get(index) ?? 0
  const weekdayCounts: SessionReportSession['weekdays'] = [
    weekdayAt(0), weekdayAt(1), weekdayAt(2), weekdayAt(3), weekdayAt(4), weekdayAt(5), weekdayAt(6),
  ]
  return {
    session: {
      id: header.id,
      createdAt: header.createdAt,
      firstActiveAt: firstActiveAt ?? header.createdAt,
      lastActiveAt: lastActiveAt ?? header.createdAt,
      turns,
      turnsUserStarted: userTurns.size,
      userMessages,
      injectedMessages,
      assistantMessages,
      toolCalls,
      toolFailures,
      llmCalls,
      usage,
      models: [...models.values()].sort((a, b) => b.calls - a.calls || a.model.localeCompare(b.model)),
      llmMs,
      toolMs,
      ttftMs,
      ttftSteps,
      decodeMs,
      decodeTokens,
      hours,
      weekdays: weekdayCounts,
    },
    days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
  }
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
