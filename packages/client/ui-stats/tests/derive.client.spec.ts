import { describe, expect, it } from 'vitest'
import { deriveStats, trendBuckets, type StatsDayView } from '../src/client/derive.ts'
import type { SessionReportData, SessionReportDay, SessionReportSession } from '@deepseek-ai/dsh-session-report/types'

const DAY_MS = 86_400_000
/** Report instant: 2026-11-27T00:00:00Z in epoch milliseconds. */
const NOW = Date.UTC(2026, 10, 27)

const zeroUsage = { uncachedInputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }

/**
 * Build one session with zero-filled tables; tests override only what they assert on.
 * @param overrides - fields to replace on the default session.
 * @returns a folded session row.
 */
function session(overrides: Partial<SessionReportSession> = {}): SessionReportSession {
  return {
    id: 'session-1',
    createdAt: NOW,
    firstActiveAt: NOW,
    lastActiveAt: NOW,
    turns: 0,
    turnsUserStarted: 0,
    userMessages: 0,
    injectedMessages: 0,
    assistantMessages: 0,
    toolCalls: 0,
    toolFailures: 0,
    llmCalls: 0,
    usage: zeroUsage,
    models: [],
    llmMs: 0,
    toolMs: 0,
    ttftMs: 0,
    ttftSteps: 0,
    decodeMs: 0,
    decodeTokens: 0,
    hours: [],
    weekdays: [0, 0, 0, 0, 0, 0, 0],
    ...overrides,
  }
}

/**
 * Build a report around sessions and day rows with empty global tables.
 * @param sessions - rows of the report.
 * @param days - day rows, oldest first.
 * @returns a full report object.
 */
function report(sessions: readonly SessionReportSession[], days: readonly SessionReportDay[] = []): SessionReportData {
  return {
    generatedAt: NOW,
    timeZone: 'UTC',
    sessions,
    days,
    hours: Array.from({ length: 24 }, (_, hour) => ({ hour, userMessages: 0, assistantMessages: 0 })),
    weekdays: [0, 0, 0, 0, 0, 0, 0],
    streak: { current: 0, longest: 0 },
    totals: {
      ...zeroUsage,
      sessions: sessions.length,
      unreadable: 0,
      turns: 0,
      turnsUserStarted: 0,
      userMessages: 0,
      injectedMessages: 0,
      assistantMessages: 0,
      toolCalls: 0,
      toolFailures: 0,
      llmCalls: 0,
      llmMs: 0,
      toolMs: 0,
      ttftMs: 0,
      ttftSteps: 0,
      decodeMs: 0,
      decodeTokens: 0,
    },
  }
}

