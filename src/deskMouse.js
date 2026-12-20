import { Plane, Vector3 } from 'three'
import { contactShadow } from './rider.js'

const clamp = (v, min, max) => Math.min(max, Math.max(min, v))
// Project the rotated mouse rectangle onto the normal of each neighboring
// edge. Keeping the whole body behind these three planes also prevents
// crossing a corner during a fast diagonal drag.
const rad = Math.PI / 180
const extent = (angle) =>
  0.39 * Math.abs(Math.cos(angle * rad)) + 0.583 * Math.abs(Math.sin(angle * rad))
const gap = 0.104
const left = 1.03 + 2.18 * Math.cos(12 * rad) + 0.755 * Math.sin(12 * rad) + extent(4) + gap
const padOffset = (0.752 + extent(21 - 4) + gap) / Math.cos(21 * rad)
const front = (2.067 + extent(90 + 27 - 4) + 0.028) / Math.cos(27 * rad)
const limitX = (y) => 5.52 + (y + 4.55) * Math.tan(21 * rad) - padOffset
const limitY = (x) => 0.37 - (x - 2.89) * Math.tan(27 * rad) - front
export function mouseBounds(x, y) {
  const bottom = -4.85
  const py = clamp(y, bottom, limitY(left))
  const px = clamp(x, left, limitX(py))
  const safeY = Math.min(py, limitY(px))
  return { x: Math.min(px, limitX(safeY)), y: safeY }
}

export function deskMouse(scene, mesh, ranges, computer, canvas) {
  const positions = mesh.geometry.attributes.position,
    rest = mesh.geometry.attributes.rest
  const position = { x: 4.1, y: -3.39 }
  const shadow = contactShadow(scene, 1.76, 2.44)
  shadow.rotation.z = -0.07
  const plane = new Plane(new Vector3(0, 0, 1), -0.23)
  const point = new Vector3()
  let grip
  const at = (hit) =>
    hit?.object === mesh &&
    ranges.some(
      ([, , first, count, type]) =>
        type === 'mouse' && hit.faceIndex >= first && hit.faceIndex < first + count,
    )
  function place(x, y) {
    position.x = x
    position.y = y
    for (const [first, count, , , type] of ranges) {
      for (let i = first; i < first + count; i++) {
        // Ease the displacement out along the lead, keeping its PC end fixed.
        const t = type === 'cord' ? clamp((-rest.getY(i) - 0.3) / 2.4, 0, 1) : 1
        const weight = t * t * (3 - 2 * t)
        positions.setXY(i, rest.getX(i) + (x - 4.1) * weight, rest.getY(i) + (y + 3.39) * weight)
      }
    }
    positions.needsUpdate = true
    mesh.geometry.computeBoundingSphere()
    shadow.position.set(x - 0.09, y, 0.007)
  }
  place(position.x, position.y)
  function start(ray, e) {
    if (!ray.intersectPlane(plane, point)) return false
    grip = { x: point.x - position.x, y: point.y - position.y, px: e.clientX, py: e.clientY }
    return true
  }
  function move(ray, e) {
    if (!grip || !ray.intersectPlane(plane, point)) return
    const { x, y } = mouseBounds(point.x - grip.x, point.y - grip.y)
    place(x, y)
    const span = Math.min(canvas.clientWidth, canvas.clientHeight * 1.4)
    computer.track((e.clientX - grip.px) / (span * 0.23), (e.clientY - grip.py) / (span * 0.175))
    grip.px = e.clientX
    grip.py = e.clientY
    canvas.dataset.mouse = [x, y].map((f) => f.toFixed(3)).join(',')
    canvas.dataset.cursor = computer.cursor.join(',')
  }
  return {
    at,
    position,
    start,
    move,
    end() {
      grip = null
    },
  }
}
