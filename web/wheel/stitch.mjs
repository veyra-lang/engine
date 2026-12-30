import { cast, ink } from './cast.mjs'

// Small costume pieces share a single draw and the character's original fabric,
// enamel, embroidery and gold finishes. Patterns are expressed in thousandths of
// the model, and stitch.vey shapes them. Slot 1 is for a garment that is sewn
// while the one in slot 0 is still open.
export const cotton = 1,
  enamel = 2,
  stitch = 4,
  brass = 5

export function sewingKit(vm, small = false, pivot = [0, 0, 0], slot = 0) {
  const { e, a, s } = vm
  e.sewStart(slot, small, ...pivot)
  const start = s.castPoints
  // Profiles leave the third number out, corners the fourth.
  function trace(points) {
    points.forEach(([x, y, z = 1, shade = 1], i) => a.sewPath.set([x, y, z, shade], 4 * i))
    return points.length
  }
  function puff(
    x,
    y,
    z,
    w,
    h,
    d,
    tone,
    angle = 0,
    material = cotton,
    bulge = 1,
    tip = 0,
    pitch = 0,
    folds = 0,
  ) {
    e.sewPuff(slot, x, y, z, w, h, d, ink(tone), angle, material, bulge, tip, pitch, folds)
  }
  function lathe(
    x,
    y,
    z,
    points,
    tone,
    material = cotton,
    angle = 0,
    stretch = 1,
    pitch = 0,
    folds = 0,
  ) {
    const steps = trace(points)
    e.sewLathe(slot, x, y, z, steps, ink(tone), material, angle, stretch, pitch, folds)
  }
  function pin(x, y, z, radius, tone, material = enamel) {
    puff(x, y, z, radius, radius, radius, tone, 0, material)
  }
  function disk(x, y, z, r, depth, tone, material = enamel) {
    puff(x, y, z, r, r, depth, tone, 0, material, 0.785)
  }
  function pipe(path, radius, tone, material = stitch, taper = 0) {
    e.sewPipe(slot, trace(path), radius, ink(tone), material, taper)
  }
  function arc(
    x,
    y,
    z,
    rx,
    ry,
    radius,
    tone,
    from = 0,
    length = Math.PI * 2,
    material = brass,
    tilt = 0,
    dz = 0,
  ) {
    e.sewArc(slot, x, y, z, rx, ry, radius, ink(tone), from, length, material, tilt, dz)
  }
  function panel(tone, material, ...corners) {
    e.sewPanel(slot, trace(corners), ink(tone), material)
  }
  const belt = tone => e.sewBelt(slot, ink(tone))
  // The picture of a wheel, pressed into the rosette of an apron.
  const seal = (id, wax, accent) => e.sewSeal(slot, id, ink(wax), ink(accent))
  function finish() {
    e.sewTake(slot)
    return s.castPoints > start ? cast(vm, true, slot).computeVertexNormals() : null
  }
  return { puff, lathe, pipe, arc, pin, disk, panel, belt, seal, finish, small }
}