describe('deriveStats', () => {
  it('keeps only sessions active inside the range', () => {
    const recent = session({ id: 'a', lastActiveAt: NOW - DAY_MS, userMessages: 3, assistantMessages: 2 })
    const older = session({ id: 'b', lastActiveAt: NOW - 40 * DAY_MS, userMessages: 5, assistantMessages: 4 })
    const view = deriveStats(report([recent, older]), '7')
    expect(view.sessions).toBe(1)
    expect(view.userMessages).toBe(3)
    expect(view.assistantMessages).toBe(2)
  })

  it('re-merges hours, usage, and models from the surviving sessions only', () => {
    const kept = session({
      id: 'a',
      lastActiveAt: NOW - DAY_MS,
      hours: [{ hour: 9, userMessages: 1, assistantMessages: 2 }],
      models: [{ provider: 'p1', model: 'm1', calls: 4 }],
      usage: { uncachedInputTokens: 10, outputTokens: 2, cacheReadTokens: 5, cacheWriteTokens: 1 },
    })
    const dropped = session({
      id: 'b',
      lastActiveAt: NOW - 40 * DAY_MS,
      hours: [{ hour: 9, userMessages: 8, assistantMessages: 8 }],
      models: [{ provider: 'p1', model: 'm2', calls: 9 }],
      usage: { uncachedInputTokens: 100, outputTokens: 100, cacheReadTokens: 0, cacheWriteTokens: 0 },
    })
    const view = deriveStats(report([kept, dropped]), '7')
    expect(view.hours[9]?.assistantMessages).toBe(2)
    expect(view.models.map(model => model.key)).toEqual(['p1/m1'])
    expect(view.usage.outputTokens).toBe(2)
    expect(view.usage.cacheReadTokens).toBe(5)
  })

  it('merges model counts across sessions and orders rows by calls', () => {
    const a = session({
      lastActiveAt: NOW - DAY_MS,
      models: [{ provider: 'p1', model: 'm1', calls: 2 }, { provider: 'p1', model: 'm2', calls: 5 }],
    })
    const b = session({ id: 'b', lastActiveAt: NOW - 2 * DAY_MS, models: [{ provider: 'p1', model: 'm2', calls: 1 }] })
    const view = deriveStats(report([a, b]), '7')
    expect(view.models).toEqual([
      { key: 'p1/m2', calls: 6 },
      { key: 'p1/m1', calls: 2 },
    ])
  })

  it('filters day rows by their end of day in the report zone', () => {
    const days: SessionReportDay[] = [
      { date: '2026-11-19', userMessages: 1, assistantMessages: 0, outputTokens: 0 },
      { date: '2026-11-20', userMessages: 1, assistantMessages: 1, outputTokens: 3 },
      { date: '2026-11-26', userMessages: 0, assistantMessages: 2, outputTokens: 1 },
    ]
    const view = deriveStats(report([session({ lastActiveAt: NOW - DAY_MS })], days), '7')
    expect(view.days.map(day => day.date)).toEqual(['2026-11-20', '2026-11-26'])
  })

  it('breaks the current streak when the newest active day is not today', () => {
    const days: SessionReportDay[] = [
      { date: '2026-11-24', userMessages: 1, assistantMessages: 1, outputTokens: 0 },
      { date: '2026-11-25', userMessages: 1, assistantMessages: 1, outputTokens: 0 },
    ]
    const view = deriveStats(report([session()], days), 'all')
    expect(view.streak.current).toBe(0)
    expect(view.streak.longest).toBe(2)
  })

  it('counts the current streak when today is active', () => {
    const days: SessionReportDay[] = [
      { date: '2026-11-25', userMessages: 1, assistantMessages: 0, outputTokens: 0 },
      { date: '2026-11-26', userMessages: 0, assistantMessages: 1, outputTokens: 0 },
      { date: '2026-11-27', userMessages: 2, assistantMessages: 2, outputTokens: 0 },
    ]
    const view = deriveStats(report([session()], days), 'all')
    expect(view.streak.current).toBe(3)
    expect(view.streak.longest).toBe(3)
  })
})

describe('trendBuckets', () => {
  it('keeps one bucket per day within the cap', () => {
    const days: StatsDayView[] = Array.from({ length: 5 }, (_, index) => ({
      date: `2026-11-2${index}`, userMessages: 1, assistantMessages: 2, total: 3, outputTokens: 0,
    }))
    const buckets = trendBuckets(days)
    expect(buckets).toHaveLength(5)
    expect(buckets[1]).toEqual({ label: '11/21', user: 1, assistant: 2 })
  })

  it('merges days into weekly buckets past the cap', () => {
    const start = Date.UTC(2026, 3, 6)
    const days: StatsDayView[] = Array.from({ length: 140 }, (_, index) => ({
      date: new Date(start + index * DAY_MS).toISOString().slice(0, 10),
      userMessages: 1,
      assistantMessages: 0,
      total: 1,
      outputTokens: 0,
    }))
    const buckets = trendBuckets(days)
    expect(buckets.length).toBeLessThanOrEqual(21)
    expect(buckets.reduce((sum, bucket) => sum + bucket.user, 0)).toBe(140)
  })
})
