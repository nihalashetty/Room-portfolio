import {
  CylinderGeometry,
  CatmullRomCurve3,
  TubeGeometry,
  Vector3,
  CanvasTexture,
  NearestFilter,
  PlaneGeometry,
  Mesh,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  AdditiveBlending,
  MeshBasicMaterial,
  SRGBColorSpace,
  Group,
} from 'three'
import { desktop, phone, surface } from './screen.js'

const rad = Math.PI / 180
function display(canvas, geometry, wallpaper = null) {
  const crt = !!wallpaper
  const sky = crt ? new CanvasTexture(wallpaper) : null
  if (sky) {
    sky.minFilter = sky.magFilter = NearestFilter
    sky.generateMipmaps = false
  }
  const map = new CanvasTexture(canvas)
  map.anisotropy = 2
  const clock = { value: 0 }
  const material = new ShaderMaterial({
    uniforms: { map: { value: map }, sky: { value: sky }, clock, crt: { value: crt } },
    vertexShader: `varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D map,sky;
      uniform float clock;
      uniform bool crt;
      void main(){
        vec2 p=abs(vUv-.5);
        float radius=crt?.074:.045;
        vec2 q=max(p-(.5-radius),0.);
        float edge=length(q);
        if(edge>radius)discard;
        vec4 front=texture2D(map,vUv); vec3 rgb=front.rgb; if(crt) rgb=mix(texture2D(sky,vUv).rgb,rgb,front.a);
        float scan=crt?1.-(.013-.013*sin(vUv.y*880.))*(1.-smoothstep(.002,.004,fwidth(vUv.y))):1.;
        float rim=smoothstep(.29,.52,max(p.x,p.y));
        float glass=.09*smoothstep(.68,1.0,vUv.y-.17*vUv.x)+.11*pow(rim,5.);
        float beam=crt?.023*exp(-pow(abs(fract(clock*.11)-vUv.y)*10.,2.)):0.;
        gl_FragColor=vec4(rgb*scan*(1.-rim*.15)+glass+beam,1.);
      }`,
  })
  const mesh = new Mesh(geometry, material)
  mesh.userData = { clock, map, sky }
  return mesh
}

