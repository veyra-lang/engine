import { coursesByName, goals, format } from './records.mjs'
import { trips, locations } from './places.mjs'
import { equipment, tools, gearIcon } from './gear.mjs'
import { circuit, plate, routeCards } from './passport.mjs'
export const by = id => document.getElementById(id)
const text = (id, value) => {
  const el = by(id)
  if (el.textContent !== value) el.textContent = value
}
const icon = (name, cls = '') =>
  '<svg aria-hidden="true" class="' + cls + '"><use href="#' + name + 'Icon"/></svg>'
const badges = bits => [0, 1, 2].map(n => icon('moon', bits & (1 << n) ? 'got' : '')).join('')
const action = (id, label, pill = '', hot = false) =>
  '<button data-act="' +
  id +
  '" class="' +
  (hot ? 'first' : '') +
  '">' +
  label +
  (pill ? '<small>' + pill + '</small>' : '') +
  '</button>'
const step = (what, how) => '<div class="how"><span>' + what + '</span><b>' + how + '</b></div>'
const toggle = (label, id, value) =>
  '<label>' +
  label +
  '<input type="checkbox" data-field="' +
  id +
  '" ' +
  (value ? 'checked' : '') +
  '></label>'
const powerHints = [
  'Tailwind · More speed',
  'Feather · Higher jump',
  'Shell · One free hit',
  'Keel · Extra grip',
]
const helpIntro = [
  'Follow the crescent crumbs. The orange pad launches you. Hold Jump, then release at the green flags.',
  'Follow the spoon left. The slim knife skips a whisk. Charge on the last belt. Release at the flags.',
  'Steer into the breeze. After the second flag the fast belt splits left. Jump its gap or take the wide right bend.',
  'Leap from the turquoise flags. The wheel needs speed to clear the gap. Lean into gusts on the swaying ropes.',
  ...trips.map(row => row.help),
]
const replays = [
  'Fresh from the market!',
  'Soup for one.',
  'Right on thyme.',
  'The sky’s the limit.',
  ...trips.map(
    (row, j) =>
      [
        'Freshly delivered',
        'Kitchen closed',
        'Right on thyme',
        'Above the clouds',
        'Picked today',
        'Safe in port',
        'Right on schedule',
        'Back to the surface',
        'Lanterns lit',
        'Back in orbit',
      ][(j + 4) % locations.length],
  ),
]
const crowd = {
  launch: [
    ['Jelly', 'Chat, is that legal cheese?'],
    ['Kettle', 'Let it cook.'],
    ['Tick', 'Time is a flat cheddar.'],
    ['Puff', 'No floor, no problem.'],
  ],
  1: [
    ['Toast', 'xqcL for the tiny chef'],
    ['Rind', 'All that juice.'],
    ['Gouda', 'That crumb was personal.'],
  ],
  2: [
    ['Toast', 'The juice!'],
    ['Basil', 'Air time, chat.'],
    ['Marmalade', 'Flight of the brie.'],
  ],
  3: [
    ['Jelly', 'Halfway to fondue.'],
    ['Peach', 'Save a slice for me.'],
    ['Toast', 'Flag secured, chat.'],
  ],
  4: [
    ['Basil', 'That olive has hands.'],
    ['Toast', 'Mild contact.'],
    ['Sage', 'Shaken, lightly salted.'],
  ],
  5: [
    ['Marmalade', 'One more run.'],
    ['Toast', 'Gravity ate the cheese.'],
    ['Puff', 'Chat, no clipping that.'],
  ],
  7: [
    ['Jelly', 'xqcL'],
    ['Toast', 'Deliver the juice.'],
    ['Rind', 'One more run?'],
  ],
}
export function interfaceFor(vm, book, host) {
  const { e, a, s } = vm,
    { settings, rows } = book
  const panel = by('dialog'),
    content = by('content'),
    steer = by('steer'),
    keyboard = by('keys').innerHTML,
    gauge = by('hud').querySelector('.gauge'),
    leanPads = by('hud').querySelectorAll('button.lean')
  let card = '',
    sequence = -1,
    collected = -1,
    noticeAt = 0,
    firstHelp = true
  let band = 0
  // The loading screen closes like an iris on the moon once the first picture
  // of the game stands behind it. Tests and calm settings skip the movement.
  function leaveOpening() {
    const opening = by('splash')
    if (opening.hidden || opening.classList.contains('gone')) return
    if (__WHEEL_INSPECT__ || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      opening.hidden = true
      return
    }
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        opening.classList.add('gone')
        setTimeout(() => (opening.hidden = true), 700)
      }),
    )
  }
  function display(state) {
    by('welcome').hidden = state !== 'menu'
    by('closet').hidden = state !== 'outfit'
    by('hud').hidden = state !== 'ride'
    by('arrival').hidden = state !== 'finish'
    by('reel').hidden = state !== 'replay'
    by('stage').dataset.page = state
    leaveOpening()
  }
  function gamepad(active) {
    document.body.classList.toggle('gamepad', active)
    if (active) by('padIssue')?.remove()
    by('go').lastChild.nodeValue = active ? 'A · Roll out' : 'Roll out'
    by('manual').querySelector('span').textContent = active ? 'Y · How to play' : 'How to play'
    text('again', active ? 'X · Retry' : 'One more run')
    text('back', active ? 'B · Courses' : 'Courses')
    by('keys').innerHTML = active
      ? '<div><kbd>L</kbd> steer</div><div><kbd>LT</kbd> brake</div><div><kbd>A</kbd> jump</div>'
      : keyboard
    for (let i = 0; i < leanPads.length; i++) {
      leanPads[i].classList.remove('pad-held')
      leanPads[i].querySelector('span').textContent = active ? ['LB', 'RB'][i] : ['Q', 'E'][i]
    }
    if (host.mode() === 'finish') nextLabel()
    if (active && (card === 'guide' || card === 'prefs')) open(card, false)
  }
  function nextLabel() {
    by('continue').querySelector('b').textContent =
      (host.pad()?.using ? 'A · ' : '') +
      (book.receipt?.opened
        ? 'Open island ' + book.receipt.opened
        : s.level === coursesByName.length
          ? 'Island map'
          : 'Next island')
  }
  function select() {
    const gear = by('gear')
    gear.innerHTML =
      gearIcon(settings.gear) +
      '<span>' +
      (settings.gear ? tools[settings.gear].name : 'Gear') +
      '</span>'
    gear.setAttribute('aria-label', 'Gear · ' + tools[settings.gear].name)
    gear.title = 'Choose equipment · G or D-pad up'
    text('number', circuit(s.level) + ' · ' + s.level + ' / ' + coursesByName.length)
    by('rush').setAttribute('aria-pressed', String(host.rush()))
    by('oneLife').hidden = !host.rush()
    by('courses').title =
      locations[s.theme] + ' · ' + plate(s.level).length + ' m · ' + s.par / 120 + ' s target'
    by('courses').setAttribute(
      'aria-label',
      'All courses. Selected ' +
        s.level +
        ', ' +
        coursesByName[s.level - 1] +
        '. ' +
        locations[s.theme],
    )
    by('shopMoney').textContent = book.wallet.coins.toLocaleString('en-US')
    text('course', coursesByName[s.level - 1])
    text('title', coursesByName[s.level - 1])
    text(
      'status',
      'Course ' + s.level + '. ' + coursesByName[s.level - 1] + '. ' + helpIntro[s.level - 1],
    )
    by('rail').innerHTML = '<i></i>'
    for (let i = 1; i < s.markers; i++) {
      const point = document.createElement('b')
      point.style.left = (100 * a.mark.s[i]) / s.finishS + '%'
      by('rail').append(point)
    }
  }
  function chat(key) {
    if (!settings.chat || !crowd[key]) return
    const list = crowd[key]
    const [label, words] =
      list[(key === 'launch' ? s.level - 1 : s.level + s.sequence) % list.length]
    text('name', label)
    text('quip', words)
    noticeAt = s.lap + 232
  }
  function reset() {
    sequence = -1
    collected = -1
    noticeAt = 0
    firstHelp = true
    chat('launch')
  }
  function prompt(line = '', mood = '') {
    const el = by('hint')
    el.hidden = !line
    if (line) {
      text('hint', line)
      if (el.dataset.mood !== mood) el.dataset.mood = mood
    }
  }
  function update() {
    if (sequence !== s.sequence) {
      sequence = s.sequence
      if (s.signal) {
        if (s.lap > noticeAt - 54 || s.signal === 5) chat(s.signal)
      }
    }
    if (by('pocket').textContent !== String(s.pocket)) {
      text('pocket', String(s.pocket))
      by('pocket').setAttribute('aria-label', s.pocket + ' coins picked up this run')
    }
    const showChain = s.chain >= 3 && s.elapsedPick > 53
    by('combo').hidden = !showChain
    if (showChain) text('combo', s.chain + ' in a row')
    if (collected !== s.found) {
      collected = s.found
      by('score').innerHTML = badges(s.found)
      by('score').setAttribute('aria-label', s.crumbs + ' of 3 moon crumbs')
    }
    text('time', format(s.clock + s.penalty))
    text('speed', Math.max(0, s.vs).toFixed(1))
    by('rail').firstElementChild.style.transform = 'scaleX(' + e.courseDone() + ')'
    by('needle').style.left = 50 + Math.max(-46, Math.min(46, s.lean * 40)) + '%'
    const recover = e.recovery()
    text('balance', recover ? (recover < 0 ? 'Lean left' : 'Lean right') : 'Balance')
    const balance = Math.round(Math.max(-100, Math.min(100, s.lean * 87)))
    if (gauge.getAttribute('aria-valuenow') !== String(balance)) {
      gauge.setAttribute('aria-valuenow', String(balance))
      gauge.setAttribute(
        'aria-valuetext',
        Math.abs(balance) < 4
          ? 'Level'
          : (balance < 0 ? 'Left ' : 'Right ') + Math.abs(balance) + '%',
      )
    }
    leanPads[0].classList.toggle('alert', recover < 0)
    leanPads[1].classList.toggle('alert', recover > 0)
    const pad = host.pad()?.using,
      touch = !pad && host.touch(),
      jumpKey = pad ? 'A' : 'Space',
      rollHint = pad ? 'Hold RT to roll' : 'Hold W to roll',
      jump = e.takeoff()
    if (pad) {
      leanPads[0].classList.toggle('pad-held', s.lastBalance < -0.15)
      leanPads[1].classList.toggle('pad-held', s.lastBalance > 0.15)
    }
    by('keys').style.visibility = s.clock < 975 ? 'visible' : 'hidden'
    const charging = s.powerTicks > 0 && s.phase === 0 && !s.side
    const hint = by('hint')
    if (hint.hasAttribute('data-power') !== charging) hint.toggleAttribute('data-power', charging)
    if (charging) {
      const fraction = Math.round(s.charge * 100)
      hint.style.setProperty('--charge', fraction + '%')
      by('power').value = fraction
    }
    by('power').hidden = !charging
    const hold = touch ? 'Hold Jump' : 'Hold ' + jumpKey
    if (s.phase === 1) {
      if (s.fallReason === 5) prompt('Float sank · +1 s', 'fall')
      else prompt(s.fallReason === 4 ? 'Wafer broke · +1 s' : 'Off the edge · +1 s', 'fall')
    } else if (s.side) {
      if (s.righting) prompt('Back on the rim')
      else if (s.attachment === 3) prompt('Release Lean to spring back', 'go')
      else prompt(s.side > 0 ? 'Lean left to get up' : 'Lean right to get up', 'go')
    } else if (charging) {
      if (jump === 2 || (!s.grounded && s.airGrace > 0)) prompt('Release now!', 'go')
      else if (jump === 1) prompt('Hold to the flags')
      else if (s.charge >= 1) prompt('Full power · Release', 'go')
      else prompt('Release to jump')
    } else if (jump) prompt(hold, jump === 2 ? 'go' : '')
    else if (s.danger > 4 && recover) prompt(recover < 0 ? 'Lean left' : 'Lean right', 'go')
    else if (
      s.grounded &&
      s.support >= 0 &&
      a.deck.effect[s.support] === 1 &&
      a.deck.elapsed[s.support] > 33
    )
      prompt('Wafer cracking · Keep rolling', 'fall')
    else if (s.nextSlow < 10 && s.grounded) {
      const limit = s.speedLimit.toFixed(1) + ' m/s'
      prompt(
        s.vs > s.speedLimit ? 'Brake · Below ' + limit : 'Hold below ' + limit,
        s.vs > s.speedLimit ? 'fall' : 'go',
      )
    } else if (s.shieldFlash > 0) prompt('Shell saved you', 'go')
    else if (s.sailAge < 136 && e.powerLeft(s.lastPower)) prompt(powerHints[s.lastPower - 10], 'go')
    else if (s.grounded && s.support >= 0 && a.deck.effect[s.support] === 2 && s.clock < 1600)
      prompt('Keep to the centre')
    else if (s.signal === 3 && s.noticeAge < 128) {
      const previous = rows[s.level - 1].splits[s.checkpoint - 1]
      const now = host.split()
      const split =
        previous && now
          ? ' · ' + (now <= previous ? '−' : '+') + format(Math.abs(now - previous)) + ' s'
          : ''
      prompt('Checkpoint' + split, 'go')
    } else if (s.signal === 4 && s.noticeAge < 104) prompt('Ouch!', 'fall')
    else if (s.signal === 6 && s.noticeAge < 210 && s.mercy > 0)
      prompt('Steady paws · The wheel helps until the next flag', 'go')
    else if (s.signal === 6 && s.noticeAge < 136) prompt(host.auto() ? 'Back on track' : rollHint)
    else if (s.nextPad < 5 && s.nextPad > 0.5 && s.level === 1 && s.cs < 40) prompt('Spring ahead')
    else if (s.vs < 0.1 && s.clock > 86 && !host.auto() && !s.brakeTime) prompt(rollHint)
    else if (pad && s.clock < 348 && s.level === 1) prompt('Left stick steers · Right stick leans')
    else if (s.level === 1 && s.clock < 460 && touch && firstHelp)
      prompt('Slide the left pad to steer')
    else if (s.level === 2 && s.cs > 40 && s.cs < 44.3) prompt('Follow the turner')
    else if (s.level === 2 && s.cs > 71 && s.cs < 75) prompt('Shortcut on the right')
    else if (s.level === 3 && s.cs > 86 && s.cs < 91) prompt('Fast belt on the left')
    else if (s.level === 4 && s.cs > 46.5 && s.cs < 53) prompt('Lean into the wind')
    else prompt()
    // Chatter shares the upper message slot. A cue always gets priority.
    by('chat').hidden =
      !settings.chat ||
      s.lap >= noticeAt ||
      s.lap < 97 ||
      !by('hint').hidden ||
      s.phase !== 0 ||
      !s.grounded ||
      !!recover ||
      s.brakeTime > 0 ||
      s.jumpTimer > 0 ||
      s.nextPad < 5 ||
      s.nearJump < 9 ||
      s.markDistance < 2.8 ||
      (s.signal === 8 && s.noticeAge < 69)
  }
  steer.addEventListener('pointerdown', () => {
    firstHelp = false
  })
  function arrive(improved) {
    text('caption', coursesByName[s.level - 1] + ' · Delivered')
    text(
      'story',
      host.rush()
        ? 'Clean delivery!'
        : e.awards() === 7
          ? 'Perfect delivery!'
          : replays[s.level - 1],
    )
    const receipt = book.receipt
    text('pay', '+' + receipt.pay)
    const detail =
      (receipt.newTrick ? ' · ' + tools[s.attachment].name + ' stamp' : '') +
      (receipt.daily ? ' · Daily bonus included' : '')
    const details =
      receipt.coins + ' picked up + ' + (receipt.pay - receipt.coins) + ' bonus' + detail
    text('payslip', book.stored ? details : 'Session only')
    by('winnings').setAttribute(
      'aria-label',
      receipt.pay + ' coins added, ' + details + '. Open shop',
    )
    text('elapsed', format(s.result) + ' s')
    text('record', improved ? 'Personal best' : 'Best ' + format(rows[s.level - 1].best) + ' s')
    const bits = e.awards()
    by('ribbons').innerHTML = ['moon', 'time', 'heart']
      .map((name, k) => {
        const awarded = !!(bits & (1 << k))
        const caption =
          k === 0
            ? s.crumbs + ' / 3 moon crumbs'
            : k === 1
              ? 'Within ' + Math.round(s.par / 120) + ' s'
              : goals[k]
        return (
          '<li class="ribbon ' +
          name +
          (awarded ? ' earned' : '') +
          '" aria-label="' +
          caption +
          (awarded ? ', earned' : ', missed') +
          '">' +
          icon(name) +
          caption +
          (awarded ? icon('ok') : '') +
          '</li>'
        )
      })
      .join('')
    nextLabel()
    text(
      'status',
      'Finished in ' + format(s.result) + ' seconds with ' + s.crumbs + ' moon crumbs.',
    )
  }
  function open(id, remember = true, interrupted = false) {
    if (remember) host.pauseClock()
    const menu = host.mode() === 'menu'
    card = id
    panel.dataset.card = id
    let body = '',
      heading = ''
    const extra = host.page?.(id)
    if (extra) {
      heading = extra.heading
      body = extra.body
    } else if (id === 'equipment' && menu) {
      heading = 'Gear'
      body = equipment(book, s.level, format)
    } else if (id === 'lost') {
      heading = s.bumps ? 'Bumped!' : 'Wheel down'
      body =
        '<p>One life ended at ' +
        Math.floor(e.courseDone() * 100) +
        '% of ' +
        coursesByName[s.level - 1] +
        '. Finish without a bump or a fall to bank your coins and 16 extra.</p>' +
        action('restart', 'Try again', '', true) +
        action('tour', 'Use checkpoints') +
        action('home', 'Back to map')
    } else if (id === 'guide') {
      heading = 'How to play'
      const here = plate(s.level)
      body =
        '<p>' +
        helpIntro[s.level - 1] +
        '</p><aside>' +
        locations[s.theme] +
        ' · ' +
        here.length +
        ' m · ' +
        here.count +
        ' coins · ' +
        here.par +
        ' s target</aside>'
      if (host.pad()?.using) {
        body +=
          step('Steer', 'Left stick or D-pad') +
          step('Lean', 'Right stick or LB / RB') +
          step('Roll / Brake', 'RT / LT or B') +
          step('Jump', 'Hold A, then release') +
          step('Retry flag', 'X · left button') +
          step('Pause', 'Menu / Start') +
          '<aside>Roll out starts automatic motion. Squeeze RT to set your own speed. Each retry adds one second.</aside>'
      } else if (host.touch()) {
        body +=
          step('Steer', 'Slide the left pad') +
          step('Balance', 'Lean left or right') +
          step('Brake', 'Hold Brake') +
          step('Jump', 'Hold, then release') +
          '<aside>Slide from Steer to Brake while turning. To jump during a lean, slide down onto Jump.</aside>' +
          '<details class="keyboard"><summary>Keyboard controls</summary><aside>W rolls. A and D steer. Lean with Q and E or J and L. Brake with S or K. Hold Space or I and release to jump. R returns to the last flag.</aside></details>'
      } else {
        body +=
          step('Roll', 'Hold W or ↑') +
          step('Steer', 'A / D or ← / →') +
          step('Lean', 'Q / E or J / L') +
          step('Brake', 'S, K or ↓') +
          step('Jump', 'Hold Space or I, then release') +
          step('Retry flag', 'R')
      }
      body +=
        '<aside>The longer you hold, the further you jump. Power fills in 0.6 seconds. If the cheese tips over, lean the other way or tap Jump to stand it back up.</aside>'
      if (!host.touch() && !host.pad()?.using)
        body +=
          '<aside>If the pointer moves right, lean left. Roll out starts automatic motion. Each retry adds one second.</aside>'
      if (host.pad()?.connected && !host.pad().using)
        body +=
          '<aside>Gamepad · Left stick steers, right stick leans. RT rolls, LT brakes. A jumps, X retries and Menu pauses.</aside>'
      body += action('done', menu ? 'Got it' : 'Back to pause', '', true)
      body +=
        '<details class="quick-note"><summary>Charms and crossings</summary>' +
        '<p>The orange propeller gives you a tailwind. The feather adds lift to your next jump. The pink shell absorbs one hit. The blue anchor keeps a tighter grip on ice and in a crosswind.</p>' +
        '<p>Pick up a charm by rolling through it. Its effect lasts a few seconds. A retry clears the effect and returns any charms ahead of the flag.</p>' +
        '<p>Brake before the red floats and watch the speed limit. If the red lights come on, slow down to let the deck rise. Release Jump at the green flags on a lifting bridge.</p></details>' +
        '<details class="quick-note"><summary>Coins and challenges</summary>' +
        '<p>Finish to bank your coins. Returning to a flag keeps your pickups. Starting over clears them.</p>' +
        '<p>Get 20 extra coins for a first delivery, 8 per new stamp and 4 per moon crumb. Each run also pays 8, 12, 16, 20 or 24 by chapter. Pick up three in a row for each chain bonus, up to 9. Land on the centre of a jump to earn one more, up to 6.</p>' +
        '<p>One life adds 16 coins. A bump or fall ends that attempt. Today’s course pays 24 extra once per UTC day.</p>' +
        '<p>Outfits change Mimo’s moves. The wheel changes how each surface sounds. Neither changes your speed. Coins, times and purchases stay in this browser.</p></details>'
    } else if (id === 'prefs') {
      heading = 'Settings'
      const modes = [
        ['auto', 'Adaptive'],
        ['sharp', 'Full resolution'],
        ['fast', 'Lightweight'],
      ]
      body =
        '<label>Picture<select data-field="quality">' +
        modes
          .map(
            ([id, label]) =>
              '<option value="' +
              id +
              '" ' +
              (id === settings.quality ? 'selected' : '') +
              '>' +
              label +
              '</option>',
          )
          .join('') +
        '</select></label>'
      body +=
        toggle('Sound effects', 'sound', settings.sound) +
        toggle('Music', 'music', settings.music) +
        toggle('Race a ghost', 'rival', settings.rival) +
        (host.skies?.() ?? '') +
        toggle('Snack chat', 'chat', settings.chat) +
        toggle('Camera flourishes', 'motion', settings.motion)
      if (host.pad()?.connected) {
        body +=
          '<label>Stick dead zone<select data-pad-zone>' +
          [0.1, 0.18, 0.28]
            .map(
              zone =>
                '<option value="' +
                zone +
                '"' +
                (host.pad().deadzone === zone ? ' selected' : '') +
                '>' +
                Math.round(zone * 100) +
                '%</option>',
            )
            .join('') +
          '</select></label><aside>Raise this if the stick drifts. Applies until you close the game.</aside>'
      }
      body +=
        action('guide', 'How to play') + action('done', menu ? 'Done' : 'Back to pause', '', true)
    } else if (id === 'list') {
      heading = 'Travel journal'
      band = s.chapter
      body = routeCards(book, s.level, band, badges)
    } else {
      heading = 'Paused'
      body = '<p>' + coursesByName[s.level - 1] + ' · ' + format(s.clock + s.penalty) + ' s</p>'
      if (interrupted)
        body +=
          '<aside id="padIssue" role="status">Controller disconnected. Reconnect or use the keyboard or touch.</aside>'
      body +=
        action('resume', 'Continue', '', true) +
        (host.rush() ? '' : action('retry', 'Back to flag', '+1 s')) +
        action('restart', 'Fresh start') +
        action('list', 'Courses') +
        action('guide', 'How to play') +
        action('prefs', 'Settings') +
        action('home', 'Back to map')
    }
    if (id === 'guide' && menu)
      body +=
        '<aside>Island map · Left and right change course. Up and down change chapter. Enter rolls out. With a gamepad, press down for the next chapter or B to reach the latest open island.</aside>'
    text('heading', heading)
    content.innerHTML = body
    if (!panel.open) panel.showModal()
    const focus =
      content.querySelector('button.chosen') ?? content.querySelector('button.first,select,button')
    focus?.focus({ preventScroll: true })
    if (id === 'list') focus?.scrollIntoView({ block: 'nearest' })
  }
  function exit(resume = true) {
    if (panel.open) panel.close()
    card = ''
    if (resume) host.resumeClock()
  }
  function dismiss() {
    if (host.leaveCard?.(card)) return
    if (card === 'lost') {
      exit(false)
      host.select(s.level)
      return
    }
    if (card !== 'pause' && host.mode() === 'ride') open('pause', false)
    else exit()
  }
  by('close').onclick = dismiss
  panel.addEventListener('cancel', e => {
    e.preventDefault()
    dismiss()
  })
  content.addEventListener('change', ev => {
    if (ev.target.hasAttribute('data-pad-zone')) {
      host.pad().deadzone = Number(ev.target.value)
      return
    }
    const f = ev.target.dataset.field
    if (!f || !(f in settings)) return
    settings[f] =
      f === 'quality' ? ev.target.value : f === 'sky' ? Number(ev.target.value) : ev.target.checked
    if (f === 'sound') {
      host.sound.set(settings.sound)
      host.sound.fire(3)
    }
    host.settings()
    book.save()
  })
  content.addEventListener('click', ev => {
    const button = ev.target.closest('button')
    if (button?.dataset.equip !== undefined && card === 'equipment') {
      host.equip(Number(button.dataset.equip))
      exit()
      return
    }
    if (button?.dataset.circuit != null) {
      band = Number(button.dataset.circuit)
      content.innerHTML = routeCards(book, s.level, band, badges)
      content.querySelector('[data-circuit="' + band + '"]').focus({ preventScroll: true })
      return
    }
    if (button?.dataset.daily) {
      const value = Number(button.dataset.daily)
      exit(false)
      host.select(value)
      return
    }
    if (button && host.act?.(button.dataset, card)) return
    const id = button?.dataset.act
    if (!id) return
    if (id.startsWith('stage')) {
      exit(false)
      host.select(Number(id.slice(5)))
      return
    }
    if (id === 'tour' || id === 'home') {
      exit(false)
      if (id === 'tour' && host.rush()) host.toggleRush()
      if (id === 'tour') host.restart()
      else host.select(s.level)
      return
    }
    if (id === 'done') {
      dismiss()
      return
    }
    if (id === 'resume') {
      exit()
      return
    }
    if (id === 'restart') {
      exit(false)
      host.restart()
      return
    }
    if (id === 'retry') {
      exit(false)
      host.retry()
      return
    }
    open(id, false)
  })
  by('gear').onclick = () => open('equipment')
  window.addEventListener('keydown', ev => {
    if (
      ev.code === 'KeyG' &&
      host.mode() === 'menu' &&
      !panel.open &&
      !ev.repeat &&
      !ev.metaKey &&
      !ev.ctrlKey &&
      !ev.altKey
    ) {
      ev.preventDefault()
      open('equipment')
    }
  })
  by('rush').onclick = () => host.toggleRush()
  by('winnings').onclick = host.shop
  by('prefs').onclick = () => open('prefs')
  by('manual').onclick = () => open('guide')
  by('courses').onclick = () => open('list')
  const total = coursesByName.length
  by('prev').onclick = () => host.select(1 + ((s.level + total - 2) % total))
  by('next').onclick = () => host.select(1 + (s.level % total))
  by('pause').onclick = () => open('pause')
  by('go').onclick = () => host.run(true)
  by('again').onclick = () => host.restart()
  by('continue').onclick = () => {
    if (s.level < coursesByName.length) {
      host.select(s.level + 1, { newIsland: book.receipt?.opened === s.level + 1 })
    } else {
      host.select(s.level, { finishedTour: book.receipt?.first })
    }
  }
  by('back').onclick = () => {
    host.select(s.level)
  }
  return {
    display,
    select,
    reset,
    update,
    arrive,
    gamepad,
    open,
    exit,
    dismiss,
    modal: () => panel.open,
    get card() {
      return card
    },
  }
}
