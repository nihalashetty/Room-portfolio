// The supplied A4 PDF has one page. Render it once at print resolution and
// sample that page on the CRT. Downloads always use the unmodified PDF.
export const resumeName = 'Resume.pdf'
export const filename = 'Nihal_A_Shetty_Resume.pdf'
export async function downloadResume(asset) {
  const a = document.createElement('a')
  const source = asset(filename)
  a.href = source
  // Some embedded browsers cancel direct attachment navigations. Save a
  // local copy instead. The standalone build already contains a data URL.
  if (!source.startsWith('data:')) {
    try {
      const response = await fetch(source)
      if (response.ok && response.headers.get('content-type')?.startsWith('application/pdf')) {
        const url = URL.createObjectURL(await response.blob())
        a.href = url
        setTimeout(() => URL.revokeObjectURL(url), 60000)
      }
    } catch {
      // Leave the ordinary same-origin link available as a fallback.
    }
  }
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export function reader(asset, invalidate) {
  const page = new Image()
  const left = 20,
    top = 140,
    width = 858,
    height = 486
  const levels = [1, 1.25, 1.5, 2, 2.5]
  let level = 0,
    dx = 0,
    dy = 0,
    grip = null,
    failed = false
  const limit = (v, upper) => Math.max(0, Math.min(v, upper))
  const scaledWidth = () => width * levels[level]
  const scaledHeight = () => scaledWidth() * (page.naturalHeight / page.naturalWidth || 1.414)
  const maxY = () => scaledHeight() - height
  function pan(x, y) {
    dx = limit(x, scaledWidth() - width)
    dy = limit(y, maxY())
    invalidate()
  }
  function zoom(i) {
    const prev = levels[level]
    level = limit(i, levels.length - 1)
    const ratio = levels[level] / prev
    pan((dx + width / 2) * ratio - width / 2, dy * ratio)
  }
  function open() {
    level = 0
    grip = null
    pan(0, 0)
    if (!page.src || failed) {
      failed = false
      page.onload = invalidate
      page.onerror = () => {
        failed = true
        invalidate()
      }
      page.src = asset('resume.webp')
    }
  }
  function key(name) {
    switch (name) {
      case 'ArrowDown':
        pan(dx, dy + 48)
        break
      case 'ArrowUp':
        pan(dx, dy - 48)
        break
      case 'ArrowRight':
        pan(dx + 64, dy)
        break
      case 'ArrowLeft':
        pan(dx - 64, dy)
        break
      case 'PageDown':
        pan(dx, dy + height * 0.84)
        break
      case 'PageUp':
        pan(dx, dy - height * 0.84)
        break
      case 'Home':
        pan(dx, 0)
        break
      case 'End':
        pan(dx, maxY())
        break
      case '+':
      case '=':
        zoom(level + 1)
        break
      case '-':
        zoom(level - 1)
        break
      case '0':
        zoom(0)
        break
      default:
        return false
    }
    return true
  }
  const trackHeight = height - 112
  const thumbHeight = () => Math.max(52, (trackHeight * height) / scaledHeight())
  function start(zone, u, v) {
    if (zone !== 'document' && zone !== 'scrollbar') return false
    if (zone === 'scrollbar')
      pan(dx, ((v * 720 - top - 56 - thumbHeight() / 2) * maxY()) / (trackHeight - thumbHeight()))
    grip = { u, v, dx, dy, bar: zone === 'scrollbar' }
    return true
  }
  function move(u, v) {
    if (!grip) return
    const y = (v - grip.v) * 720
    if (grip.bar) pan(dx, grip.dy + (y * maxY()) / (trackHeight - thumbHeight()))
    else pan(grip.dx - (u - grip.u) * 960, grip.dy - y)
  }
  function draw({ c, box, button, bevel, text, action }) {
    box(10, 70, 940, 570, '#c3c3bb')
    button('−', 22, 76, 68, 56, () => zoom(level - 1))
    text(Math.round(100 * levels[level]) + '%', 152, 114, 28, '#171925', 'center', 'Arial', 600)
    button('+', 214, 76, 68, 56, () => zoom(level + 1))
    button('Fit width', 300, 76, 166, 56, () => zoom(0))
    text('1 of 1', 585, 114, 27, '#171925', 'center')
    button('Download PDF', 681, 76, 249, 56, () => downloadResume(asset))
    box(left - 3, top - 3, width + 6, height + 6, '#4e4f56')
    box(left, top, width, height, '#fff')
    action('document', left, top, width, height, () => {})
    if (page.complete && page.naturalWidth) {
      c.save()
      c.beginPath()
      c.rect(left, top, width, height)
      c.clip()
      c.imageSmoothingQuality = 'high'
      c.drawImage(page, left - dx, top - dy, scaledWidth(), scaledHeight())
      c.restore()
    } else
      text(
        failed ? 'Preview unavailable. Use Download PDF.' : 'Opening résumé…',
        450,
        360,
        30,
        '#23232d',
        'center',
      )
    const x = 884
    box(x, top, 54, height, '#969896')
    button('▲', x, top, 54, 56, () => key('PageUp'))
    button('▼', x, top + height - 56, 54, 56, () => key('PageDown'))
    bevel(x, top + 56 + ((trackHeight - thumbHeight()) * dy) / maxY(), 54, thumbHeight())
    action('scrollbar', x, top + 56, 54, trackHeight, () => {})
  }
  return {
    draw,
    open,
    key,
    start,
    move,
    release() {
      grip = null
    },
    scroll(x, y) {
      pan(dx + x, dy + y)
    },
  }
}
