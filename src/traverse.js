// Z up, in the same 7.5 cm units as the Blender set. The top contact and the
// visible cap share an index, including the wider modifiers and space bar.
export const spawn = [-1.575, -3.46]
const limit = (x, min, max) => Math.min(max, Math.max(min, x))
function local(x, y, cx, cy, angle) {
  const a = (angle * Math.PI) / 180
  return [
    (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a),
    (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a),
  ]
}
const desk = { z: 0, name: 'desk' },
  wall = { z: Infinity, name: 'wall' }
export const ladderX = 0.34
export const ladderY = -0.88
export const ladderAngle = -0.15 * Math.PI
export const rungPitch = 0.316
const gripX = ladderX + Math.sin(ladderAngle) * 0.35
const gripY = ladderY - Math.cos(ladderAngle) * 0.35
export const summit = 4.88
// Distance to the case in its rotated local frame. Keep the head and
// shoulders clear below the monitor without enlarging its walkable top.
function clearance(x, y) {
  const [u, v] = local(x, y, 2.89, 0.37, 27)
  return Math.hypot(Math.max(0, Math.abs(u) - 2.18), Math.max(0, -2.09 - v, v - 1.94))
}
export function terrain(caps, mouse, x, y) {
  if (x < -5.53 || x > 6.56 || y < -5.81 || y > 2.22) return wall
  const [mx, my] = local(x, y, 2.89, 0.37, 27)
  if (Math.abs(mx) < 2.18 && my > -2.09 && my < 1.94) return { z: summit, name: 'monitor' }
  if (y > -0.64) return wall
  if (
    Math.hypot(x + 2.77, y + 2.52) < 1.01 ||
    Math.hypot(x + 3.53, y + 2.36) < 0.47 ||
    (Math.abs(x + 4.64) < 0.96 && Math.abs(y + 1.95) < 0.88) ||
    (x > 4.89 && y > -1.32)
  )
    return wall
  const [u, v] = local(x, y, 1.03, -3.25, 12)
  if (Math.abs(u) < 2.17 && Math.abs(v) < 0.75) {
    const key = caps.findIndex(
      ([, w, kx, ky]) => Math.abs(kx - u) < w / 2 + 0.011 && Math.abs(ky - v) < 0.133,
    )
    return key < 0 ? { z: 0.245, name: 'tray' } : { z: caps[key][4] + 0.108, name: 'key', key }
  }
  const [px, py] = local(x, y, mouse.x, mouse.y, 4)
  if (Math.abs(px) < 0.39 && Math.abs(py) < 0.57) return { z: 0.35, name: 'mouse' }
  const [a, b] = local(x, y, 5.52, -4.55, 21)
  if (Math.abs(a) < 0.75 && Math.abs(b) < 0.99) return { z: 0.205, name: 'notepad' }
  return desk
}

