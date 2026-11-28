/**
 * The stats runner: one collect, one rendered file, one exit. It reads its
 * output options from the ordinary `statsStartup` provider.
 * @module @deepseek-ai/dsh-stats
 */

import { mkdirSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { renderReportHtml } from '@deepseek-ai/dsh-session-report/report-html'
// Empty type imports carry the session-report Context merge for the collect
// call and the statsStartup Context merge for the runner row's lazy config.
import type {} from '@deepseek-ai/dsh-session-report'
import type {} from './startup.ts'

/** Stable Cordis plugin name. */
export const name = 'stats-runner'

/** Services required before the report can be collected. */
export const inject = ['sessionReport']

/** Plugin config: the output options resolved from this app's injected provider service. */
export interface Config {
  /** Output file path, or `-` for stdout; absent writes the default file into the working directory. */
  out?: string
  /** Write the raw report JSON instead of the HTML document. */
  json?: boolean
}

export const Config: z<Config> = z.object({
  out: z.string(),
  json: z.boolean(),
})

/** The process surfaces the runner writes through, injectable for tests. */
export interface StatsIo {
  /** Writes the report or the confirmation line. */
  stdout: { write: (chunk: string) => void }
  /** Writes failure diagnostics. */
  stderr: { write: (chunk: string) => void }
  /** Requests process exit with this code. */
  exit: (code: number) => void
}

/**
 * Collect the report, write it, and request exit.
 * @param ctx - plugin context carrying the session-report service.
 * @param config - validated output options.
 * @param io - the process surfaces to write through.
 */
export async function run(ctx: Context, config: Config, io: StatsIo): Promise<void> {
  const report = await ctx.sessionReport.collect()
  const content = config.json === true ? JSON.stringify(report, null, 2) + '\n' : renderReportHtml(report)
  const target = config.out ?? join(process.cwd(), config.json === true ? 'crush-stats.json' : 'crush-stats.html')
  if (target === '-') io.stdout.write(content)
  else {
    mkdirSync(dirname(target), { recursive: true })
    await writeFile(target, content, 'utf8')
    io.stdout.write(`Stats report written: ${target}\nOpen the file in a browser to view the charts.\n`)
  }
  io.exit(0)
}

/**
 * Mount the stats runner.
 * @param ctx - plugin context carrying core services and the launcher-provided exit request.
 * @param config - validated output options.
 */
export function apply(ctx: Context, config: Config): void {
  // Read through the global service store, not the property proxy: appExit is
  // an optional host value, never an injected dependency.
  const exit = ctx.get('appExit')
  if (exit === undefined) {
    throw new Error('stats-runner: the launcher must provide ctx.appExit before the tree mounts')
  }
  const io: StatsIo = { stdout: process.stdout, stderr: process.stderr, exit }
  void run(ctx, config, io).catch((error: unknown) => {
    io.stderr.write(`crush stats failed: ${String(error)}\n`)
    io.exit(1)
  })
}
