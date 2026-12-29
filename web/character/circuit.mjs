// Three legs per signed waybill. Each authored leg has an operation,
// a destination island column and a seal offset from the line of flight.
const districts = [
  ['Orchard lifts', 'morning', 1, '#b1ce65', '#ed7645'],
  ['Candle quay', 'dusk', 2, '#de944d', '#79ded6'],
  ['Glass peaks', 'morning', 3, '#6dc8bf', '#e45443'],
  ['Violet switch', 'midnight', 2, '#879dc4', '#ffe597'],
  ['Comet fair', 'midnight', 3, '#6bafbb', '#f38598'],
]
export const jobs = [
  'Open flight',
  'Stamp',
  'Fine stamp',
  'Air spring',
  'Spring stamp',
  'Fold at hoop',
  'Low arch',
  'Run off pad',
  'Side letter',
  'Twin springs',
  'Low arch + spring',
  'High stamp',
]
const symbols = 'opxbufcrkdth'
const lines = [
  ['The milk round', 'o5= o4= o3=', 0],
  ['Pencil sketch', 'p5= o3= p4=', 0],
  ['Lotus lane', 'o3= p5+ o6=', 0],
  ['Late breakfast', 'k4= o2= p3-', 0],
  ['Stone ribbon', 'p3- p5= p4+', 0],
  ['Cherry branch', 'c5= o5= p3-', 0],
  ['For the beekeeper', 'k5= p4- k3=', 0],
  ['Fast friends', 'r3= o2= p5=', 0],
  ['Needle and thread', 'p5+ x4= p2=', 0],
  ['Sunrise bell', 'c3= k4= r6+', 0],

  ['Little blue boat', 'b6= o4= p3=', 0],
  ['Two shores', 'o3= u5= b6+', 0],
  ['Across the inlet', 'p3- d6= p5+', 0],
  ['Featherfall', 'f5= o5= p3=', 0],
  ['Salty caramel', 'b2- c3= u5+', 0],
  ['The first eclipse', 'p5= f4= x2-', 0],
  ['Chandlery', 'u5+ p4- u2+', 0],
  ['The cabin key', 'k3= b6+ c5=', -0.33],
  ['Duck under', 't6= k3= x3+', 0.32],
  ['Low tide', 'f3= d5= r6=', -0.46],

  ['Glass curtain', 'h5= p3= h4=', 0.36],
  ['Ice palace', 'x3- b5+ u3=', -0.58],
  ['Stacked saucers', 'u2- r4= d6=', 0.66],
  ['The silent wing', 'c4= f3= u6=', -0.62],
  ['Crate of candles', 'b6+ k5= h3-', 0.77],
  ['Snow pocket', 'p2- t5= u6=', -0.75],
  ['Running late', 'r6= b3- r2=', 0.83],
  ['Compass stone', 'u5- f2= h4=', -0.93],
  ['Wind sampler', 'h4+ u6- x3=', 0.94],
  ['The long way up', 't2- h5= b3+', -0.98],

  ['Little switch', 'c5= t3- k2=', 0.52],
  ['Roof garden', 'u2- d6+ x5=', -0.82],
  ['Silent theatre', 'f3- u6+ f4=', 0.68],
  ['Lift operators', 'b4= r6- u3+', -1.11],
  ['Out of tune', 'x3= c4= f6=', 0.89],
  ['Stone paper', 't5+ b3- d6=', -0.98],
  ['Ink and ivory', 'h2- f4= r5+', 1.04],
  ['Second shadow', 'u5= h3+ t2-', 0.81],
  ['Violet kite', 'k3= t5= f6+', -0.78],
  ['Second sunrise', 'f6= x4+ u2-', 1.15],

  ['Long shadows', 'h3- u6- h4+', -1.08],
  ['Marble race', 'r5+ t3= r6-', 1.21],
  ['Periscope', 't3+ f6= x3=', -0.89],
  ['Silent harbour', 'u6+ f3- d6=', 1.03],
  ['Velvet ladder', 'x3- r5= h3-', -1.17],
  ['Sugar glass', 'd5= t3- f5+', 1.13],
  ['Silver fox', 'f2= h4+ f6-', -0.94],
  ['Narrow passage', 't6= x2- t5+', 1.24],
  ['Aurora relay', 'r3+ f6= u2-', -1.23],
  ['Last dispatch', 't2- f5= h4-', 1.31],
]
export const circuit = lines.map(([title, pattern, wind], index) => {
  const region = Math.floor(index / 10)
  const [place, theme, station, color, tint] = districts[region]
  const legs = pattern.split(' ').map(mark => {
    if (!/^[opxbufcrkdth][1-7][-+=]$/.test(mark)) throw Error('Unknown postmark')
    return {
      action: symbols.indexOf(mark[0]),
      lane: +mark[1] - 4,
      bias: mark[2] === '-' ? -1 : mark[2] === '+' ? 1 : 0,
    }
  })
  return {
    id: 'bag' + (index + 1),
    number: index + 1,
    title,
    wind,
    station,
    region,
    place,
    theme,
    color,
    tint,
    legs,
    story: legs.every(l => l.action === 0)
      ? 'Three easy glides · Optional seals'
      : legs.map(l => jobs[l.action]).join(' · '),
  }
})
const byName = new Map(circuit.map(c => [c.id, c]))
export const dispatch = id => byName.get(id)
export function issue(e, card) {
  if (!e.openOffice(card.number, card.wind)) throw Error('Unknown district')
  for (const [i, l] of card.legs.entries()) {
    if (!e.assignLeg(i, l.action, l.lane, l.bias)) throw Error('Invalid air mail')
  }
}

