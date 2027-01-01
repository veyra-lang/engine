// Specialise at build time so games using only primitive shapes retain
// their serialized state layout. A hook may replace an exact default line.
// Changing a hook or a default without updating this mapping fails the build.
export function compoundKernel(base, addition) {
  const hooks = {
    pair: 'sa: int, sb: int,',
    event: 'partA: int, partB: int,',
    inertia: 'p3OffDiagonal(i)',
    initialize: 'p3Mount[i].next = 0\np3Mount[i].host = 0\np3Mount[i].ordinal = -1',
    remove: 'p3FreePieces(i)',
    bounds: ['p3Box3(i, dt)', 'p3ObjectBox(i, dt)'],
    expand:
      'if p3Body[i].shape == P3_COMPOUND || p3Body[j].shape == P3_COMPOUND {\n    p3MeetParts(i, j)\n    return\n}',
    identity: [
      'return p3Pair[p].a == a && p3Pair[p].b == b',
      'return p3Pair[p].sa == a && p3Pair[p].sb == b',
    ],
    register: 'p3Pair[p].sa = sa\np3Pair[p].sb = sb',
    narrow: 'a = p3Pair[p].sa\nb = p3Pair[p].sb',
    notice:
      'p3Event[e].partA = p3Mount[p3Pair[p].sa].ordinal\np3Event[e].partB = p3Mount[p3Pair[p].sb].ordinal',
    tumble:
      'if ix > 0.0 && speed > .25 && p3Body[i].shape == P3_COMPOUND {\n    p3AssemblyTumble(i, h)\n    continue\n}',
    energy: [
      'if p3Body[i].ix > 0.0 {',
      'if p3Body[i].ix > 0.0 && p3Body[i].shape == P3_COMPOUND {\n    sum += p3AssemblyEnergy(i)\n} else if p3Body[i].ix > 0.0 {',
    ],
    ray: 'if shape == P3_COMPOUND {\n    continue\n}\nif shape != 0 && p3Mount[i].host != 0 {\n    owner = p3Mount[i].host\n    p3PartPose(owner, i)\n}',
    hit: 'p3HitPart = -1\nif best >= 0 {\n    p3HitPart = p3Mount[best].ordinal\n    if p3Mount[best].host != 0 {\n        best = p3Mount[best].host\n    }\n}',
  }
  const lines = base.split('\n')
  const seen = new Set()
  for (let i = 0; i < lines.length; i++) {
    const match = /^( *)\/\/ optional compound (\w+)$/.exec(lines[i])
    if (!match) continue
    const [, space, name] = match
    if (!Object.hasOwn(hooks, name) || seen.has(name))
      throw Error('Unexpected compound hook ' + name)
    seen.add(name)
    const rule = hooks[name]
    if (Array.isArray(rule)) {
      if (lines[i + 1] !== space + rule[0]) throw Error('Changed compound default ' + name)
      lines[++i] = space + rule[1].replaceAll('\n', '\n' + space)
    } else lines[i] = space + rule.replaceAll('\n', '\n' + space)
  }
  if (seen.size !== Object.keys(hooks).length) throw Error('Missing optional compound hooks')
  return lines.join('\n').trimEnd() + '\n\n' + addition
}
