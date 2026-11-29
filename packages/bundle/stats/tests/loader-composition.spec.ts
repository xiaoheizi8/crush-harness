/**
 * REAL-composition proof: a test-only cordis.yml booted through the vendored
 * Loader mounts the stats startup, session-report, and runner rows over
 * fixture launcher services; the run writes the requested report file and
 * requests exit through `appExit`.
 */

import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Include from '@deepseek-ai/cordis-plugin-include'
import * as StatsRunner from '../src/index.ts'
import { run, type StatsIo } from '../src/index.ts'
import * as StatsStartup from '../src/startup.ts'
import * as SessionReportPlugin from '@deepseek-ai/dsh-session-report'

let root: string | undefined
let outRoot: string | undefined
let context: Context | undefined

afterEach(async () => {
  await context?.fiber.dispose()
  context = undefined
  if (root !== undefined) await rm(root, { recursive: true, force: true })
  root = undefined
  if (outRoot !== undefined) await rm(outRoot, { recursive: true, force: true })
  outRoot = undefined
})

/** One human turn followed by one usage-reporting assistant answer. */
const turnEvents = [
  { type: 'turn/start', seq: 0, time: 1000, data: { turn: 1 } },
  { type: 'user/message', seq: 1, time: 1100, data: { role: 'user', id: 'u', content: [], source: { kind: 'user' } } },
  { type: 'step/start', seq: 2, time: 1150, data: { turn: 1, step: 1 } },
  { type: 'assistant/message', seq: 3, time: 2000, data: {
    turn: 1, step: 1, usage: { inputTokens: 3, outputTokens: 2 },
    message: { role: 'assistant', id: 'a', content: [], source: { kind: 'model', provider: 'p', model: 'm' } },
    stream: [],
  } },
]

/** Boot the stats rows over launcher fixtures; resolves when the runner requests exit. */
function boot(args: readonly string[]): Promise<{ ctx: Context; exits: number[] }> {
  return new Promise((resolveBoot, rejectBoot) => {
    void (async () => {
      root = await mkdtemp(join(tmpdir(), 'dsh-stats-loader-'))
      const configPath = join(root, 'cordis.yml')
      const yaml = [
        "- name: '@deepseek-ai/dsh-stats-launcher-fixture'",
        "- name: '@deepseek-ai/dsh-stats/startup'",
        "- name: '@deepseek-ai/dsh-session-report'",
        "- name: '@deepseek-ai/dsh-stats'",
        '  inject: [statsStartup]',
        '  config:',
        '    out: !!js ctx.statsStartup.out',
        '    json: !!js ctx.statsStartup.json',
        '',
      ].join('\n')
      await writeFile(configPath, yaml)

      const exits: number[] = []
      context = new Context()
      context.baseUrl = pathToFileURL(root).href + '/'
      const fixture = {
        name: 'launcher-fixture',
        inject: [] as string[],
        apply: (ctx: Context): void => {
          ctx.effect(() => {
            ctx.provide('cmdlineArgs', { get: () => [...args] } as never)
            ctx.provide('appExit', ((code: number) => {
              exits.push(code)
              resolveBoot({ ctx, exits })
            }) as never)
            return () => {}
          })
          ctx.provide('sessionPersistence', {
            async list() {
              return [{ header: { id: 'alpha', createdAt: 900 }, revision: 1 }]
            },
            async open() {
              return {
                header: { id: 'alpha', createdAt: 900 },
                async read() { return { events: turnEvents, eventState: 'complete' as const } },
                async close() {},
              }
            },
          } as never)
        },
      }
      await context.plugin(Loader)
      context.loader.builtins.include = Include
      const modules = new Map<string, unknown>([
        ['@deepseek-ai/dsh-stats-launcher-fixture', fixture],
        ['@deepseek-ai/dsh-stats/startup', StatsStartup],
        ['@deepseek-ai/dsh-stats', StatsRunner],
        ['@deepseek-ai/dsh-session-report', SessionReportPlugin],
      ])
      context.loader.internal = {
        version: 'v2',
        async import(specifier: string) {
          if (!modules.has(specifier)) throw new Error(`unexpected Loader import: ${specifier}`)
          return modules.get(specifier)
        },
      } as unknown as NonNullable<typeof context.loader.internal>
      try {
        await context.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(configPath).href } })
        await context.loader.await()
      } catch (error) {
        rejectBoot(error instanceof Error ? error : new Error(String(error)))
      }
    })()
  })
}

