import {
  Group,
  Mesh,
  BoxGeometry,
  PlaneGeometry,
  CanvasTexture,
  SRGBColorSpace,
  MeshBasicMaterial,
  Vector3,
  Quaternion,
  Euler,
  TorusGeometry,
  ShaderMaterial,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { surface } from './screen.js'
import { relief, wallFinish } from './wall.js'
import { guestbook } from './notepad.js'
function print(canvas) {
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}

function box(group, w, h, d, y, z, col) {
  const m = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial({ color: col }))
  m.position.set(0, y, z)
  group.add(m)
  return m
}
function page(group, w, h, canvas) {
  const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map: print(canvas) }))
  group.add(m)
  return m
}

function postcard(img, crop) {
  const art = surface(800, 900)
  art.box(0, 0, 800, 900, '#f6edda')
  const scale = Math.max(720 / img.width, 702 / img.height)
  art.c.drawImage(
    img,
    (img.width - 720 / scale) * crop,
    (img.height - 702 / scale) * 0.38,
    720 / scale,
    702 / scale,
    40,
    42,
    720,
    702,
  )
  for (let i = 0; i < 48000; i++)
    art.box(Math.random() * 800, Math.random() * 900, 2, 1, i % 2 ? '#704d1816' : '#ffffff26')
  const glare = art.c.createLinearGradient(0, 0, 800, 900)
  glare.addColorStop(0, '#fff0e145')
  glare.addColorStop(0.42, '#ffedd803')
  glare.addColorStop(1, '#52260617')
  art.box(0, 0, 800, 900, glare)
  return art.canvas
}

export function paper(scene, camera, photos, exit, room) {
  const things = {},
    hits = []
  function add(id, xyz, orientation, w, h, canvas) {
    const group = new Group()
    scene.add(group)
    const face = page(group, w, h, canvas)
    face.name = id
    hits.push(face)
    const home = new Vector3(...xyz)
    const rotation = new Quaternion().setFromEuler(orientation)
    group.position.copy(home)
    group.quaternion.copy(rotation)
    return (things[id] = { group, home, rotation, face, w, h, lift: 0, liftUniform: { value: 0 } })
  }
  // Different crops of the two photographs from Nihal's original room.
  for (const [i, [x, y, z, tilt]] of [
    [-2.85, 4.57, 2.34, 0.128],
    [-1.13, 4.51, 2.07, -0.127],
    [2.64, 4.58, 5.77, -0.07],
  ].entries()) {
    const obj = add(
      'photo' + (i + 1),
      [x, y, z],
      new Euler(Math.PI / 2, 0, tilt),
      1.63,
      1.834,
      postcard(photos[i === 0 ? 0 : 1], i === 1 ? 0.03 : 0.95),
    )
    const face = obj.face,
      old = face.material
    face.material = wallFinish(room, obj.liftUniform, old.map)
    old.dispose()
    const stock = box(obj.group, 1.63, 1.834, 0.023, 0, -0.013, 0xb29675)
    stock.material.dispose()
    stock.material = wallFinish(room, obj.liftUniform, null, 0xad9172)
    const shadow = box(obj.group, 1.675, 1.87, 0.009, -0.039, -0.038, 0x120f0b)
    shadow.material.transparent = true
    shadow.material.opacity = 0.58
  }
  relief(scene, room)
  let stale = true,
    lastCursor = -1
  const review = guestbook(() => (stale = true))
  // Lift the paper insert and leave its leather slipcase and pen on the desk.
  const pad = add('notebook', [5.52, -4.55, 0.36], new Euler(0, 0, -0.3665), 1.54, 2, review.canvas)
  hits.pop()
  box(pad.group, 1.63, 2.1, 0.068, 0, -0.114, 0x194d42)
  for (let i = 0; i < 6; i++)
    box(
      pad.group,
      1.559 - i * 0.003,
      2.032 - i * 0.005,
      0.012,
      0,
      -0.075 + i * 0.013,
      i % 2 ? 0xc6af8a : 0xeadbb9,
    )
  const rings = []
  for (let i = 0; i < 14; i++) {
    const ring = new TorusGeometry(0.086, 0.012, 8, 28)
    ring.rotateY(Math.PI / 2)
    ring.translate(((52 + 53.5 * i - 400) * 1.54) / 800, 1.01, -0.018)
    rings.push(ring)
  }
  pad.group.add(
    new Mesh(
      mergeGeometries(rings),
      new ShaderMaterial({
        vertexShader: `varying vec3 n;void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec3 n;void main(){float l=dot(normalize(n),normalize(vec3(-.46,.62,.81)));gl_FragColor=vec4(vec3(.23,.15,.065)+vec3(.64,.49,.27)*max(0.,l)+pow(max(0.,l),18.)*.7,1.);}`,
      }),
    ),
  )
  pad.group.visible = false
  const goal = new Vector3(),
    rotation = new Quaternion(),
    angle = new Quaternion().setFromEuler(new Euler(-0.045, 0.013, -0.022))
  function tick(state, dt, reduce, now, night) {
    let moving = false
    for (const [id, item] of Object.entries(things)) {
      const active = state.focus === id
      const { group, home, face, w, h } = item
      const last = item.lift
      item.lift = reduce
        ? Number(active)
        : Math.max(0, Math.min(1, last + (active ? 1 : -1) * dt * 1.44))
      const k = item.lift ** 2 * (3 - 2 * item.lift)
      if (last !== item.lift) moving = true
      if (item === pad) {
        group.visible = item.lift > 0
        if (!group.visible) continue
        const cursor = document.activeElement?.tagName === 'TEXTAREA' ? Math.floor(now * 2) % 2 : 0
        if (stale || cursor !== lastCursor || last === 0) {
          review.draw(now, exit)
          face.material.map.needsUpdate = true
          moving = true
          stale = false
          lastCursor = cursor
        }
      } else {
        item.liftUniform.value = k
      }
      if (!k && last === 0) continue
      const half = Math.tan((camera.fov * Math.PI) / 360)
      const dist = Math.max((0.611 * h) / half, (0.6 * w) / (half * camera.aspect))
      goal.set(0, 0, -dist).applyQuaternion(camera.quaternion).add(camera.position)
      group.position.lerpVectors(home, goal, k)
      rotation.copy(camera.quaternion).multiply(angle)
      group.quaternion.slerpQuaternions(item.rotation, rotation, k)
    }
    return moving
  }
  return { tick, hits, review, has: (name) => !!things[name], sheet: pad.face }
}
