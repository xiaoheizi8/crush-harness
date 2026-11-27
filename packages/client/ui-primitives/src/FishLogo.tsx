import type { IconProps } from './icons/props.ts'

/** Native viewBox of {@link FISH_LOGO_PATH} (width and height in user units). */
export const FISH_LOGO_VIEWBOX = { width: 24, height: 22 }

/**
 * The crush whale silhouette: body, heart tail, and eye as one path (the
 * body and tail wind the same way so the nonzero fill unions them; the eye
 * winds the opposite way so it knocks out). Exported for consumers that
 * compose their own svg (entrance effects, masks) around the same geometry.
 */
export const FISH_LOGO_PATH = 'M2.8 14.6C2.8 11.0 6.0 8.6 9.8 9.0C12.4 9.3 14.7 10.6 15.9 12.2C14.4 15.2 10.6 17.6 7.0 17.6C4.4 17.6 2.8 16.4 2.8 14.6ZM15.4 12.8C13.8 11.4 12.2 9.8 12.2 7.8C12.2 6.0 13.6 4.8 15.2 4.8C16.4 4.8 17.3 5.6 17.7 6.7C18.1 5.6 19.0 4.8 20.2 4.8C21.8 4.8 23.4 6.2 23.4 8.0C23.4 9.8 21.4 11.4 19.8 12.6C19.2 13.0 16.4 13.3 15.4 12.8ZM6.5 12.0C5.8 12.0 5.3 12.5 5.3 13.2C5.3 13.9 5.8 14.4 6.5 14.4C7.2 14.4 7.7 13.9 7.7 13.2C7.7 12.5 7.2 12.0 6.5 12.0Z'

/**
 * Render the crush whale mark.
 * @param props.size - width in px (default 24; height keeps the 24:22 ratio).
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
