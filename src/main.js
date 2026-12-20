import '@fontsource/caveat/latin-700.css'
import '@fontsource/kalam/latin-400.css'
const canvas = document.getElementById('scene')
const boot = document.querySelector('#boot')
const progress = document.querySelector('progress')
const root = document.documentElement
let goal = 0,
  shown = 0
function meter(n) {
  goal = n
}
function progressFrame() {
  if (root.classList.contains('static')) return
  shown += Math.min(goal - shown, Math.max(0.55, (goal - shown) * 0.14))
  const n = Math.floor(shown)

  progress.value = n
  document.getElementById('meter').textContent = Math.round(n) + '%'
  if (shown < 100) requestAnimationFrame(progressFrame)
}
function fallback() {
  root.className = 'static'
  document.querySelector('#reason').textContent =
    'The 3D studio needs WebGL 2. Try refreshing or use the links below.'
}
canvas.addEventListener('webglcontextlost', fallback)
canvas.addEventListener('webglcontextrestored', () => location.reload())
const start = performance.now()
progressFrame()
async function enter() {
  if (
    !canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })
  )
    return fallback()
  meter(4)
  const { studio } = await import('./studio.js')
  meter(12)
  const room = await studio(canvas, meter)
  document.querySelectorAll('[data-for]').forEach((button) => {
    button.onclick = () => room.select(button.dataset.for)
    button.onfocus = () => room.mark(button.dataset.for)
    button.onblur = () => room.mark('')
  })
  goal = shown = 100
  progressFrame()
  await new Promise((r) => setTimeout(r, Math.max(120, 980 - (performance.now() - start))))
  root.className = 'ready'
  room.start()
  setTimeout(() => boot.remove(), 630)
}
enter().catch((error) => {
  console.error(error)
  fallback()
})
