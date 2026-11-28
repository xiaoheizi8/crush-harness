/**
 * Pure range-filtered view of a session report, mirroring the CLI report's
 * range semantics: sessions overlap the window by their last activity, days
 * by their calendar end, and every figure below recomputes from the
 * filtered set instead of scaling a pre-aggregate.
 *
 * @module @deepseek-ai/dsh-client-ui-stats/derive
 */

import type { SessionReportData } from '@deepseek-ai/dsh-session-report/types'

/** Range tab identifiers: trailing days, or the whole history. */
export type StatsRange = '7' | '30' | 'all'

/** One calendar day of the heatmap and trend, with message totals. */
export interface StatsDayView {
  /** Local calendar date, `YYYY-MM-DD`. */
  readonly date: string
  /** Human messages that day. */
  readonly userMessages: number
  /** Assistant messages that day. */
  readonly assistantMessages: number
  /** Both kinds summed; the heatmap's intensity value. */
  readonly total: number
  /** Output tokens reported that day. */
  readonly outputTokens: number
}

/** Hour-of-day bucket pooled over the filtered sessions. */
export interface StatsHourView {
  /** Local hour, 0–23. */
  readonly hour: number
  /** Human messages in this hour. */
  readonly userMessages: number
  /** Assistant messages in this hour. */
  readonly assistantMessages: number
}

/** Model share entry merged across the filtered sessions. */
export interface StatsModelView {
  /** `provider/model` identity. */
  readonly key: string
  /** Usage-carrying calls of this pair. */
  readonly calls: number
}

/** Token totals of the filtered view. */
export interface StatsUsageView {
  /** Input tokens not served by the provider cache. */
  readonly uncachedInputTokens: number
  /** Tokens produced by the model. */
  readonly outputTokens: number
  /** Input tokens served from the provider cache. */
  readonly cacheReadTokens: number
  /** Input tokens written into the provider cache. */
  readonly cacheWriteTokens: number
}

/** The complete derived page view of one report and range. */
export interface StatsView {
  /** Sessions overlapping the window. */
  readonly sessions: number
  /** Days carrying counted messages. */
  readonly days: readonly StatsDayView[]
  /** Consecutive active-day runs ending at the newest counted day. */
  readonly streak: { readonly current: number; readonly longest: number }
  /** Summed usage over the filtered sessions. */
  readonly usage: StatsUsageView
  /** All 24 hours in order. */
  readonly hours: readonly StatsHourView[]
  /** Message counts per weekday, index 0 = Sunday. */
  readonly weekdays: readonly [number, number, number, number, number, number, number]
  /** Model shares, highest calls first. */
  readonly models: readonly StatsModelView[]
  readonly userMessages: number
  readonly assistantMessages: number
  readonly injectedMessages: number
  readonly turns: number
  /** Turns opened by the human user. */
  readonly turnsUserStarted: number
  /** Turns opened by any other producer. */
  readonly turnsOtherStarted: number
  readonly toolCalls: number
  readonly toolFailures: number
  readonly toolMs: number
  readonly llmCalls: number
  readonly llmMs: number
  readonly ttftMs: number
  readonly ttftSteps: number
  readonly decodeMs: number
  readonly decodeTokens: number
}

const DAY_MS = 86_400_000

/**
 * Build the page view for one range of one report.
 * @param data - the collected report.
 * @param range - the selected range tab.
 * @param nowMs - the wall time the cutoff is measured from (the report's
 * `generatedAt` keeps re-renders deterministic).
 * @returns every figure the page renders for the range.
 */
