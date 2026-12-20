import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Raycaster,
  Scene,
  ShaderMaterial,
  TextureLoader,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three'
import { devices, mechanics } from './devices.js'
import { paper } from './paper.js'
import { buildKeyboard } from './keyboard.js'
import { windowTreatment } from './window.js'
import { play } from './audio.js'
import { deskMouse } from './deskMouse.js'
import { expedition } from './expedition.js'
import { taskLamp, beamShader } from './lamp.js'
import { resumeName, downloadResume } from './resume.js'
import { titles } from './content.js'

const embedded =
  import.meta.env.MODE === 'standalone'
    ? JSON.parse(document.getElementById('studio-assets').textContent)
    : null
const asset = (name) => (embedded ? embedded[name] : '/studio/' + name)
const rad = Math.PI / 180
const home = new Vector3(0, -16, 7.1)
const target = new Vector3(0, 0, 1.85)
const verticalFov = (2 * Math.atan((0.7 * 18) / 32)) / rad
const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi))

// Project the two Cycles light passes from the authoring camera. Calculate
// UVs after perspective interpolation so the desk and walls need no subdivision.
const vertexShader = `
uniform mat4 projector;
attribute vec3 rest;
varying vec3 point;
varying vec4 projection;
void main() {
  vec4 world = modelMatrix * vec4(position,1.);
  projection = projector * vec4(rest,1.);
  point=world.xyz;

  gl_Position = projectionMatrix * viewMatrix * world;
}`
const fragmentShader = `
${beamShader}
uniform sampler2D dayMap, nightMap;
uniform vec4 crop;
uniform float night, light;
uniform float highlight;
uniform vec3 cursor;

varying vec3 point;
varying vec4 projection;
void main() {
  vec2 uv = (projection.xy / projection.w * .5 + .5 - crop.xy) / crop.zw;
  vec3 day = texture2D(dayMap,uv).rgb;
  vec3 evening = texture2D(nightMap,uv).rgb;
  vec3 rgb = mix(day,evening,night);
  vec3 delta=(point-vec3(-5.,-1.,1.1))*vec3(.88,.80,.86);
  float pool=exp(-dot(delta,delta)*.067);
  vec3 offDay=rgb*(1.-pool*vec3(.31,.28,.20));
  vec3 offNight=rgb*(1.-pool*vec3(.84,.62,.17));
  rgb=mix(mix(offDay,offNight,night),rgb,light);
  float beam=taskBeam(point)*light;
  #if ROOM
  // Project soft contact shadows from the mug and the docked phone.
  if(abs(point.z)<.01){
    vec3 ray=point-bulbPosition;
    float h=max(.01,bulbPosition.z);
    vec3 mug=point-ray*clamp(1.04/h,0.,1.);
    vec3 phone=point-ray*clamp(2.39/h,0.,1.);
    vec2 delta=phone.xy-point.xy;
    float t=clamp(dot(vec2(-4.64,-1.95)-point.xy,delta)/max(dot(delta,delta),.001),0.,1.);
    vec2 q=point.xy+t*delta-vec2(-4.64,-1.95);
    float block=smoothstep(.25,.64,length(vec2(q.x*.67,q.y)));
    float cup=smoothstep(.39,.81,length(mug.xy-vec2(-2.77,-2.52)));
    beam*=mix(.18,1.,block*cup);
    rgb+=night*beam*day*vec3(.58,.48,.27);
  }
  #endif
  vec3 tint=mix(vec3(.25,.15,.064),vec3(.78,.43,.15),night);
  rgb+=beam*tint*(rgb+.081)*(1.-smoothstep(.75,1.,rgb.r));
  // Soft specular reflection on the varnished desk follows the source.
  vec3 mirror=normalize(vec3(bulbPosition.xy,-bulbPosition.z)-point);
  float spec=pow(max(0.,dot(mirror,normalize(point-cameraPosition))),45.);
  rgb+=beam*spec*(1.-smoothstep(.005,.075,abs(point.z)))*vec3(.39,.26,.13);
  float edge = min(projection.y/projection.w+1.,1.-projection.y/projection.w);
  rgb = mix(vec3(.09,.078,.063),rgb,smoothstep(0.,.25,edge));
  float glint=exp(-distance(point,cursor)*2.)*highlight;
  rgb+=vec3(1.,.66,.26)*(glint*.13)+highlight*.025;
  gl_FragColor = vec4(rgb,1.);
}`

