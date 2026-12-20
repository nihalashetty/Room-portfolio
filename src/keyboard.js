import { beamShader } from './lamp.js'
import { BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, CanvasTexture } from 'three'

// Only the empty switch tray is in the room projection. Each solid cap and
// its legend share one set of vertices. The UV atlas never touches the tray.
function keyMap(spec) {
  const atlas = document.createElement('canvas')
  atlas.width = atlas.height = 2048
  const c = atlas.getContext('2d')
  c.fillStyle = '#fff'
  c.fillRect(0, 0, 2048, 2048)
  const arrows = { '<': '←', '>': '→', v: '↓', '^': '↑', BACK: '⌫', ENTER: '↵', _: '', CMD: '⌘' }
  for (const [id, [key, w]] of spec.entries()) {
    const legend = arrows[key] ?? key
    const tileX = id % 8,
      tileY = Math.floor(id / 8)
    c.save()
    c.translate(128 + 256 * tileX, 128 + 256 * tileY)
    c.scale(0.197 / (w - 0.052), 1)
    c.fillStyle = key === 'ESC' ? '#fff6dc' : '#3a3029'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = 'bold ' + (legend.length > 1 ? 74 : 128) + 'px Arial'
    c.fillText(legend, 0, 3)
    c.restore()
  }
  const map = new CanvasTexture(atlas)
  map.anisotropy = 4
  return map
}

export function buildKeyboard(spec, night, light, map = keyMap(spec)) {
  const vertices = [],
    faces = [],
    uv = [],
    colors = [],
    caps = []
  const insetUV = (x) => Math.min(0.98, Math.max(0.02, x))
  for (const [id, [key, w, x, y, z]] of spec.entries()) {
    const start = vertices.length / 3,
      face = faces.length / 3
    const tileX = id % 8,
      tileY = Math.floor(id / 8)
    const base =
      key === 'ESC'
        ? [0.89, 0.29, 0.095]
        : w > 0.29 && key !== '_'
          ? [0.67, 0.58, 0.47]
          : [0.914, 0.85, 0.74]
    const sides = 20
    // Cross sections run from the switch skirt up to the rolled lip.
    for (const [j, [inset, h, lum]] of [
      [0.009, -0.099, 0.28],
      [0.001, -0.087, 0.45],
      [0.003, -0.046, 0.6],
      [0.018, 0.074, 0.81],
      [0.021, 0.091, 0.96],
      [0.028, 0.099, 1],
      [0.046, 0.096, 0.96],
    ].entries()) {
      for (let i = 0; i < sides; i++) {
        const q = Math.floor(i / 5),
          a = ((q + (i % 5) / 4) * Math.PI) / 2
        const r = j < 4 ? 0.027 : 0.019
        const dx = (q === 0 || q === 3 ? 1 : -1) * (w / 2 - inset - r) + r * Math.cos(a)
        const dy = (q < 2 ? 1 : -1) * (0.122 - inset - r) + r * Math.sin(a)
        const l = lum * (j < 5 ? 0.91 + 0.16 * Math.cos(a) + 0.04 * Math.sin(a) : 1)
        vertices.push(x + dx, y + dy, z + h)
        colors.push(...base.map((v) => v * l))
        uv.push(
          (tileX + insetUV(0.5 + dx / (w - 0.04))) / 8,
          1 - (tileY + insetUV(0.5 - dy / 0.206)) / 8,
        )
        if (j) {
          const left = start + (j - 1) * sides + i,
            right = start + (j - 1) * sides + ((i + 1) % sides)
          faces.push(left, right, right + sides, left, right + sides, left + sides)
        }
      }
    }
    const top = start + 6 * sides
    for (let i = 1; i < sides - 1; i++) faces.push(top, top + i, top + i + 1)
    caps.push({
      key,
      first: start,
      count: vertices.length / 3 - start,
      face,
      triangles: faces.length / 3 - face,
      depth: 0,
    })
  }
  const g = new BufferGeometry()
  const pos = new Float32BufferAttribute(vertices, 3)
  g.setAttribute('position', pos)
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setAttribute('tint', new Float32BufferAttribute(colors, 3))
  g.setAttribute('travel', new Float32BufferAttribute(new Float32Array(pos.count), 1))
  g.setIndex(faces)
  const m = new ShaderMaterial({
    uniforms: { atlas: { value: map }, night, light },
    vertexShader: `attribute vec3 tint;attribute float travel;varying vec3 shade,worldPoint;varying vec2 glyph;
    void main(){
       worldPoint=(modelMatrix*vec4(position,1.)).xyz;
       glyph=uv;
       float sun=.9+.16*smoothstep(-1.,2.,position.x);
       shade=tint*sun*(1.-travel*.28);
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `${beamShader}
uniform sampler2D atlas;uniform float night, light;
    varying vec3 shade,worldPoint;varying vec2 glyph;
    void main(){
       vec3 ink=texture2D(atlas,glyph).rgb;
       vec3 color=shade*mix(ink,vec3(1.),.04);
       color*=mix(vec3(.945,.936,.90)+light*vec3(.07,.046,.024),vec3(.29,.36,.51)+light*vec3(.42,.135,.04),night);
       color+=color*taskBeam(worldPoint)*light*vec3(.49,.28,.11);
       gl_FragColor=vec4(color,1.);
    }`,
  })
  const mesh = new Mesh(g, m)
  mesh.name = 'keys'
  mesh.position.set(1.03, -3.25, 0.01)
  mesh.rotation.z = -Math.PI / 15
  const rest = pos.array.slice()
  function depress(k, depth) {
    k.depth = depth
    for (let i = k.first; i < k.first + k.count; i++) {
      pos.setZ(i, rest[i * 3 + 2] - 0.099 * depth)
      g.attributes.travel.setX(i, depth)
    }
    pos.needsUpdate = g.attributes.travel.needsUpdate = true
  }
  return { mesh, caps, depress }
}
