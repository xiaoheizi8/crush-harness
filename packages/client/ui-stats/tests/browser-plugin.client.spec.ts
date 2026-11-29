/**
 * REAL-composition coverage for the stats plugin: services come from stubs,
 * registration comes from the slot and access machinery, and the assertions
 * are the user-visible registrations and the injected load face.
 */
import { Context } from '@deepseek-ai/cordis'
import { describe, expect, it, vi } from 'vitest'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { RemoteError, StaticRemoteAccess, stubConfigForm } from '@deepseek-ai/dsh-client-test-runtime'
import { resolveSlotLabel, type StoredEntry } from '@deepseek-ai/dsh-client-ui-slots'
import { apply as applyLocale, inject as localeInject } from '@deepseek-ai/dsh-client-locale/client'
import { apply, inject } from '../src/client/index.ts'
import { apply as applyNode } from '../src/index.ts'
import { StatsPage, type StatsInjected } from '../src/client/StatsPage.tsx'
import { StatsPanelIcon } from '../src/client/StatsPanelIcon.tsx'
import { en, NS, zh } from '../src/client/locales.ts'
import type { SessionReportData } from '@deepseek-ai/dsh-session-report/types'

const Empty = () => null

/** Zero-filled report; the page only hands the payload to `deriveStats`. */
const report: SessionReportData = {
  generatedAt: 0,
  timeZone: 'UTC',
  sessions: [],
  days: [],
  hours: Array.from({ length: 24 }, (_, hour) => ({ hour, userMessages: 0, assistantMessages: 0 })),
  weekdays: [0, 0, 0, 0, 0, 0, 0],
  streak: { current: 0, longest: 0 },
  totals: {
    uncachedInputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0,
    sessions: 0, unreadable: 0, turns: 0, turnsUserStarted: 0, userMessages: 0, injectedMessages: 0,
    assistantMessages: 0, toolCalls: 0, toolFailures: 0, llmCalls: 0, llmMs: 0, toolMs: 0,
    ttftMs: 0, ttftSteps: 0, decodeMs: 0, decodeTokens: 0,
  },
}

/**
 * Read the object one slot entry's `inject` callback returned.
 * @param entry - registered slot entry.
 * @returns the injected face object.
 * @throws if the entry injected no face.
 */
function injectedFace(entry: StoredEntry): object {
  const face = entry.inject?.()
  if (face === undefined) throw new Error('slot entry injected no face')
  return face
}

/**
 * Boot a browser context with the services `apply` injects.
 * @param collect - the `sessionReport/collect` Remote body.
 * @param allows - the access decision for the collect endpoint.
 * @returns the mounted context.
 */
async function baseContext(
  collect: (request?: unknown) => Promise<unknown> = () => Promise.resolve({ ok: true, value: report }),
  allows: (action: string) => boolean = () => true,
): Promise<Context> {
  const ctx = new Context()
  await ctx.plugin(SlotRegistry).await()
  new StaticRemoteAccess(ctx, allows)
  ctx.provide('connection', { api: { settings: {} }, isLoopback: false } as never)
  ctx.provide('configForms', { get: () => stubConfigForm().scope } as never)
  ctx.provide('remote', { sessionReport: { collect } } as never)
  ctx.provide('remote.sessionReport', { collect } as never)
  await ctx.plugin({ inject: localeInject, apply: applyLocale }).await()
  return ctx
}

function declareSeats(ctx: Context): () => void {
  return ctx.slots.register({
    name: 'root',
    children: {
      main: { kind: 'keyed', scope: 'root' },
      'sidebar.panellist': { kind: 'list', scope: 'root' },
    },
  } as never, Empty)
}

