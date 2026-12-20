"""Parametric studio set. Run from project root in Blender 4.3."""

import bpy, sys, os, math, random, json
from math import pi, sin, cos, sqrt, radians as rad
from mathutils import Vector, Matrix
from random import uniform as U, choice

random.seed(84)
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = "CYCLES"
s.cycles.use_denoising = False
s.cycles.max_bounces = 5
s.cycles.diffuse_bounces = 3
s.cycles.sample_clamp_indirect = 3
s.render.resolution_percentage = 100
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - High Contrast"
s.world = bpy.data.worlds.new("Sky")
s.world.color = (0.064, 0.075, 0.088)
cache = {}


def color(c):
    return tuple((v / 255) ** 2.2 for v in bytes.fromhex(c)) + (1,)


def mat(c, rough=0.48, metal=0, grain=0, scale=(1, 1, 1), second=None, emit=0):
    key = (c, rough, metal, grain, scale, second, emit)
    if key in cache:
        return cache[key]
    m = bpy.data.materials.new(c)
    m.use_nodes = True
    N = m.node_tree.nodes
    link = m.node_tree.links.new
    bs = N.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = color(c)
    bs.inputs["Roughness"].default_value = rough
    bs.inputs["Metallic"].default_value = metal
    if emit:
        bs.inputs["Emission Color"].default_value = color(c)
        bs.inputs["Emission Strength"].default_value = emit
    if grain:
        uv = N.new("ShaderNodeTexCoord")
        vec = N.new("ShaderNodeVectorMath")
        vec.operation = "MULTIPLY"
        vec.inputs[1].default_value = scale
        link(uv.outputs["Object"], vec.inputs[0])
        noise = N.new("ShaderNodeTexNoise")
        link(vec.outputs[0], noise.inputs[0])
        noise.inputs["Detail"].default_value = 6
        noise.inputs["Roughness"].default_value = 0.66
        noise.inputs["Distortion"].default_value = 0.28
        bump = N.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = grain
        bump.inputs["Distance"].default_value = 0.02
        link(noise.outputs["Fac"], bump.inputs["Height"])
        link(bump.outputs[0], bs.inputs["Normal"])
        if second:
            ramp = N.new("ShaderNodeValToRGB")
            for i, col in enumerate([c, second]):
                ramp.color_ramp.elements[i].color = color(col)
                ramp.color_ramp.elements[i].position = 0.32 + 0.34 * i
            link(noise.outputs["Fac"], ramp.inputs[0])
            link(ramp.outputs[0], bs.inputs["Base Color"])
    cache[key] = m
    return m


layer = "room"
parent = None


def obj(data, pos, m=None, rot=(0, 0, 0)):
    o = bpy.data.objects.new(layer, data)
    s.collection.objects.link(o)
    o.parent = parent
    o.location = pos
    o.rotation_euler = rot
    o["layer"] = layer
    if m:
        o.data.materials.append(mat(m) if isinstance(m, str) else m)
    return o


def group(pos=(0, 0, 0), angle=0):
    return obj(None, pos, rot=(0, 0, rad(angle)))


def mesh(pos, verts, faces, m, bevel=0, rot=(0, 0, 0), smooth=False):
    d = bpy.data.meshes.new(layer)
    d.from_pydata(verts, [], faces)
    d.update()
    o = obj(d, pos, m, rot)
    if smooth:
        for f in d.polygons:
            f.use_smooth = True
    if bevel:
        b = o.modifiers.new("Edge", "BEVEL")
        b.width = bevel
        b.segments = 4
        b.harden_normals = True
        o.modifiers.new("Normals", "WEIGHTED_NORMAL")
    return o


def box(p, d, m, b=0, rot=(0, 0, 0)):
    x, y, z = [a / 2 for a in d]
    vs = [
        (k * x, l * y, h)
        for h in (-z, z)
        for k, l in ((-1, -1), (1, -1), (1, 1), (-1, 1))
    ]
    return mesh(
        p,
        vs,
        [(3, 2, 1, 0), (4, 5, 6, 7)]
        + [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)],
        m,
        b,
        rot,
    )


