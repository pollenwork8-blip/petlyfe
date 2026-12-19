/**
 * Draws the official PetLyfe mark into generated cards and documents. The ID
 * card and lost-pet poster print on an accent-green header band, so they use
 * the cream artwork; a light paper needs the green artwork instead.
 */
const CREAM_MARK = '/brand/petlyfe-dark.svg'
const GREEN_MARK = '/brand/petlyfe-light.svg'

/** The artwork's own aspect ratio (1000 × 182.5). */
const RATIO = 1000 / 182.5

/**
 * Draws the mark at `x`/`y` for the given height. Set `onLight` for the green
 * artwork on cream paper. Returns false when the artwork could not be loaded,
 * so callers can fall back to a wordmark.
 */
export async function drawBrandMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  onLight = false,
): Promise<boolean> {
  const image = await new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = onLight ? GREEN_MARK : CREAM_MARK
  })
  if (!image || !image.width) return false

  ctx.drawImage(image, x, y, height * RATIO, height)
  return true
}
