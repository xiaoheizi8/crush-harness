/**
 * Stats page browser entry. The page renders the cross-session report that
 * the Host folds from durable Session logs, so it mounts for the whole
 * history rather than the selected Session, and its range tabs, filters, and
 * derived figures are recomputed in the browser from the one collected report.
 *
 * The collect endpoint carries aggregated counts, timestamps, and model
 * identities only; the fold never reads message content, so no conversation
 * text can reach this page.
 */

import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-api-remote-access/client'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SessionReportData } from '@deepseek-ai/dsh-session-report/types'
import { StatsPage, type StatsInjected } from './StatsPage.tsx'
import { StatsPanelIcon } from './StatsPanelIcon.tsx'
import { de, en, es, fr, ja, NS, pt, ru, zh, type StatsKey } from './locales.ts'

const PANEL_ID = 'stats' as MainPanelId

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Stats page copy. */
    'stats': StatsKey
  }
}

/** Required services for slot registration, locale dictionaries, the report Remote, and access. */
export const inject = ['slots', 'locale', 'remote', 'remote.sessionReport', 'remoteAccess']

/**
 * Register the stats main panel and its sidebar entry while the current Peer
 * may collect the session report.
 * @param ctx - browser services used by these contributions.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'ui-stats: dictionaries')
  const t = ctx.locale.bind(NS)
  ctx.remoteAccess.whenAccess('sessionReport/collect', function* () {
    const load = async (): Promise<SessionReportData | undefined> => {
      try {
        const result = await ctx.remote.sessionReport.collect()
        return result.ok ? result.value : undefined
      } catch (_error: unknown) {
        // A rejected call leaves the outcome unknown; the page shows the same
        // localized retry as a Remote failure.
        return undefined
      }
    }
    yield ctx.slots.inject('main', () => ctx.slots.register({
      name: 'main',
      key: PANEL_ID,
      locale: NS,
      inject: (): StatsInjected => ({ load }),
    }, StatsPage))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist',
      id: PANEL_ID,
      order: 20,
      locale: NS,
      label: () => t('panel'),
    }, StatsPanelIcon))
  })
}
