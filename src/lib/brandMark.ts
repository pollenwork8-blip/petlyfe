/**
 * Draws the official PetLyfe mark into the generated ID card and lost-pet
 * poster. Both documents print on the accent-green header band, so this is the
 * cream artwork; the app's on-screen logo picks its own variant via CSS.
 */
const SOURCE = '/brand/petlyfe-dark.svg'

/** The artwork's own aspect ratio (1000 × 182.5). */
const RATIO = 1000 / 182.5

/**
 * Draws the mark at `x`/`y` for the given height. Returns false when the
 * artwork could not be loaded, so callers can fall back to a wordmark.
 */
export async function drawBrandMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
): Promise<boolean> {
  const image = await new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = SOURCE
  })
  if (!image || !image.width) return false

  ctx.drawImage(image, x, y, height * RATIO, height)
  return true
}
