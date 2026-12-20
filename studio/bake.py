"""Separate camera visibility from light transport to bake overlapping props."""

import os

exec(open("studio/room.py").read())
s.render.film_transparent = True
s.cycles.use_adaptive_sampling = True
s.cycles.adaptive_threshold = 0.054 if os.getenv("NIGHT") else 0.035
s.cycles.adaptive_min_samples = 4
os.makedirs("studio/bakes", exist_ok=True)
for name, w, spp in [
    ("room", 2440, 14),
    ("leaves", 2220, 11),
    ("lamp", 2280, 12),
    ("phone", 2340, 12),
    ("mac", 3060, 20),
    ("keys", 2800, 13),
    ("speaker", 2640, 14),
    ("notes", 2540, 14),
]:
    if os.getenv("ONLY") and name not in os.environ["ONLY"].split(","):
        continue
    for o in s.objects:
        if o.type in ("MESH", "FONT", "CURVE") and o != flag:
            # The mouse slides, so its contact shadow follows it at runtime.
            if o["layer"] == "keys" and o.get("part") in ("mouse", "cord"):
                o.hide_render = name == "room"
            o.visible_camera = o["layer"] == name
    # Empty pixels outside a prop do not need a primary ray.
    bounds = {
        "speaker": (0.73, 0.30, 0.94, 0.68),
        "lamp": (0.015, 0.28, 0.37, 0.78),
        "phone": (0.15, 0.24, 0.32, 0.53),
        "leaves": (0.15, 0.40, 0.99, 1.0),
        "notes": (0.14, 0.025, 0.99, 0.5),
        "mac": (0.45, 0.22, 0.86, 0.81),
        "keys": (0.35, 0.14, 0.85, 0.44),
    }
    s.render.use_border = name in bounds
    if s.render.use_border:
        (
            s.render.border_min_x,
            s.render.border_min_y,
            s.render.border_max_x,
            s.render.border_max_y,
        ) = bounds[name]
    if os.getenv("NIGHT"):
        name = "night-" + name
        w = int(w * 0.73) // 10 * 10
        spp = 8
    s.render.resolution_x = w
    s.render.resolution_y = int(w * 0.7)
    s.cycles.samples = spp
    s.render.filepath = os.path.abspath("studio/bakes/" + name + ".png")
    bpy.ops.render.render(write_still=True)
