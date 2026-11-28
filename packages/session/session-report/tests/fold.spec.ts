/** Fold figures derive from event types, timestamps, and sources only. */
import { describe, expect, it } from 'vitest'
import { brandNumber, brandString } from '@deepseek-ai/dsh-brand'
import type { SessionEvent, SessionId, SessionSeq } from '@deepseek-ai/dsh-session'
import { foldReport, foldSession } from '../src/fold.ts'

/** Build one event envelope; the fold reads only `type`, `time`, and `data`. */
function ev(type: SessionEvent['type'], time: number, data: unknown): SessionEvent {
  return { type, seq: brandNumber<SessionSeq>(0), time, data } as SessionEvent
}

/** Session id literal branded for the fold header. */
const sid = (id: string): SessionId => brandString<SessionId>(id)

const user = (time: number): SessionEvent => ev('user/message', time, { role: 'user', id: 'u', content: [], source: { kind: 'user' } })
const injected = (time: number): SessionEvent => ev('user/message', time, { role: 'user', id: 'i', content: [], source: { kind: 'runtime-context' } })
const assistant = (
  time: number,
  usage?: { inputTokens: number; outputTokens: number; cacheReadTokens?: number; cacheWriteTokens?: number },
): SessionEvent =>
  ev('assistant/message', time, {
    turn: 1, step: 1, usage,
    message: { role: 'assistant', id: 'a', content: [], source: { kind: 'model', provider: 'p1', model: 'm1' } },
    stream: [{ type: 'chunk', time: time - 100, chunk: {} }],
  })

describe('foldSession', () => {
  it('counts turns, messages, and turn initiators', () => {
    const events = [
      ev('turn/start', 1000, { turn: 1 }),
      user(1100),
      injected(1150),
      assistant(2000, { inputTokens: 10, outputTokens: 5 }),
      ev('turn/end', 2100, { turn: 1, reason: { kind: 'completed' } }),
      ev('turn/start', 3000, { turn: 2 }),
      ev('turn/end', 3100, { turn: 2, reason: { kind: 'completed' } }),
    ]
    const { session } = foldSession({ id: sid('s1'), createdAt: 900 }, events, 'UTC')
    expect(session).toMatchObject({
      id: 's1',
      createdAt: 900,
      firstActiveAt: 1000,
      lastActiveAt: 3100,
      turns: 2,
      turnsUserStarted: 1,
      userMessages: 1,
      injectedMessages: 1,
      assistantMessages: 1,
      llmCalls: 1,
      usage: { uncachedInputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 },
      models: [{ provider: 'p1', model: 'm1', calls: 1 }],
    })
  })

  it('times steps, first tokens, decoding, and tools', () => {
    const events = [
      ev('turn/start', 0, { turn: 1 }),
      ev('step/start', 100, { turn: 1, step: 1 }),
      assistant(600, { inputTokens: 1, outputTokens: 8 }),
      ev('tool/call', 700, { turn: 1, step: 1, callId: 'c1', name: 'pwsh', arguments: {} }),
      ev('tool/result', 950, { turn: 1, step: 1, message: { role: 'tool', id: 't', content: [], source: { kind: 'tool', callId: 'c1' }, isError: true } }),
      ev('tool/call', 1000, { turn: 1, step: 1, callId: 'c2', name: 'read', arguments: {} }),
      ev('tool/result', 1100, { turn: 1, step: 1, message: { role: 'tool', id: 't2', content: [], source: { kind: 'tool', callId: 'c2' } } }),
    ]
    const { session } = foldSession({ id: sid('s'), createdAt: 0 }, events, 'UTC')
    expect(session).toMatchObject({
      llmMs: 500, // step/start 100 → assistant 600
      ttftMs: 400, // first stream chunk 500 → 500-100
      ttftSteps: 1,
      decodeMs: 100, // assistant 600 − first chunk 500
      decodeTokens: 8,
      toolCalls: 2,
      toolFailures: 1,
      toolMs: 350, // c1: 250 + c2: 100
    })
  })

  it('bucketizes by the report time zone', () => {
    // 2026-11-26 23:30 UTC is 2026-11-27 07:30 in Asia/Shanghai.
    const time = Date.parse('2026-11-26T23:30:00Z')
    const { days, session } = foldSession({ id: sid('s'), createdAt: time }, [user(time)], 'Asia/Shanghai')
    expect(days).toEqual([{ date: '2026-11-27', userMessages: 1, assistantMessages: 0, outputTokens: 0 }])
    expect(session.hours[7]).toEqual({ hour: 7, userMessages: 1, assistantMessages: 0 })
    expect(session.weekdays).toEqual([0, 0, 0, 0, 0, 1, 0])
  })
})

describe('foldReport', () => {
  it('merges folds and reports empty-state totals', () => {
    const report = foldReport([], { generatedAt: Date.parse('2026-01-05T12:00:00Z'), timeZone: 'UTC', unreadable: 2 })
    expect(report.totals).toMatchObject({ sessions: 0, unreadable: 2, turns: 0 })
    expect(report.days).toEqual([])
    expect(report.hours).toHaveLength(24)
    expect(report.streak).toEqual({ current: 0, longest: 0 })
  })

  it('computes streaks across days with gaps', () => {
    const day = (offset: number): SessionEvent[] => {
      const time = Date.parse('2026-01-01T12:00:00Z') + offset * 86400000
      return [user(time)]
    }
    const folds = [0, 1, 2, 4].map(offset => foldSession({ id: sid(`s${offset}`), createdAt: 0 }, day(offset), 'UTC'))
    const report = foldReport(folds, { generatedAt: Date.parse('2026-01-05T12:00:00Z'), timeZone: 'UTC' })
    expect(report.streak).toEqual({ current: 1, longest: 3 })
    expect(report.totals.userMessages).toBe(4)
    expect(report.days).toHaveLength(4)
  })

  it('sorts sessions newest first', () => {
    const older = foldSession({ id: sid('old'), createdAt: 1000 }, [], 'UTC')
    const newer = foldSession({ id: sid('new'), createdAt: 2000 }, [], 'UTC')
    const report = foldReport([older, newer], { generatedAt: 3000, timeZone: 'UTC' })
    expect(report.sessions.map(s => s.id)).toEqual(['new', 'old'])
  })
})
