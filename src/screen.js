// CRT artwork and input live in the screen's own pixel coordinates.
import { reader, resumeName } from './resume.js'
import { projects, github, contacts, email, openLink } from './content.js'
const chrome = '#cbc9c1',
  white = '#fffffa',
  ink = '#171925',
  blue = '#162c7c'

export function surface(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')
  const box = (x, y, w, h, col) => {
    c.fillStyle = col
    c.fillRect(x, y, w, h)
  }
  const text = (str, x, y, size, col = ink, align = 'left', face = 'Arial', weight = 500) => {
    c.font = weight + ' ' + size + 'px ' + face
    c.textAlign = align
    c.fillStyle = col
    c.fillText(str, x, y)
  }
  const circle = (x, y, r, col) => {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fillStyle = col
    c.fill()
  }
  const wrap = (str, x, y, width, size, step, col = ink) => {
    let line = ''
    c.font = '500 ' + size + 'px Arial'
    for (const word of str.split(' ')) {
      if (c.measureText(line + ' ' + word).width > width) {
        text(line, x, y, size, col)
        y += step
        line = ''
      }
      line += (line ? ' ' : '') + word
    }
    text(line, x, y, size, col)
    return y + step
  }
  return { canvas, c, box, text, circle, wrap }
}

function landscape() {
  const { canvas, c, box, circle } = surface(320, 240)
  let seed = 7
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const sky = c.createLinearGradient(0, 0, 0, 240)
  ;['#263564', '#6368a9', '#cf8698', '#ffb47f', '#ffd68b', '#8e81ab', '#475081'].forEach((col, i) =>
    sky.addColorStop(i / 6, col),
  )
  box(0, 0, 320, 240, sky)
  for (let i = 0; i < 110; i++) box(Math.floor(rnd() * 320), Math.floor(rnd() * 84), 1, 1, '#fff9e1aa')
  circle(195, 104, 34, '#ffdd98')
  circle(195, 104, 30, '#fff1b2')
  for (let i = 0; i < 46; i++) {
    const x = rnd() * 310,
      y = 56 + rnd() * 83
    for (let j = 0; j < 5; j++)
      box(Math.floor(x + rnd() * 33), Math.floor(y + rnd() * 5), Math.floor(rnd() * 31), 1, '#ffc9a552')
  }
  const hills = ['#a16583', '#714e76', '#4c426b', '#343857', '#172338']
  hills.forEach((col, i) => {
    let noise = 0
    for (let x = 0; x < 320; x++) {
      noise = noise * 0.93 + rnd() * 3 - 1.5
      let v = Math.abs(x - 194) - i * 15
      const y = Math.min(
        152 + i * 2,
        Math.floor(151 + i * 4 - v * (0.44 + 0.19 * Math.sin(x * 0.042 + i * 2)) * 0.8 + noise),
      )
      if (i >= 2 && y < 145 + i * 4) box(x, Math.floor(y - rnd() * 4), 1, 9, col)
      box(x, y, 1, 163 - y, col)
    }
  })
  for (let y = 163; y < 240; y++) {
    const x = (rnd() - 0.5) * 12
    c.drawImage(canvas, 0, 324 - y, 320, 1, Math.round(x), y, 320, 1)
    box(0, y, 320, 1, '#676dab5a')
    for (let j = 0; j < 5; j++) box(Math.floor(rnd() * 320), y, rnd() * 22, 1, '#e9bfe033')
    box(194 - Math.floor(rnd() * 23), y, rnd() * 29, 1, '#ffcb7dbb')
  }
  for (let i = 0; i < 90; i++) {
    const x = i < 48 ? Math.floor(rnd() * 87) : 320 - Math.floor(rnd() * 53)
    const height = (1 - Math.min(x, 320 - x) / 100) * (40 + rnd() * 69)
    for (let y = 0; y < height; y++) {
      const w = Math.floor(((y % 14) + y) * (0.042 + rnd() * 0.07))
      box(x - w, Math.floor(216 - height + y), w * 2 + 1, 2, '#141d30')
    }
  }
  // Only animate the small indexed-pixel landscape. Desktop windows and
  // text have an independent full-resolution texture, redrawn on input.
  const frame = surface(320, 240)
  let previous = -1,
    meteor = null
  const stars = Array.from({ length: 31 }, () => [Math.floor(rnd() * 318), Math.floor(5 + rnd() * 58)])
  function animate(seconds, focused) {
    const fps = focused ? 15 : 7
    const t = Math.floor(seconds * fps) / fps
    if (previous === t) return false
    previous = t
    const { c: ctx, box: pixel } = frame
    ctx.drawImage(canvas, 0, 0)
    for (let y = 163; y < 220; y++) {
      const d = y - 163
      const shift = Math.round(
        (1 + d * 0.06) * Math.sin(y * 1.6 + t * 2.9) + Math.sin(y * 0.71 - t * 2.7),
      )
      const left = 100 + Math.floor(d * 0.22)
      ctx.drawImage(canvas, left + shift, y, 160 - d * 0.46, 1, left, y, 160 - d * 0.46, 1)
      if (Math.sin(d * 1.5 + t * 2.5) > 0.12)
        pixel(
          190 + Math.round(Math.cos(y * 7.5 + t * 0.79) * (d * 0.37 + 6)),
          y,
          3 + Math.floor(6 + 5 * Math.sin(y + t * 4)),
          1,
          '#fff4b4ad',
        )
    }
    for (const [x, y] of stars) {
      if (Math.cos(x + t * 2.6) > 0.7) {
        pixel(x - 1, y, 3, 1, '#fff5c593')
        pixel(x, y - 1, 1, 3, '#fff8de')
      }
    }
    for (let i = 0; i < 5; i++) {
      const x = Math.round((133 + t * 7.5 + i * 18) % 391) - 32
      const y = Math.round(
        69 + Math.abs(i - 2) * 6 + Math.sin(t * 0.63 + i) * 4 + Math.cos(x * 0.032) * 5,
      )
      const wing = 0.4 + 0.95 * Math.sin(4.7 * t + i * 1.35)
      for (let j = -4; j <= 4; j++)
        pixel(x + j, y - Math.round(Math.sqrt(Math.abs(j)) * wing), 1, 1, '#302648')
    }
    if (meteor && t > 0) {
      const u = (t - meteor.start) * 1.18
      if (u > 1) meteor = null
      else if (u >= 0) {
        ctx.globalAlpha = Math.sin(Math.PI * u)
        for (let i = 0; i < 46; i++) {
          const x = Math.floor(meteor.x + u * 124 - i)
          const y = Math.floor(meteor.y + (u * 124 - i) * 0.31)
          if (y > 0 && y < 74)
            pixel(x, y, 2, i < 4 ? 2 : 1, i < 4 ? '#fffde6' : i < 20 ? '#ffd38fbb' : '#ffeda34d')
        }
        ctx.globalAlpha = 1
      }
    }
    return true
  }
  animate(0)
  return {
    canvas: frame.canvas,
    animate,
    shoot(u, v) {
      meteor = {
        x: Math.max(0, Math.min(198, u * 320 - 58)),
        y: Math.min(33, v * 116),
        start: previous,
      }
    },
  }
}