/** Fresh output directory shared with afterEach cleanup. */
async function outputRoot(): Promise<string> {
  outRoot = await mkdtemp(join(tmpdir(), 'dsh-stats-out-'))
  await mkdir(outRoot, { recursive: true })
  return outRoot
}

describe('stats bundle (REAL composition)', () => {
  it('writes the rendered HTML report and exits 0', async () => {
    const target = join(await outputRoot(), 'report.html')
    const { exits } = await boot(['--out', target])
    const html = await readFile(target, 'utf8')
    expect(html).toContain('<!doctype html>')
    expect(html).toContain('"sessions":1')
    expect(exits).toEqual([0])
  })

  it('writes raw report JSON with --json', async () => {
    const target = join(await outputRoot(), 'report.json')
    const { exits } = await boot(['--out', target, '--json'])
    const report = JSON.parse(await readFile(target, 'utf8')) as { totals: { turns: number; userMessages: number } }
    expect(report.totals).toMatchObject({ turns: 1, userMessages: 1 })
    expect(exits).toEqual([0])
  })

  it('writes to the injected stdout for the `-` target', async () => {
    const chunks: string[] = []
    const io: StatsIo = {
      stdout: { write: (chunk: string) => chunks.push(chunk) },
      stderr: { write: () => {} },
      exit: () => {},
    }
    const ctx = new Context()
    ctx.provide('sessionReport', { collect: async () => SessionReportPlugin.foldReport([], { generatedAt: 1, timeZone: 'UTC' }) } as never)
    await run(ctx, { out: '-', json: true }, io)
    expect(chunks.join('')).toContain('"totals"')
  })

  it('exits through the launcher when --out is empty', async () => {
    const { exits } = await boot(['--out', ''])
    expect(exits).toEqual([1])
  })

  it('resolves a relative --out against the working directory', async () => {
    const cwd = join(await outputRoot(), 'cwd')
    await mkdir(cwd)
    const spy = vi.spyOn(process, 'cwd').mockReturnValue(cwd)
    try {
      const { exits } = await boot(['--out', 'rel-report.html'])
      expect(exits).toEqual([0])
      expect(await readFile(join(cwd, 'rel-report.html'), 'utf8')).toContain('<!doctype html>')
    } finally {
      spy.mockRestore()
    }
  })

  it('writes the default-named files into the working directory when --out is absent', async () => {
    const cwd = join(await outputRoot(), 'default-cwd')
    await mkdir(cwd)
    const ctx = new Context()
    ctx.provide('sessionReport', {
      collect: async () => SessionReportPlugin.foldReport([], { generatedAt: 1, timeZone: 'UTC' }),
    } as never)
    const io: StatsIo = { stdout: { write: () => {} }, stderr: { write: () => {} }, exit: () => {} }
    const spy = vi.spyOn(process, 'cwd').mockReturnValue(cwd)
    try {
      await run(ctx, {}, io)
      await run(ctx, { json: true }, io)
    } finally {
      spy.mockRestore()
    }
    expect(await readFile(join(cwd, 'crush-stats.html'), 'utf8')).toContain('<!doctype html>')
    expect(JSON.parse(await readFile(join(cwd, 'crush-stats.json'), 'utf8'))).toMatchObject({ totals: { sessions: 0 } })
  })
})
