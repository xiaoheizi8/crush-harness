/**
 * The stats runner operation: collect once, render, write, and request exit.
 * @module @deepseek-ai/dsh-stats/src/runner
 */

import { mkdirSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { renderReportHtml } from '@deepseek-ai/dsh-session-report/report-html'
// Carries the session-report Context merge so `collect` resolves through the service.
import type {} from '@deepseek-ai/dsh-session-report'
import type { Config } from './index.ts'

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