export async function studio(canvas, meter) {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  renderer.setClearColor(0x171410)
  const gl = renderer.getContext()
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const software = info && /swiftshader|llvmpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
  const scene = new Scene()
  scene.up.set(0, 0, 1)
  const camera = new PerspectiveCamera(verticalFov, 1 / 0.7, 0.1, 90)
  camera.up.copy(scene.up)
  camera.position.copy(home)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  const projector = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const loader = new TextureLoader()

  scene.add(camera)
  const [layout, buffer, parts, peak, ridge] = await Promise.all([
    fetch(asset('layout.json')).then((r) => r.json()),
    fetch(asset('room.bin')).then((r) => r.arrayBuffer()),
    fetch(asset('parts.json')).then((r) => r.json()),
    loader.loadAsync(asset('peak.webp')),
    loader.loadAsync(asset('ridge.webp')),
    document.fonts.load('700 70px Caveat').catch(() => {}),
    document.fonts.load('400 42px Kalam').catch(() => {}),
  ])
  meter(32)
  const cursor = new Vector3()
  let loaded = 0
  const objects = {}
  const night = { value: 0 },
    light = { value: 1 }
  const lamp = taskLamp(scene, night, light, canvas)
  const beam = { beamAxis: lamp.beamAxis, bulbPosition: lamp.bulbPosition }
  await Promise.all(
    Object.entries(layout).map(async ([name, [offset, indices, count, ...crop]]) => {
      const geometry = new BufferGeometry()
      const compressed = new Int16Array(buffer, offset + indices * 2, count * 3)
      geometry.setAttribute(
        'position',
        new BufferAttribute(
          Float32Array.from(compressed, (x) => x * 0.001),
          3,
        ),
      )
      geometry.setIndex(new BufferAttribute(new Uint16Array(buffer, offset, indices), 1))
      const pos = geometry.attributes.position
      geometry.setAttribute('rest', name === 'leaves' || name === 'keys' ? pos.clone() : pos)
      const image = await loader.loadAsync(asset(name + '.webp'))

      meter(32 + (64 * ++loaded) / Object.keys(layout).length)
      const material = new ShaderMaterial({
        vertexShader,
        fragmentShader,
        defines: { ROOM: name === 'room' ? 1 : 0 },
        side: DoubleSide,
        uniforms: {
          ...beam,
          highlight: { value: 0 },
          cursor: { value: cursor },
          projector: { value: projector },
          crop: { value: new Vector4(...crop) },
          dayMap: { value: image },
          nightMap: { value: image },
          night,
          light,
        },
      })
      const mesh = new Mesh(geometry, material)
      mesh.renderOrder = name === 'room' ? 2 : 1
      mesh.name = name
      objects[name] = mesh
      scene.add(mesh)
    }),
  )
  let nightReady = false
  Promise.all(
    Object.entries(objects).map(async ([name, mesh]) => {
      const tex = await loader.loadAsync(asset('night-' + name + '.webp'))

      mesh.material.uniforms.nightMap.value = tex
    }),
  )
    .then(() => {
      nightReady = true
      dirty = true
    })
    .catch(() => {
      announce('The night lighting could not be loaded.')
    })
  const dustGeo = new BufferGeometry()
  dustGeo.setAttribute(
    'position',
    new BufferAttribute(
      Float32Array.from(
        { length: 540 },
        (_, i) => Math.random() * [16, 7, 8][i % 3] - [7, 6, 0][i % 3],
      ),
      3,
    ),
  )
  const dust = new Points(
    dustGeo,
    new PointsMaterial({
      color: 0xffdaa0,
      size: 0.019,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    }),
  )
  scene.add(dust)
  const announce = (message) => (document.getElementById('feedback').textContent = message)
  const state = { switchHover: false, focus: '', message: '', music: false, heat: 0, phoneHover: -1 }
  const reduce = matchMedia('(prefers-reduced-motion:reduce)')
  const board = buildKeyboard(parts.caps, night, light)
  Object.assign(board.mesh.material.uniforms, beam)
  scene.add(board.mesh)
  const hardware = mechanics(objects, parts, board)
  const stationery = paper(
    scene,
    camera,
    [peak.image, ridge.image],
    () => focus(''),
    objects.room.material.uniforms,
  )
  const windowSet = windowTreatment(scene, night, light)
  Object.assign(canvas.dataset, { lamp: 'on', lighting: 'day', phone: 'off', radio: 'off' })
  Object.assign(state, { awake: false, lamp: true })

  const pc = devices(
    scene,
    {
      focus,
      asset,
      audio: toggleRadio,
      power(on) {
        canvas.dataset.power = on ? 'on' : 'off'
        focus(on ? 'mac' : 'power')
      },
    },
    peak.image,
    night,
  )
  canvas.dataset.power = 'on'
  const mouse = deskMouse(scene, objects.keys, parts.keys, pc.computer, canvas)
  const game = expedition(scene, camera, canvas, parts.caps, mouse.position, () => focus(''))
  const playing = () => state.focus === 'rider'
  const ray = new Raycaster()
  const pointer = new Vector2()
  const drag = new Vector2()
  const roomTargets = [
    ...Object.values(objects),
    ...lamp.handles,
    ...stationery.hits,
    windowSet.handle,
    board.mesh,
    game.hit,
    pc.crt,
    pc.cell,
    pc.tuning,
    pc.power,
  ]
  const reviewing = () => state.focus === 'notebook'
  const targets = {
    notebook: [[2.4, -10.6, 6.98], [4.14, -3.65, 0.35], 7.2, 5.74],
    photo1: [[-1.39, -11.9, 5.4], [-2.84, 4.54, 2.34], 9, 6.45],
    photo2: [[-0.79, -11.9, 5.4], [-1.13, 4.55, 2.07], 9, 6.45],
    photo3: [[0.68, -12.1, 6.48], [2.64, 4.58, 5.77], 11.6, 7.93],

    mac: [[-0.88, -7.65, 3.38], [2.006, -1.35, 3.04], 3.62, 2.94],
    power: [[-0.93, -7.79, 3.27], [2.03, -1.31, 2.34], 4.89, 5.2],
    phone: [[-3.21, -6.07, 2.32], [-4.58, -2.12, 1.29], 1.55, 2.63],
    keys: [[0.73, -9.92, 5.78], [1.2, -3.14, 0.38], 5.6, 3.58],
  }
  let width,
    height,
    aspect,
    pan = 0,
    zoom = 1,
    press,
    started = false,
    hover = '',
    mode = false
  let dirty = true,
    prev = 0,
    lastDraw = 0,
    flight = null
  const look = target.clone(),
    aim = new Vector3(),
    destination = new Vector3()
  const resize = () => {
    if (width === canvas.clientWidth && height === canvas.clientHeight) return
    width = canvas.clientWidth
    height = canvas.clientHeight
    aspect = width / height
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, 2, Math.sqrt((software ? 1500000 : 3200000) / (width * height))),
    )
    renderer.setSize(width, height, false)
    camera.aspect = aspect
    pan = 0
    drag.set(0, 0)
    if (!flight) frame(1)
    dirty = true
  }
  resize()
  window.addEventListener('resize', resize)
  // Keep the paper above the mobile software keyboard when editing.
  function fitEditor() {
    const visual = window.visualViewport
    const editing = document.activeElement?.tagName === 'TEXTAREA'
    canvas.style.height = editing && visual ? Math.round(visual.height) + 'px' : ''
    canvas.style.top = editing && visual ? Math.round(visual.offsetTop) + 'px' : ''
    resize()
  }
  window.visualViewport?.addEventListener('resize', fitEditor)
  document.addEventListener('focusin', (e) => {
    if (e.target.tagName === 'TEXTAREA') fitEditor()
  })
  document.addEventListener('focusout', (e) => {
    if (e.target.tagName === 'TEXTAREA') requestAnimationFrame(fitEditor)
  })
  function focus(name) {
    stationery.review.blur()
    pc.computer.release()
    state.awake = false
    canvas.dataset.phone = 'off'
    if (name !== state.focus)
      flight = { eye: camera.position.clone(), aim: look.clone(), fov: camera.fov, elapsed: 0 }
    if (name !== state.focus && (name === 'rider' || playing())) {
      hardware.reset()
      game.toggle(name === 'rider')
    }
    state.focus = name
    state.phoneHover = -1
    canvas.dataset.view = name || 'room'

    hovered('')
    dirty = true
    if (aspect >= 1.38) pan = 0
    zoom = 1
    drag.set(0, 0)
    pointer.set(0, 0)
    announce(name ? (titles[name] || 'Studio') + '. Escape returns to the desk.' : 'Studio')
  }
  async function toggleRadio() {
    state.music = !state.music
    try {
      await play(state.music)
    } catch {
      state.music = false
    }
    canvas.dataset.radio = state.music ? 'on' : 'off'
    announce(state.music ? 'Playing radio' : 'Radio paused')
    dirty = true
  }
  function pullShade() {
    mode = !mode
    canvas.dataset.lighting = mode ? 'evening' : 'day'
    announce(mode ? 'Curtain closed. Evening.' : 'Curtain open. Daylight.')
    dirty = true
  }
  function select(name, hit) {
    if (name === 'download') return downloadResume(asset)
    if (
      name === 'resume' ||
      (name === 'desktop' && hit && pc.computer.onResume(hit.uv.x, 1 - hit.uv.y))
    ) {
      pc.computer.show(resumeName)
      name = 'mac'
    }
    if (name === 'about') {
      pc.computer.show('About Me')
      name = 'mac'
    }
    if (name === 'desktop') name = 'mac'
    if (name === 'power') return pc.computer.power()
    if (name === 'mac' && !pc.computer.on) name = 'power'
    if (name === 'contacts') name = 'phone'
    if (name === 'speaker') return toggleRadio()
    if (name === 'cord') {
      if (!hit) pullShade()
      return
    }
    if (name === 'resetLamp') {
      lamp.reset()
      dirty = true
      announce('Lamp position reset')
      return
    }
    if (name === 'lamp' || name === 'shade' || name === 'arm') {
      state.lamp = !state.lamp
      canvas.dataset.lamp = state.lamp ? 'on' : 'off'
      announce(state.lamp ? 'Lamp on' : 'Lamp off')
      dirty = true
      return
    }
    if (name === 'leaves') {
      if (hit) hardware.brush(hit, true)
      return
    }
    if (name === 'coffee') {
      state.heat = 1
      dirty = true
      return
    }
    if (name === 'mouse') {
      if (pc.computer.clickMouse()) {
        dirty = true
        return
      }
      name = pc.computer.on ? 'mac' : 'power'
    }
    if (name === 'keys' && hit) {
      if (hardware.tap(hit) === 'Escape') return focus('')
      else if (state.focus === 'keys' && hardware.keyAt(hit)) return
    }
    if (!name && !state.focus) return
    focus(name && name !== state.focus ? name : '')
  }
  function aimRay(e) {
    if (width !== canvas.clientWidth || height !== canvas.clientHeight) resize()
    ray.setFromCamera(
      {
        x: ((e.clientX - canvas.getBoundingClientRect().left) * 2) / width - 1,
        y: 1 - ((e.clientY - canvas.getBoundingClientRect().top) * 2) / height,
      },
      camera,
    )
    return ray.ray
  }
  function pick(e) {
    aimRay(e)
    if (reviewing()) return ray.intersectObject(stationery.sheet, false)[0]
    if (stationery.has(state.focus)) return null
    const hit = ray.intersectObjects(roomTargets, false)[0]
    if (!hit) return null
    const p = hit.point
    let name = hit.object.name
    if (mouse.at(hit)) name = 'mouse'
    if (name === 'notes') name = p.x > 0 ? 'notebook' : 'coffee'
    if (name === 'room') name = ''
    hit.name = name
    return hit
  }
  const objectName = (id) =>
    ({ desktop: 'mac', contacts: 'phone', coffee: 'notes', notebook: 'notes', fern: 'leaves' })[id] ||
    id
  function hovered(id, hit) {
    if (id !== hover) {
      dirty = true
      hover = id
    }
    state.switchHover = id === 'power'
    state.message =
      id === 'speaker' && state.music ? 'Pause radio' : titles[objectName(id)] || titles[id] || ''
    canvas.style.cursor = id ? 'pointer' : state.focus ? 'zoom-out' : 'grab'
    if (hit) cursor.copy(hit.point)
    if (['mouse', 'shade', 'arm'].includes(id)) canvas.style.cursor = 'grab'
    if (id === 'cord') canvas.style.cursor = 'ns-resize'
    const leaf = hardware.brush(id === 'leaves' ? hit : null)
    if (leaf !== undefined) canvas.dataset.leaf = leaf
    else if (canvas.dataset.leaf) delete canvas.dataset.leaf
  }
  function onMove(e) {
    if (!started) return
    if (playing()) {
      game.move(e)
      dirty = true
      return
    }
    if (press && press.id !== e.pointerId) return
    if (press?.page) {
      const hit = pick(e)
      if (hit?.name === 'desktop') pc.computer.pdf.move(hit.uv.x, 1 - hit.uv.y)
      dirty = true
      return
    }
    if (press?.lamp) {
      const dx = e.clientX - press.x,
        dy = e.clientY - press.y
      if (press.moved || Math.hypot(dx, dy) > 5) {
        press.moved = true
        const unit = Math.max(85, Math.min(height, width * 1.35) * 0.185)
        lamp.move(press.lamp, dx / unit, dy / unit)
        dirty = true
      }
      return
    }
    if (press?.mouse) {
      if (press.moved || Math.hypot(e.clientX - press.x, e.clientY - press.y) > 2) {
        press.moved = true
        mouse.move(aimRay(e), e)
        dirty = true
      }
      return
    }
    if (press?.cord) {
      windowSet.drag(e.clientY - press.y)
      dirty = true
      return
    }
    if (press) {
      const dx = (press.x - e.clientX) / width,
        dy = (press.y - e.clientY) / height
      if (!press.moved && Math.hypot(dx * width, dy * height) > 6) press.moved = true
      if (press.moved && !state.focus) {
        dirty = true
        drag.set(clamp(press.left + dx * 0.68, -1, 1), clamp(press.top + dy * 1.65, -1, 1))
        const limit = (1 - clamp(aspect * 0.72, 0.345, 0.984) * zoom) * 0.475
        const initial = aspect < 1.18 ? 0.032 : 0
        pan = clamp(press.pan + dx * Math.min(1, aspect), -limit - initial, limit - initial)
        hovered('')
        canvas.style.cursor = 'grabbing'
        return
      }
    }
    if (!state.focus && e.pointerType === 'mouse')
      pointer.set(
        (e.clientX - canvas.getBoundingClientRect().left) / width - 0.5,
        e.clientY / height - 0.5,
      )
    if (stationery.has(state.focus)) {
      if (!reviewing()) {
        canvas.style.cursor = 'zoom-out'
        return
      }
      const hit = pick(e)
      const area = stationery.review.point(hit?.uv, false)
      canvas.style.cursor = !hit
        ? 'zoom-out'
        : area === 'name' || area === 'review'
          ? 'text'
          : area
            ? 'pointer'
            : 'default'
      return
    }
    const hit = pick(e)
    if (state.focus === 'mac' && hit?.name === 'desktop') {
      if (hover) hovered('')
      const name = pc.computer.point(hit.uv.x, 1 - hit.uv.y, 'move')
      canvas.style.cursor =
        name === 'document'
          ? 'grab'
          : name === 'title' && !pc.computer.reading
            ? 'move'
            : name
              ? 'pointer'
              : 'default'
      dirty = true
      return
    }
    if (state.focus === 'phone') {
      const next = hit?.name === 'contacts' ? pc.contacts.point(1 - hit.uv.y, false) : -1
      if (state.phoneHover !== next) {
        state.phoneHover = next
        dirty = true
      }
    }
    hovered(hit?.name || '', hit)
  }
  function resetPress() {
    mouse.end()
    game.clear()
    if (press?.cord) windowSet.release()
    press = null
    pc.computer.release()
    drag.set(0, 0)
    if (aspect >= 1.38 && zoom === 1) pan = 0
    dirty = true
  }
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerleave', () => {
    if (!press) hovered('')
  })
  canvas.addEventListener('pointerdown', (e) => {
    if (!started || e.button !== 0) return
    if (playing()) {
      dirty = true
      canvas.setPointerCapture(e.pointerId)
      return game.down(e)
    }
    if (!e.isPrimary) return
    if (document.activeElement?.tagName === 'TEXTAREA') e.preventDefault()
    canvas.setPointerCapture(e.pointerId)
    press = { x: e.clientX, y: e.clientY, id: e.pointerId, left: drag.x, top: drag.y, pan }
    const hit = pick(e)
    if (!state.focus && (hit?.name === 'shade' || hit?.name === 'arm')) {
      press.lamp = lamp.start(hit.name === 'shade' && !e.shiftKey)
      canvas.style.cursor = 'grabbing'
      return
    }
    if (!state.focus && hit?.name === 'mouse' && mouse.start(ray.ray, e)) {
      press.mouse = true
      canvas.style.cursor = 'grabbing'
      return
    }
    if (!state.focus && hit?.name === 'cord') {
      press.cord = true
      windowSet.start(height)
      canvas.style.cursor = 'grabbing'
      return
    }
    if (state.focus === 'mac' && hit?.name === 'desktop') {
      if (pc.computer.beginPage(hit.uv.x, 1 - hit.uv.y)) {
        press.page = true
        canvas.style.cursor = 'grabbing'
        dirty = true
        return
      }
      pc.computer.point(hit.uv.x, 1 - hit.uv.y, 'down')
    }
  })
  canvas.addEventListener('pointercancel', resetPress)
  canvas.addEventListener('pointerup', (e) => {
    if (playing()) {
      dirty = true
      return game.up(e)
    }
    if (!press || e.pointerId !== press.id) return
    if (press.page) {
      onMove(e)
      pc.computer.pdf.release()
      canvas.style.cursor = 'grab'
      press = null
      dirty = true
      return
    }
    if (press.lamp) {
      onMove(e)
      const moved = press.moved
      press = null
      hovered('')
      if (!moved) select('lamp')
      dirty = true
      return
    }
    if (press.mouse) {
      onMove(e)
      const moved = press.moved
      press = null
      mouse.end()
      dirty = true
      canvas.style.cursor = 'grab'
      if (!moved) select('mouse')
      return
    }
    const hit = pick(e)
    if (press.cord) {
      windowSet.drag(e.clientY - press.y)
      if (windowSet.release()) pullShade()
      press = null
      hovered('')
      dirty = true
      return
    }
    const moved = press.moved
    press = null
    drag.set(0, 0)
    if (aspect >= 1.38 && zoom === 1) pan = 0
    dirty = true
    if (moved) {
      resetPress()
      canvas.style.cursor = 'grab'
      return
    }
    if (stationery.has(state.focus)) {
      if (reviewing() && hit) stationery.review.point(hit.uv, true)
      else focus('')
      dirty = true
      return
    }
    if (state.focus === 'mac' && hit?.name === 'desktop') {
      pc.computer.point(hit.uv.x, 1 - hit.uv.y, 'up')
      dirty = true
      return
    }
    if (state.focus === 'phone' && hit?.name === 'contacts') {
      if (state.awake) pc.contacts.point(1 - hit.uv.y, true)
      dirty = true
      return
    }
    if (
      (state.focus === 'mac' || state.focus === 'phone') &&
      hit?.name !== 'keys' &&
      hit?.name !== 'power'
    )
      return focus('')
    select(hit?.name || '', hit)
  })
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      dirty = true
      if (state.focus === 'mac' && pc.computer.reading) {
        const unit = e.deltaMode === 1 ? 26 : e.deltaMode === 2 ? 425 : 1
        pc.computer.pdf.scroll(e.deltaX * unit, e.deltaY * unit)
        return
      }
      if (!state.focus) zoom = clamp(zoom * Math.exp(e.deltaY * 0.00085), 0.71, 1)
      else if (e.deltaY > 20) focus('')
    },
    { passive: false },
  )
  window.addEventListener('keydown', (e) => {
    if (!started) return
    if (playing()) {
      dirty = true
      if (e.key === 'Escape') focus('')
      else if (!(e.ctrlKey || e.metaKey || e.altKey) && game.key(e, true)) e.preventDefault()
      return
    }
    hardware.keyboard(e.code, true)
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Escape') {
      focus('')
      return
    }
    if (e.target instanceof HTMLButtonElement) return
    if (e.target.tagName === 'TEXTAREA') return
    if (e.key === 'Tab') return
    if (state.focus === 'mac' && pc.computer.reading && pc.computer.pdf.key(e.key)) {
      e.preventDefault()
      dirty = true
      return
    }
    if (e.key === 'Enter' && state.focus === '') {
      select('mac')
      return
    }
    if (reviewing() && (e.key.length === 1 || ['Backspace', 'Enter'].includes(e.key))) {
      e.preventDefault()
      stationery.review.type(e.key)
      dirty = true
    }
  })
  window.addEventListener('keyup', (e) => {
    if (!playing()) hardware.keyboard(e.code, false)
    if (playing()) {
      game.key(e, false)
      dirty = true
    }
  })
  window.addEventListener('blur', () => {
    hardware.reset()
    resetPress()
  })

  function frame(dt) {
    const a = reduce.matches || dt >= 1 ? 1 : 1 - Math.exp(-dt * 6.55)
    const targetView = targets[state.focus]
    let fov
    if (playing()) fov = game.follow(destination, aim, aspect)
    else if (targetView) {
      const [from, to, w, h] = targetView
      destination.fromArray(from)
      aim.fromArray(to)
      fov = (2 * Math.atan((Math.max(h, w / aspect) * 0.5) / destination.distanceTo(aim))) / rad
    } else {
      const motion = reduce.matches ? 0 : 1
      destination.copy(home)
      destination.x += (pointer.x * 0.5 + drag.x * 1.55) * motion
      destination.z -= (pointer.y * 0.24 + drag.y * 1.02) * motion
      const span = clamp(aspect * 0.72, 0.345, 0.984) * zoom * (1 - 0.085 * drag.length())
      const margin = (1 - span) * 0.5
      const center = clamp(pan + (aspect < 1.18 ? 0.032 : 0), -margin * 0.95, margin * 0.95)
      aim.copy(target)
      aim.x += center * 18.8
      aim.z -= 0.13 + drag.y * 1.24

      fov = (2 * Math.atan((0.5625 * span) / aspect)) / rad
    }
    if (flight) {
      flight.elapsed += dt
      const t = reduce.matches ? 1 : Math.min(1, flight.elapsed / 0.85)
      // Minimum jerk interpolation keeps acceleration continuous at both ends.
      const mix = t * t * t * (10 + t * (6 * t - 15))
      camera.position.lerpVectors(flight.eye, destination, mix)
      look.lerpVectors(flight.aim, aim, mix)
      camera.fov = flight.fov + (fov - flight.fov) * mix
      if (t === 1) flight = null
    } else {
      camera.position.lerp(destination, a)
      look.lerp(aim, a)
      camera.fov += (fov - camera.fov) * a
    }
    camera.lookAt(look)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    return (
      !!flight ||
      Math.abs(fov - camera.fov) > 0.002 ||
      camera.position.distanceTo(destination) > 0.0005 ||
      look.distanceTo(aim) > 0.0005
    )
  }

  function draw(ms) {
    if (document.hidden) return
    const dt = Math.min(0.36, (ms - prev) / 1000)
    if (dt < 0.014) return
    prev = ms
    const now = reduce.matches ? 0 : ms / 1000
    if (playing()) game.step(dt)
    const moving = frame(dt)
    const focused = state.focus || 'room'
    if (!moving && canvas.dataset.framed !== focused) {
      canvas.dataset.framed = focused
      dirty = true
    }
    if (!moving && state.focus === 'phone' && !state.awake) {
      state.awake = true
      canvas.dataset.phone = 'on'
      dirty = true
    }
    const movingParts = hardware.tick(ms, dt, reduce.matches, game.contact, playing())
    game.render(
      now,
      dt,
      hover === 'rider',
      night.value,
      light.value,
      board.caps[game.contact]?.depth || 0,
    )
    if (playing() && (!reduce.matches || game.needsFrame)) dirty = true
    const curtain = windowSet.tick(dt, reduce.matches, mode, hover === 'cord', now)
    const lampTarget = Number(state.lamp)
    if (Math.abs(lampTarget - light.value) > 0.001) dirty = true
    light.value += (lampTarget - light.value) * (reduce.matches ? 1 : 1 - Math.exp(-dt * 15))

    const targetNight = mode && nightReady ? 1 : 0
    if (reduce.matches && night.value !== targetNight) dirty = true
    const ease = reduce.matches ? 1 : 1 - Math.exp(-dt * 4.5)
    night.value += (targetNight - night.value) * ease
    if (lamp.tick(dt, reduce.matches)) dirty = true
    const paperMoving = stationery.tick(state, Math.min(dt, 0.104), reduce.matches, now, night.value)
    let glowing = false
    for (const obj of Object.values(objects)) {
      const uniform = obj.material.uniforms.highlight
      const target =
        !state.focus && objectName(hover) === obj.name && !['room', 'keys', 'leaves'].includes(obj.name)
          ? 1
          : 0
      uniform.value += (target - uniform.value) * Math.min(1, dt * 12)
      if (Math.abs(target - uniform.value) > 0.005) glowing = true
    }
    const idle = reduce.matches ? 60000 : software ? 210 : 33
    if (
      !dirty &&
      !pc.computer.needsDraw &&
      !pc.contacts.needsDraw &&
      !moving &&
      !paperMoving &&
      !curtain &&
      !movingParts &&
      !glowing &&
      Math.abs(night.value - targetNight) < 0.003 &&
      ms - lastDraw < idle
    )
      return
    state.heat = Math.max(0, state.heat - dt * 0.18)
    state.compact = aspect < 1.18
    pc.update(now, state, night.value)
    if (canvas.dataset.app !== pc.computer.active) canvas.dataset.app = pc.computer.active
    dust.position.set(
      0.25 * Math.sin(now * 0.23),
      0.3 * Math.sin(now * 0.13),
      0.27 * Math.sin(now * 0.32),
    )
    dirty = false
    lastDraw = ms
    renderer.render(scene, camera)
  }
  frame(1)
  state.compact = aspect < 1.18
  pc.update(0, state, 0)
  renderer.render(scene, camera)
  return {
    select,
    mark: hovered,
    start() {
      started = true
      canvas.dataset.view = 'room'
      if (!reduce.matches) {
        camera.position.y -= 1
        camera.position.z += 0.28
      }
      renderer.setAnimationLoop(draw)
    },
  }
}
