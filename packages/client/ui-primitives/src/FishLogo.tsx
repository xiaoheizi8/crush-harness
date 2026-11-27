import type { IconProps } from './icons/props.ts'

/** Native viewBox of {@link FISH_LOGO_PATH} (width and height in user units). */
export const FISH_LOGO_VIEWBOX = { width: 24, height: 24 }

/**
 * The crush flutter mark: a soda bubble with a heart-shaped bubble colliding
 * into it, plus one spray droplet, as one path (the bubble, heart, and
 * droplet wind the same way so the nonzero fill unions them; the highlight
 * winds the opposite way so it knocks out). Exported for consumers that
 * compose their own svg (entrance effects, masks) around the same geometry.
 */
export const FISH_LOGO_PATH = 'M3.0 14.8A6.2 6.2 0 1 1 15.4 14.8A6.2 6.2 0 1 1 3.0 14.8ZM14.0 10.2C11.8 8.4 9.8 6.6 9.8 4.6C9.8 2.8 11.2 1.6 12.6 1.6C13.4 1.6 13.8 2.0 14.0 2.5C14.2 2.0 14.6 1.6 15.4 1.6C16.8 1.6 18.2 2.8 18.2 4.6C18.2 6.6 16.2 8.4 14.0 10.2ZM4.7 12.2A1.9 1.9 0 1 0 8.5 12.2A1.9 1.9 0 1 0 4.7 12.2ZM19.4 13.4A1.8 1.8 0 1 1 23.0 13.4A1.8 1.8 0 1 1 19.4 13.4Z'

/**
 * Render the crush flutter mark.
 * @param props.size - width in px (default 24; height keeps the 24:24 ratio).
 * @param props.className - extra class for layout placement.
 * @returns the logo svg (aria-hidden; pair with the wordmark for accessibility).
 */
export function FishLogo({ size = 24, className }: IconProps) {
  return (
    <svg
      width={size}
      height={(size * FISH_LOGO_VIEWBOX.height) / FISH_LOGO_VIEWBOX.width}
      className={className}
      viewBox={`0 0 ${FISH_LOGO_VIEWBOX.width} ${FISH_LOGO_VIEWBOX.height}`}
      fill="none"
      aria-hidden="true"
    >
      <path d={FISH_LOGO_PATH} fill="currentColor" />
    </svg>
  )
}
