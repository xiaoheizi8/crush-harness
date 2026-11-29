// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ActivityHeatmap, ChartHost, ModelBars, WeekdayBars } from '../src/client/Charts.tsx'
import css from '../src/client/StatsPage.module.css'

describe('chart edge cases', () => {
  it('ignores a hover request after the chart host unmounts', () => {
    let show: ((text: string, target: HTMLElement) => void) | undefined
    const view = render(<ChartHost>{(hover) => {
      show = hover
      return <span>chart</span>
    }}</ChartHost>)
    view.unmount()
    expect(() => {
      show?.('late hover', document.createElement('div'))
    }).not.toThrow()
  })

  it('renders no heatmap without counted days', () => {
    const view = render(<ActivityHeatmap days={[]} formatDate={date => date}
      cellLabel={() => 'cell'} emptyLabel={() => 'empty'} onHover={vi.fn()} />)
    expect(view.container.innerHTML).toBe('')
  })

  it('falls back to an empty name when weekday labels are missing', () => {
    const view = render(<WeekdayBars weekdays={[3]} names={[]} format={String}
      label={(name, count) => `${name}|${count}`} onHover={vi.fn()} />)
    expect(view.container.querySelector(`.${css.rowName}`)?.textContent).toBe('')
    expect(view.container.querySelector(`.${css.rowValue}`)?.textContent).toBe('3')
  })

  it('shows a zero percent share when no model has calls', () => {
    const view = render(<ModelBars models={[{ key: 'p/m', calls: 0 }]} format={String}
      label={model => model.key} onHover={vi.fn()} />)
    expect(view.container.querySelector(`.${css.rowValue}`)?.textContent).toBe('0 · 0%')
  })
})