def shell(p, rings, m, rot=(0, 0, 0), b=0, smooth=True, caps=True):
    n = len(rings[0])
    f = [
        (j + i, j + (i + 1) % n, j + (i + 1) % n + n, j + i + n)
        for j in range(0, (len(rings) - 1) * n, n)
        for i in range(n)
    ]
    if caps:
        f.extend(
            [
                list(reversed(range(n))),
                list(range((len(rings) - 1) * n, len(rings) * n)),
            ]
        )
    return mesh(p, sum(rings, []), f, m, b, rot, smooth)


front = (pi / 2, 0, 0)


def lathe(p, profile, m, rot=(0, 0, 0), n=64, b=0, smooth=True):
    return shell(
        p,
        [
            [(r * cos(i * 2 * pi / n), r * sin(i * 2 * pi / n), z) for i in range(n)]
            for r, z in profile
        ],
        m,
        rot,
        b,
        smooth,
    )


def cyl(p, r, h, m, b=0, rot=(0, 0, 0), n=48):
    return lathe(p, [(r, -h / 2), (r, h / 2)], m, rot, n, b, False)


def wire(pts, r, m):
    d = bpy.data.curves.new("wire", "CURVE")
    d.dimensions = "3D"
    d.resolution_u = 12
    d.bevel_depth = r
    d.bevel_resolution = 3
    sp = d.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for v, p in zip(sp.bezier_points, pts):
        v.co = p
        v.handle_left_type = v.handle_right_type = "AUTO"
    return obj(d, (0, 0, 0), m)


def rod(a, b, r, m):
    v = Vector(b) - Vector(a)
    return cyl(
        (Vector(a) + Vector(b)) / 2,
        r,
        v.length,
        m,
        r * 0.12,
        v.to_track_quat("Z", "Y").to_euler(),
        24,
    )


fonts = {}


def label(p, txt, size, m, rot=front, font="Sans-Bold", align="CENTER"):
    d = bpy.data.curves.new("Label", "FONT")
    if font not in fonts:
        fonts[font] = bpy.data.fonts.load(
            "/usr/share/fonts/truetype/liberation/Liberation" + font + ".ttf"
        )
    d.font = fonts[font]
    d.body = txt
    d.size = size
    d.align_x = align
    d.align_y = "CENTER"
    return obj(d, p, m, rot)


def light(p, target, power, tint, size, sun=False):
    d = bpy.data.lights.new("Source", "SUN" if sun else "AREA")
    d.energy = power
    d.color = tint
    if sun:
        d.angle = size
    else:
        d.shape = "DISK"
        d.size = size
    return obj(
        d, p, rot=(Vector(target) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
    )


camdata = bpy.data.cameras.new("Lens")
cam = obj(camdata, (0, -16, 7.1))
cam.rotation_euler = (
    (Vector((0, 0, 1.85)) - cam.location).to_track_quat("-Z", "Y").to_euler()
)
camdata.lens = 32
s.camera = cam
ink = mat("17181a", 0.37)
iron = mat("28282a", 0.29, 0.68)
chrome = mat("aaa9a5", 0.25, 0.86)
plastic = mat("dfd7bf", 0.45, 0.02, 0.12, (20, 20, 20), "c2b9a2")
grey = mat("988e7c", 0.46, 0, 0.08, (12, 12, 12))
wood = mat("210e09", 0.38, 0, 0.23, (0.23, 5, 6), "75462a")
orange = "fa4913"
paper = "e9debd"
black = "080807"
# Desk, plaster wall and window
box((0, -1, -0.24), (32, 13, 0.48), wood, 0.08)
box((0, 5, 5), (32, 0.2, 18), mat("3c4039", 0.92, 0, 0.32, (6, 6, 6), "686853"))
box((0, 4.81, 0.32), (30, 0.23, 0.64), wood, 0.04)
# Keep the slats as shadow casters only. Three.js controls the window.
layer = "slats"
for i in range(39):
    box((9.6, 0, 0.49 * i), (0.45, 19, 0.036), wood, 0.01, (0, rad(-13), 0))
layer = "room"
box((9.6, 4, 6), (0.6, 0.55, 14), wood, 0.02)
box((9.6, 1, 6), (0.4, 0.18, 14), wood, 0.02)
box((9.6, -7, 6), (0.4, 0.18, 14), wood, 0.02)
light((9, -5, 5.4), (0, 0, 0), 6, (1, 0.64, 0.31), 0.014, True)
light((8, -2, 6), (2, 0, 2), 435, (1, 0.82, 0.66), 6)
light((-1, -6, 6), (2, 0, 2), 116, (1, 0.92, 0.81), 6)
light((-6, 1, 6), (0, 1, 3), 54, (0.61, 0.76, 1), 4)
# The fixed relief and movable photographs are lit in Three.js.
# Computer extrusion profiles ordered from rear to front, then into the bezel
layer = "mac"
parent = group((2.89, 0.37, 0.06), -27)


def rounded(w, h, r, y, z):
    return [
        (a * (w / 2 - r) + r * cos(t), y, z + b * (h / 2 - r) + r * sin(t))
        for j, (a, b) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)])
        for t in [(j + i / 10) * pi / 2 for i in range(11)]
    ]


