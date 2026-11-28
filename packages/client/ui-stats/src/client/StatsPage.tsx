/** Cross-session activity and usage analytics, folded from local session logs. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { Button, IconRefreshOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { SessionReportData } from '@deepseek-ai/dsh-session-report/types'
import { deriveStats, trendBuckets, type StatsRange, type StatsView } from './derive.ts'
import css from './StatsPage.module.css'
import { ActivityHeatmap, ChartHost, HourChart, ModelBars, StackedBars, TokenFlow, WeekdayBars } from './Charts.tsx'

/** Remote access to the Host session report. */
export interface StatsInjected {
  /**
   * Collect a fresh report. A resolved failure or a rejected call leaves the
   * outcome unknown, and the page shows the localized retry.
   */
  readonly load: () => Promise<SessionReportData | undefined>
}

/** Root-scoped stats page props derived from the framework and injected load. */
export type StatsPageProps = PropsRuntime<'main'>
  & InjectFace<StatsInjected>
  & PropsLocale<'stats'>

type PageState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly report: SessionReportData }
  | { readonly kind: 'failed' }

const RANGES: readonly StatsRange[] = ['7', '30', 'all']
/** A Sunday, the anchor that lets weekday labels render Sunday-first. */
const WEEKDAY_ANCHOR_MS = Date.parse('2024-01-07T00:00:00')

/**
 * Render the companion and engineering figures of every stored Session.
 * @param props - framework copy and the report loader.
 * @returns the scrollable stats page for the selected range.
 */
