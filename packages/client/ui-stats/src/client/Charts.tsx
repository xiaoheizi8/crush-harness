/**
 * SVG and grid chart primitives for the stats page. Every chart hovers:
 * pointer entry positions a tooltip carrying the localized figures of the
 * cell under the cursor, so the dynamic read matches the range selection.
 */
import { useRef, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import type { StatsDayView, StatsHourView, StatsModelView } from './derive.ts'
import css from './StatsPage.module.css'

interface Hover {
  readonly left: number
  readonly top: number
  readonly text: string
}

/** Host a chart plus its hover tooltip in one positioned wrapper. */
export function ChartHost(props: {
  readonly children: (hover: (text: string, target: HTMLElement) => void) => ReactNode
  readonly className?: string
}) {
  const [hover, setHover] = useState<Hover | null>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const show = (text: string, target: HTMLElement): void => {
    const host = hostRef.current
    if (host === null) return
    const hostRect = host.getBoundingClientRect()
    const rect = target.getBoundingClientRect()
    setHover({
      left: Math.max(4, Math.min(hostRect.width - 4, rect.left - hostRect.left + rect.width / 2)),
      top: Math.max(0, rect.top - hostRect.top - 8),
      text,
    })
  }
  return (
    <div
      ref={hostRef}
      className={props.className ?? css.chartHost}
      onMouseLeave={() => { setHover(null) }}
    >
      {props.children(show)}
      {hover !== null && (
        <div className={css.tooltip} style={{ left: hover.left, top: hover.top }} role="tooltip">{hover.text}</div>
      )}
    </div>
  )
}

/** One stacked column: assistant segment over the user segment, both scaled to `max`. */
function Column(props: { readonly height: number; readonly userHeight: number; readonly assistantHeight: number }) {
  return (
    <>
      <rect
        className={css.barUser}
        x={0}
        y={props.height - props.userHeight - props.assistantHeight}
        width={11}
        height={props.userHeight}
        rx={1.5}
      />
      <rect
        className={css.barAssistant}
        x={0}
        y={props.height - props.assistantHeight}
        width={11}
        height={props.assistantHeight}
        rx={1.5}
      />
    </>
  )
}

/** Shared stacked-bar chart over day or hour buckets. */
export function StackedBars(props: {
  readonly buckets: readonly { user: number; assistant: number; label: string; tooltip: string }[]
  readonly onHover: (text: string, target: HTMLElement) => void
  readonly height?: number
}) {
  const max = Math.max(1, ...props.buckets.map(bucket => bucket.user + bucket.assistant))
  const height = props.height ?? 140
  return (
    <div className={css.barsRow}>
      {props.buckets.map((bucket, index) => (
        <div
          key={`${bucket.label}-${index}`}
          className={css.barColumn}
          onMouseEnter={(event) => { props.onHover(bucket.tooltip, event.currentTarget) }}
        >
          <svg viewBox={`0 0 11 ${height}`} preserveAspectRatio="none" className={css.barSvg}>
            <Column height={height} userHeight={bucket.user / max * height} assistantHeight={bucket.assistant / max * height} />
          </svg>
          {(index % Math.ceil(props.buckets.length / 8) === 0 || index === props.buckets.length - 1) && (
            <span className={css.barLabel}>{bucket.label}</span>
          )}
        </div>
      ))}
    </div>
  )
}

/** Heatmap intensity level of a day total against the observed maximum. */
export function heatLevel(total: number, max: number): string | undefined {
  if (total === 0) return css.heatCell0
  if (max <= 4) return css.heatCell1
  const ratio = total / max
  if (ratio <= 0.25) return css.heatCell1
  if (ratio <= 0.5) return css.heatCell2
  if (ratio <= 0.75) return css.heatCell3
  return css.heatCell4
}

/**
 * GitHub-style activity grid: columns are weeks, rows are Sunday-first weekdays.
 */
export function ActivityHeatmap(props: {
  readonly days: readonly StatsDayView[]
  readonly formatDate: (date: string) => string
  readonly cellLabel: (day: StatsDayView) => string
  readonly emptyLabel: (date: string) => string
  readonly onHover: (text: string, target: HTMLElement) => void
}) {
  const byDate = new Map(props.days.map(day => [day.date, day]))
  const max = Math.max(1, ...props.days.map(day => day.total))
  const firstDay = props.days[0]
  const lastDay = props.days[props.days.length - 1]
  if (firstDay === undefined || lastDay === undefined) return null
  // Week columns start at the Sunday of the first counted day. Calendar-day
  // arithmetic on a Date avoids DST drift that fixed millisecond steps would show.
  const firstDate = new Date(`${firstDay.date}T00:00:00`)
  firstDate.setDate(firstDate.getDate() - firstDate.getDay())
  const lastDate = new Date(`${lastDay.date}T00:00:00`)
  const weeks = Math.floor((lastDate.getTime() - firstDate.getTime()) / (7 * 86_400_000)) + 1
  const cellDate = (index: number): string => {
    const date = new Date(firstDate)
    date.setDate(date.getDate() + (index % 7) + Math.floor(index / 7) * 7)
    return dateKey(date.getTime())
  }
  return (
    <div className={css.heatScroll}>
      <div className={css.heatGrid} style={{ gridTemplateColumns: `repeat(${weeks}, 12px)` }}>
        {Array.from({ length: weeks * 7 }, (_, cell) => {
          const key = cellDate(cell)
          const day = byDate.get(key)
          const total = day?.total ?? 0
          return (
            <div
              key={cell}
              className={clsx(css.heatCell, heatLevel(total, max))}
              onMouseEnter={(event) => {
                props.onHover(
                  day === undefined ? props.emptyLabel(key) : props.cellLabel(day),
                  event.currentTarget,
                )
              }}
            />
          )
        })}
      </div>
    </div>
  )
}

/** `YYYY-MM-DD` key of an instant measured as local-time epoch arithmetic. */
function dateKey(ms: number): string {
  const date = new Date(ms)
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** Horizontal weekday bars, largest count scaled to full width. */
export function WeekdayBars(props: {
  readonly weekdays: readonly number[]
  readonly names: readonly string[]
  readonly format: (count: number) => string
  readonly label: (name: string, count: number) => string
  readonly onHover: (text: string, target: HTMLElement) => void
}) {
  const max = Math.max(1, ...props.weekdays)
  return (
    <div className={css.rowsList}>
      {props.weekdays.map((count, index) => {
        const name = props.names[index] ?? ''
        return (
          <div
            key={index}
            className={css.rowItem}
            onMouseEnter={(event) => { props.onHover(props.label(name, count), event.currentTarget) }}
          >
            <span className={css.rowName}>{name}</span>
            <span className={css.rowTrack}>
              <span className={css.rowFill} style={{ width: `${count / max * 100}%` }} />
            </span>
            <span className={css.rowValue}>{props.format(count)}</span>
          </div>
        )
      })}
    </div>
  )
}

/** Model share rows with provider/model identity and call counts. */
export function ModelBars(props: {
  readonly models: readonly StatsModelView[]
  readonly format: (count: number) => string
  readonly label: (model: StatsModelView) => string
  readonly onHover: (text: string, target: HTMLElement) => void
}) {
  const max = Math.max(1, ...props.models.map(model => model.calls))
  const total = props.models.reduce((sum, model) => sum + model.calls, 0)
  return (
    <div className={css.rowsList}>
      {props.models.map(model => (
        <div
          key={model.key}
          className={css.rowItem}
          onMouseEnter={(event) => { props.onHover(props.label(model), event.currentTarget) }}
        >
          <span className={css.rowNameWide}>{model.key}</span>
          <span className={css.rowTrack}>
            <span className={css.rowFillModel} style={{ width: `${model.calls / max * 100}%` }} />
          </span>
          <span className={css.rowValue}>{props.format(model.calls)} · {total === 0 ? '0' : Math.round(model.calls / total * 100)}%</span>
        </div>
      ))}
    </div>
  )
}

/** Four-segment token flow bar with a legend. */
export function TokenFlow(props: {
  readonly uncached: number
  readonly cached: number
  readonly cacheWrite: number
  readonly output: number
  readonly format: (count: number) => string
  readonly labels: { readonly uncached: string; readonly cached: string; readonly cacheWrite: string; readonly output: string }
}) {
  const parts = [
    { key: 'uncached' as const, value: props.uncached, className: css.flowUncached },
    { key: 'cached' as const, value: props.cached, className: css.flowCached },
    { key: 'cacheWrite' as const, value: props.cacheWrite, className: css.flowCacheWrite },
    { key: 'output' as const, value: props.output, className: css.flowOutput },
  ]
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  if (total === 0) return null
  return (
    <div>
      <div className={css.flowBar}>
        {parts.map(part => part.value === 0 ? null : (
          <div key={part.key} className={clsx(css.flowSegment, part.className)} style={{ width: `${part.value / total * 100}%` }} title={`${props.labels[part.key]}: ${props.format(part.value)}`} />
        ))}
      </div>
      <div className={css.flowLegend}>
        {parts.map(part => (
          <span key={part.key} className={css.legendItem}>
            <i className={clsx(css.legendDot, part.className)} />
            {props.labels[part.key]} · {props.format(part.value)}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Hour-of-day stacked bars with localized tooltips and sparse axis labels. */
export function HourChart(props: {
  readonly hours: readonly StatsHourView[]
  readonly tooltip: (hour: StatsHourView) => string
  readonly onHover: (text: string, target: HTMLElement) => void
}) {
  const buckets = props.hours.map(hour => ({
    user: hour.userMessages,
    assistant: hour.assistantMessages,
    label: `${hour.hour}`,
    tooltip: props.tooltip(hour),
  }))
  return <StackedBars buckets={buckets} onHover={props.onHover} height={110} />
}