export function guidance(e, s, marker, pad, touch) {
  const i = e.section(),
    job = e.job(i),
    next = e.job(i + 1)
  const cue = e.controlCue(s.px, s.pz, !s.grounded)
  const run = pad ? 'Hold RT' : touch ? 'Hold Run' : 'Hold Shift'
  const duck = pad ? 'Hold B' : touch ? 'Hold ↓' : 'Hold C'
  const wing = pad ? 'Hold A' : touch ? 'Hold the wing' : 'Hold Space'
  if (cue === 3) return duck + ' under arch'
  if (cue === 2) return run + ' to launch'
  if (job === 5 && s.pz > e.ringZ(i)) return 'Fold wing until hoop'
  if ((s.grounded || s.pz > e.ringZ(i)) && job === 8 && marker === 1) return 'Take the side letter'
  if (marker === 2 && job === 9) return 'Choose a blue spring'
  if (marker === 2 && job === 2) return 'Centre the small seal'
  if (marker === 3 && e.mandatory(i) && s.wingOpen)
    return job === 11
      ? 'Aim high for the star'
      : job === 2
        ? 'Thread the small seal'
        : 'Through the red seal'
  if (marker === 1 && i < 2 && s.pz < e.ringZ(i) - 1.9 && e.low(i + 1)) return duck + ' on landing'
  if (marker === 1 && i < 2 && s.pz < e.ringZ(i) - 1.9 && next === 8) return 'Find the side letter'
  if (job === 5 && !s.wingOpen && !s.grounded && s.pz < e.ringZ(i)) return wing + ' to glide'
  if (e.low(i) && marker === 1 && s.grounded && s.pz > e.isleZ(i)) return duck + ' under arch'
  if (marker === 2 && job === 7) return run + ' on orange'
  return ''
}

export function tip(job) {
  switch (job) {
    case 5:
      return 'Leave the wing closed on the orange strip. Pass through the striped hoop, then hold the wing and ride the blue spring.'
    case 6:
    case 10:
      return 'Duck under the arch before the strip. Let go of crouch at the far side and glide through the red seal.'
    case 7:
      return 'Hold Run as you approach the orange strip. Switch to glide in the air and pass through the red seal.'
    case 8:
      return 'The letter is off to one side. Bring it to the centre of the runway before taking off.'
    case 9:
      return 'Take either blue spring. The shorter line on the left skips the seal.'
    case 11:
      return 'Keep the wing open after takeoff and aim for the star high in the hoop.'
    case 4:
      return 'Fly through the red seal and keep the wing open for a second lift.'
    case 2:
      return 'Line up with the small dotted circle. A clean glide through its centre earns this postmark.'
    case 0:
    case 3:
      return 'Pick up the letters. Hold the wing after you leave each orange strip. Seals here are optional.'
    default:
      return 'Keep moving as you take off from the orange strip. Glide through the red seal at the centre of the hoop.'
  }
}