def frame(seq, m):
    return shell((0, 0, 0), [rounded(*v) for v in seq], m, caps=False)


box((0, 0, 0.18), (3.92, 3.46, 0.4), grey, 0.11)
box((0, 0, 0.34), (3.97, 3.55, 0.12), ink, 0.055)
box((0, 0.26, 2.58), (4.23, 3.35, 4.42), plastic, 0.115)
box((0, -1.42, 2.58), (4.16, 0.12, 4.36), grey, 0.06)
frame(
    [
        (4.22, 4.41, 0.13, -1.441, 2.58),
        (4.29, 4.48, 0.135, -1.5, 2.58),
        (4.29, 4.48, 0.135, -1.992, 2.58),
        (4.27, 4.46, 0.13, -2.043, 2.58),
        (4.19, 4.38, 0.115, -2.067, 2.58),
        (3.67, 2.95, 0.2, -2.067, 3.01),
        (3.59, 2.87, 0.2, -2.055, 3.01),
        (3.36, 2.61, 0.23, -1.85, 3.01),
    ],
    plastic,
)
frame([(3.36, 2.61, 0.23, -1.85, 3.01), (3.28, 2.53, 0.26, -1.81, 3.01)], ink)
glass = mat("243534", 0.19, 0.3, emit=0.46)
frame(
    [
        roundedParams
        for roundedParams in [
            (3.31 * t, 2.56 * t, 0.25 * t, -1.95 + 0.15 * t * t, 3.01)
            for t in [i / 16 for i in range(16, 0, -1)] + [0.0001]
        ]
    ],
    glass,
)
box((0, -1.68, 3.01), (3.4, 0.13, 2.7), black)
for i in range(26):
    x = -1.75 + i * 0.14
    box((x, 1.19, 4.79), (0.062, 1.1, 0.015), ink, 0.007)
for side in (-1, 1):
    for i in range(19):
        y = -0.55 + i * 0.117
        box((side * 2.116, y, 4.29), (0.014, 0.055, 0.69), ink, 0.006)
        box((side * 2.116, y, 0.81), (0.014, 0.055, 0.55), ink, 0.006)
for i in range(8):
    box((-1.04 + i * 0.103, -2.07, 0.946), (0.045, 0.01, 0.37), iron, 0.005)
