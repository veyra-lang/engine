// Store one set of source and destination intervals for both rendering and
// alpha picking. On very narrow panels the two borders shrink together.
function axis(origin, width, target, start, end) {
  const factor = start + end ? Math.min(1, target / (start + end)) : 1
  const edge = factor * start
  return {
    src: [origin, origin + start, origin + width - end, origin + width],
    dst: [0, edge, Math.max(edge, target - factor * end), target],
  }
}
function spans(s, canvas, w, h) {
  const { columns = 1, rows = 1, frame = 0 } = s.sheet ?? {}
  const sw = canvas.width / columns,
    sh = canvas.height / rows
  const [left, top, right, bottom] = s.slice ?? [0, 0, 0, 0]
  return [
    axis((frame % columns) * sw, sw, w, left, right),
    axis(Math.floor(frame / columns) * sh, sh, h, top, bottom),
  ]
}
function pixel({ src, dst }, x) {
  const i = x < dst[1] ? 0 : x < dst[2] ? 1 : 2
  const part = dst[i + 1] - dst[i]
  const t = part > 0 ? (x - dst[i]) / part : 0
  return Math.max(src[0], Math.min(src[3] - 1, Math.floor(src[i] + (src[i + 1] - src[i]) * t)))
}
export function spriteHit(image, s, x, y) {
  const { sheet, pixels } = image
  if (!s.slice && !s.sheet)
    return (
      pixels[(Math.floor(x * sheet.width) + sheet.width * Math.floor(y * sheet.height)) * 4 + 3] > 0
    )
  const [u, v] = spans(s, sheet, s.width, s.height)
  return pixels[4 * (pixel(u, x * s.width) + sheet.width * pixel(v, y * s.height)) + 3] > 0
}
export function drawSprite(g, image, s, w, h) {
  if (!s.sheet && !s.slice) return g.drawImage(image, -w * 0.5, -h * 0.5, w, h)
  const [u, v] = spans(s, image, w, h)
  // Canvas can interpolate from across a subrectangle boundary. Pixel
  // sampling avoids colours leaking between animation frames and edges.
  g.imageSmoothingEnabled = false
  for (let y = 0; y < 3; y++)
    for (let x = 0; x < 3; x++) {
      const dw = u.dst[x + 1] - u.dst[x],
        dh = v.dst[y + 1] - v.dst[y]
      const sw = u.src[x + 1] - u.src[x],
        sh = v.src[y + 1] - v.src[y]
      if (dw > 0 && dh > 0 && sw > 0 && sh > 0)
        g.drawImage(
          image,
          u.src[x],
          v.src[y],
          sw,
          sh,
          u.dst[x] - w * 0.5,
          v.dst[y] - h * 0.5,
          dw,
          dh,
        )
    }
}
