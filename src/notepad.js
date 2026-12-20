// The native editor handles IME, paste and the mobile keyboard. Its contents
// are rendered only on the ruled paper mesh.
import { surface } from './screen.js'
export function guestbook(invalidate) {
  const input = document.createElement('textarea')
  input.className = 'assist'
  input.tabIndex = -1
  input.autocomplete = 'off'
  document.body.append(input)
  const offline = import.meta.env.MODE === 'standalone'
  let name = '',
    text = '',
    stars = 5,
    field = 'review',
    status = '',
    sending = false,
    owner = false,
    canSubmit = null,
    id = null,
    unavailable = false,
    loaded = false
  function session() {
    if (offline || loaded) return
    loaded = true
    fetch('/api/session')
      .then((r) => {
        if (!r.ok) throw new Error('No review service')
        return r.json()
      })
      .then((s) => {
        unavailable = false
        owner = s.owner
        canSubmit = s.canSubmit ?? s.signedIn
        invalidate()
      })
      .catch(() => {
        status = 'Could not connect. Retry.'
        unavailable = true
        invalidate()
      })
  }
  function update(s) {
    if (sending) return
    status = ''
    id = null
    if (field === 'review') text = s.slice(0, 450)
    else name = s.replace(/[\r\n]/g, ' ').slice(0, 42)
    invalidate()
  }
  function set(f) {
    if (sending) return
    field = f
    input.maxLength = field === 'review' ? 450 : 42
    input.setAttribute('aria-label', field === 'review' ? 'Write your review' : 'Name (optional)')
    input.value = field === 'review' ? text : name
    input.focus({ preventScroll: true })
    input.setSelectionRange(input.value.length, input.value.length)
    invalidate()
  }
  input.addEventListener('input', () => update(input.value))
  input.addEventListener('selectionchange', invalidate)
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && field === 'name') {
      e.preventDefault()
      set('review')
    }
    if (e.key === 'Tab') {
      e.preventDefault()
      set(field === 'name' ? 'review' : 'name')
    }
    if (e.key === 'Escape') input.blur()
  })
  function type(key) {
    const old = field === 'review' ? text : name
    if (key === 'Backspace') update(old.slice(0, -1))
    else if (key === 'Enter') update(old + '\n')
    else if (key.length === 1) update(old + key)
    else return false
    input.value = field === 'review' ? text : name
    return true
  }
  async function send() {
    if (sending) return
    invalidate()
    if (!text.trim()) {
      status = 'Please write a review first.'
      return
    }
    if (offline) {
      status = 'Send reviews on the live site.'
      return
    }
    if (unavailable) {
      loaded = false
      session()
      unavailable = false
      status = ''
      return
    }
    if (!canSubmit) {
      session()
      status = ''
      return
    }
    sending = true
    status = 'Saving…'
    invalidate()
    try {
      id ??= crypto.randomUUID()
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, name, text, stars }),
      })
      if (res.status === 429) {
        status = 'Try again in a minute.'
        return
      }
      if (!res.ok || !(await res.json()).saved) throw new Error('Save failed')
      text = name = input.value = ''
      field = 'review'
      stars = 5
      id = null
      status = 'Saved. Thank you!'
    } catch {
      status = 'Could not save. Retry.'
    } finally {
      sending = false
      invalidate()
    }
  }
  const stock = surface(800, 1040)
  stock.box(0, 0, 800, 1040, '#f7efd9')
  for (let i = 0; i < 75000; i++)
    stock.box(Math.random() * 800, Math.random() * 1040, 2, 1, i % 2 ? '#704d1816' : '#ffffff46')
  const gradient = stock.c.createLinearGradient(0, 0, 0, 1040)
  gradient.addColorStop(0, '#64401f55')
  gradient.addColorStop(0.095, '#fffeed22')
  gradient.addColorStop(1, '#7654320f')
  stock.box(0, 0, 800, 1040, gradient)
  for (let i = 0; i < 14; i++) {
    const x = 52 + 53.5 * i
    stock.circle(x, 39, 12, '#0907026e')
    stock.circle(x + 1, 41, 9, '#43301b')
  }
  for (let j = 0; j <= 8; j++) stock.box(7, 376 + j * 58, 786, 2, '#6a99b852')
  stock.box(75, 303, 2, 541, '#b35a505e')
  stock.box(0, 281, 800, 2, '#91392870')
  stock.box(0, 286, 800, 1, '#91392870')
  const { canvas, c, box, text: write } = surface(800, 1040)
  const ink = '#203950',
    rust = '#973d25',
    muted = '#766e61',
    green = '#1e5a4e'
  const hand = (s, x, y, size, color = ink, align = 'left') =>
    write(s, x, y, size, color, align, 'Caveat', 700)
  const zones = []
  const zone = (name, x, y, w, h, fn) => zones.push({ name, x, y, w, h, fn })
  function draw(t, close) {
    session()
    c.drawImage(stock.canvas, 0, 0)
    zones.length = 0
    hand('A note for Nihal', 62, 159, 82, rust)
    hand('Close ×', 751, 133, 42, muted, 'right')
    zone('close', 594, 55, 206, 112, close)
    hand('Your rating', 83, 246, 49)
    for (let i = 1; i <= 5; i++) {
      const sx = 294 + i * 82
      c.beginPath()
      for (let j = 0; j < 10; j++) {
        const a = Math.PI * (j / 5 - 0.5) + 0.053 * Math.sin(i),
          r = j % 2 ? 14 : 30
        c.lineTo(sx + r * Math.cos(a), 224 + r * Math.sin(a))
      }
      c.closePath()
      c.lineWidth = 3
      c.lineJoin = 'round'
      c.strokeStyle = '#97551b'
      c.fillStyle = i <= stars ? '#e69b30' : '#fffaec'
      c.fill()
      c.stroke()
      zone('rate', sx - 41, 173, 82, 104, () => {
        if (!sending) {
          stars = i
          id = null
          status = ''
          invalidate()
        }
      })
    }
    // Layout by measured text width, so long names, emoji and line breaks
    // follow the caret instead of silently running past the margin.
    function lineField(which, value, placeholder, baseline, count) {
      const active = field === which
      const caret = active && document.activeElement === input ? input.selectionStart : value.length
      c.font = '400 40px Kalam'
      const lines = ['']
      let row = 0,
        col = 0,
        index = 0
      for (const ch of value) {
        const last = lines.length - 1
        if (ch === '\n' || c.measureText(lines[last] + ch).width > 654) lines.push('')
        if (ch !== '\n') lines[lines.length - 1] += ch
        index += ch.length
        if (index <= caret) {
          row = lines.length - 1
          col = c.measureText(lines[row]).width
        }
      }
      const first = Math.max(0, row - count + 1)
      if (!value) hand(placeholder, 98, baseline, 44, '#827969')
      else
        lines
          .slice(first, first + count)
          .forEach((v, i) => write(v, 98, baseline + 58 * i, 40, ink, 'left', 'Kalam', 400))
      if (active && Math.floor(t * 2) % 2 === 0)
        box(93 + col, baseline + 58 * (row - first) - 36, 3, 43, green)
    }
    lineField('name', name, 'Your name (optional)', 363, 1)
    lineField('review', text, 'Write your review here…', 424, 8)
    zone('name', 0, 296, 800, 84, () => set('name'))
    zone('review', 0, 380, 800, 467, () => set('review'))
    const hint = offline
      ? 'Offline preview · Sending disabled'
      : unavailable
        ? 'Live site needed to send'
        : canSubmit
          ? 'Private to Nihal'
          : canSubmit === null ? 'Connecting…' : 'Sign in on the live site to send'
    write(status || hint, 74, 888, 30, status ? green : muted, 'left', 'Kalam', 400)
    write(text.length + '/450', 744, 888, 29, muted, 'right', 'Kalam', 400)
    if (owner) {
      hand('Excel ↓', 74, 986, 45, green)
      zone('export', 40, 913, 180, 124, () => {
        const a = document.createElement('a')
        a.href = '/api/reviews'
        a.download = 'Nihal-reviews.xlsx'
        a.click()
      })
    }
    hand('Clear', owner ? 270 : 78, 986, 44, muted)
    zone('clear', owner ? 224 : 42, 914, 166, 121, () => {
      if (!sending) {
        input.value = text = name = status = ''
        field = 'review'
        id = null
        stars = 5
        invalidate()
      }
    })
    c.save()
    c.translate(595, 967)
    c.rotate(-0.042)
    c.lineWidth = 3
    c.strokeStyle = green
    c.strokeRect(-155, -44, 310, 86)
    c.lineWidth = 1
    c.strokeRect(-149, -38, 298, 74)
    hand(sending ? 'Saving…' : 'Send review', 0, 17, 53, green, 'center')
    c.restore()
    zone('send', 421, 907, 366, 126, send)
  }
  function point(uv, click) {
    if (!uv) return
    const x = uv.x * 800,
      y = (1 - uv.y) * 1040
    const area = zones.find((a) => x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h)
    if (click) {
      if (!['name', 'review'].includes(area?.name)) input.blur()
      area?.fn()
    }
    return area?.name
  }
  return { canvas, draw, type, point, blur: () => input.blur() }
}