box((0.78, -2.069, 1.07), (1.99, 0.021, 0.18), grey, 0.01)
box((0.78, -2.084, 1.08), (1.96, 0.012, 0.107), black, 0.006)
box((1.35, -2.09, 0.877), (0.46, 0.052, 0.104), plastic, 0.023)
cyl((1.676, -2.094, 0.88), 0.017, 0.012, black, rot=front)
box((-0.088, -2.09, 0.868), (0.113, 0.015, 0.035), mat("fb660a", emit=4), 0.006)
label((0.38, -2.072, 0.76), "Studio 128K", 0.148, iron, font="Mono-Bold")
parent = None
# Near-field monitor
layer = "speaker"
parent = group((6.38, 0.15, 0.048), -28)
parent.scale = (0.67,) * 3
veneer = mat("3b1d0c", 0.41, 0, 0.19, (5, 6, 0.45), "955432")
box((0, 0.05, 1.67), (1.97, 2.13, 3.34), veneer, 0.075)
box((0, -1.02, 1.67), (1.84, 0.07, 3.19), ink, 0.035)
box((0, 0, 0), (1.66, 1.8, 0.15), black, 0.04)
for z, r in ((1.23, 0.79), (2.63, 0.445)):
    cyl((0, -1.06, z), r, 0.089, iron, 0.03, front)
    lathe(
        (0, -1.11, z),
        [
            (r * 0.91, 0),
            (r * 0.85, 0.045),
            (r * 0.79, 0.088),
            (r * 0.69, 0.064),
            (r * 0.64, 0.01),
            (r * 0.3, -0.002),
            (r * 0.285, 0.05),
            (r * 0.22, 0.13),
            (0.005, 0.18),
        ],
        ink,
        front,
    )
    for i in range(4):
        a = pi * (0.25 + i / 2)
        cyl(
            (cos(a) * r * 0.93, -1.116, z + sin(a) * r * 0.93),
            0.024,
            0.015,
            chrome,
            rot=front,
        )
box((0, -1.07, 0.263), (0.51, 0.018, 0.145), chrome)
label((0, -1.085, 0.263), "S T E R E O", 0.088, ink)
parent = None
# Mechanical keyboard, mouse and braided cords
layer = "keys"
parent = group((1.03, -3.25, 0.01), -12)
box((0, 0, 0.115), (4.36, 1.51, 0.23), plastic, 0.08)
box((0, 0, 0.23), (4.16, 1.37, 0.035), ink, 0.014)
rows = [
    "ESC 1 2 3 4 5 6 7 8 9 0 - = BACK",
    "TAB Q W E R T Y U I O P [ ] |",
    "CAPS A S D F G H J K L ; ' ENTER",
    "SHIFT Z X C V B N M , . / SHIFT",
    "CTRL ALT CMD _ CMD ALT < ^ v >",
]
for row, line in enumerate(rows):
    ks = line.split()
    widths = [
        {
            "ESC": 1,
            "BACK": 2,
            "TAB": 2,
            "CAPS": 1.85,
            "ENTER": 2.15,
            "SHIFT": 2,
            "CTRL": 1.5,
            "CMD": 1.3,
            "_": 6.9,
        }.get(k, 1)
        for k in ks
    ]
    x = -2
    for key, width in zip(ks, widths):
        w = 4 * width / sum(widths)
        x += w / 2
        y = 0.52 - 0.26 * row
        h = 0.345 + 0.012 * (4 - row)
        layer = "caps"
        k = box(
            (x, y, h),
            (w - 0.018, 0.243, 0.198),
            (
                orange
                if key == "ESC"
                else grey if width > 1.24 and key != "_" else plastic
            ),
            0.029,
        )
        k["width"] = w - 0.018
        k["part"] = "key"
        k["key"] = key
        k["row"] = row
        for v in k.data.vertices:
            if v.co.z > 0:
                v.co.y *= 0.8
                v.co.x *= 1 - 0.044 / w
        if key != "_":
            label((x, y, h + 0.1), key, 0.08 if len(key) > 1 else 0.145, ink, (0, 0, 0))
        x += w / 2
layer = "keys"
wire(
    [
        (-1.54, 0.66, 0.149),
        (-1.8, 1.14, 0.071),
        (-1.28, 1.78, 0.057),
        (-0.21, 1.52, 0.056),
        (0.55, 1.21, 0.14),
    ],
    0.039,
    grey,
)
parent = None
parent = group((4.1, -3.39, 0), -4)
box((0, 0, 0.09), (0.758, 1.14, 0.17), grey, 0.08)
box((0, 0, 0.214), (0.78, 1.165, 0.241), plastic, 0.107)
box((0, 0.269, 0.326), (0.661, 0.48, 0.064), grey, 0.032)
wire(
    [
        (0, 0.52, 0.15),
        (-0.22, 1, 0.045),
        (-0.18, 1.6, 0.042),
        (0.45, 2.48, 0.05),
        (0.27, 4, 0.04),
    ],
    0.036,
    grey,
)
for part in parent.children:
    part["part"] = "cord" if part.type == "CURVE" else "mouse"
