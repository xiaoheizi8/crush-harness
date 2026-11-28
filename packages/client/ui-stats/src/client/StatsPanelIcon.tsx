/** Decorative glyph for the stats sidebar entry. */
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'

/**
 * Render the bar-chart glyph at the size the sidebar asks for; the sidebar
 * owns its accessible navigation label. The glyph is the row's direct icon
 * child, matching every other panel row.
 * @param props - the sidebar's icon share: the requested edge and whether the panel is selected.
 * @returns decorative bar-chart icon.
 */
export function StatsPanelIcon({ size }: PropsRuntime<'sidebar.panellist'>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      aria-hidden
    >
      <path d="M2.5 13.5h11" />
      <path d="M4.8 13.5V8.6" />
      <path d="M8 13.5V4.4" />
      <path d="M11.2 13.5v-6.9" />
    </svg>
  )
}
