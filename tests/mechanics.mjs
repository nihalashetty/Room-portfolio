import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { BufferAttribute, BufferGeometry, Texture, Scene, Ray, Vector3 } from 'three'
import { buildKeyboard } from '../src/keyboard.js'
import { mechanics } from '../src/devices.js'
import { taskLamp, linkage } from '../src/lamp.js'
import { deskMouse, mouseBounds } from '../src/deskMouse.js'
const fixture = (name) => readFileSync(new URL('../public/studio/' + name, import.meta.url))
const layout = JSON.parse(fixture('layout.json'))
const parts = JSON.parse(fixture('parts.json'))
const bytes = fixture('room.bin')
const objects = {}
for (const [name, [offset, indices, count]] of Object.entries(layout)) {
  const g = new BufferGeometry()
  const points = new Int16Array(bytes.buffer, bytes.byteOffset + offset + indices * 2, count * 3)
  g.setAttribute(
    'position',
    new BufferAttribute(
      Float32Array.from(points, (x) => x / 1000),
      3,
    ),
  )
  objects[name] = { geometry: g }
}
const board = buildKeyboard(parts.caps, { value: 0 }, { value: 1 }, new Texture())
const model = mechanics(objects, parts, board)
assert.equal(board.caps.length, 63)
const key = (name) => board.caps.find((k) => k.key === name)
const face = (name) => ({ faceIndex: key(name).face, object: board.mesh })
const pos = board.mesh.geometry.attributes.position
const rest = pos.array.slice()
model.keyboard('KeyW', true)
model.tick(performance.now(), 0.05, false)
const { first, count } = key('W')
for (let i = 0; i < pos.count; i++) {
  const pressed = i >= first && i < first + count
  const change = rest[i * 3 + 2] - pos.getZ(i)
  assert(Math.abs(change - (pressed ? 0.099 : 0)) < 1e-6)
}
model.keyboard('KeyW', false)
model.tick(performance.now() + 500, 0.2, false)
assert.deepEqual(pos.array, rest)
assert.equal(model.tap(face('N')), 'n')
assert.equal(model.tap(face('SHIFT')), '')
assert.equal(model.tap(face('N')), 'N')
assert.equal(model.tap(face('BACK')), 'Backspace')
const points = objects.leaves.geometry.attributes.position
const original = points.array.slice()
for (const direction of [1, -1]) {
  const leaf = parts.leaves.find((p) => p[4] === 'leaf' && Math.sign(p[7][0]) === direction)
  const tip = leaf[0] + leaf[1] - 1
  assert.equal(model.brush({ faceIndex: leaf[2] }), leaf[0])
  model.tick(performance.now(), 0.05, false)
  assert(points.getZ(tip) < original[3 * tip + 2])
  assert.equal(points.getZ(leaf[0]), original[3 * leaf[0] + 2])
  for (const part of parts.leaves) {
    if (part === leaf || part[4] !== 'leaf') continue
    const j = part[0] + part[1] - 1
    assert.equal(points.getZ(j), original[j * 3 + 2])
  }
  for (let i = 0; i < 400; i++) model.tick(performance.now(), 1 / 60, false)
  assert.deepEqual(points.array, original)
}
console.log(
  'Passed solid keycap travel, neighbor isolation, rebound and leaf spring tests on both plants.',
)

const keyFoot = board.caps.findIndex((k) => k.key === 'W')
model.tick(performance.now() + 1000, 0.2, false, keyFoot)
assert.equal(board.caps[keyFoot].depth, 1)
model.tick(performance.now() + 1200, 0.2, false)
assert.equal(board.caps[keyFoot].depth, 0)

const tray = objects.keys.geometry
const positions = tray.attributes.position
const references = positions.clone()
tray.setAttribute('rest', references)
const computer = {
  cursor: [0.5, 0.5],
  track(dx, dy) {
    this.cursor[0] += dx
    this.cursor[1] += dy
  },
}
const canvas = { clientWidth: 1008, clientHeight: 630, dataset: {} }
const mouse = deskMouse(new Scene(), objects.keys, parts.keys, computer, canvas)
const point = new Ray(new Vector3(4.1, -3.39, 4), new Vector3(0, 0, -1))
assert(mouse.start(point, { clientX: 768, clientY: 471 }))
point.origin.x += 0.17
point.origin.y -= 0.41
mouse.move(point, { clientX: 787, clientY: 493 })
assert(computer.cursor.every((v) => v > 0.5))
let fixed = 0,
  flexed = 0
for (let i = 0; i < positions.count; i++) {
  const delta = positions.getX(i) - references.getX(i)
  const kind = parts.keys.find(([first, n]) => i >= first && i < first + n)?.[4]
  if (kind === 'mouse') {
    assert(Math.abs(delta - 0.17) < 1e-5)
    assert(Math.abs(positions.getY(i) - references.getY(i) + 0.41) < 1e-5)
  } else if (kind === 'cord') {
    if (references.getY(i) > -0.3) {
      assert.equal(delta, 0)
      fixed++
    } else if (delta > 0 && delta < 0.16) flexed++
  } else assert.equal(delta, 0)
}
assert(fixed > 0 && flexed > 0)
mouse.end()
console.log(
  'Passed mouse motion, CRT pointer direction, cord flex, fixed cable end and key contact checks.',
)