export function traversal(caps, mouse) {
  const ground = (x, y) => terrain(caps, mouse, x, y)
  const p = {}
  let jumpTime = 0,
    coyote = 0,
    climb = null
  function reset() {
    Object.assign(p, {
      x: spawn[0],
      y: spawn[1],
      z: 0,
      vy: 0,
      vx: 0,
      vz: 0,
      yaw: 0.32,
      step: 0,
      land: 0,
      ladder: false,
      mode: 'idle',
      surface: desk,
    })
    jumpTime = coyote = 0
    climb = null
  }
  reset()
  function mount(x, y, z, duration, ladder = false) {
    climb = { x, y, z, duration, ladder, t: 0, from: [p.x, p.y, p.z] }
    p.ladder = ladder
    p.mode = 'climb'
    p.vx = p.vy = p.vz = 0
  }
  function step(dt, dx, dy) {
    p.land = Math.max(0, p.land - dt * 5)
    const speed = Math.hypot(dx, dy)
    if (speed > 1) {
      dx /= speed
      dy /= speed
    }
    const onFloor = p.z <= p.surface.z + 0.001 && p.vz <= 0
    coyote = onFloor ? 0.085 : Math.max(0, coyote - dt)
    if (climb) {
      const { x, y, z, duration, from, ladder } = climb
      if (ladder && (jumpTime > 0 || dy < -0.45)) {
        climb = null
        p.vz = jumpTime > 0 ? 3 : 0
        p.vy = -2.8
        jumpTime = 0
        p.mode = 'air'
        p.y = Math.min(p.y - 0.06, gripY)
        p.surface = ground(p.x, p.y)
        return
      }
      const t = (climb.t = limit(climb.t + dt / duration, 0, 1))
      const smooth = t * t * (3 - 2 * t)
      // Lift the boots above the ledge before transferring weight forward.
      const up = limit(t / (ladder ? 0.86 : 0.66), 0, 1)
      const forward = ladder ? Math.max(0, (t - 0.84) / 0.16) : smooth
      const reach = ladder ? forward * forward * (3 - 2 * forward) : smooth
      const tuck = Math.min(1, t * 6)
      const startX = ladder ? from[0] + (gripX - from[0]) * tuck : from[0]
      const startY = ladder ? from[1] + (gripY - from[1]) * tuck : from[1]
      p.x = startX + (x - startX) * reach
      p.y = startY + (y - startY) * reach
      const oldZ = p.z
      p.z =
        from[2] + (z - from[2]) * (ladder ? up : up * up * (3 - 2 * up)) + Math.sin(Math.PI * t) * 0.09
      p.step += ladder ? (Math.abs(p.z - oldZ) * Math.PI) / rungPitch : dt * 14
      if (t === 1) {
        p.surface = ground(x, y)
        p.z = p.surface.z
        climb = null
        p.mode = 'idle'
        p.land = 0.55
      }
      return
    }
    if (jumpTime > 0 && coyote > 0) {
      p.vz = 5.08
      jumpTime = coyote = 0
    }
    jumpTime = Math.max(0, jumpTime - dt)
    const blend = 1 - Math.exp(-dt * (onFloor ? 22 : 8))
    p.vx += (dx * 2.88 - p.vx) * blend
    p.vy += (dy * 2.88 - p.vy) * blend
    if (speed > 0.05) {
      const turn = Math.atan2(dx, -dy) - p.yaw
      p.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 19))
    }
    if (
      dy > 0.4 &&
      Math.abs(p.x - ladderX) < 0.54 &&
      -Math.sin(ladderAngle) * (p.x - ladderX) + Math.cos(ladderAngle) * (p.y - ladderY) >= -0.72 &&
      p.z < 1.35 &&
      p.vz <= 0
    ) {
      p.yaw = Math.PI + ladderAngle
      return mount(ladderX, -0.44, summit, 1.85, true)
    }
    // Slide along a blocked edge. Holding into a low ledge vaults it.
    for (const axis of ['x', 'y']) {
      const vx = axis === 'x' ? p.vx : 0,
        vy = axis === 'y' ? p.vy : 0
      const x = p.x + vx * dt,
        y = p.y + vy * dt
      if (p.z < summit - 0.04) {
        const gap = clearance(x, y)
        if (gap < 0.38 && gap < clearance(p.x, p.y)) continue
      }
      const next = ground(x, y)
      if (next.z <= p.z + 0.16) {
        p.x = x
        p.y = y
      } else if (next.z < 1 && onFloor && p.vz <= 0 && speed > 0.08) {
        const length = Math.hypot(vx, vy) || 1
        const tx = x + (0.22 * vx) / length,
          ty = y + (0.22 * vy) / length
        const land = ground(tx, ty)
        if (land.z < 1) return mount(tx, ty, land.z, 0.26)
      }
    }
    p.surface = ground(p.x, p.y)
    p.vz -= dt * 12.8
    p.z += p.vz * dt
    if (p.z <= p.surface.z) {
      if (p.vz < -2.7) p.land = 1
      p.z = p.surface.z
      p.vz = 0
      const pace = Math.hypot(p.vx, p.vy)
      p.mode = pace > 0.15 ? 'walk' : 'idle'
      p.step += pace * dt * 7.2
    } else p.mode = 'air'
  }
  return {
    p,
    reset,
    jump() {
      jumpTime = 0.15
    },
    advance(dt, x, y) {
      const elapsed = Math.min(dt, 0.16)
      const n = Math.ceil(elapsed * 120)
      for (let i = 0; i < n; i++) step(elapsed / n, x, y)
    },
    get contact() {
      return p.z <= p.surface.z + 0.001 && !climb ? p.surface.key : undefined
    },
  }
}