describe('ui-stats browser half', () => {
  it('declares only the services used by registration', () => {
    expect(inject).toEqual(['slots', 'locale', 'remote', 'remote.sessionReport', 'remoteAccess'])
  })

  it('contributes the page and the sidebar entry only while collect is accessible', async () => {
    for (const allowed of [false, true]) {
      const allows = vi.fn(() => allowed)
      const ctx = await baseContext(undefined, allows)
      const owner = declareSeats(ctx)
      const fiber = ctx.plugin({ inject: [...inject], apply })
      await fiber.await()
      expect(allows).toHaveBeenCalledWith('sessionReport/collect')
      const main = allowed ? ctx.slots.entries('main') : []
      const panel = allowed ? ctx.slots.entries('sidebar.panellist') : []
      expect(main.map(entry => entry.options.key)).toEqual(allowed ? ['stats'] : [])
      expect(panel.map(entry => entry.options.id)).toEqual(allowed ? ['stats'] : [])
      if (allowed) {
        expect(main[0]?.component).toBe(StatsPage)
        expect(main[0]?.locale).toBe(NS)
        expect(panel[0]?.component).toBe(StatsPanelIcon)
        expect(panel[0]?.options.order).toBe(20)
        expect(panel[0]?.locale).toBe(NS)
      }
      await fiber.dispose()
      owner()
      await ctx.fiber.dispose()
    }
  })

  it('waits for the seat declarations and tears down with the fiber', async () => {
    const ctx = await baseContext()
    const fiber = ctx.plugin({ inject: [...inject], apply })
    await fiber.await()
    expect(ctx.slots.entries('main')).toEqual([])
    expect(ctx.slots.entries('sidebar.panellist')).toEqual([])

    const owner = declareSeats(ctx)
    expect(ctx.slots.entries('main').map(entry => entry.options.key)).toEqual(['stats'])
    ctx.slots.register({ name: 'sidebar.panellist', id: 'chat', order: 10 }, Empty)
    expect(ctx.slots.entries('sidebar.panellist').map(entry => entry.options.id)).toEqual(['chat', 'stats'])

    await fiber.dispose()
    expect(ctx.slots.entries('main')).toEqual([])
    expect(ctx.slots.entries('sidebar.panellist').map(entry => entry.options.id)).toEqual(['chat'])
    owner()
    await ctx.fiber.dispose()
  })

  it('labels the sidebar entry from the bound locale and releases dictionaries on dispose', async () => {
    const ctx = await baseContext()
    declareSeats(ctx)
    ctx.locale.setLocale('zh')
    const fiber = ctx.plugin({ inject: [...inject], apply })
    await fiber.await()
    const panel = ctx.slots.entries('sidebar.panellist')[0]!
    expect(resolveSlotLabel(panel.options.label)).toBe(zh['panel'])
    ctx.locale.setLocale('en')
    expect(resolveSlotLabel(panel.options.label)).toBe(en['panel'])
    await fiber.dispose()
    expect(ctx.slots.entries('sidebar.panellist')).toEqual([])
    await ctx.fiber.dispose()
  })

  it('relays collect outcomes through the injected load face', async () => {
    const collect = vi.fn<(request?: unknown) => Promise<unknown>>()
      .mockResolvedValueOnce({ ok: true, value: report })
      .mockResolvedValueOnce({ ok: false, error: new RemoteError('gateway/internal', 'Unavailable', {}) })
      .mockRejectedValueOnce(new Error('Disconnected'))
    const ctx = await baseContext(collect)
    declareSeats(ctx)
    const fiber = ctx.plugin({ inject: [...inject], apply })
    await fiber.await()
    try {
      const face = injectedFace(ctx.slots.entries('main')[0]!) as StatsInjected
      expect(await face.load()).toBe(report)
      expect(await face.load()).toBeUndefined()
      expect(await face.load()).toBeUndefined()
      expect(collect).toHaveBeenCalledTimes(3)
    } finally {
      await fiber.dispose()
      await ctx.fiber.dispose()
    }
  })
})

describe('ui-stats node half', () => {
  it('keeps the node half inert', () => {
    expect(applyNode).not.toThrow()
  })
})