export function StatsPage(props: StatsPageProps) {
  const { load, t } = props
  const [state, setState] = useState<PageState>({ kind: 'loading' })
  const [range, setRange] = useState<StatsRange>('30')
  const cancelled = useRef(false)
  useEffect(() => {
    cancelled.current = false
    return () => { cancelled.current = true }
  }, [])
  const reload = useCallback(() => {
    setState({ kind: 'loading' })
    void load().then((report) => {
      if (cancelled.current) return
      setState(report === undefined ? { kind: 'failed' } : { kind: 'ready', report })
    })
  }, [load])
  useEffect(() => { reload() }, [reload])

  const locale = t('locale')
  const numbers = useMemo(() => new Intl.NumberFormat(locale), [locale])
  const formatNumber = useCallback((value: number) => numbers.format(value), [numbers])
  const formatSeconds = useCallback((ms: number) => (ms / 1000).toFixed(1), [])
  const formatDate = useCallback((dateKey: string) => new Intl
    .DateTimeFormat(locale, { month: 'short', day: 'numeric' })
    .format(new Date(`${dateKey}T00:00:00`)), [locale])
  const formatTime = useCallback((ms: number) => new Intl
    .DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' })
    .format(ms), [locale])
  const weekdayNames = useMemo(() => Array.from({ length: 7 }, (_, index) => new Intl
    .DateTimeFormat(locale, { weekday: 'short' })
    .format(WEEKDAY_ANCHOR_MS + index * 86_400_000)), [locale])

  const view: StatsView | undefined = state.kind === 'ready'
    ? deriveStats(state.report, range)
    : undefined

  if (state.kind === 'failed') {
    return (
      <div className={css.page}>
        <div className={css.feedback}>
          <p className={css.errorText}>{t('error')}</p>
          <Button variant="primary" size="sm" icon={<IconRefreshOutlineRegular size={13} />} onClick={reload}>{t('retry')}</Button>
        </div>
      </div>
    )
  }

  const empty = state.kind === 'ready' && (view?.sessions ?? 0) === 0
  const unreadable = state.kind === 'ready' ? state.report.totals.unreadable : 0

  return (
    <div className={css.page}>
      <div className={css.scroll}>
        <div className={css.content}>
          <header className={css.header}>
            <div>
              <h1 className={css.title}>{t('title')}</h1>
              <p className={css.subtitle}>{t('subtitle')}</p>
              {state.kind === 'ready' && (
                <p className={css.meta}>
                  {t('updated', { time: formatTime(state.report.generatedAt) })}
                  {' · '}
                  {t('timezone', { zone: state.report.timeZone })}
                </p>
              )}
            </div>
            <div className={css.headerActions}>
              <div className={css.tabs} role="group" aria-label={t('title')}>
                {RANGES.map(option => (
                  <button
                    key={option}
                    type="button"
                    className={clsx(css.tab, option === range && css.tabActive)}
                    aria-pressed={option === range}
                    onClick={() => { setRange(option) }}
                  >
                    {option === 'all' ? t('rangeAll') : option === '7' ? t('range7') : t('range30')}
                  </button>
                ))}
              </div>
              <Button variant="outline" size="sm" icon={<IconRefreshOutlineRegular size={13} />} onClick={reload} disabled={state.kind === 'loading'}>{t('refresh')}</Button>
            </div>
          </header>
          {unreadable > 0 && (
            <p className={css.notice}>{t('unreadable', { count: formatNumber(unreadable) })}</p>
          )}
          {state.kind === 'loading' && <p className={css.loading}>{t('loading')}</p>}
          {empty && <p className={css.empty}>{t('empty')}</p>}
          {view !== undefined && !empty && (
            <>
              <section className={css.section}>
                <h2 className={css.sectionTitle}>{t('sectionCompanion')}</h2>
                <div className={css.kpiGrid}>
                  <Kpi label={t('kpiSessions')} value={formatNumber(view.sessions)} />
                  <Kpi label={t('kpiActiveDays')} value={formatNumber(view.days.length)} />
                  <Kpi label={t('kpiStreak')} value={t('unitDays', { count: formatNumber(view.streak.current) })} />
                  <Kpi label={t('kpiLongestStreak')} value={t('unitDays', { count: formatNumber(view.streak.longest) })} />
                  <Kpi label={t('kpiMessages')} value={formatNumber(view.userMessages + view.assistantMessages)} />
                  <Kpi label={t('kpiTurns')} value={formatNumber(view.turns)} />
                  <Kpi label={t('kpiToolCalls')} value={formatNumber(view.toolCalls)} badge={view.toolFailures > 0 ? t('failedLabel', { count: formatNumber(view.toolFailures) }) : undefined} />
                </div>
                <div className={css.card}>
                  <h3 className={css.cardTitle}>{t('firstTalkTitle')}</h3>
                  <FirstTalkBar
                    you={view.turnsUserStarted}
                    other={view.turnsOtherStarted}
                    youLabel={t('firstTalkYou')}
                    otherLabel={t('firstTalkCrush')}
                    format={formatNumber}
                  />
                  <p className={css.help}>{t('injectedLabel')}: {formatNumber(view.injectedMessages)} — {t('injectedHelp')}</p>
                </div>
              </section>
              <section className={css.section}>
                <h2 className={css.sectionTitle}>{t('sectionActivity')}</h2>
                <div className={css.card}>
                  <h3 className={css.cardTitle}>{t('heatTitle')}</h3>
                  <ChartHost>
                    {hover => (
                      <>
                        <ActivityHeatmap
                          days={view.days}
                          formatDate={formatDate}
                          onHover={hover}
                          cellLabel={day => t('heatCell', {
                            date: formatDate(day.date),
                            user: formatNumber(day.userMessages),
                            assistant: formatNumber(day.assistantMessages),
                          })}
                          emptyLabel={date => t('heatCellEmpty', { date: formatDate(date) })}
                        />
                        <div className={css.heatLegend}>
                          <span>{t('heatLess')}</span>
                          <i className={clsx(css.heatCell, css.heatCell1)} />
                          <i className={clsx(css.heatCell, css.heatCell2)} />
                          <i className={clsx(css.heatCell, css.heatCell3)} />
                          <i className={clsx(css.heatCell, css.heatCell4)} />
                          <span>{t('heatMore')}</span>
                        </div>
                      </>
                    )}
                  </ChartHost>
                </div>
                <div className={css.card}>
                  <h3 className={css.cardTitle}>{t('trendTitle')}</h3>
                  <div className={css.legendRow}>
                    <span className={css.legendItem}><i className={clsx(css.legendDot, css.barUser)} />{t('trendYou')}</span>
                    <span className={css.legendItem}><i className={clsx(css.legendDot, css.barAssistant)} />{t('trendCrush')}</span>
                  </div>
                  <ChartHost>
                    {hover => <StackedBars
                      buckets={trendBuckets(view.days).map(bucket => ({
                        user: bucket.user,
                        assistant: bucket.assistant,
                        label: bucket.label,
                        tooltip: t('heatCell', {
                          date: bucket.label,
                          user: formatNumber(bucket.user),
                          assistant: formatNumber(bucket.assistant),
                        }),
                      }))}
                      onHover={hover}
                    />}
                  </ChartHost>
                </div>
                <div className={css.cardPair}>
                  <div className={css.card}>
                    <h3 className={css.cardTitle}>{t('hourTitle')}</h3>
                    <ChartHost>
                      {hover => <HourChart
                        hours={view.hours}
                        onHover={hover}
                        tooltip={hour => t('hourTooltip', {
                          hour: `${hour.hour}`,
                          user: formatNumber(hour.userMessages),
                          assistant: formatNumber(hour.assistantMessages),
                        })}
                      />}
                    </ChartHost>
                  </div>
                  <div className={css.card}>
                    <h3 className={css.cardTitle}>{t('weekdayTitle')}</h3>
                    <ChartHost>
                      {hover => <WeekdayBars
                        weekdays={view.weekdays}
                        names={weekdayNames}
                        format={formatNumber}
                        onHover={hover}
                        label={(name, count) => t('weekdayTooltip', { weekday: name, count: formatNumber(count) })}
                      />}
                    </ChartHost>
                  </div>
                </div>
              </section>
              <section className={css.section}>
                <h2 className={css.sectionTitle}>{t('sectionUsage')}</h2>
                <div className={css.kpiGrid}>
                  <Kpi label={t('kpiOutputTokens')} value={formatNumber(view.usage.outputTokens)} />
                  <Kpi label={t('kpiCacheHit')} value={`${cacheHit(view)}%`} />
                  <Kpi label={t('kpiFirstToken')} value={avgSeconds(view.ttftMs, view.ttftSteps, formatSeconds)} />
                  <Kpi label={t('kpiResponse')} value={avgSeconds(view.llmMs, view.llmCalls, formatSeconds)} />
                  <Kpi
                    label={t('kpiDecodeSpeed')}
                    value={view.decodeMs > 0
                      ? t('unitTokensPerSecond', { count: (view.decodeTokens / view.decodeMs * 1000).toFixed(1) })
                      : '—'}
                  />
                  <Kpi label={t('toolTimeLabel')} value={avgSeconds(view.toolMs, view.toolCalls, formatSeconds)} />
                </div>
                <div className={css.card}>
                  <h3 className={css.cardTitle}>{t('tokenTitle')}</h3>
                  <TokenFlow
                    uncached={view.usage.uncachedInputTokens}
                    cached={view.usage.cacheReadTokens}
                    cacheWrite={view.usage.cacheWriteTokens}
                    output={view.usage.outputTokens}
                    format={formatNumber}
                    labels={{
                      uncached: t('tokenUncached'),
                      cached: t('tokenCached'),
                      cacheWrite: t('tokenWrite'),
                      output: t('tokenOutput'),
                    }}
                  />
                </div>
                {view.models.length > 0 && (
                  <div className={css.card}>
                    <h3 className={css.cardTitle}>{t('modelTitle')}</h3>
                    <ChartHost>
                      {hover => <ModelBars
                        models={view.models}
                        format={formatNumber}
                        onHover={hover}
                        label={model => `${model.key} · ${t('modelRow', { count: formatNumber(model.calls) })}`}
                      />}
                    </ChartHost>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/** One labelled figure tile. */
function Kpi(props: { readonly label: string; readonly value: string; readonly badge?: string | undefined }) {
  return (
    <div className={css.kpiCard}>
      <span className={css.kpiLabel}>{props.label}</span>
      <span className={css.kpiValue}>{props.value}</span>
      {props.badge !== undefined && <span className={css.kpiBadge}>{props.badge}</span>}
    </div>
  )
}

/** Two-segment you/Crush first-talk split with counts. */
function FirstTalkBar(props: {
  readonly you: number
  readonly other: number
  readonly youLabel: string
  readonly otherLabel: string
  readonly format: (value: number) => string
}) {
  const total = props.you + props.other
  const youPercent = total === 0 ? 0 : Math.round(props.you / total * 100)
  return (
    <div>
      <div className={css.flowBar} aria-hidden>
        <div className={clsx(css.flowSegment, css.flowFirstYou)} style={{ width: `${youPercent}%` }} />
        <div className={clsx(css.flowSegment, css.flowFirstCrush)} style={{ width: `${100 - youPercent}%` }} />
      </div>
      <div className={css.legendRow}>
        <span className={css.legendItem}>
          <i className={clsx(css.legendDot, css.flowFirstYou)} />
          {props.youLabel} · {props.format(props.you)}
        </span>
        <span className={css.legendItem}>
          <i className={clsx(css.legendDot, css.flowFirstCrush)} />
          {props.otherLabel} · {props.format(props.other)}
        </span>
      </div>
    </div>
  )
}

/** Cache reads over all input tokens, as a rounded percent; 0 when nothing was read. */
function cacheHit(view: StatsView): number {
  const input = view.usage.uncachedInputTokens + view.usage.cacheReadTokens
  return input === 0 ? 0 : Math.round(view.usage.cacheReadTokens / input * 100)
}

/** Mean milliseconds scaled to one-decimal seconds, with an em dash when no step timed. */
function avgSeconds(totalMs: number, count: number, format: (ms: number) => string): string {
  return count === 0 ? '—' : format(totalMs / count)
}