export function desktop(actions) {
  const { canvas, c, box, text, wrap } = surface(960, 720)
  const sky = landscape()
  const cursor = [0.5, 0.5]
  let visible = false
  function track(dx, dy) {
    if (!on || booting) return
    cursor[0] = Math.min(0.983, Math.max(0.014, cursor[0] + dx))
    cursor[1] = Math.min(0.971, Math.max(0.017, cursor[1] + dy))
    visible = true
    dirty = true
    point(...cursor, 'move')
  }
  function arrow() {
    c.save()
    c.translate(cursor[0] * 960, cursor[1] * 720)
    const path = new Path2D('M0 0L0 58L14 44L26 69L38 63L26 38L47 38Z')
    c.fillStyle = '#fffdf5'
    c.strokeStyle = '#171923'
    c.lineWidth = 4
    c.lineJoin = 'round'
    c.fill(path)
    c.stroke(path)
    c.restore()
  }
  let on = true,
    booting = false,
    bootTimer
  function power() {
    visible = false
    clearTimeout(bootTimer)
    on = !on
    booting = on
    menu = false
    current = ''
    selected = -1
    drag = null
    dirty = true
    if (on)
      bootTimer = setTimeout(() => {
        booting = false
        dirty = true
      }, 660)
    actions.power(on)
  }
  let current = '',
    selected = -1,
    menu = false,
    minimized = false,
    zones = [],
    drag = null,
    hover = '',
    dirty = true,
    old = ''
  const pdf = reader(actions.asset, () => {
    dirty = true
  })
  const reading = () => current === resumeName && !minimized
  let x = 76,
    y = 53
  const bevel = (x, y, w, h, pressed = false) => {
    box(x, y, w, h, pressed ? white : ink)
    box(x, y, w - 3, h - 3, pressed ? ink : white)
    box(x + 4, y + 4, w - 8, h - 8, chrome)
    box(x + 4, y + h - 6, w - 8, 3, pressed ? white : '#777676')
    box(x + w - 6, y + 4, 3, h - 8, pressed ? white : '#777676')
  }
  const action = (name, x, y, w, h, fn) => zones.push({ name, x, y, w, h, fn })
  const button = (name, x, y, w, h, fn, pressed = false) => {
    bevel(x, y, w, h, pressed || hover === name)
    text(name, x + w / 2, y + h * 0.68, 27, ink, 'center', 'Arial', 600)
    action(name, x, y, w, h, fn)
  }
  function icon(id, x, y, scale = 1) {
    if (id === 4) {
      box(x + 10, y - 4, 60, 78, ink)
      box(x + 15, y + 1, 50, 68, '#fffef7')
      for (let k = 0; k < 2; k++) box(x + 21, y + 10 + k * 9, 37, 4, '#90979d')
      box(x, y + 29, 80, 36, ink)
      box(x + 2, y + 31, 76, 32, '#bd2e27')
      text('PDF', x + 40, y + 56, 26, white, 'center', 'Arial', 700)
      return
    }
    const shapes = [
      [
        '00000000000000',
        '01111100000000',
        '01222111111110',
        '01222222222210',
        '01111111111111',
        '01444444444431',
        '01333333333331',
        '01333333333331',
        '01333333333331',
        '01333333333331',
        '01111111111111',
      ],
      [
        '00011111111100',
        '00155555555100',
        '01544444445100',
        '01544444445100',
        '01547777745100',
        '01544444445100',
        '01547777445100',
        '01544444445100',
        '01555555555100',
        '01566666665100',
        '00111111111100',
      ],
      [
        '00111111111100',
        '01222222222210',
        '01255555555210',
        '01255444555210',
        '01255444555210',
        '01255555555210',
        '01254444445210',
        '01255555555210',
        '01222222222210',
        '01111111111110',
      ],
      [
        '00111111110000',
        '00144444411000',
        '00147777414100',
        '00144444411110',
        '00147777777410',
        '00144444444410',
        '00147777777410',
        '00144444444410',
        '00147777777410',
        '00144444444410',
        '00111111111110',
      ],
    ]
    const colors = [
      'transparent',
      ink,
      '#dc8e29',
      '#ffd458',
      '#fff9d7',
      '#4789bb',
      '#d3e3ed',
      '#556079',
    ]
    const p = scale * 6
    shapes[id].forEach((line, j) =>
      [...line].forEach((b, i) => {
        if (+b) box(x + i * p, y + j * p, p + 0.3, p + 0.3, colors[b])
      }),
    )
  }
  function show(app) {
    if (!on || booting) return
    menu = false
    minimized = false
    if (app === 'Contacts') return actions.focus('phone')
    if (app === 'Notepad') return actions.focus('notebook')
    if (app === 'Leave desk') return actions.focus('')
    if (app === resumeName) pdf.open()
    current = app
    selected = -1
    x = reading() ? 6 : 76
    y = reading() ? 6 : 53
    dirty = true
  }
  const items = ['My Work', 'About Me', 'Contacts', 'Notepad', resumeName]
  function draw(t, status, music, night) {
    const time = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    const state = [time, status, music, night].join()
    if (!dirty && old === state) return false
    old = state
    dirty = false
    zones = []
    if (!on || booting) {
      box(0, 0, 960, 720, '#0d1014')
      if (booting) {
        text('NIHAL OS', 480, 339, 52, '#fff7db', 'center', 'monospace', 700)
        box(316, 395, 328, 3, '#fbe9bc')
      }
      return true
    }
    c.clearRect(0, 0, 960, 720)
    if (night) box(0, 0, 960, 720, '#1a17583b')
    items.forEach((name, i) => {
      const a = i >= 3 ? 835 : 102,
        b = i === 4 ? 266 : 54 + (i % 3) * 182
      if (hover === name) box(a - 84, b - 15, 168, 139, '#4586e488')
      icon(i, a - 43, b)
      text(name, a + 2, b + 109, 29, '#111427', 'center', 'Arial', 700)
      text(name, a, b + 106, 29, white, 'center', 'Arial', 700)
      if (i === 3) text('Reviews', a, b + 141, 26, '#fffad8', 'center', 'Arial', 600)
      action(name, a - 87, b - 23, 174, 160, () => show(name))
    })
    if (current && !minimized) {
      const [w, h] = reading() ? [948, 636] : [808, 553]
      action('window', x, y, w, h, () => {})
      bevel(x, y, w, h)
      box(x + 8, y + 8, w - 16, 58, blue)
      text(
        reading()
          ? 'Nihal A Shetty  /  Resume.pdf'
          : selected >= 0
            ? 'My Work / ' + projects[selected].name
            : current,
        x + 28,
        y + 48,
        31,
        white,
        'left',
        'Arial',
        700,
      )
      action('title', x + 9, y + 8, w - 143, 58, () => {})
      button('–', x + w - 125, y + 14, 48, 46, () => {
        minimized = true
      })
      button('×', x + w - 67, y + 14, 48, 46, () => {
        current = ''
        selected = -1
      })
      box(x + 14, y + 75, w - 28, h - 90, '#fffef3')
      if (reading()) pdf.draw({ c, box, button, bevel, text, action })
      else if (current === 'My Work') {
        if (selected < 0) {
          text('C:\\Nihal\\Projects', x + 38, y + 135, 30, blue, 'left', 'monospace')
          projects.forEach(({ name, type }, i) => {
            const l = x + 40,
              top = y + 161 + i * 118
            if (hover === name) box(l - 6, top, 742, 110, '#dce7fc')
            icon(0, l, top + 12, 1.14)
            text(name, l + 130, top + 50, 36, ink, 'left', 'Arial', 700)
            text(type, l + 130, top + 88, 27, '#565766')
            text('›', x + 735, top + 71, 44, blue)
            action(name, l - 6, top, 742, 110, () => {
              selected = i
            })
          })
        } else {
          const project = projects[selected]
          button('‹ All projects', x + 39, y + 106, 201, 56, () => (selected = -1))
          text(project.name, x + 42, y + 224, 49, blue, 'left', 'Arial', 700)
          wrap(project.text, x + 43, y + 273, 717, 31, 38)
          text(project.stack, x + 43, y + 419, 26, '#42475e')
          button('Source code', x + 40, y + 450, 224, 63, () => openLink(github + '/' + project.repo))
          if (project.live) button('Live demo', x + 288, y + 450, 195, 63, () => openLink(project.live))
        }
      } else {
        text('Hi, I’m Nihal.', x + 44, y + 145, 48, blue, 'left', 'Arial', 700)
        wrap(
          'I live in Bengaluru and work at ReKnew.ai. I like building things you can play with. That’s how a little red panda ended up on my desk.',
          x + 46,
          y + 201,
          712,
          30,
          36,
        )
        wrap(
          'On weekends you’ll usually find me out on my motorcycle, hiking a trail or playing badminton.',
          x + 46,
          y + 340,
          712,
          30,
          36,
        )
        button('My Work', x + 46, y + 457, 164, 55, () => show('My Work'))
        button('Contacts', x + 231, y + 457, 176, 55, () => show('Contacts'))
      }
    }
    bevel(0, 646, 960, 74)
    button('Start', 14, 655, 136, 56, () => (menu = !menu), menu)
    if (current)
      button(
        current,
        164,
        655,
        201,
        56,
        () => {
          minimized = !minimized
          menu = false
        },
        !minimized,
      )
    else text(status || 'Nihal’s PC', 178, 693, 28, blue, 'left', 'Arial', 600)
    button(music ? 'Ⅱ' : '♫', 536, 655, 64, 56, actions.audio)
    text(time, 689, 693, 26, ink, 'center', 'Arial', 600)
    button('Exit', 780, 655, 161, 56, () => actions.focus(''))
    if (menu) {
      bevel(12, 134, 359, 513)
      box(20, 142, 343, 68, blue)
      text('Nihal OS', 40, 188, 35, white, 'left', 'Arial', 700)
      ;[...items, 'Shut down'].forEach((v, i) =>
        button(v, 23, 218 + i * 70, 336, 67, v === 'Shut down' ? power : () => show(v)),
      )
    }
    if (visible) arrow()
    return true
  }
  function zone(u, v) {
    return zones.findLast(
      (z) => u * 960 >= z.x && u * 960 < z.x + z.w && v * 720 >= z.y && v * 720 < z.y + z.h,
    )
  }
  function point(u, v, phase) {
    if (!on || booting) return
    const z = zone(u, v)
    if (phase === 'down' && !reading() && z?.name === 'title') drag = [u * 960 - x, v * 720 - y]
    if (phase === 'up') {
      if (!drag) {
        if (z) z.fn()
        else {
          if (!menu) sky.shoot(u, v)
          menu = false
        }
      }
      drag = null
      dirty = true
    }
    if (phase === 'move' && drag) {
      x = Math.max(8, Math.min(144, u * 960 - drag[0]))
      y = Math.max(6, Math.min(90, v * 720 - drag[1]))
      dirty = true
    }
    if (hover !== z?.name) {
      hover = z?.name
      dirty = true
    }
    return z?.name
  }
  return {
    canvas,
    sky,
    cursor,
    track,
    clickMouse() {
      if (!on || booting || !visible || !zone(...cursor)) return false
      point(...cursor, 'down')
      point(...cursor, 'up')
      return true
    },
    draw,
    pdf,
    get reading() {
      return reading() && !menu
    },
    onResume(u, v) {
      return zone(u, v)?.name === resumeName && !reading()
    },
    beginPage(u, v) {
      return reading() && !menu && pdf.start(zone(u, v)?.name, u, v)
    },
    point,
    show,
    power,
    get needsDraw() {
      return dirty
    },
    get on() {
      return on
    },
    get active() {
      return minimized ? '' : projects[selected]?.name || current
    },
    release() {
      pdf.release()
      visible = false
      drag = null
      hover = ''
      dirty = true
    },
  }
}

