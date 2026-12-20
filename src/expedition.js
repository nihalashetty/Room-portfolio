import {
  Group,
  Mesh,
  BoxGeometry,
  MeshPhongMaterial,
  MeshBasicMaterial,
  CanvasTexture,
  SRGBColorSpace,
  PlaneGeometry,
  Shape,
  ExtrudeGeometry,
  CylinderGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rider } from './rider.js'
import { traversal, ladderX, ladderY, ladderAngle, rungPitch, summit } from './traverse.js'
import { surface } from './screen.js'

const codes = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  Space: 'jump',
}

// The little controller uses solid caps in camera space so touch players can
// hold a direction and jump independently. Its labels follow the key travel.
function controls(camera, canvas) {
  const group = new Group()
  camera.add(group)
  const touch = matchMedia('(pointer:coarse)').matches
  const keys = [],
    fingers = new Map()
  for (const [action, label, alt] of [
    ['up', 'W', '↑'],
    ['left', 'A', '←'],
    ['down', 'S', '↓'],
    ['right', 'D', '→'],
    ['jump', 'SPACE', 'JUMP'],
    ['exit', 'ESC', '×'],
  ]) {
    const wide = action === 'jump',
      w = wide ? 2.17 : 1
    const g = new Group()
    group.add(g)
    const cap = new Mesh(
      new RoundedBoxGeometry(w, 1, 0.36, 3, 0.115),
      new MeshPhongMaterial({ color: wide ? 0xe95b23 : 0xe7d6b9 }),
    )
    const art = surface(wide ? 288 : 144, 144)
    const texture = new CanvasTexture(art.canvas)
    texture.colorSpace = SRGBColorSpace
    const ink = new Mesh(
      new PlaneGeometry(w, 0.96),
      new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
    )
    ink.position.z = 0.185
    ink.renderOrder = 10
    g.add(cap, ink)
    keys.push({ action, w, g, art, label, alt, texture })
  }
  let size = 1
  function render() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    const compact = touch || w < 650
    size = Math.max(29, Math.min(compact ? 48 : 39, w * 0.125, h * 0.108))
    const unit = (2 * Math.tan((camera.fov * Math.PI) / 360)) / h
    group.position.z = -1
    group.scale.setScalar(unit)
    const x = size * 1.02,
      y = h - size * 1.05,
      s = size * 1.11
    const positions = [
      [x + s, y - s],
      [x, y],
      [x + s, y],
      [x + 2 * s, y],
      [w - size * 1.67, y],
      [w - x, h - y],
    ]
    for (const [i, key] of keys.entries()) {
      const { action, g, art } = key
      if (key.compact !== compact) {
        art.c.clearRect(0, 0, 300, 144)
        art.text(
          compact ? key.alt : key.label,
          art.canvas.width / 2,
          action === 'jump' ? 89 : 95,
          action === 'jump' ? 49 : action === 'exit' && !compact ? 47 : 68,
          action === 'jump' ? '#fff2d5' : '#261f19',
          'center',
          'Arial',
          700,
        )
        key.texture.needsUpdate = true
        key.compact = compact
      }
      const [a, b] = positions[i]
      key.x = a
      key.y = b
      g.scale.setScalar(size)
      g.position.set(a - w / 2, h / 2 - b, [...fingers.values()].includes(action) ? -size * 0.17 : 0)
      g.rotation.x = -0.17
    }
  }
  function pick(e) {
    const r = canvas.getBoundingClientRect()
    return keys.find(
      (k) =>
        Math.abs(e.clientX - r.left - k.x) < size * 0.56 * k.w &&
        Math.abs(e.clientY - r.top - k.y) < size * 0.56,
    )?.action
  }
  return { group, render, fingers, pick }
}

function trail() {
  const group = new Group()
  const rope = [],
    steps = []
  for (const x of [-0.27, 0.27]) {
    const side = new CylinderGeometry(0.026, 0.025, summit + 0.07, 10)
    side.rotateX(Math.PI / 2)
    side.translate(x, 0, summit * 0.5)
    rope.push(side)
    const hook = new BoxGeometry(0.068, 0.59, 0.063)
    hook.translate(x, 0.266, summit + 0.04)
    rope.push(hook)
  }
  for (let i = 0; i < 15; i++) {
    const g = new RoundedBoxGeometry(0.639, 0.104, 0.074, 2, 0.028)
    g.translate(0, 0, 0.21 + i * rungPitch)
    steps.push(g)
  }
  const ladder = new Group()
  ladder.add(new Mesh(mergeGeometries(steps), new MeshPhongMaterial({ color: 0xd08d47 })))
  ladder.add(new Mesh(mergeGeometries(rope), new MeshPhongMaterial({ color: 0x563120 })))
  ladder.position.set(ladderX, ladderY, 0)
  ladder.rotation.z = ladderAngle
  group.add(ladder)
  const star = new Shape()
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5,
      r = i % 2 ? 0.096 : 0.195
    const p = [r * Math.cos(a), r * Math.sin(a)]
    if (i) star.lineTo(...p)
    else star.moveTo(...p)
  }
  star.closePath()
  const medal = new ExtrudeGeometry(star, {
    depth: 0.047,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 3,
  })
  medal.center()
  medal.rotateX(Math.PI / 2)
  const gold = new MeshPhongMaterial({
    color: 0xffc336,
    specular: 0xffee92,
    shininess: 19,
    emissive: 0x813400,
  })
  const items = [
    [0.28, -3.46, 0.98],
    [5.42, -4.58, 0.78],
    [2.36, 0.25, summit + 0.54],
  ].map(([x, y, z]) => {
    const mesh = new Mesh(medal, gold)
    group.add(mesh)
    return { mesh, x, y, z }
  })
  return { group, items }
}