export function deriveStats(data: SessionReportData, range: StatsRange, nowMs: number = data.generatedAt): StatsView {
  const cutoff = range === 'all' ? 0 : nowMs - Number(range) * DAY_MS
  const sessions = cutoff === 0
    ? data.sessions
    : data.sessions.filter(session => session.lastActiveAt >= cutoff)
  const days: StatsDayView[] = (cutoff === 0
    ? data.days
    : data.days.filter(day => Date.parse(`${day.date}T23:59:59`) >= cutoff)
  ).map(day => ({
    date: day.date,
    userMessages: day.userMessages,
    assistantMessages: day.assistantMessages,
    total: day.userMessages + day.assistantMessages,
    outputTokens: day.outputTokens,
  }))
  const sum = (pick: (session: (typeof sessions)[number]) => number): number =>
    sessions.reduce((total, session) => total + pick(session), 0)
  const hours: { hour: number; userMessages: number; assistantMessages: number }[] =
    Array.from({ length: 24 }, (_, hour) => ({ hour, userMessages: 0, assistantMessages: 0 }))
  const weekdays = [0, 0, 0, 0, 0, 0, 0]
  const usage = { uncachedInputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }
  const modelCounts = new Map<string, number>()
  for (const session of sessions) {
    for (const bucket of session.hours) {
      const row = hours[bucket.hour]
      if (row === undefined) continue
      row.userMessages += bucket.userMessages
      row.assistantMessages += bucket.assistantMessages
    }
    session.weekdays.forEach((count, index) => { weekdays[index] = (weekdays[index] ?? 0) + count })
    usage.uncachedInputTokens += session.usage.uncachedInputTokens
    usage.outputTokens += session.usage.outputTokens
    usage.cacheReadTokens += session.usage.cacheReadTokens
    usage.cacheWriteTokens += session.usage.cacheWriteTokens
    for (const model of session.models) {
      const key = `${model.provider}/${model.model}`
      modelCounts.set(key, (modelCounts.get(key) ?? 0) + model.calls)
    }
  }
  const models = [...modelCounts.entries()]
    .map(([key, calls]) => ({ key, calls }))
    .toSorted((left, right) => right.calls - left.calls)
  const turns = sum(session => session.turns)
  const turnsUserStarted = sum(session => session.turnsUserStarted)
  return {
    sessions: sessions.length,
    days,
    streak: streaks(days, tzDateKey(nowMs, data.timeZone)),
    usage,
    hours,
    weekdays: weekdays as [number, number, number, number, number, number, number],
    models,
    userMessages: sum(session => session.userMessages),
    assistantMessages: sum(session => session.assistantMessages),
    injectedMessages: sum(session => session.injectedMessages),
    turns,
    turnsUserStarted,
    turnsOtherStarted: turns - turnsUserStarted,
    toolCalls: sum(session => session.toolCalls),
    toolFailures: sum(session => session.toolFailures),
    toolMs: sum(session => session.toolMs),
    llmCalls: sum(session => session.llmCalls),
    llmMs: sum(session => session.llmMs),
    ttftMs: sum(session => session.ttftMs),
    ttftSteps: sum(session => session.ttftSteps),
    decodeMs: sum(session => session.decodeMs),
    decodeTokens: sum(session => session.decodeTokens),
  }
}

/**
 * Consecutive active-day streaks over counted days, in the same day-key
 * arithmetic the report fold uses.
 * @param days - the filtered days, oldest first.
 * @param todayKey - the local calendar date the streak must reach for the
 * current run to still be alive.
 * @returns the streak ending at `todayKey` (0 when it does not) and the longest run.
 */
export function streaks(days: readonly { readonly date: string }[], todayKey: string): { current: number; longest: number } {
  if (days.length === 0) return { current: 0, longest: 0 }
  const keys = [...new Set(days.map(day => day.date))].toSorted()
  let longest = 1
  let run = 1
  for (let index = 1; index < keys.length; index += 1) {
    const previousKey = keys[index - 1]
    const currentKey = keys[index]
    if (previousKey === undefined || currentKey === undefined) continue
    const previous = Date.parse(`${previousKey}T00:00:00`)
    const current = Date.parse(`${currentKey}T00:00:00`)
    run = current - previous === DAY_MS ? run + 1 : 1
    if (run > longest) longest = run
  }
  const lastDay = keys[keys.length - 1]
  if (lastDay === undefined) return { current: 0, longest }
  return { current: dayOffset(lastDay) === dayOffset(todayKey) ? run : 0, longest }
}

/** Whole-day offset of a `YYYY-MM-DD` key, matching the run arithmetic above. */
function dayOffset(dateKey: string): number {
  return Math.floor(Date.parse(`${dateKey}T00:00:00`) / DAY_MS)
}

/** Local calendar key of an instant in the report's time zone. */
function tzDateKey(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms)
}

/** One trend bar: a day (or week past the cap) with both message kinds. */
export interface StatsTrendBucket {
  /** Short axis label, `M/D`. */
  readonly label: string
  readonly user: number
  readonly assistant: number
}

/**
 * Trend buckets: one bar per day, merged into weekly buckets past 120 days.
 * @param days - the filtered days, oldest first.
 * @returns at most one bucket per day, or per week for long ranges.
 */
export function trendBuckets(days: readonly StatsDayView[]): StatsTrendBucket[] {
  const weekly = days.length > 120
  const buckets: { label: string; user: number; assistant: number }[] = []
  for (const day of days) {
    const date = new Date(`${day.date}T00:00:00`)
    let current = buckets[buckets.length - 1]
    if (current === undefined || !weekly || date.getDay() === 0) {
      current = { label: `${date.getMonth() + 1}/${date.getDate()}`, user: 0, assistant: 0 }
      buckets.push(current)
    }
    current.user += day.userMessages
    current.assistant += day.assistantMessages
  }
  return buckets
}