export function phone(actions, photo) {
  const { canvas, c, box, circle, text } = surface(550, 1024)
  let previous = '',
    copied = false,
    changed = false
  const black = '#10221f',
    pine = '#136654',
    ivory = '#faf9f5'
  const shade = c.createLinearGradient(0, 0, 0, 410)
  shade.addColorStop(0, '#0f2127aa')
  shade.addColorStop(0.32, '#1c222423')
  shade.addColorStop(1, '#081414f0')
  function round(x, y, w, h, r, color) {
    c.fillStyle = color
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fill()
  }
  function stroke(path, color, width = 3) {
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke(new Path2D(path))
  }
  function symbol(i, y) {
    c.save()
    c.translate(67, y)
    c.strokeStyle = pine
    c.lineWidth = 3
    if (i === 0) {
      c.beginPath()
      c.roundRect(-19, -14, 38, 28, 5)
      c.stroke()
      stroke('M-18 -10 L0 2 L18 -10', pine)
    } else if (i === 1) text('in', 0, 12, 40, pine, 'center', 'Arial', 700)
    else if (i === 2) {
      stroke('M-11 -10 V4 Q-11 10 -5 10 H5 Q11 10 11 4 V-6 M-11 3 V15', pine)
      for (const [x, z] of [
        [-11, -13],
        [11, -11],
        [-11, 16],
      ]) {
        c.beginPath()
        c.arc(x, z, 4.5, 0, Math.PI * 2)
        c.stroke()
      }
    } else {
      c.beginPath()
      c.roundRect(-18, -18, 36, 36, 10)
      c.stroke()
      c.beginPath()
      c.arc(0, 0, 8, 0, Math.PI * 2)
      c.stroke()
      circle(10, -10, 2.1, pine)
    }
    c.restore()
  }
  function draw(focus, hover) {
    const now = new Date(),
      time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    const key = [time, focus, hover, copied].join()
    if (previous === key) return false
    previous = key
    changed = false
    if (!focus) {
      const glass = c.createLinearGradient(0, 0, 540, 870)
      glass.addColorStop(0, '#161d21')
      glass.addColorStop(0.32, '#0d1116')
      glass.addColorStop(0.35, '#090c0e')
      glass.addColorStop(1, '#020407')
      box(0, 0, 550, 1024, glass)
    } else {
      // Static alpine photograph from the corkboard, cropped to the phone.
      c.drawImage(photo, 0, 118, 800, 605, 0, 0, 550, 416)
      box(0, 0, 550, 416, shade)
      text(time, 39, 48, 28, white, 'left', 'Arial', 600)
      for (let i = 0; i < 4; i++) round(402 + 10 * i, 43 - i * 4, 6, 5 + i * 4, 2, white)
      round(456, 26, 45, 23, 6, white)
      round(459, 29, 39, 17, 4, black)
      round(461, 31, 32, 13, 3, white)
      round(503, 32, 4, 11, 2, white)
      text('Nihal Shetty', 38, 294, 64, white, 'left', 'Arial', 600)
      text('Senior Software Engineer', 41, 340, 32, '#f3ecdc')
      round(0, 381, 550, 700, 38, ivory)
      contacts.forEach(([name, description], i) => {
        const y = 409 + i * 109
        if (hover === i) round(14, y + 1, 522, 107, 17, '#e3ede7')
        if (i) box(110, y, 401, 1.5, '#d3dcd7')
        symbol(i, y + 53)
        text(name, 111, y + 40, 26, pine, 'left', 'Arial', 600)
        text(description, 110, y + 81, i ? 33 : 29, black)
        c.save()
        c.translate(490, y + 51)
        stroke('M0 -10 L10 0 L0 10', '#748781', 3)
        c.restore()
      })
      round(32, 852, 486, 78, 39, hover === 4 ? '#103f37' : pine)
      text(copied ? 'Email copied' : 'Copy email address', 275, 902, 31, white, 'center', 'Arial', 600)
      text('‹  Back to desk', 275, 980, 30, black, 'center', 'Arial', 500)
      round(189, 1004, 172, 7, 4, black)
    }
    return true
  }
  function point(v, activate) {
    const y = v * 1024,
      i = Math.floor((y - 409) / 109)
    if (activate) {
      if (y >= 938) actions.focus('')
      else if (y >= 845) {
        if (!navigator.clipboard) openLink('mailto:' + email)
        else
          navigator.clipboard
            .writeText(email)
            .then(() => {
              copied = true
              changed = true
              setTimeout(() => {
                copied = false
                changed = true
              }, 1400)
            })
            .catch(() => openLink('mailto:' + email))
      } else if (i >= 0 && i < 4) openLink(contacts[i][2])
    }
    return y >= 938 ? 5 : y >= 845 ? 4 : i
  }
  return {
    canvas,
    draw,
    point,
    get needsDraw() {
      return changed
    },
  }
}