// Enter with stale typing and pointer state, then hold the game controls.
// Only the key at the contact point may move in this mode.
model.keyboard('KeyA', true)
model.tap(face('W'))
model.reset()
for (const code of ['KeyA', 'KeyD', 'KeyS', 'KeyW', 'ArrowRight', 'ArrowUp', 'Space'])
  model.keyboard(code, true)
model.tick(performance.now(), 1 / 60, false, undefined, true)
assert(board.caps.every((k) => k.depth === 0))
model.tick(performance.now(), 1 / 60, false, keyFoot, true)
assert.deepEqual(
  board.caps.filter((k) => k.depth > 0).map((k) => k.key),
  ['W'],
)
model.tick(performance.now(), 0.17, false, undefined, true)
assert(board.caps.every((k) => k.depth === 0))
model.reset()
model.keyboard('KeyA', true)
model.tick(performance.now(), 1 / 60, false)
assert.equal(key('A').depth, 1)

// Check actual Blender mesh corners against the rotated notebook, keyboard
// and case for a sweep of pointer positions, including extreme drags.
const radians = Math.PI / 180
for (let x = 2; x < 6.2; x += 0.075)
  for (let y = -6; y < -1.6; y += 0.075) {
    const next = mouseBounds(x, y)
    for (const [first, count, , , type] of parts.keys) {
      if (type !== 'mouse') continue
      for (let i = first; i < first + count; i++) {
        const px = references.getX(i) + next.x - 4.1
        const py = references.getY(i) + next.y + 3.39
        const padX = (px - 5.52) * Math.cos(21 * radians) - (py + 4.55) * Math.sin(21 * radians)
        const caseY = (px - 2.89) * Math.sin(27 * radians) + (py - 0.37) * Math.cos(27 * radians)
        assert(padX < -0.85)
        assert(caseY < -2.09)
        assert(px > 3.409)
      }
    }
  }
console.log('Passed gameplay input isolation and rotated mouse clearance checks.')

// Exercise the complete travel, including poses close to the rails. Check
// the actual lamp's beam and the clearance of each parallel steel rail.
const label = { dataset: {} }
const light = { value: 1 }
const lampScene = new Scene()
const lamp = taskLamp(lampScene, { value: 0 }, light, label)
const originalPose = label.dataset.lampPose
const origin = lamp.start(true)
const forward = lamp.beamAxis.value
const shade = lamp.handles.find((o) => o.name === 'shade').parent
const pointOnRail = new Vector3()
const rotationAxis = new Vector3(0, 0, 1)
const opticalAxis = new Vector3()
const bulb = new Vector3()
for (const dx of [-1, 0, 0.5, 1])
  for (const dy of [-1, 0, 1]) {
    lamp.move({ ...origin, aim: false }, dx, dy)
    lamp.tick(0, true)
    const { x, z } = lamp.start(false)
    const {
      elbow: [a, b],
      beta,
    } = linkage(x, z)
    assert(Math.abs(Math.hypot(a, b - 0.55) - Math.hypot(0.84, 2.34)) < 1e-6)
    assert(Math.abs(Math.hypot(a - x, b - z) - Math.hypot(1.78, 1.47)) < 1e-6)
    for (const y of [-1, -0.5, 0, 0.25, 0.75])
      for (const p of [-1, -0.5, 0, 0.5, 1]) {
        lamp.move(origin, y, p)
        lamp.tick(0, true)
        opticalAxis.set(0, 0, -1).applyQuaternion(shade.quaternion)
        bulb.set(0, 0, -1.1).applyMatrix4(shade.matrixWorld)
        assert(opticalAxis.distanceTo(forward) < 1e-6)
        assert(bulb.distanceTo(lamp.bulbPosition.value) < 1e-6)
        const inverse = shade.quaternion.clone().invert()
        for (const offset of [0.267, 0.473])
          for (let d = 0.2; d < 1.9; d += 0.02) {
            pointOnRail
              .set(-Math.sin(beta) * d, offset, -Math.cos(beta) * d)
              .applyAxisAngle(rotationAxis, (-17 * Math.PI) / 180)
              .applyQuaternion(inverse)
            const depth = -pointOnRail.z
            if (depth > 0.25 && depth < 1.38)
              assert(Math.hypot(pointOnRail.x, pointOnRail.y) > 0.35 + 0.57 * depth)
          }
      }
  }
lamp.reset()
for (let i = 0; i < 60; i++) lamp.tick(1 / 60, false)
assert.equal(label.dataset.lampPose, originalPose)
light.value = 0
lamp.tick(1 / 60, true)
assert.equal(lampScene.children.find((o) => o.isSpotLight).intensity, 0)
console.log('Passed articulated arm lengths, shade clearance, moving bulb, reset and switch checks.')
