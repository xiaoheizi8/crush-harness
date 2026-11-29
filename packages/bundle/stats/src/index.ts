/**
 * The stats runner: one collect, one rendered file, one exit. It reads its
 * output options from the ordinary `statsStartup` provider.
 * @module @deepseek-ai/dsh-stats
 */

import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { run, type StatsIo } from './runner.ts'
// Empty type imports carry the statsStartup Context merge for the runner row's lazy config.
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
