import {
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  TorusGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Horizontal Venetian slats stay fixed. A second pleated fabric panel
// runs on a track in front, driven by a spring-return pull on the jamb.
export function windowTreatment(scene, night, light) {
  const slats = []
  for (let i = 0; i < 26; i++) {
    const plank = new BoxGeometry(0.47, 11.1, 0.052)
    plank.rotateY(-0.226)
    plank.translate(9.58, -1.04, 0.49 * i)
    slats.push(plank)
  }
  const blind = new Mesh(
    mergeGeometries(slats),
    new ShaderMaterial({
      uniforms: { night },
      vertexShader: `varying vec3 n,p;
   void main(){n=normal;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 n,p;uniform float night;
   void main(){
     float grain=.018*sin(270.*p.x+13.*sin(p.y*.77)+p.z*100.);
     float top=smoothstep(-.7,1.,n.z);
     float glow=smoothstep(9.32,9.81,p.x);
     vec3 day=mix(vec3(.24,.112,.04),vec3(.67,.43,.217),top)+vec3(.32,.28,.19)*glow+grain;
     vec3 dusk=vec3(.056,.059,.088)+vec3(.082,.09,.11)*top+.3*grain;
     gl_FragColor=vec4(mix(day,dusk,night),1.);
   }`,
    }),
  )
  scene.add(blind)
  const folded = { value: 0 }
  const fabric = new Mesh(
    new PlaneGeometry(1, 1, 320, 8),
    new ShaderMaterial({
      uniforms: { folded, night, light },
      side: DoubleSide,
      vertexShader: `uniform float folded;varying vec2 cloth;varying float fall;
      void main(){
        cloth=uv;float t=uv.x*62.832;
        float x=9.02+(.085+folded*.058)*sin(t+.25*uv.y)+.041*cos(2.*t+.5);
        float y=mix(-1.28,4.68,folded)-uv.x*(.92+folded*5.96);
        float z=.23+uv.y*9.7+.043*sin(t)*pow(1.-uv.y,4.);
        fall=.57+.33*sin(t-.72)+.076*cos(t*2.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(x,y,z,1.);
      }`,
      fragmentShader: `uniform float night,light;varying vec2 cloth;varying float fall;
      void main(){
        float fiber=.014*sin(cloth.x*1190.)+.009*sin(cloth.y*1340.);
        float hem=step(cloth.y,.024)+step(cloth.x,.009);
        vec3 dye=mix(vec3(.84,.68,.46),vec3(.19,.216,.255)+light*vec3(.11,.031,.003),night);
        gl_FragColor=vec4(dye*(fall+fiber)*(1.-.29*hem),1.);
      }`,
    }),
  )
  fabric.frustumCulled = false
  scene.add(fabric)
  const pull = new Group()
  pull.position.set(8.58, 1.56, 3.1)
  scene.add(pull)
  const cordMat = new MeshBasicMaterial({ color: 0x815c36 })
  const brass = new ShaderMaterial({
    uniforms: { night },
    vertexShader: `varying vec3 n;void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float night;varying vec3 n;
    void main(){vec3 v=normalize(n);float s=dot(v,normalize(vec3(.44,.65,.79)));
    vec3 color=mix(vec3(.205,.119,.056),vec3(.87,.61,.255),.5+.5*s)+pow(max(s,0.),24.)*.86;
    gl_FragColor=vec4(color*(1.-.33*night),1.);}`,
  })
  function rod(r1, r2, h, z, mat) {
    const mesh = new Mesh(new CylinderGeometry(r1, r2, h, 24), mat)
    mesh.rotation.x = Math.PI / 2
    mesh.position.z = z
    pull.add(mesh)
  }
  rod(0.026, 0.026, 8, 4.25, cordMat)
  rod(0.071, 0.102, 0.19, 0.284, brass)
  rod(0.102, 0.082, 0.061, 0.206, brass)
  const loop = new Mesh(new TorusGeometry(0.192, 0.045, 12, 36), brass)
  loop.rotation.set(Math.PI / 2, 0, 0.48, 'ZXY')
  pull.add(loop)
  const handle = new Mesh(new BoxGeometry(0.55, 0.44, 8.5), new MeshBasicMaterial({ visible: false }))
  handle.name = 'cord'
  handle.position.z = 3.9
  pull.add(handle)
  let length = 0,
    speed = 0,
    tracking = false,
    threshold = 1
  function start(h) {
    tracking = true
    threshold = Math.max(32, Math.min(76, h * 0.083))
    length = speed = 0
  }
  function drag(pixels) {
    length = Math.min(1.45, Math.max(0, pixels / threshold))
    return length >= 1
  }
  function release() {
    const flip = tracking && length >= 1
    tracking = false
    return flip
  }
  function tick(dt, reduce, closed, hover, time) {
    const last = folded.value
    const oldZ = pull.position.z
    if (!tracking) {
      if (reduce) length = speed = 0
      const step = Math.min(dt, 0.1) / 8
      for (let i = 0; i < 8; i++) {
        speed -= (length * 119 + speed * 14) * step
        length += speed * step
      }
    }
    pull.position.z =
      3.1 - length * 1.04 - (hover && !tracking && !reduce ? 0.073 + 0.067 * Math.sin(time * 5) : 0)
    pull.rotation.y = tracking || reduce ? 0 : Math.sin(time * 1.47) * 0.006
    cordMat.color.setHex(hover || tracking ? 0xfec879 : 0x855d35)
    const goal = closed ? 1 : 0
    folded.value = reduce ? goal : Math.min(1, Math.max(0, last + Math.sign(goal - last) * dt * 1.08))
    return Math.abs(oldZ - pull.position.z) > 0.0001 || last !== folded.value
  }
  return { handle, start, drag, release, tick }
}
