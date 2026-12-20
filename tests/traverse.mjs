import { Scene, Vector3 } from 'three'
import { rider } from '../src/rider.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { terrain, traversal, summit, spawn, ladderX, ladderY, ladderAngle } from '../src/traverse.js'
const parts = JSON.parse(readFileSync(new URL('../public/studio/parts.json', import.meta.url)))
const mouse = { x: 4.1, y: -3.39 }
const { caps } = parts
const ground = (x, y) => terrain(caps, mouse, x, y)
const rotation = -Math.PI / 15
caps.forEach(([, , x, y], i) => {
  const u = 1.03 + x * Math.cos(rotation) - y * Math.sin(rotation)
  const v = -3.25 + x * Math.sin(rotation) + y * Math.cos(rotation)
  assert.equal(ground(u, v).key, i)
})
assert.equal(ground(4.1, -3.39).name, 'mouse')
mouse.y = -4.81
assert.equal(ground(4.1, -3.39).name, 'desk')
assert.equal(ground(4.1, -4.81).name, 'mouse')
assert.equal(ground(5.52, -4.55).name, 'notepad')
for (const fps of [30, 60, 120]) {
  const m = traversal(caps, mouse)
  const { p } = m
  function run(seconds, x = 0, y = 0) {
    for (let i = 0; i < Math.round(fps * seconds); i++) m.advance(1 / fps, x, y)
  }
  m.jump()
  run(0.4, 1)
  assert.equal(p.mode, 'air')
  assert(p.z > 0.94)
  m.jump()
  run(0.4, 1)
  assert.equal(p.mode, 'walk')
  assert.equal(p.surface.name, 'key')
  assert(Number.isInteger(m.contact))
  run(0.05)
  run(1, 0, 1)
  assert.equal(p.mode, 'climb')
  assert(Math.abs(p.y - ladderY) < 0.32)
  run(1.9)
  assert.equal(p.z, summit)
  assert.equal(p.x, ladderX)
  run(0.7, 1)
  assert.equal(p.surface.name, 'monitor')
  run(2.3, 0, -1)
  assert.equal(p.surface.name, 'desk')
  assert(p.y >= -5.81)
  m.reset()
  assert.deepEqual([p.x, p.y], spawn)
  run(0.31, 1)
  assert.equal(p.mode, 'climb')
  run(0.32)
  assert.equal(p.surface.name, 'key')
  m.reset()
  run(1, -1, 0.69)
  assert(p.x > -2.75)
}
console.log(
  'Passed all key footprints, jumps, ledges, ladder, reset, mouse and obstacles at 30/60/120 Hz.',
)

// Run a real skeleton through the jump and the climb. Check the front edge
// of the rungs against every transformed vertex of the face and goggles.
const scene = new Scene()
const panda = rider(scene)
const head = scene.getObjectByName('head')
const route = traversal(caps, mouse)
const point = new Vector3()
let climbFrames = 0
route.jump()
for (let i = 0; i < 225; i++) {
  const { p } = route
  route.advance(1 / 60, Number(i < 48), Number(i >= 51 && i < 108))
  panda.pose(p, true, false, i / 60, 0, 1, route.contact !== undefined ? 0.099 : 0, 1 / 60)
  if (p.mode === 'air' || p.mode === 'climb') assert.equal(route.contact, undefined)
  if (p.mode !== 'climb' || !p.ladder || p.z > summit - 0.58) continue
  climbFrames++
  scene.updateMatrixWorld()
  head.traverse((child) => {
    if (!child.geometry) return
    const positions = child.geometry.attributes.position
    for (let j = 0; j < positions.count; j++) {
      point.fromBufferAttribute(positions, j).applyMatrix4(child.matrixWorld)
      const projection =
        -(point.x - ladderX) * Math.sin(ladderAngle) + (point.y - ladderY) * Math.cos(ladderAngle)
      assert(projection < -0.052)
    }
  })
}
assert(climbFrames > 60)
assert.equal(route.p.surface.name, 'monitor')
console.log('Passed articulated climb clearance and airborne key release.')