parent = None
# Window, bookshelves and wall ephemera
layer = "room"
window = box((10.5, 0, 6), (0.1, 30, 19), mat("ffcb87", emit=5))
window.visible_shadow = False
window.visible_diffuse = False
for z in [0, 3.13, 6.5]:
    box((-9.1, 3.6, z), (9.9, 2.35, 0.23), wood, 0.044)
    x = -12
    while x < -4.6:
        width = U(0.21, 0.65)
        ht = U(2.06, 2.96)
        y = U(2.56, 2.83)
        col = choice(
            [
                "342e29",
                "806a50",
                "353638",
                "232023",
                "3c302b",
                "632913",
                "a49273",
                "293732",
            ]
        )
        box((x, y + 0.71, z + ht / 2 + 0.12), (width, 1.46, ht), col, 0.034)
        for h in (0.19, 0.24, ht - 0.24):
            box((x, y - 0.023, z + h + 0.14), (width - 0.024, 0.013, 0.019), grey)
        label(
            (x, y - 0.026, z + ht * 0.61),
            choice(
                [
                    "DESIGN",
                    "SWISS",
                    "FUTURA",
                    "OBJECTS",
                    "Neue Grafik",
                    "1975",
                    "MODERN",
                ]
            ),
            0.138,
            paper,
            (pi / 2, pi / 2, 0),
        )
        x += width + 0.04
box((-4.16, 3.63, 4), (0.15, 2.32, 8), wood, 0.02)


# Glossy houseplant with individually folded leaves
def leaves(base, height, count, span):
    for j in range(count):
        a = 2.39996 * j + 2
        f = Vector((cos(a), sin(a), 0))
        right = Vector((-sin(a), cos(a), 0))
        h = height * (0.28 + 0.72 * j / count)
        start = Vector(base) + Vector((0, 0, h)) + f * U(0.05, 0.86)
        wire([base, (Vector(base) + start) * 0.5 - f * 0.07, start], 0.024, "526123")
        length = U(0.53, 1) * span
        bend = U(0.49, 0.97)
        fall = U(0.52, 1.04)
        tilt = U(-0.32, 0.32)
        points = []
        faces = []
        mid = []
        for i in range(15):
            u = i / 14
            c = start + length * (f * u + Vector((0, 0, bend * u - fall * u * u)))
            mid.append(c)
            width = length * 0.235 * sin(pi * u**0.85) ** 0.79
            for k in range(7):
                v = (k - 3) / 3
                p = (
                    c
                    + right * v * width
                    + Vector(
                        (
                            0,
                            0,
                            width
                            * (
                                tilt * v
                                - 0.44 * abs(v)
                                + 0.052 * sin(i * 2 + a) * v * v
                            ),
                        )
                    )
                )
                points.append(p)
                if i and k:
                    n = i * 7 + k
                    faces.append((n - 8, n - 1, n, n - 7))
        leaf = mesh(
            (0, 0, 0),
            points,
            faces,
            mat(
                choice(["324311", "55631b", "1f3510", "263e18", "3a4915"]),
                0.32,
                0,
                0.09,
                (5, 5, 5),
                "7f8c27",
            ),
            smooth=True,
        )
        leaf["part"] = "leaf"
        leaf["root"] = start
        rib = wire(mid[:12:2], 0.009, "81913c")
        rib["part"] = "vein"
        rib["root"] = start


