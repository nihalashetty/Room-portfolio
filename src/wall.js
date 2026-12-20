import { Group, Color, Shape, ExtrudeGeometry, Mesh, BoxGeometry, ShaderMaterial } from 'three'

// Sample the Cycles passes at the plaster behind the artwork. This carries
// the actual cast shadows of the blinds across the prints and the carving.
export function wallFinish(room, lift, map = null, col = 0xffffff, wood = false) {
  const { dayMap, nightMap, projector, light, night } = room
  return new ShaderMaterial({
    uniforms: {
      dayMap,
      nightMap,
      projector,
      light,
      night,
      lift,
      paper: { value: map },
      tint: { value: new Color(col) },
    },
    defines: { PRINT: map ? 1 : 0, WOOD: wood ? 1 : 0 },
    vertexShader: `
      uniform mat4 projector;
      varying vec3 p,n,local;
      varying vec2 tex;
      varying vec4 baked;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        p=world.xyz; local=position; tex=uv;
        n=normal;
        baked=projector*vec4(p.x,4.896,p.z,1.);
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader: `
      uniform sampler2D dayMap,nightMap,paper;
      uniform float night,light,lift;
      uniform vec3 tint;
      varying vec3 p,n,local;
      varying vec2 tex;
      varying vec4 baked;
      void main(){
        vec2 uv=.5+.5*baked.xy/baked.w;
        vec3 day=texture2D(dayMap,uv).rgb;
        vec3 dusk=texture2D(nightMap,uv).rgb;
        // Use the plaster as a light meter, preserving a little paper bounce.
        float sun=smoothstep(.055,.53,dot(day,vec3(.38,.46,.16)));
        float spill=1.-.54*smoothstep(-3.5,3.,p.x);
        vec3 illumination=mix(vec3(.35,.332,.307),vec3(.96,.88,.70),sun);
        illumination+=light*spill*vec3(.198,.125,.066);
        vec3 evening=vec3(.056,.077,.135)+dusk*vec3(.18,.42,.57)
           +light*spill*(vec3(.223,.122,.057)+dusk*vec3(.73,.36,.09));
        illumination=mix(illumination,evening,night);
        vec3 closeUp=mix(vec3(.98,.949,.90),vec3(.37,.426,.53)+light*vec3(.415,.238,.11),night);
        illumination=mix(illumination,closeUp,lift);
        vec3 albedo=tint;
        #if PRINT
          albedo=texture2D(paper,tex).rgb;
        #endif
        vec3 rgb=pow(max(albedo,vec3(.0)),vec3(.45455));
        #if WOOD
          float grain=local.y+.031*sin(local.x*3.6+local.y)+.009*cos(local.x*7.);
          rgb*=.98+.039*sin(grain*168.)+.021*sin(grain*316.);
          rgb*=.54+.62*max(0.,dot(normalize(n),normalize(vec3(.5,.65,.72))));
        #endif
        gl_FragColor=vec4(rgb*illumination,1.);
      }`,
  })
}

// A sequence of milled profiles. Each overlapping ridge steps toward the lens.
export function relief(scene, room) {
  const group = new Group()
  group.position.set(-0.83, 4.69, 5.5)
  group.rotation.x = Math.PI / 2
  scene.add(group)
  const liftUniform = { value: 0 }
  function add(g, color, z) {
    const m = new Mesh(g, wallFinish(room, liftUniform, null, color, true))
    m.position.z = z
    group.add(m)
    return m
  }
  add(new BoxGeometry(4.34, 4.16, 0.16), 0x37251c, -0.101)
  add(new BoxGeometry(4.18, 4, 0.035), 0x96643f, -0.008)
  add(new BoxGeometry(4.1, 3.92, 0.02), 0x302822, 0.012)
  const palette = [
    0x906345, 0xb5895c, 0xe2bb82, 0x94613b, 0x64371f, 0xbd7b3f, 0x653d27, 0x422d26, 0x2b3531, 0x50655c,
    0x293e3b, 0x1b2c2b,
  ]
  for (const [i, color] of palette.entries()) {
    const path = new Shape()
    path.moveTo(-1.94, -1.85)
    for (let j = 0; j <= 96; j++) {
      const x = (j / 96 - 0.5) * 3.88
      const y =
        1.35 -
        0.225 * i +
        0.33 * Math.sin(1.62 * x - i * 0.49) +
        0.13 * Math.sin(x * 3.07 + 0.43 * i) +
        0.15 * x * Math.cos(0.46 * i)
      path.lineTo(x, Math.min(1.82, y))
    }
    path.lineTo(1.94, -1.85)
    path.closePath()
    add(
      new ExtrudeGeometry(path, {
        depth: 0.022,
        bevelThickness: 0.009,
        bevelSize: 0.011,
        bevelSegments: 3,
      }),
      color,
      0.025 + i * 0.041,
    )
  }
}
