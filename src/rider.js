import {
  Float32BufferAttribute,
  Group,
  Mesh,
  SphereGeometry,
  MeshPhongMaterial,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  DirectionalLight,
  HemisphereLight,
  TorusGeometry,
  BufferGeometry,
  Color,
  Vector3,
  BoxGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// All the static parts of each joint use one vertex-coloured draw call.
function joint(parent, x, y, z) {
  const g = new Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
function shell(group, material, build) {
  const shapes = []
  function part(color, x, y, z, w, d, h, options = {}) {
    const { tilt = 0, lean = 0, turn = 0, taper = 0, torus = 0, round = 0 } = options
    const g = torus
      ? new TorusGeometry(1, torus, 10, 32).rotateX(Math.PI / 2)
      : round
        ? new RoundedBoxGeometry(w, d, h, 3, round)
        : new SphereGeometry(1, w > 0.35 ? 28 : 18, w > 0.35 ? 20 : 12)
    if (taper) {
      const pos = g.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const scale = 1 - taper * pos.getZ(i)
        pos.setXY(i, scale * pos.getX(i), scale * pos.getY(i))
      }
      g.computeVertexNormals()
    }
    if (!round) g.scale(w / 2, d / 2, h / 2)
    g.rotateX(tilt)
    g.rotateY(lean)
    g.rotateZ(turn)
    g.translate(x, y, z)
    const col = new Float32Array(g.attributes.position.count * 3)
    const pigment = new Color(color)
    for (let i = 0; i < col.length; i += 3) pigment.toArray(col, i)
    g.setAttribute('color', new Float32BufferAttribute(col, 3))
    const mesh = g.index ? g.toNonIndexed() : g
    mesh.deleteAttribute('uv')
    shapes.push(mesh)
  }
  build(part)
  group.add(new Mesh(mergeGeometries(shapes), material))
}
export function contactShadow(scene, w, h) {
  const shadow = new Mesh(
    new PlaneGeometry(w, h),
    new ShaderMaterial({
      uniforms: { amount: { value: 0.69 } },
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 v;uniform float amount;void main(){float f=1.-smoothstep(.05,.51,length(v-.5));gl_FragColor=vec4(.053,.022,.009,amount*f*f);}',
    }),
  )
  scene.add(shadow)
  return shadow
}

// A continuous, tapered tail. Each ring follows the previous one so the
// tip trails a change of direction, with the root attached to the hips.
function brushTail(parent, material) {
  const tube = new BufferGeometry(),
    segments = 32,
    sides = 14
  const positions = new Float32BufferAttribute(new Float32Array((segments + 1) * sides * 3), 3)
  const indices = [],
    colors = []
  for (let j = 0; j <= segments; j++) {
    const pigment = new Color(j >= 29 ? 0x51271e : Math.floor(j / 4) % 2 ? 0x80321b : 0xf98839)
    for (let i = 0; i < sides; i++) {
      const k = j * sides + i,
        l = j * sides + ((i + 1) % sides)
      if (j < segments) indices.push(k, l, l + sides, k, l + sides, k + sides)
      colors.push(pigment.r, pigment.g, pigment.b)
    }
  }
  tube.setIndex(indices)
  tube.setAttribute('position', positions)
  tube.setAttribute('color', new Float32BufferAttribute(colors, 3))
  const tail = new Mesh(tube, material)
  tail.frustumCulled = false
  parent.add(tail)
  const center = new Vector3(),
    normal = new Vector3(),
    across = new Vector3(),
    axis = new Vector3()
  return (sway, curl, phase) => {
    center.set(0, 0.12, 0.02)
    for (let j = 0; j <= segments; j++) {
      const t = j / segments,
        angle = -1.02 + sway * t + Math.sin(phase - t * 3) * 0.19 * t
      const pitch = -0.41 + (2.45 + curl) * t
      axis.set(Math.sin(angle) * Math.cos(pitch), Math.cos(angle) * Math.cos(pitch), Math.sin(pitch))
      if (j) center.addScaledVector(axis, 0.032)
      normal.set(Math.cos(angle), -Math.sin(angle), 0)
      across.crossVectors(axis, normal)
      const radius = 0.129 * Math.pow(Math.sin(Math.PI * t), 0.42) * (0.78 + 0.37 * t)
      for (let i = 0; i < sides; i++) {
        const a = (i * Math.PI * 2) / sides,
          c = Math.cos(a) * radius,
          s = Math.sin(a) * radius
        positions.setXYZ(
          j * sides + i,
          center.x + c * normal.x + s * across.x,
          center.y + c * normal.y + s * across.y,
          center.z + c * normal.z + s * across.z,
        )
      }
    }
    positions.needsUpdate = true
    tube.computeVertexNormals()
  }
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const mix = (a, b, t) => a + (b - a) * t
export function rider(scene) {
  const root = joint(scene, 0, 0, 0),
    hips = joint(root, 0, 0, 0.36)
  const torso = joint(hips, 0, 0, 0),
    head = joint(torso, 0, -0.02, 0.581)
  head.name = 'head'
  const ears = [],
    eyes = [],
    legs = [],
    arms = [],
    badges = []
  const plush = new MeshPhongMaterial({ vertexColors: true, shininess: 9, specular: 0x171514 })
  const leather = new MeshPhongMaterial({ vertexColors: true, shininess: 24, specular: 0x33302b })
  const glossy = new MeshPhongMaterial({ vertexColors: true, shininess: 68, specular: 0x7b7470 })
  const glints = new MeshBasicMaterial({ vertexColors: true })
  const cinnamon = 0xcf4c1a,
    ginger = 0xf26b28,
    ivory = 0xffe3b2,
    cream = 0xfff2d5,
    chocolate = 0x411f19,
    midnight = 0x1d1012
  const ocean = 0x146261,
    pine = 0x093d43,
    ochre = 0xffac19,
    cognac = 0x9a4924,
    brass = 0xe19431
  const sun = new DirectionalLight(0xffeed9, 2.13),
    fill = new DirectionalLight(0xffc886, 1.2)
  const sky = new HemisphereLight(0xfff5e9, 0xc49880, 1.58)
  sun.position.set(4, -3, 7)
  fill.position.set(-4, -2, 2)
  sky.position.set(0, 0, 1)
  scene.add(sun, fill, sky)

  // Broad round temples, cinnamon mask, pale whisker pads and a tucked chin.
  shell(head, plush, (p) => {
    p(cinnamon, 0, 0.006, 0.012, 0.843, 0.677, 0.661, { taper: 0.125 })
    p(ginger, 0, -0.051, 0.003, 0.817, 0.616, 0.638, { taper: 0.14 })
    p(ivory, 0, -0.192, -0.142, 0.697, 0.36, 0.326)
    for (const s of [-1, 1]) {
      p(ivory, s * 0.315, -0.12, -0.097, 0.27, 0.323, 0.283, { lean: -s * 0.62 })
      p(ivory, s * 0.394, -0.112, -0.117, 0.129, 0.176, 0.204, { lean: -s * 1.02, taper: -0.52 })
      p(chocolate, s * 0.198, -0.267, -0.045, 0.239, 0.21, 0.285, { lean: -s * 0.57, turn: s * 0.37 })
      p(cream, s * 0.205, -0.285, 0.096, 0.167, 0.089, 0.082, { lean: s * 0.35, turn: s * 0.46 })
      p(0xfb9861, s * 0.268, -0.307, -0.131, 0.086, 0.042, 0.048, { turn: s * 0.54 })
    }
    p(chocolate, 0, -0.368, -0.188, 0.162, 0.044, 0.088)
    p(0xea7458, 0, -0.389, -0.207, 0.09, 0.024, 0.038)
    for (const s of [-1, 1]) p(cream, s * 0.072, -0.351, -0.128, 0.202, 0.153, 0.138)
  })
  shell(head, glossy, (p) => p(0x2e1613, 0, -0.428, -0.1, 0.117, 0.073, 0.075, { taper: -0.34 }))
  const band = joint(head, 0, 0, 0.153)
  shell(band, leather, (p) => {
    p(chocolate, 0, 0.012, 0, 0.75, 0.34, 0.602, { torus: 0.12, tilt: Math.PI / 2 })
    p(cognac, 0, -0.31, 0.036, 0.205, 0.071, 0.043)
    for (const s of [-1, 1]) {
      p(0x69331d, s * 0.145, -0.256, 0.042, 0.235, 0.135, 0.205, { turn: s * 0.43, tilt: -0.56 })
      p(brass, s * 0.153, -0.282, 0.058, 0.183, 0.162, 0.167, {
        torus: 0.158,
        turn: s * 0.43,
        tilt: -0.56,
      })
      p(0x104052, s * 0.156, -0.292, 0.065, 0.164, 0.073, 0.157, { turn: s * 0.43, tilt: -0.56 })
      p(0x69b6c2, s * 0.157, -0.305, 0.092, 0.11, 0.032, 0.061, { turn: s * 0.43, tilt: -0.52 })
      p(brass, s * 0.381, -0.025, 0.005, 0.034, 0.076, 0.076)
    }
  })
  for (const side of [-1, 1]) {
    const s = side
    const ear = joint(head, s * 0.269, 0.008, 0.196)
    shell(ear, plush, (p) => {
      p(cream, 0, 0, 0.069, 0.251, 0.17, 0.32, { taper: 0.59 })
      p(chocolate, 0, -0.042, 0.047, 0.2, 0.138, 0.261, { taper: 0.55 })
      p(0xe98764, 0, -0.103, 0.046, 0.117, 0.042, 0.146, { taper: 0.46 })
    })
    ears.push(ear)
    const eye = joint(head, s * 0.183, -0.353, -0.037)
    eye.rotation.z = s * 0.27
    shell(eye, glossy, (p) => {
      p(ivory, 0, 0.005, 0, 0.119, 0.063, 0.161)
      p(0x542615, 0, -0.016, 0, 0.107, 0.063, 0.142)
      p(midnight, -s * 0.004, -0.033, 0.009, 0.089, 0.055, 0.12)
    })
    shell(eye, glints, (p) => {
      p(0xfffbe5, 0.016, -0.059, 0.038, 0.031, 0.022, 0.032)
      p(0xffdfa7, -0.018, -0.057, -0.017, 0.011, 0.013, 0.012)
    })
    eyes.push(eye)
  }
  // Teal canvas coat, real raised edging and a rolled scarf.
  shell(torso, plush, (p) => {
    p(pine, 0, 0, 0.071, 0.462, 0.396, 0.311)
    p(ocean, 0, -0.006, 0.191, 0.461, 0.404, 0.397, { taper: 0.19 })
    p(0x207c71, 0, -0.155, 0.17, 0.307, 0.111, 0.274)
    p(ochre, 0, -0.022, 0.346, 0.53, 0.473, 0.158)
    p(0xffce44, 0, -0.026, 0.375, 0.524, 0.475, 0.083)
    p(ochre, -0.16, -0.168, 0.325, 0.16, 0.149, 0.121)
    p(0xf0a219, -0.196, -0.163, 0.224, 0.088, 0.085, 0.216, { lean: 0.28 })
    p(chocolate, 0, -0.21, 0.164, 0.02, 0.015, 0.232)
    for (const z of [0.106, 0.176, 0.246]) p(brass, 0.034, -0.214, z, 0.034, 0.019, 0.033)
    for (const s of [-1, 1]) p(cognac, s * 0.154, -0.144, 0.188, 0.054, 0.06, 0.266, { lean: s * 0.19 })
  })
  shell(torso, leather, (p) => {
    p(chocolate, 0, 0.19, 0.175, 0.361, 0.208, 0.367, { round: 0.095 })
    p(cognac, 0, 0.245, 0.17, 0.34, 0.166, 0.313, { round: 0.076 })
    p(0xc37137, 0, 0.299, 0.218, 0.339, 0.081, 0.151, { round: 0.039 })
    p(chocolate, 0, 0.342, 0.188, 0.069, 0.031, 0.126, { round: 0.013 })
    p(brass, 0, 0.361, 0.17, 0.065, 0.021, 0.046, { round: 0.009 })
  })
  for (let i = 0; i < 3; i++) {
    const pin = joint(torso, (i - 1) * 0.078, 0.321, 0.09)
    shell(pin, glints, (p) => p(0xffdc4f, 0, 0, 0, 0.047, 0.031, 0.047))
    badges.push(pin)
  }
  for (const s of [-1, 1]) {
    const thigh = joint(hips, s * 0.117, 0, 0),
      shin = joint(thigh, 0, 0, -0.159),
      ankle = joint(shin, 0, 0, -0.159)
    shell(thigh, plush, (p) => p(pine, 0, 0, -0.08, 0.184, 0.185, 0.249))
    shell(shin, plush, (p) => {
      p(chocolate, 0, 0, -0.067, 0.157, 0.165, 0.215)
      p(ochre, 0, 0, -0.062, 0.169, 0.172, 0.067)
    })
    shell(ankle, leather, (p) => {
      p(0x512316, 0, -0.039, -0.039, 0.206, 0.301, 0.086)
      p(0x853517, 0, -0.05, -0.004, 0.208, 0.296, 0.14)
      p(cognac, 0, -0.088, 0.009, 0.209, 0.213, 0.135)
      p(0x5a2a19, 0, 0.003, 0.059, 0.18, 0.185, 0.071)
      p(brass, s * 0.08, 0, 0.052, 0.034, 0.056, 0.036)
    })
    legs.push({ thigh, shin, ankle })
    const upper = joint(torso, s * 0.215, 0, 0.261),
      fore = joint(upper, 0, 0, -0.159)
    shell(upper, plush, (p) => p(ocean, 0, 0, -0.074, 0.158, 0.17, 0.252))
    shell(fore, plush, (p) => {
      p(ocean, 0, 0, -0.042, 0.15, 0.154, 0.178)
      p(ochre, 0, 0, -0.077, 0.16, 0.166, 0.054)
      p(chocolate, 0, -0.011, -0.161, 0.171, 0.179, 0.185)
      p(0x602a1e, -s * 0.057, -0.073, -0.14, 0.083, 0.09, 0.108)
    })
    arms.push({ upper, fore })
  }
  const tail = brushTail(hips, plush)
  const hit = new Mesh(new BoxGeometry(0.92, 0.81, 1.365), new MeshBasicMaterial({ visible: false }))
  hit.position.z = 0.68
  hit.name = 'rider'
  root.add(hit)
  const shadow = contactShadow(scene, 1.62, 1.17)
  let stride = 0,
    air = 0,
    climbing = 0,
    turn = 0,
    lastYaw = 0.24,
    wave = 0,
    reach = 0,
    load = 0
  const dayColor = new Color(0xffeed9),
    duskColor = new Color(0x91b6ff)
  function pose(p, active, hover, time, night, light, depth, dt) {
    const smoothing = 1 - Math.exp(-Math.min(dt, 0.11) * 19)
    const velocity = Math.hypot(p.vx, p.vy)
    if (!active) {
      stride = air = climbing = turn = load = reach = 0
      lastYaw = p.yaw
    }
    const delta = Math.atan2(Math.sin(p.yaw - lastYaw), Math.cos(p.yaw - lastYaw))
    lastYaw = p.yaw
    turn = mix(turn, clamp((delta / Math.max(0.001, dt)) * 0.092, -1, 1), smoothing)
    stride = mix(stride, p.mode === 'walk' ? Math.min(1, velocity / 2.7) : 0, smoothing)
    climbing = mix(climbing, p.mode === 'climb' ? 1 : 0, smoothing)
    air = mix(air, p.mode === 'air' ? 1 : 0, smoothing)
    wave = mix(wave, hover ? 1 : 0, smoothing)
    reach = mix(reach, p.mode === 'climb' && p.ladder ? 1 : 0, smoothing)
    load = mix(load, depth, 1 - Math.exp(-dt * 37))
    sun.color.lerpColors(dayColor, duskColor, night)
    sun.intensity = 2.12 - night * 1.31
    fill.intensity = (1.16 + night * 0.28) * light
    sky.intensity = 1.53 - night * 1.05 - 0.28 * (1 - light)
    root.position.set(p.x, p.y, p.z - load)
    root.rotation.z = p.yaw
    const breath = Math.sin(time * 2.6),
      beat = Math.sin(p.step),
      run = stride * Math.abs(beat)
    const landing = p.land * p.land
    const bounce = 0.022 * run + 0.005 * breath - 0.062 * landing
    hips.position.z = 0.361 + bounce
    hips.position.x = Math.cos(p.step) * 0.028 * (stride + climbing)
    torso.rotation.x = 0.14 * stride + 0.12 * landing - 0.08 * air + 0.13 * climbing - 0.36 * reach
    torso.rotation.y = -0.135 * turn + 0.049 * stride * Math.cos(p.step)
    torso.rotation.z = 0.12 * stride * beat
    // Lean away from the rungs, keeping the muzzle behind the palms.
    head.position.y = -0.02 + 0.074 * reach
    head.rotation.x =
      -0.245 + 0.049 * active - 0.13 * stride - 0.17 * climbing + 0.027 * breath + 0.084 * landing
    head.rotation.z =
      -torso.rotation.z * 0.65 + turn * 0.3 + (active ? 0 : 0.14 * Math.sin(time * 1.16))
    head.rotation.y = -0.115 * wave - 0.047 * stride * beat - 0.04 * turn
    const blink = time % 4.78
    for (const [i, s] of [-1, 1].entries()) {
      ears[i].rotation.y =
        s *
        (0.534 + 0.08 * Math.sin(time * 2.7 + i) + 0.22 * air + 0.17 * landing + 0.096 * stride * beat)
      ears[i].rotation.x = 0.08 * Math.sin(time * 2.15 + s) - stride * 0.19
      eyes[i].scale.z = blink < 0.15 ? Math.max(0.09, Math.abs(blink - 0.075) / 0.075) : 1
      const phase = p.step + i * Math.PI,
        swing = Math.sin(phase)
      const { thigh, shin, ankle } = legs[i]
      // Solve the two-link legs from ankle targets. The support foot runs
      // backwards relative to the hips, and the returning foot clears the desk.
      const carry = Math.max(0, -Math.cos(phase))
      let y = 0.158 * stride * swing - 0.018
      let lift = 0.125 * stride * carry
      y = mix(y, i === 0 ? -0.161 : 0.142, air)
      lift += air * (i === 0 ? 0.134 : 0.078)
      y = mix(y, -0.105 - 0.063 * swing - 0.057 * reach, climbing)
      lift += climbing * (0.093 + 0.082 * swing)
      const down = hips.position.z - 0.079 - lift
      const bend = Math.acos(clamp(Math.hypot(y, down) / 0.318, 0.04, 1))
      thigh.rotation.x = Math.atan2(y, down) - bend
      shin.rotation.x = 2 * bend
      ankle.rotation.x = -thigh.rotation.x - shin.rotation.x + stride * carry * 0.23 + air * s * 0.29
      ankle.rotation.z = s * 0.095
      const { upper, fore } = arms[i]
      upper.position.y = -0.078 * reach
      upper.rotation.x = mix(0.13 - stride * 0.86 * swing, -1.26 - s * 0.69, air)
      upper.rotation.x = mix(upper.rotation.x, -1.63 + 0.43 * reach + 0.49 * swing, climbing)
      upper.rotation.y = -s * (0.21 + air * 0.61 + run * 0.12)
      fore.rotation.x = -0.38 - 0.27 * stride + 0.14 * swing * climbing
      if (i === 1) {
        upper.rotation.y = mix(upper.rotation.y, -1.77, wave)
        fore.rotation.y = wave * (-0.74 + 0.42 * Math.sin(time * 10))
      }
    }
    tail(
      0.32 * Math.sin(time * 2.1) + 0.38 * stride * beat + turn * 0.7,
      -0.64 * air - 0.28 * stride + 0.21 * landing,
      time * 2.7,
    )
    const floor = Math.min(p.z, p.surface.z) - depth
    shadow.position.set(p.x - 0.032, p.y, floor + 0.009)
    shadow.material.uniforms.amount.value = 0.88 / (1 + Math.max(0, p.z - floor) * 1.86)
  }
  return { pose, hit, badges }
}