export function devices(scene, actions, photo, shade) {
  // The original keyboard cable ends just below the case. Run the last
  // section under the base and shade its round cross-section in desk space.
  const lead = new CatmullRomCurve3([
    new Vector3(1.792, -2.176, 0.147),
    new Vector3(1.935, -2.19, 0.161),
    new Vector3(2.14, -2.025, 0.171),
    new Vector3(2.18, -1.59, 0.148),
    new Vector3(2.17, -1.25, 0.174),
    new Vector3(2.13, -0.99, 0.458),
  ])
  scene.add(
    new Mesh(
      new TubeGeometry(lead, 32, 0.039, 10),
      new ShaderMaterial({
        uniforms: { night: shade },
        vertexShader:
          'varying vec3 n;varying float depth;void main(){depth=position.y;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `uniform float night;varying vec3 n;varying float depth;
          void main(){
            float l=.36+.34*max(dot(n,normalize(vec3(.74,.13,.94))),0.);
            l*=1.-.86*smoothstep(-1.97,-1.25,depth);
            gl_FragColor=vec4(l*mix(vec3(.84,.68,.48),vec3(.36,.30,.32),night),1.);
          }`,
      }),
    ),
  )
  const computer = desktop(actions)
  const glass = new PlaneGeometry(3.225, 2.475, 60, 48)
  const pos = glass.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i)
    const r = Math.max(Math.abs(x) / 1.655, Math.abs(y) / 1.28)
    pos.setZ(i, 1.97 - 0.15 * r * r)
  }
  glass.rotateX(Math.PI / 2)
  glass.rotateZ(-27 * rad)
  glass.translate(2.89, 0.37, 3.07)
  const crt = display(computer.canvas, glass, computer.sky.canvas)
  crt.name = 'desktop'
  scene.add(crt)
  // Mechanical power button mounted on the fascia under the floppy drive.
  const switchArt = surface(144, 144)
  const keyMaterial = new MeshBasicMaterial({
    map: new CanvasTexture(switchArt.canvas),
    alphaTest: 0.5,
  })
  keyMaterial.map.colorSpace = SRGBColorSpace
  const switchBody = new Group()
  switchBody.rotation.z = -27 * rad
  switchBody.position.set(2.89, 0.37, 0.06)
  const bezel = new Mesh(
    new CylinderGeometry(0.125, 0.137, 0.044, 48),
    new MeshBasicMaterial({ color: 0x211b16 }),
  )
  bezel.position.set(1.494, -2.088, 0.582)
  switchBody.add(bezel)
  const power = new Mesh(new PlaneGeometry(0.234, 0.234), keyMaterial)
  power.rotation.x = Math.PI / 2
  power.position.set(1.494, -2.113, 0.582)
  power.name = 'power'
  switchBody.add(power)
  const powerHit = new Mesh(new PlaneGeometry(0.42, 0.37), new MeshBasicMaterial({ visible: false }))
  powerHit.name = 'power'
  powerHit.position.copy(power.position)
  powerHit.position.y -= 0.016
  powerHit.rotation.copy(power.rotation)
  switchBody.add(powerHit)
  scene.add(switchBody)
  let lastPower = ''
  function drawSwitch(hover) {
    const state = [hover, computer.on].join()
    if (state === lastPower) return
    lastPower = state
    const { circle, c } = switchArt
    c.clearRect(0, 0, 144, 144)
    circle(72, 72, 72, '#231b15')
    const g = c.createLinearGradient(0, 0, 0, 144)
    g.addColorStop(0, hover ? '#e6ddcc' : '#84796d')
    g.addColorStop(0.5, '#493e32')
    g.addColorStop(1, '#251e15')
    circle(72, 72, 69, g)
    c.strokeStyle = computer.on ? '#c7dfb0' : '#ffad59'
    c.shadowColor = c.strokeStyle
    c.shadowBlur = 4
    c.lineWidth = 10
    c.lineCap = 'round'
    c.beginPath()
    c.arc(72, 78, 35, -0.29 * Math.PI, 1.29 * Math.PI)
    c.stroke()
    c.beginPath()
    c.moveTo(72, 27)
    c.lineTo(72, 69)
    c.stroke()
    c.shadowBlur = 0
    keyMaterial.map.needsUpdate = true
  }
  const contacts = phone(actions, photo)
  const cell = display(contacts.canvas, new PlaneGeometry(1.012, 1.89))
  const dock = new Group()
  dock.position.set(-4.64, -1.95, 1.284)
  dock.rotation.z = 19 * rad
  cell.rotation.x = Math.PI / 2 - 0.23
  cell.position.set(0, -0.047 - 0.12 * Math.cos(0.23), 0.12 * Math.sin(0.23))
  cell.name = 'contacts'
  dock.add(cell)
  scene.add(dock)
  const meter = surface(460, 100)
  const tuning = new Mesh(
    new PlaneGeometry(0.93, 0.197),
    new MeshBasicMaterial({ map: new CanvasTexture(meter.canvas) }),
  )
  tuning.material.map.colorSpace = SRGBColorSpace
  tuning.name = 'speaker'
  tuning.geometry.rotateX(Math.PI / 2)
  tuning.geometry.translate(-0.23, -1.151, 0.263)
  tuning.geometry.rotateZ(-28 * rad)
  tuning.position.set(6.38, 0.15, 0.048)
  tuning.scale.setScalar(0.67)
  scene.add(tuning)
  const glowArt = surface(128, 128)
  const grad = glowArt.c.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, '#fff')
  grad.addColorStop(0.29, '#ffffff78')
  grad.addColorStop(1, '#ffffff00')
  glowArt.box(0, 0, 128, 128, grad)
  const glowMap = new CanvasTexture(glowArt.canvas)
  function light(p, size, color, power) {
    const sprite = new Sprite(
      new SpriteMaterial({
        map: glowMap,
        color,
        opacity: power,
        depthWrite: false,
        transparent: true,
        blending: AdditiveBlending,
      }),
    )
    sprite.position.set(...p)
    sprite.scale.setScalar(size)
    scene.add(sprite)
    return sprite
  }
  const indicator = light([5.88, -0.5, 0.234], 0.43, 0xff6020, 0.55)
  const lightbar = light([1.8, -2.43, 3.19], 4.3, 0x6b97ff, 0.05)
  // Three translucent streams shear sideways as they rise off the liquid.
  const steam = new Mesh(
    new PlaneGeometry(1.17, 1.6),
    new ShaderMaterial({
      uniforms: { clock: { value: 0 }, warmth: { value: 0 }, night: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 q;void main(){
        q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
      fragmentShader: `uniform float clock,warmth,night;varying vec2 q;
       void main(){
          float opacity=0.;
          for(int i=0;i<3;i++){
            float f=float(i), y=q.y;
            float t=clock*(1.6+.27*f)-y*6.+f*3.8;
            float width=.033+.055*y+.015*sin(t*1.43);
            float x=q.x-.5-(f-1.)*.15*(1.-.61*y);
            x+=sin(t)*(.017+.098*y)+.054*y*cos(t*1.7+f);
            float a=clamp(.64+.24*sin(t+2.*y)+.15*cos(2.3*t),0.,1.);
            opacity+=exp(-x*x/(width*width))*a*smoothstep(0.,.18,y)*pow(1.-y,1.45);
          }
          gl_FragColor=vec4(mix(vec3(.984,.912,.816),vec3(.90,.81,.70),night),opacity*(.34+.16*warmth));
       }`,
    }),
  )
  steam.position.set(-2.77, -2.52, 1.861)
  steam.rotation.x = Math.PI / 2
  scene.add(steam)
  let tick = -1
  function update(time, state, night) {
    const { music, focus, message, phoneHover } = state
    if (computer.on && computer.sky.animate(time, focus === 'mac')) crt.userData.sky.needsUpdate = true
    if (
      computer.draw(
        time,
        message || (!focus && state.compact ? 'Swipe to explore' : ''),
        music,
        night > 0.5,
      )
    )
      crt.userData.map.needsUpdate = true
    if (contacts.draw(focus === 'phone' && state.awake, phoneHover))
      cell.userData.map.needsUpdate = true
    crt.userData.clock.value = time
    const beat = music ? 1 + Math.floor(time * 10) : 0
    if (beat !== tick) {
      meter.box(0, 0, 460, 100, '#190e0a')
      meter.text(music ? 'Ⅱ' : '▶', 25, 80, 80, '#ffcb66', 'left', 'sans-serif', 700)
      if (music) {
        for (let i = 0; i < 15; i++) {
          const h = 12 + Math.abs(Math.sin(i * 0.79 + beat * 0.58)) * 63
          meter.box(126 + i * 21, 88 - h, 15, h, i < 10 ? '#ffc251' : '#ff6d3f')
        }
      } else meter.text('RADIO', 123, 80, 90, '#ffc664', 'left', 'monospace', 700)
      tuning.material.map.needsUpdate = true
      tick = beat
    }
    indicator.material.opacity = music ? 0.45 + 0.15 * Math.sin(time * 7) : 0.07
    drawSwitch(state.switchHover)
    lightbar.material.opacity = computer.on ? 0.038 + night * 0.09 : 0
    steam.material.uniforms.clock.value = time
    steam.material.uniforms.warmth.value = state.heat
    steam.material.uniforms.night.value = night
  }
  return { update, computer, contacts, crt, cell, tuning, power: powerHit }
}

// The keycap buffer and leaf blades have separate rest positions.
// Each bend is integrated against a spring with its root anchored to its stem.
const names = {
  Escape: 'ESC',
  Enter: 'ENTER',
  NumpadEnter: 'ENTER',
  Backspace: 'BACK',
  Space: '_',
  Tab: 'TAB',
  CapsLock: 'CAPS',
  ShiftLeft: 'SHIFT',
  ShiftRight: 'SHIFT',
  ControlLeft: 'CTRL',
  ControlRight: 'CTRL',
  MetaLeft: 'CMD',
  MetaRight: 'CMD',
  AltLeft: 'ALT',
  AltRight: 'ALT',
  ArrowLeft: '<',
  ArrowRight: '>',
  ArrowUp: '^',
  ArrowDown: 'v',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '|',
  Quote: "'",
  Semicolon: ';',
  BracketLeft: '[',
  BracketRight: ']',
  Equal: '=',
  Minus: '-',
  Delete: 'BACK',
  Backquote: 'ESC',
}
export function mechanics(objects, parts, board) {
  const partsFor = (name) => {
    const geometry = objects[name].geometry
    const pos = geometry.attributes.position
    return parts[name].map(([first, count, face, triangles, type, key, row, root]) => ({
      pos,
      first,
      count,
      face,
      triangles,
      type,
      key,
      row,
      root,
      depth: 0,
      velocity: 0,
      original: pos.array.slice(first * 3, (first + count) * 3),
    }))
  }
  const keys = board.caps,
    leaves = partsFor('leaves')
  const keyAt = (hit) => (hit?.object === board.mesh ? matches(keys, hit) : null)
  const matches = (list, hit) =>
    list.find((k) => hit.faceIndex >= k.face && hit.faceIndex < k.face + k.triangles)
  const held = new Map()
  let caps = false,
    shift = false
  function keyboard(code, down) {
    const key = names[code] || code.replace(/^(Digit|Key|Numpad)/, '')
    const part = code.endsWith('Right')
      ? keys.findLast((k) => k.key === key)
      : keys.find((k) => k.key === key)
    if (!part) return
    if (down) {
      held.set(code, part)
      part.pending = true
      part.until = performance.now() + 128
    } else held.delete(code)
  }
  function tap(hit) {
    const k = keyAt(hit)
    if (!k) return ''
    k.pending = true
    k.until = performance.now() + 175
    if (k.key === 'CAPS') {
      caps = !caps
      return ''
    }
    if (k.key === 'SHIFT') {
      shift = !shift
      return ''
    }
    const key =
      {
        _: ' ',
        BACK: 'Backspace',
        ENTER: 'Enter',
        ESC: 'Escape',
        '|': '\\',
        CTRL: '',
        CMD: '',
        ALT: '',
        TAB: '',
        '<': '',
        '>': '',
        '^': '',
        v: '',
      }[k.key] ?? k.key
    const symbols = '1234567890-=[];,./'
    const idx = key ? symbols.indexOf(key) : -1
    let result = key
    if (shift && idx >= 0) result = '!@#$%^&*()_+{}:<>?'[idx]
    else if (/^[A-Z]$/.test(key)) result = caps !== shift ? key : key.toLowerCase()
    shift = false
    return result
  }
  let lastLeaf
  function brush(hit, force = false) {
    let leaf = hit && matches(leaves, hit)
    if (leaf?.type === 'vein') leaf = leaves[leaves.indexOf(leaf) - 1]
    if (!leaf) {
      lastLeaf = null
      return
    }
    if (force || leaf !== lastLeaf) {
      const now = performance.now()
      if (force || !leaf.touched || now - leaf.touched > 480) {
        leaf.velocity = force ? -4.9 : -3.15
        leaf.touched = now
      }
    }
    lastLeaf = leaf
    return leaf.first
  }
  function tick(ms, dt, reduce, foot, playing = false) {
    let changed = false
    const pressed = new Set(held.values())
    for (const k of keys) {
      const down = keys[foot] === k || (!playing && (pressed.has(k) || k.until > ms || k.pending))
      k.pending = false
      const depth = down ? 1 : Math.max(0, k.depth - dt * 9)
      if (depth !== k.depth) {
        board.depress(k, depth)
        changed = true
      }
    }
    for (const [i, k] of leaves.entries()) {
      if (k.type !== 'leaf' || (!k.depth && !k.velocity)) continue
      const step = Math.min(dt, 0.08) / 6
      for (let j = 0; j < 6; j++) {
        k.velocity -= step * ((143 + 18 * Math.sin(i)) * k.depth + 5.1 * k.velocity)
        k.depth += step * k.velocity
      }
      if (Math.abs(k.depth) + Math.abs(k.velocity) < 0.002) k.depth = k.velocity = 0
      const move = k.depth * (reduce ? 0.26 : 1)
      for (let j = 0; j < k.count; j++) {
        const flex = (Math.floor(j / 7) / 14) ** 1.58 * move
        const p = k.first + j
        k.pos.setZ(p, k.original[j * 3 + 2] + flex)
        k.pos.setX(p, k.original[j * 3] + flex * 0.28)
      }
      const rib = leaves[i + 1]
      if (rib?.type === 'vein') {
        const tip = k.original.length - 12
        const length = Math.hypot(k.original[tip] - k.root[0], k.original[tip + 1] - k.root[1])
        for (let j = 0; j < rib.count; j++) {
          const dx = rib.original[j * 3] - k.root[0],
            dy = rib.original[j * 3 + 1] - k.root[1]
          const flex = Math.min(1, Math.hypot(dx, dy) / Math.max(0.01, length)) ** 1.58 * move
          rib.pos.setZ(rib.first + j, rib.original[j * 3 + 2] + flex)
          rib.pos.setX(rib.first + j, rib.original[j * 3] + 0.28 * flex)
        }
      }
      k.pos.needsUpdate = true
      changed = true
    }
    return changed
  }
  return {
    tick,
    brush,
    tap,
    keyboard,
    keyAt,
    reset() {
      held.clear()
      for (const k of keys) {
        k.pending = false
        k.until = 0
        if (k.depth) board.depress(k, 0)
      }
    },
  }
}
