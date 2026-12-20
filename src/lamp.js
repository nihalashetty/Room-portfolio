import {
  Group,
  Mesh,
  MeshPhongMaterial,
  ShaderMaterial,
  Vector2,
  Vector3,
  LatheGeometry,
  CylinderGeometry,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  CatmullRomCurve3,
  DoubleSide,
  MathUtils,
  SpotLight,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// The table and props use projected Cycles maps. Add the direct beam in
// world space, sharing its moving origin and axis with the real spot light.
export const beamShader = `
uniform vec3 bulbPosition, beamAxis;
float taskBeam(vec3 p){
  vec3 ray=p-bulbPosition;
  float d2=max(dot(ray,ray),.001);
  float cosine=dot(ray,beamAxis)*inversesqrt(d2);
  return smoothstep(.61,.96,cosine)*min(1.45,16./(6.+d2));
}`

const clamp = MathUtils.clamp
const lower = Math.hypot(0.84, 2.34),
  upper = Math.hypot(1.78, 1.47)
const axis = new Vector3(0, 0, -1)
const tilt = (-17 * Math.PI) / 180
const home = { x: 0.94, z: 4.36, yaw: 0.42, pitch: 0.55 }

// Solve the two rail lengths in the plane of the drafting arm.
export function linkage(x, z) {
  const span = Math.hypot(x, z - 0.55)
  const alpha =
    Math.atan2(x, z - 0.55) -
    Math.acos(clamp((span * span + lower * lower - upper * upper) / (2 * span * lower), -1, 1))
  const elbow = [lower * Math.sin(alpha), 0.55 + lower * Math.cos(alpha)]
  return { alpha, elbow, beta: Math.atan2(x - elbow[0], z - elbow[1]) }
}
// The two rails sit at different depths behind the wrist. Project each
// centre line onto the shade axis and leave clearance for its rolled rim.
function safePitch(beta, yaw, pitch) {
  const x = Math.sin(yaw),
    z = -Math.cos(yaw)
  const sx = Math.sin(beta),
    cz = Math.cos(beta)
  const cos = Math.cos(tilt),
    sin = Math.sin(tilt)
  function clears(a) {
    const dx = x * Math.cos(a),
      dy = -Math.sin(a),
      dz = z * Math.cos(a)
    const along = -sx * (dx * cos + dy * sin) - cz * dz
    const side = -dx * sin + dy * cos
    for (const gap of [0.267, 0.473]) {
      for (let i = 1; i <= 46; i++) {
        const t = i * 0.04,
          depth = along * t + side * gap
        if (depth < 0.21 || depth > 1.42) continue
        const r = Math.min(1.1, 0.397 + 0.57 * depth)
        if (t * t + gap * gap - depth * depth < r * r) return false
      }
    }
    return true
  }
  if (clears(pitch)) return pitch
  let blocked = pitch,
    free = 1.16
  for (let i = 0; i < 10; i++) {
    const mid = (blocked + free) / 2
    if (clears(mid)) free = mid
    else blocked = mid
  }
  return free
}
export function taskLamp(scene, night, light, canvas) {
  const handles = []
  const metal = (color, specular, shininess = 40) =>
    new MeshPhongMaterial({ color, specular, shininess, side: DoubleSide })
  const enamel = metal(0x236050, 0x7e9488, 58),
    brass = metal(0xb17839, 0xffda88, 53)
  const dark = metal(0x212423, 0x575146),
    chrome = metal(0x817768, 0xd6e1eb, 55)
  const base = new Group()
  base.position.set(-6.89, 0.05, 0)
  base.rotation.z = tilt
  scene.add(base)
  function add(parent, g, m, name = 'arm') {
    const o = new Mesh(g, m)
    o.name = name
    parent.add(o)
    handles.push(o)
    return o
  }
  const pipe = (r, h) => new CylinderGeometry(r, r, h, 24)
  function hinge() {
    const group = new Group()
    base.add(group)
    for (const [r, length, y, mat] of [
      [0.166, 0.34, 0, dark],
      [0.123, 0.06, -0.185, brass],
      [0.056, 0.02, -0.223, chrome],
      [0.083, 0.045, 0.182, brass],
    ]) {
      add(group, pipe(r, length).translate(0, y, 0), mat)
    }
    return group
  }
  function section(length) {
    const link = new Group()
    base.add(link)
    const poles = [-0.103, 0.103].map((y) =>
      pipe(0.069, length)
        .rotateX(Math.PI / 2)
        .translate(0, y, length / 2),
    )
    add(link, mergeGeometries(poles), enamel)
    const points = Array.from({ length: 241 }, (_, i) => {
      const t = i / 240,
        angle = 2 * Math.PI * 20 * t
      return new Vector3(
        0.057 * Math.cos(angle),
        -0.074 + 0.057 * Math.sin(angle),
        0.19 + t * length * 0.55,
      )
    })
    add(link, new TubeGeometry(new CatmullRomCurve3(points), 240, 0.013, 6), chrome)
    add(
      link,
      pipe(0.024, length - 0.2)
        .rotateX(Math.PI / 2)
        .translate(0, -0.074, length / 2),
      dark,
    )
    return link
  }
  const first = section(lower),
    second = section(upper)
  const pivot = hinge(),
    joint = hinge(),
    wrist = hinge()
  pivot.position.z = first.position.z = 0.55
  add(wrist, pipe(0.078, 0.19).translate(0, -0.286, 0), brass)
  add(wrist, new SphereGeometry(0.14, 24, 16).translate(0, -0.37, 0), dark)

  const head = new Group()
  scene.add(head)
  // Spun steel shade, with a separate rolled rim, reflector and socket.
  const spin = (profile, mat, name = 'shade') =>
    add(
      head,
      new LatheGeometry(
        profile.map((p) => new Vector2(...p)),
        80,
      ).rotateX(Math.PI / 2),
      mat,
      name,
    )
  const ring = (r, t, z, m, name = 'shade') =>
    add(head, new TorusGeometry(r, t, 10, 72).translate(0, 0, z), m, name)
  spin(
    [
      [0.225, -0.36],
      [0.236, -0.21],
      [0.236, 0.194],
      [0.223, 0.222],
      [0.18, 0.235],
      [0, 0.235],
    ],
    enamel,
    'arm',
  )
  ring(0.23, 0.018, 0.16, brass, 'arm')
  spin(
    [
      [0.087, 0.23],
      [0.088, 0.305],
      [0.066, 0.33],
      [0, 0.33],
    ],
    dark,
    'arm',
  )
  for (let i = 0; i < 3; i++) ring(0.232, 0.012, -0.115 + i * 0.055, dark, 'arm')
  const shell = [
    [0.967, -1.325],
    [0.981, -1.289],
    [0.977, -1.24],
    [0.96, -1.19],
    [0.625, -0.61],
    [0.55, -0.459],
    [0.49, -0.38],
    [0.425, -0.323],
    [0.34, -0.288],
    [0.23, -0.267],
    [0.16, -0.261],
  ]
  // Broad reflections of the window and the darker bookcase in the enamel.
  const lacquer = new ShaderMaterial({
    side: DoubleSide,
    uniforms: { night, light },
    vertexShader: `varying vec3 n,v;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        n=mat3(modelMatrix)*normal;
        v=cameraPosition-world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader: `varying vec3 n,v;uniform float night,light;
      void main(){
        vec3 N=normalize(n),V=normalize(v);
        vec3 R=reflect(-V,N);
        float window=pow(max(0.,dot(R,normalize(vec3(.76,.05,.79)))),6.);
        float edge=pow(1.-abs(dot(N,V)),3.);
        float sun=.32+.68*max(0.,dot(N,normalize(vec3(1.,-.2,1.))));
        float catchLight=pow(max(0.,dot(R,normalize(vec3(-.34,.17,.91)))),17.);
        float gleam=pow(max(0.,dot(R,normalize(vec3(.78,-.05,.72)))),35.);
        vec3 color=vec3(.113,.32,.24)*sun+vec3(.04,.069,.046)*edge;
        vec3 reflection=vec3(.22,.206,.146)*window+vec3(.43,.31,.15)*gleam+vec3(.18,.21,.21)*catchLight;
        color*=mix(vec3(1.),vec3(.24,.34,.42)+light*vec3(.32,.16,.06),night);
        color+=reflection*mix(vec3(1.),vec3(.12,.29,.54),night);
        gl_FragColor=vec4(color,1.);
      }`,
  })
  spin(shell, lacquer)
  ring(0.96, 0.036, -1.31, brass)
  ring(0.975, 0.011, -1.256, enamel)
  ring(0.253, 0.024, -0.266, brass)
  const ceramic = metal(0xe2d7b6, 0x968873)
  spin(
    [
      [0.19, -0.572],
      [0.191, -0.415],
      [0.222, -0.37],
      [0.219, -0.265],
      [0, -0.26],
    ],
    ceramic,
  )
  for (let i = 0; i < 4; i++) ring(0.184, 0.02, -0.41 - i * 0.044, ceramic)
  spin(
    [
      [0.148, -0.71],
      [0.155, -0.55],
    ],
    chrome,
  )
  for (let i = 0; i < 4; i++) ring(0.15, 0.015, -0.575 - i * 0.033, brass)
  function glass(bulb) {
    return new ShaderMaterial({
      side: DoubleSide,
      uniforms: { light, night },
      defines: { BULB: bulb ? 1 : 0 },
      vertexShader: `varying vec3 v,n,p;
        void main(){
          p=position;
          n=normalMatrix*normal;
          vec4 mv=modelViewMatrix*vec4(p,1.);
          v=-mv.xyz;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `uniform float light,night;
        varying vec3 n,v,p;
        void main(){
          float edge=abs(dot(normalize(n),normalize(v)));
          vec3 lit,rest;
          #if BULB
            float sheen=pow(max(0.,dot(normalize(n),normalize(vec3(.43,.6,.65)))),22.);
            rest=vec3(.85,.804,.71)*(.66+.34*edge)+.27*sheen;
            lit=mix(vec3(1.,.78,.42),vec3(1.,1.,.937),smoothstep(.0,.77,edge));
          #else
            float d=smoothstep(.31,1.38,-p.z);
            rest=vec3(.68,.62,.51)*(.24+.64*d);
            lit=mix(vec3(.66,.35,.12),vec3(1.,.812,.49),smoothstep(.0,.48,d));
            lit*=1.-.215*smoothstep(.5,1.,d);
          #endif
          gl_FragColor=vec4(mix(rest*mix(vec3(1.),vec3(.21,.25,.34),night),lit,light),1.);
        }`,
    })
  }
  spin(shell.map(([r, h]) => [r - 0.034, h + 0.008]).reverse(), glass(false))
  // Frosted pear lamp with a slim neck and round crown.
  spin(
    [
      [0, -1.416],
      [0.066, -1.41],
      [0.143, -1.386],
      [0.218, -1.338],
      [0.278, -1.27],
      [0.316, -1.193],
      [0.33, -1.106],
      [0.321, -1.025],
      [0.297, -0.961],
      [0.254, -0.895],
      [0.201, -0.82],
      [0.166, -0.751],
      [0.148, -0.688],
      [0.148, -0.668],
    ],
    glass(true),
  )
  const spot = new SpotLight(0xffb258, 0, 10, 0.91, 0.58, 2)
  scene.add(spot, spot.target)
  const beamAxis = { value: new Vector3() },
    bulbPosition = { value: spot.position }
  const current = { ...home },
    target = { ...home }
  function move(start, dx, dy) {
    if (start.aim) {
      target.yaw = clamp(start.yaw + dx * 1.24, -0.72, 1.14)
      target.pitch = clamp(start.pitch + dy * 1.28, -0.51, 1.16)
    } else {
      target.x = clamp(start.x + dx * 1.87, 0.21, 2.22)
      target.z = clamp(
        start.z - dy * 1.87,
        4.1,
        0.55 + Math.sqrt((lower + upper - 0.06) ** 2 - target.x ** 2),
      )
    }
  }
  function tick(dt, reduce) {
    const factor = reduce ? 1 : 1 - Math.exp(-dt * 23)
    let changed = false
    for (const prop in target) {
      const delta = target[prop] - current[prop]
      if (delta === 0) continue
      current[prop] = Math.abs(delta) < 0.0001 ? target[prop] : current[prop] + delta * factor
      changed = true
    }
    spot.intensity = light.value * (3.2 + 1.8 * night.value)
    if (!changed && canvas.dataset.lampPose) return false
    const { x, z, yaw } = current
    const { alpha, beta, elbow } = linkage(x, z)
    const pitch = safePitch(beta, yaw, current.pitch)
    first.rotation.y = alpha
    second.rotation.y = beta
    joint.position.set(elbow[0], 0, elbow[1])
    second.position.copy(joint.position)
    wrist.position.set(x, 0, z)
    base.updateMatrixWorld()
    head.position.set(0, -0.37, 0).applyMatrix4(wrist.matrixWorld)
    const dir = beamAxis.value.set(
      Math.sin(yaw) * Math.cos(pitch),
      -Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch),
    )
    head.quaternion.setFromUnitVectors(axis, dir)
    head.updateMatrixWorld()
    spot.position.copy(head.position).addScaledVector(dir, 1.1)
    spot.target.position.copy(spot.position).add(dir)
    canvas.dataset.lampPose = [x, z, yaw, pitch].map((n) => n.toFixed(3)).join(',')
    return true
  }
  tick(0, true)
  return {
    handles,
    beamAxis,
    bulbPosition,
    tick,
    move,
    start: (aim) => ({
      ...target,
      pitch: safePitch(linkage(target.x, target.z).beta, target.yaw, target.pitch),
      aim,
    }),
    reset: () => Object.assign(target, home),
  }
}