lathe(
    (6.96, 2.88, 0),
    [(0.71, 0), (0.91, 1.45), (0.94, 1.51), (0.91, 1.56), (0.85, 1.52), (0.82, 1.39)],
    "ac603c",
)
layer = "leaves"
leaves((6.96, 2.88, 1.39), 5.75, 38, 2.26)
layer = "room"
lathe((-4, 1, 0), [(0.48, 0), (0.63, 0.95), (0.59, 1), (0.53, 0.96)], grey)
layer = "leaves"
leaves((-4, 1, 0.83), 2.07, 17, 1.18)
layer = "room"
# Desk accessories
cyl((-0.25, 1.49, 0.72), 0.365, 1.45, iron, 0.02)
for i in range(14):
    x = U(-0.19, 0.19)
    y = U(-0.19, 0.19)
    tip = Vector((-0.25 + x * 2, 1.49 + y * 2, U(1.87, 2.65)))
    rod((-0.25 + x, 1.49 + y, 1), tip, 0.046, choice([ink, orange, chrome, paper]))
    rod(tip, tip + Vector((x * 0.1, y * 0.1, 0.087)), 0.041, chrome)
wire(
    [
        (6, -0.22, 0.08),
        (6.47, -1.12, 0.048),
        (6.15, -1.75, 0.05),
        (5.46, -1.43, 0.04),
        (5.6, -0.44, 0.036),
        (7.55, -0.57, 0.057),
        (8.55, 1.7, 0.065),
        (7.55, 4, 0.04),
    ],
    0.038,
    ink,
)
# Ceramic cup and stationery
layer = "notes"
parent = group((-2.77, -2.52, 0), -12)
cyl((0, 0, 0.045), 0.759, 0.09, wood, 0.027)
ceramic = mat("8e4018", 0.21, 0.05, 0.095, (13, 13, 13), "dd6a21")
lathe(
    (0, 0, 0.089),
    [
        (0.411, 0),
        (0.473, 0.033),
        (0.525, 0.093),
        (0.558, 0.31),
        (0.57, 1.036),
        (0.566, 1.061),
        (0.543, 1.08),
        (0.504, 1.041),
        (0.489, 0.11),
    ],
    ceramic,
)
cyl((0, 0, 1.046), 0.509, 0.021, mat("170807", 0.14))
wire(
    [(-0.5, 0, 0.9), (-0.918, 0, 0.891), (-0.948, 0, 0.544), (-0.499, 0, 0.29)],
    0.086,
    ceramic,
)
parent = None
leather = mat("174743", 0.51, 0, 0.42, (15, 15, 15), "2b6158")
parent = group((5.52, -4.55, 0), -21)
parent.scale = (0.64, 0.775, 0.70)
box((0, 0, 0.133), (2.35, 2.53, 0.261), ink, 0.073)
box((0, 0, 0.139), (2.31, 2.54, 0.177), paper, 0.046)
box((0, 0, 0.247), (2.35, 2.56, 0.055), leather, 0.026)
box((0.825, 0, 0.281), (0.102, 2.57, 0.019), black, 0.008)
label((-0.22, 0.9, 0.279), "REVIEWS", 0.27, paper, (0, 0, 0))
rod((-0.54, 0.61, 0.34), (0.43, -0.84, 0.34), 0.066, iron)
rod((0.322, -0.66, 0.34), (0.366, -0.737, 0.34), 0.068, chrome)
rod((-0.54, 0.61, 0.34), (-0.34, 0.47, 0.34), 0.069, chrome)
parent = None
# Radio tuner
parent = None
layer = "speaker"
parent = group((6.38, 0.15, 0.048), -28)
parent.scale = (0.67,) * 3
box((0, -1.09, 0.263), (1.57, 0.083, 0.323), chrome, 0.026)
box((-0.23, -1.138, 0.263), (0.94, 0.018, 0.216), black, 0.008)
for x in [0.408, 0.671]:
    cyl((x, -1.184, 0.265), 0.101, 0.132, iron, 0.013, front)
    cyl((x, -1.252, 0.265), 0.084, 0.01, chrome, rot=front)
    box((x + 0.015, -1.26, 0.31), (0.014, 0.01, 0.051), ink)
