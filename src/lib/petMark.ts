/** Canvas version of the paw icon used when a pet has no photo. */
export function drawPetMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
): void {
  const scale = size / 24
  ctx.save()
  ctx.translate(cx - size / 2, cy - size / 2)
  ctx.scale(scale, scale)
  ctx.strokeStyle = color
  ctx.lineWidth = 1.6
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  const toes: [number, number, number][] = [
    [7, 8, 1.7],
    [17, 8, 1.7],
    [4.5, 13.2, 1.6],
    [19.5, 13.2, 1.6],
  ]
  for (const [x, y, radius] of toes) {
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.stroke()
  }

  ctx.beginPath()
  ctx.moveTo(12, 12.6)
  ctx.bezierCurveTo(9.3, 12.6, 7.3, 14.6, 7.3, 16.7)
  ctx.bezierCurveTo(7.3, 18.3, 8.6, 19.3, 10.2, 19.3)
  ctx.bezierCurveTo(11.2, 19.3, 11.5, 18.8, 12, 18.8)
  ctx.bezierCurveTo(12.5, 18.8, 12.8, 19.3, 13.8, 19.3)
  ctx.bezierCurveTo(15.4, 19.3, 16.7, 18.3, 16.7, 16.7)
  ctx.bezierCurveTo(16.7, 14.6, 14.7, 12.6, 12, 12.6)
  ctx.closePath()
  ctx.stroke()
  ctx.restore()
}