export function expedition(scene, camera, canvas, caps, mouse, exit) {
  const model = rider(scene)
  const world = traversal(caps, mouse)
  const { p } = world
  const hardware = new Set()
  const pad = controls(camera, canvas)
  const { group, items } = trail()
  scene.add(group)
  let active = false,
    clock = 0
  const held = (action) =>
    [...hardware].some((code) => codes[code] === action) || [...pad.fingers.values()].includes(action)
  const axis = (a, b) => Number(held(a)) - Number(held(b))
  function clear() {
    hardware.clear()
    pad.fingers.clear()
  }
  function toggle(value) {
    active = value
    clear()
    world.reset()
    clock = 0
    canvas.removeAttribute('aria-description')
    for (const pin of model.badges) pin.visible = false
    group.visible = pad.group.visible = value
    for (const item of items) {
      item.picked = null
      item.mesh.visible = true
    }
    if (!active) for (const k of ['rider', 'floor', 'foot', 'stars']) delete canvas.dataset[k]
  }
  toggle(false)
  function key(e, pressed) {
    if (!codes[e.code]) return false
    if (pressed) {
      if (e.code === 'Space' && !e.repeat) world.jump()
      hardware.add(e.code)
    } else hardware.delete(e.code)
    return true
  }
  function down(e) {
    const action = pad.pick(e)
    if (action === 'exit') return exit()
    if (!action || action === 'jump') world.jump()
    pad.fingers.set(e.pointerId, action)
  }
  function move(e) {
    const next = pad.pick(e)
    canvas.style.cursor = next ? 'pointer' : 'default'
    if (pad.fingers.has(e.pointerId) && next !== 'exit') pad.fingers.set(e.pointerId, next)
  }
  function step(dt) {
    clock += dt
    world.advance(dt, axis('right', 'left'), axis('up', 'down'))
    for (const item of items) {
      if (!item.picked && Math.hypot(item.x - p.x, item.y - p.y, item.z - p.z - 0.57) < 0.54)
        item.picked = clock
    }
    const data = {
      rider: p.mode,
      floor: p.surface.name,
      foot: caps[world.contact]?.[0] ?? '',
      stars: String(items.filter((i) => i.picked).length),
    }
    if (canvas.dataset.stars !== data.stars && data.stars === '3') {
      const message = 'All three stars collected. Escape to return.'
      canvas.setAttribute('aria-description', message)
      document.getElementById('feedback').textContent = message
    }
    for (const [k, v] of Object.entries(data)) if (canvas.dataset[k] !== v) canvas.dataset[k] = v
  }
  function render(time, dt, hover, night, light, depth) {
    model.pose(p, active, hover, time, night, light, depth * 0.099, dt)
    if (!active) return
    pad.render()
    for (const item of items) {
      const { mesh, x, y, z, picked } = item
      const k = picked ? Math.min(1, (clock - picked) * 2.45) : 0
      mesh.visible = k < 1
      mesh.scale.setScalar(1 - k * k)
      mesh.position.set(x, y, z + 0.068 * Math.sin(time * 3 + x) + k * 0.89)
      mesh.rotation.z = time * 1.9 + x + k * 5
    }
    const count = Number(canvas.dataset.stars)
    model.badges.forEach((pin, i) => (pin.visible = i < count))
  }
  function follow(eye, aim, aspect) {
    const lift = p.z - (p.mode === 'air' ? Math.min(0.24, Math.max(0, p.z - p.surface.z) * 0.24) : 0)
    const height = Math.max(4.17, 3.42 / aspect)
    const z = lift + 0.62
    aim.set(p.x, p.y + 0.27, z)
    eye.set(p.x - 0.26, p.y - 6.34, z + 3.58)
    return (2 * Math.atan((0.5 * height) / eye.distanceTo(aim)) * 180) / Math.PI
  }
  return {
    toggle,
    step,
    render,
    follow,
    key,
    down,
    move,
    up: (e) => pad.fingers.delete(e.pointerId),
    clear,
    hit: model.hit,
    get needsFrame() {
      return (
        p.mode !== 'idle' ||
        p.land > 0 ||
        hardware.size ||
        pad.fingers.size ||
        items.some((i) => i.picked && clock - i.picked < 0.6)
      )
    },
    get contact() {
      return world.contact
    },
  }
}
