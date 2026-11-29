// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { allowAllAccess, contextMenuHook, makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import type { SessionReportData, SessionReportDay, SessionReportSession } from '@deepseek-ai/dsh-session-report/types'
import { StatsPage, type StatsPageProps } from '../src/client/StatsPage.tsx'
import { StatsPanelIcon } from '../src/client/StatsPanelIcon.tsx'
import { en } from '../src/client/locales.ts'
import css from '../src/client/StatsPage.module.css'

const DAY_MS = 86_400_000
/** Report instant: 2026-11-27T00:00:00Z in epoch milliseconds. */
const NOW = Date.UTC(2026, 10, 27)

const zeroUsage = { uncachedInputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }

/**
 * Build one folded session row; cases override only what they assert on.
 * @param overrides - fields to replace.
 * @returns a session row.
 */
function session(overrides: Partial<SessionReportSession> = {}): SessionReportSession {
  return {
    id: 'session-1',
    createdAt: NOW,
    firstActiveAt: NOW,
    lastActiveAt: NOW,
    turns: 1,
    turnsUserStarted: 1,
    userMessages: 1,
    injectedMessages: 0,
    assistantMessages: 1,
    toolCalls: 0,
    toolFailures: 0,
    llmCalls: 1,
    usage: zeroUsage,
    models: [{ provider: 'p1', model: 'm1', calls: 1 }],
    llmMs: 2000,
    toolMs: 0,
    ttftMs: 500,
    ttftSteps: 1,
    decodeMs: 1000,
    decodeTokens: 100,
    hours: [{ hour: 10, userMessages: 1, assistantMessages: 1 }],
    weekdays: [0, 0, 0, 0, 0, 0, 0],
    ...overrides,
  }
}

/**
 * Assemble a report with one recent and one twenty-day-old session.
 * @param overrides - totals fields to replace.
 * @returns a full report object.
 */
function report(overrides: Partial<SessionReportData['totals']> = {}): SessionReportData {
  const days: SessionReportDay[] = [
    { date: '2026-11-07', userMessages: 1, assistantMessages: 1, outputTokens: 10 },
    { date: '2026-11-26', userMessages: 1, assistantMessages: 1, outputTokens: 10 },
  ]
  return {
    generatedAt: NOW,
    timeZone: 'UTC',
    sessions: [session(), session({ id: 'session-2', lastActiveAt: NOW - 20 * DAY_MS })],
    days,
    hours: Array.from({ length: 24 }, (_, hour) => ({ hour, userMessages: 0, assistantMessages: 0 })),
    weekdays: [0, 0, 0, 1, 0, 0, 0],
    streak: { current: 0, longest: 2 },
    totals: {
      ...zeroUsage,
      sessions: 2,
      unreadable: 0,
      turns: 2,
      turnsUserStarted: 2,
      userMessages: 2,
      injectedMessages: 0,
      assistantMessages: 2,
      toolCalls: 0,
      toolFailures: 0,
      llmCalls: 2,
      llmMs: 4000,
      toolMs: 0,
      ttftMs: 1000,
      ttftSteps: 2,
      decodeMs: 2000,
      decodeTokens: 200,
      ...overrides,
    },
  }
}

/**
 * Mount the page with the framework seat replaced by fixed stubs.
 * @param load - the injected report loader.
 * @returns the render view and the load spy.
 */
function mount(load: StatsPageProps['load']) {
  const props: StatsPageProps = {
    load,
    t: makeTranslate(en),
    usePanelInfo: select => select({ activePanelId: null }),
  } as StatsPageProps
  const view = render(<StatsPage {...props} />)
  return view
}

afterEach(() => {
  cleanup()
})

