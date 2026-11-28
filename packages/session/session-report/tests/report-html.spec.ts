/** The rendered document embeds the report as escaped JSON and carries no network references. */
import { describe, expect, it } from 'vitest'
import type { SessionReportData } from '../src/types.ts'
import { renderReportHtml } from '../src/report-html.ts'

const base: SessionReportData = {
  generatedAt: 1730000000000,
  timeZone: 'UTC',
  sessions: [{
    id: 's', createdAt: 1, firstActiveAt: 1, lastActiveAt: 2,
    turns: 1, turnsUserStarted: 1, userMessages: 1, injectedMessages: 0, assistantMessages: 1,
    toolCalls: 0, toolFailures: 0, llmCalls: 1,
    usage: { uncachedInputTokens: 1, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4 },
    models: [{ provider: 'p', model: 'm', calls: 1 }],
    llmMs: 10, toolMs: 0, ttftMs: 5, ttftSteps: 1, decodeMs: 5, decodeTokens: 2,
    hours: Array.from({ length: 24 }, (_, hour) => ({ hour, userMessages: hour === 0 ? 1 : 0, assistantMessages: 0 })),
    weekdays: [1, 0, 0, 0, 0, 0, 0],
  }],
  days: [{ date: '2026-11-27', userMessages: 1, assistantMessages: 1, outputTokens: 2 }],
  hours: Array.from({ length: 24 }, (_, hour) => ({ hour, userMessages: hour === 0 ? 1 : 0, assistantMessages: 0 })),
  weekdays: [2, 0, 0, 0, 0, 0, 0],
  streak: { current: 1, longest: 1 },
  totals: {
    sessions: 1, unreadable: 0, turns: 1, turnsUserStarted: 1, userMessages: 1, injectedMessages: 0,
    assistantMessages: 1, toolCalls: 0, toolFailures: 0, llmCalls: 1,
    llmMs: 10, toolMs: 0, ttftMs: 5, ttftSteps: 1, decodeMs: 5, decodeTokens: 2,
    uncachedInputTokens: 1, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4,
  },
}

describe('renderReportHtml', () => {
  it('embeds the report payload and the interactive script', () => {
    const html = renderReportHtml(base)
    expect(html).toContain('<!doctype html>')
    expect(html).toContain('window.__CRUSH_STATS__=')
    expect(html).toContain('"timeZone":"UTC"')
    expect(html).toContain('__CRUSH_STATS__')
    expect(html).toContain('prefers-color-scheme:dark')
  })

  it('escapes closing tags in embedded data so the payload cannot break out of the script', () => {
    const hostile = { ...base, sessions: [{ ...base.sessions[0]!, models: [{ provider: '</script><b>', model: 'x', calls: 1 }] }] }
    const html = renderReportHtml(hostile)
    expect(html).not.toContain('</script><b>')
    expect(html).toContain('<\\/script><b>')
  })

  it('references no external resources', () => {
    const html = renderReportHtml(base)
    expect(html).not.toMatch(/src=["']https?:/)
    expect(html).not.toMatch(/@import url/)
  })
})