parent = None
layer = "notes"
# Cast a soft shadow onto the bookcase.
layer = "room"
flag = box((-3, -1, 6), (4, 0.12, 12), ink)
flag.visible_camera = False
flag.visible_glossy = False
if os.getenv("NIGHT"):
    for o in s.objects:
        if o.type == "LIGHT":
            o.data.energy = 0
    s.world.color = (0.009, 0.017, 0.045)
    window.data.materials[0] = mat("6478ce", emit=0.79)
    light((8, -0.5, 5.1), (1, 0, 2), 415, (0.23, 0.42, 1), 4)
    light((-2.6, -2, 4.45), (1, 1, 0.16), 166, (1, 0.3, 0.07), 1.65)
    light((1.66, -2.12, 2.92), (1.2, -4, 1.77), 19, (0.31, 0.86, 1), 1.8)
    light((1, 2.9, 1.2), (-1, 5, 4), 63, (1, 0.2, 0.045), 1.6)
    light((0, -7, 4), (2, 0, 3), 49, (0.24, 0.42, 0.96), 5)


# Bakelite telephone dock with a brushed steel rim
layer = "phone"
parent = group((-4.64, -1.95, 0.014), 19)
box((0, 0, 0.094), (1.38, 0.91, 0.18), iron, 0.079)
box((0, 0, 0.197), (1.215, 0.55, 0.19), ink, 0.067)
box((0, -0.292, 0.22), (0.356, 0.02, 0.048), chrome, 0.008)
cyl((0.45, -0.28, 0.175), 0.021, 0.021, mat("73ff85", emit=3), rot=front)
dock = group((0, -0.047, 1.27))
dock.rotation_euler.x = -0.23
parent = dock
box((0, 0, 0), (1.116, 0.156, 2.155), chrome, 0.077)
box((0, -0.03, 0), (1.085, 0.149, 2.13), ink, 0.074)
box((0, -0.106, 0), (1.025, 0.014, 1.90), black, 0.005)
box((0, -0.107, 0.997), (0.226, 0.014, 0.029), iron, 0.005)
cyl((0, -0.109, -0.999), 0.048, 0.016, chrome, 0.006, front)
for z in [0.38, 0.68]:
    box((-0.562, 0, z), (0.05, 0.063, 0.218), iron, 0.015)
parent = None
# Stationary base of the spring-balanced drafting lamp
layer = "lamp"
parent = group((-6.89, 0.05, 0), -17)
brass = mat("c48e52", 0.28, 0.79)
green = mat("326454", 0.24, 0.42, 0.048, (12, 12, 12), "4c7461")
lathe(
    (0, 0, 0),
    [
        (0.981, 0.041),
        (1.004, 0.074),
        (0.994, 0.133),
        (0.939, 0.172),
        (0.67, 0.208),
        (0.3, 0.231),
        (0.201, 0.312),
        (0.19, 0.415),
    ],
    green,
)
cyl((0, 0, 0.041), 0.966, 0.079, ink, 0.016)
cyl((0, 0, 0.39), 0.167, 0.22, brass, 0.014)
cyl((0.21, -0.6, 0.234), 0.096, 0.094, iron, 0.025)
cyl((0.21, -0.6, 0.316), 0.065, 0.106, brass, 0.012)
cyl((0.21, -0.6, 0.373), 0.029, 0.012, mat("ff6713", emit=3))
# The jointed arms, socket, bulb, enamel reflector and beam move in Three.js.
parent = None
# Soft indirect bounce only. The direct light follows the shade at runtime.
light((-6.1, -2, 4.89), (-6.4, 2.48, 5), 54, (1, 0.64, 0.34), 2.9)
light((-4.1, -2.42, 2.9), (-2, 1, 1), 32, (1, 0.61, 0.36), 2.5)
layer = "room"
wire(
    [(-6.41, 0, 0.081), (-7.67, 0.84, 0.04), (-7.83, 1.8, 0.044), (-6.8, 2.8, 0.057)],
    0.035,
    ink,
)
wire(
    [
        (-4.73, -1.65, 0.085),
        (-5.44, -1.23, 0.05),
        (-5.55, -0.89, 0.05),
        (-5.11, 0.015, 0.04),
        (-5.21, 1.68, 0.06),
    ],
    0.032,
    ink,
)