describe('StatsPage', () => {
  it('shows the localized retry when the report cannot be collected', async () => {
    mount(async () => undefined)
    const retry = await screen.findByRole('button', { name: en.retry })
    expect(screen.getByText(en.error)).toBeTruthy()
    expect(retry).toBeTruthy()
  })

  it('states an empty history without chart sections', async () => {
    const emptyReport: SessionReportData = {
      ...report(),
      sessions: [],
      days: [],
      totals: { ...report().totals, sessions: 0 },
    }
    mount(async () => emptyReport)
    expect(await screen.findByText(en.empty)).toBeTruthy()
  })

  it('renders the companion figures and refilters on the range tabs', async () => {
    mount(async () => report())
    expect(await screen.findByText(en.sectionCompanion)).toBeTruthy()
    const card = screen.getByText(en.kpiSessions).closest(`.${css.kpiCard}`)
    expect(card?.textContent).toContain('2')
    fireEvent.click(screen.getByRole('button', { name: en.range7 }))
    await waitFor(() => {
      expect(screen.getByText(en.kpiSessions).closest(`.${css.kpiCard}`)?.textContent).toContain('1')
    })
  })

  it('draws heatmap cells for the filtered days', async () => {
    const { container } = mount(async () => report())
    await screen.findByText(en.sectionActivity)
    expect(container.querySelectorAll(`.${css.heatCell}`).length).toBeGreaterThan(0)
  })

  it('announces unreadable sessions without naming them', async () => {
    mount(async () => report({ unreadable: 3 }))
    expect(await screen.findByText('3 sessions could not be read and are excluded')).toBeTruthy()
  })

  it('re-reads the report on Refresh', async () => {
    const load = vi.fn(async (): Promise<SessionReportData | undefined> => report())
    mount(load)
    await screen.findByText(en.sectionCompanion)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.refresh }))
    })
    await screen.findByText(en.sectionCompanion)
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('ignores a report that resolves after the page unmounts', () => {
    let resolveLoad: ((value: SessionReportData | undefined) => void) | undefined
    const view = mount(() => new Promise<SessionReportData | undefined>((resolve) => {
      resolveLoad = resolve
    }))
    view.unmount()
    expect(() => {
      resolveLoad?.(report())
    }).not.toThrow()
  })

  it('shows localized tooltips on every hoverable chart mark', async () => {
    const base = report()
    const withUsage: SessionReportData = {
      ...base,
      sessions: base.sessions.map(row => ({
        ...row,
        usage: { uncachedInputTokens: 5, outputTokens: 11, cacheReadTokens: 7, cacheWriteTokens: 0 },
      })),
    }
    const { container } = mount(async () => withUsage)
    await screen.findByText(en.sectionActivity)
    const card = (title: string): HTMLElement => screen.getByText(title).closest(`.${css.card}`) as HTMLElement
    const hover = async (mark: Element): Promise<string> => {
      fireEvent.mouseEnter(mark)
      const tip = await screen.findByRole('tooltip')
      const text = tip.textContent ?? ''
      fireEvent.mouseLeave(tip.parentElement as Element)
      await waitFor(() => { expect(screen.queryByRole('tooltip')).toBeNull() })
      return text
    }
    const heat = card(en.heatTitle)
    expect(await hover(heat.querySelector(`div.${css.heatCell}.${css.heatCell1}`) as Element)).toContain('from you')
    expect(await hover(heat.querySelector(`div.${css.heatCell}.${css.heatCell0}`) as Element)).toContain('no messages')
    expect(await hover(card(en.trendTitle).querySelector(`.${css.barColumn}`) as Element)).toContain('from Crush')
    expect(await hover(card(en.hourTitle).querySelector(`.${css.barColumn}`) as Element)).toContain(':00')
    expect(await hover(card(en.weekdayTitle).querySelector(`.${css.rowItem}`) as Element)).toContain('messages')
    expect(await hover(card(en.modelTitle).querySelector(`.${css.rowItem}`) as Element)).toContain('calls')
    expect(container.querySelector(`[title="${en.tokenCached}: 14"]`)).toBeTruthy()
    expect(container.querySelector(`.${css.flowLegend}`)?.textContent).toContain(en.tokenOutput)
  })

  it('renders the sidebar glyph at the requested size', () => {
    const unread = () => {
      throw new Error('the stats glyph must not read application state')
    }
    const glyph = render(<StatsPanelIcon size={18} active={false}
      usePanelInfo={unread} useSessions={unread} useSessionStatus={unread} useSessionRetainInfo={unread}
      useWorkspaces={unread} useContextMenu={contextMenuHook()} useResource={unread} {...allowAllAccess} />)
    expect(glyph.container.querySelector('svg')?.getAttribute('width')).toBe('18')
  })

  it('scales heatmap intensity to the busiest day', async () => {
    const base = report()
    const busy: SessionReportData = {
      ...base,
      days: [
        { date: '2026-11-23', userMessages: 1, assistantMessages: 1, outputTokens: 2 },
        { date: '2026-11-24', userMessages: 2, assistantMessages: 3, outputTokens: 5 },
        { date: '2026-11-25', userMessages: 3, assistantMessages: 4, outputTokens: 7 },
        { date: '2026-11-26', userMessages: 5, assistantMessages: 5, outputTokens: 10 },
      ],
    }
    const { container } = mount(async () => busy)
    await screen.findByText(en.sectionActivity)
    for (const level of [css.heatCell1, css.heatCell2, css.heatCell3, css.heatCell4]) {
      expect(container.querySelector(`div.${css.heatCell}.${level}`)).toBeTruthy()
    }
  })

  it('badges tool failures and dashes the missing decode speed', async () => {
    const base = report()
    const quiet: SessionReportData = {
      ...base,
      sessions: base.sessions.map(row => ({ ...row, toolFailures: 1, decodeMs: 0, turns: 0, turnsUserStarted: 0 })),
    }
    mount(async () => quiet)
    await screen.findByText(en.sectionCompanion)
    expect(screen.getByText(en.kpiToolCalls).closest(`.${css.kpiCard}`)?.textContent).toContain('failed')
    expect(screen.getByText(en.kpiDecodeSpeed).closest(`.${css.kpiCard}`)?.textContent).toContain('—')
  })
})
