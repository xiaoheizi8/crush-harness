/**
 * The stats app's command-line provider: it parses the output path and JSON
 * mode (`crush --profile stats`), and publishes {@link STATS_STARTUP_SERVICE}.
 * The runner is an ordinary consumer whose lazy config waits for that service.
 * @module @deepseek-ai/dsh-stats/startup
 */

import { Command } from 'commander'
import { isAbsolute, resolve } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { parseCmdline } from '@deepseek-ai/dsh-cmdline'

/** Stable Cordis plugin name. */
export const name = 'stats-startup'

/** Services required before the options can be resolved. */
export const inject = ['cmdlineArgs']

/** Service provided by this plugin and injected by the stats runner. */
export const STATS_STARTUP_SERVICE = 'statsStartup'

/** What the runner row reads from {@link STATS_STARTUP_SERVICE}. */
export interface StatsStartupValues {
  /** Output file path; absent writes `crush-stats.html` or `crush-stats.json` into the working directory. */
  out: string | undefined
  /** Whether the file carries the raw report JSON instead of the HTML document. */
  json: boolean
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Parsed arguments of this stats invocation. */
    statsStartup: StatsStartupValues
  }
}

/**
 * This app's command: its options and its help text.
 * @returns a fresh program, so one process can parse more than once (tests).
 */
function statsCommand(): Command {
  return new Command()
    .name('crush --profile stats')
    .description('Fold stored sessions into a local activity, usage, and latency report and exit.')
    .helpOption('-h, --help', 'show this help')
    .option('--out <path>', 'write the report to this file; a relative path resolves against the working directory')
    .option('--json', 'write the raw report JSON instead of the HTML document')
    .addHelpText('after', `
Examples:
  crush --profile stats                      write crush-stats.html into the working directory
  crush --profile stats --out report.html    write the HTML report to the named file
  crush --profile stats --json --out -       print the raw report JSON to stdout

Privacy: the report contains counts, timestamps, and model names only —
never message content.`)
}

/**
 * Parse and publish the stats options as an ordinary Cordis service. The
 * command's action publishes them; on `--help` or a usage error nothing is
 * provided and the process exits through the launcher.
 * @param ctx - plugin context carrying the command line and exit request.
 */
export function apply(ctx: Context): void {
  const program = statsCommand()
  program.action(() => {
    const options = program.opts<{ out?: string; json?: boolean }>()
    if (options.out !== undefined && (options.out.length === 0 || options.out.includes('\0'))) {
      program.error('error: --out requires a non-empty file path')
    }
    let out = options.out
    if (out !== undefined && out !== '-' && !isAbsolute(out)) out = resolve(out)
    ctx.provide(STATS_STARTUP_SERVICE, {
      out,
      json: options.json === true,
    } satisfies StatsStartupValues)
  })
  parseCmdline(ctx, program)
}
