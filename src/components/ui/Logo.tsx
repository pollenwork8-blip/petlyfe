/**
 * The Petlyfe wordmark. Two files are shipped — dark green for light
 * backgrounds and cream for dark ones — and CSS shows exactly one of them, so
 * the logo stays legible whichever theme is active.
 */
type LogoProps = { height?: number }

export function Logo({ height = 34 }: LogoProps) {
  return (
    <span className="logo" style={{ height }}>
      <img className="logo-light" src="/brand/petlyfe-light.svg" alt="Petlyfe" />
      <img className="logo-dark" src="/brand/petlyfe-dark.svg" alt="" aria-hidden="true" />
    </span>
  )
}
