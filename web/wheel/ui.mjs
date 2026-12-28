import { coursesByName, goals, format } from './records.mjs'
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
const helpIntro = [
  'Follow the crescent crumbs. Orange pads launch the wheel for you.',
  'Ride the moving turner. Beyond the second flag, the slim knife on the right skips a whisk.',
  'Steer into the breeze. After the second flag the fast belt splits left. Jump its gap or take the wide right bend.',
  'Leap from the turquoise flags. The wheel needs speed to clear the gap. Lean into gusts on the swaying ropes.',
]
const replays = [
  'Fresh from the market!',
  'Soup for one.',
  'Right on thyme.',
  'The sky’s the limit.',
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
  function display(state) {
    by('welcome').hidden = state !== 'menu'
    by('closet').hidden = state !== 'outfit'
    by('hud').hidden = state !== 'ride'
    by('arrival').hidden = state !== 'finish'
    by('stage').dataset.page = state
    by('splash').hidden = true
  }
  function gamepad(active) {
    document.body.classList.toggle('gamepad', active)
    if (active) by('padIssue')?.remove()
    by('go').lastChild.nodeValue = active ? 'A · Roll out' : 'Roll out'
    text('manual', active ? 'Y · How to play' : 'How to play')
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
      (host.pad()?.using ? 'A · ' : '') + (s.level === 4 ? 'All courses' : 'Next course')
  }
  function select() {
    text('number', 'Course ' + s.level + ' of 4')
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
      list[key === 'launch' ? s.level - 1 : (s.level + s.sequence) % list.length]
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
        host.sound.fire(s.signal)
        if (s.lap > noticeAt - 54 || s.signal === 5) chat(s.signal)
      }
    }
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
    if (s.phase === 1)
      prompt(s.fallReason === 2 ? 'Tipped over · +1 s' : 'Off the edge · +1 s', 'fall')
    else if (jump === 2) prompt(touch ? 'Jump now' : jumpKey + ' · Jump now', 'go')
    else if (jump === 1) prompt(touch ? 'Jump at the flags' : jumpKey + ' at the flags')
    else if (s.danger > 4 && recover) prompt(recover < 0 ? 'Lean left' : 'Lean right', 'go')
    else if (s.signal === 3 && s.noticeAge < 128) prompt('Checkpoint', 'go')
    else if (s.signal === 4 && s.noticeAge < 104) prompt('Ouch!', 'fall')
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
    text('story', replays[s.level - 1])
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
    if (id === 'guide') {
      heading = 'How to play'
      body = '<p>' + helpIntro[s.level - 1] + '</p>'
      if (host.pad()?.using) {
        body +=
          step('Steer', 'Left stick or D-pad') +
          step('Lean', 'Right stick or LB / RB') +
          step('Roll / Brake', 'RT / LT or B') +
          step('Jump', 'A · bottom button') +
          step('Retry flag', 'X · left button') +
          step('Pause', 'Menu / Start') +
          '<aside>Roll out starts automatic motion. Squeeze RT to set your own speed. Each retry adds one second.</aside>'
      } else if (host.touch()) {
        body +=
          step('Steer', 'Slide the left pad') +
          step('Balance', 'Lean left or right') +
          step('Brake', 'Hold Brake') +
          step('Jump', 'Tap Jump') +
          '<aside>Slide from Steer to Brake while turning. To jump during a lean, slide down onto Jump.</aside>' +
          '<details class="keyboard"><summary>Keyboard controls</summary><aside>W rolls. A and D steer. Lean with Q and E or J and L. Brake with S or K. Jump with Space or I. R returns to the last flag.</aside></details>'
      } else {
        body +=
          step('Roll', 'Hold W or ↑') +
          step('Steer', 'A / D or ← / →') +
          step('Lean', 'Q / E or J / L') +
          step('Brake', 'S, K or ↓') +
          step('Jump', 'Space or I') +
          step('Retry flag', 'R')
      }
      if (!host.touch() && !host.pad()?.using)
        body +=
          '<aside>If the pointer moves right, lean left. Roll out starts automatic motion. Each retry adds one second.</aside>'
      if (host.pad()?.connected && !host.pad().using)
        body +=
          '<aside>Gamepad · Left stick steers, right stick leans. RT rolls, LT brakes. A jumps, X retries and Menu pauses.</aside>'
      body += action('done', menu ? 'Got it' : 'Back to pause', '', true)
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
      heading = 'Courses'
      body = coursesByName
        .map((name, i) => {
          const rec = rows[i]
          const info = rec.best
            ? 'Best ' + format(rec.best) + ' s' + (rec.shortcut ? ' · Shortcut found' : '')
            : 'Target ' + [24, 26, 26, 27][i] + ' s'
          return (
            '<button data-act="stage' +
            (i + 1) +
            '" class="' +
            (s.level === i + 1 ? 'chosen' : '') +
            '"><span class="option">' +
            (i + 1) +
            ' · ' +
            name +
            '<small>' +
            info +
            '</small></span><span class="badges">' +
            badges(rec.stamps) +
            '</span></button>'
          )
        })
        .join('')
      body +=
        '<aside>Earn a stamp for collecting every crumb, meeting the target time and finishing without a fall or bump. Stamps carry over between runs on this device.</aside>'
    } else {
      heading = 'Paused'
      body = '<p>' + coursesByName[s.level - 1] + ' · ' + format(s.clock + s.penalty) + ' s</p>'
      if (interrupted)
        body +=
          '<aside id="padIssue" role="status">Controller disconnected. Reconnect or use the keyboard or touch.</aside>'
      body +=
        action('resume', 'Continue', '', true) +
        action('retry', 'Back to flag', '+1 s') +
        action('restart', 'Fresh start') +
        action('list', 'Courses') +
        action('guide', 'How to play') +
        action('prefs', 'Settings')
    }
    text('heading', heading)
    content.innerHTML = body
    if (!panel.open) panel.showModal()
    content
      .querySelector('button.first,button.chosen,select,button')
      ?.focus({ preventScroll: true })
  }
  function exit(resume = true) {
    if (panel.open) panel.close()
    card = ''
    if (resume) host.resumeClock()
  }
  function dismiss() {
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
    settings[f] = f === 'quality' ? ev.target.value : ev.target.checked
    if (f === 'sound') {
      host.sound.set(settings.sound)
      host.sound.fire(3)
    }
    host.settings()
    book.save()
  })
  content.addEventListener('click', ev => {
    const id = ev.target.closest('button')?.dataset.act
    if (!id) return
    if (id.startsWith('stage')) {
      exit(false)
      host.select(Number(id.slice(-1)))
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
  by('prefs').onclick = () => open('prefs')
  by('manual').onclick = () => open('guide')
  by('courses').onclick = () => open('list')
  by('prev').onclick = () => host.select(1 + ((s.level + 2) % 4))
  by('next').onclick = () => host.select(1 + (s.level % 4))
  by('pause').onclick = () => open('pause')
  by('go').onclick = () => host.run(true)
  by('again').onclick = () => host.restart()
  by('continue').onclick = () => {
    if (s.level < 4) {
      host.select(s.level + 1)
      host.run(true)
    } else {
      host.select(1)
      open('list')
    }
  }
  by('back').onclick = () => {
    host.select(s.level)
    open('list')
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
  }
}
