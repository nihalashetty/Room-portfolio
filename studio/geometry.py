"""Export Z-up, indexed, quantized geometry, one draw call per object group."""

import os, json, array

exec(open("studio/room.py").read())
out = "public/studio/"
os.makedirs(out, exist_ok=True)
os.makedirs("studio/bakes", exist_ok=True)
parts = {"caps": []}
layers = {}
for o in s.objects:
    if not o.visible_camera or o.type not in ("MESH", "CURVE"):
        continue
    if o["layer"] == "slats":
        continue
    if o["layer"] == "caps":
        parts["caps"].append([o["key"], o["width"], *o.location])
        continue
    if o.type == "CURVE":
        o.data.resolution_u = 4
        o.data.bevel_resolution = 1
    for mod in o.modifiers:
        if mod.type == "BEVEL":
            mod.segments = 2
    layers.setdefault(o["layer"], []).append(o)
graph = bpy.context.evaluated_depsgraph_get()
data = {}
with open(out + "room.bin", "wb") as dst:
    for name, objects in layers.items():
        verts = []
        faces = []
        for o in objects:
            item = o.evaluated_get(graph)
            m = item.to_mesh()
            m.calc_loop_triangles()
            base = len(verts) // 3
            if o.get("part"):
                parts.setdefault(name, []).append(
                    [
                        base,
                        len(m.vertices),
                        len(faces) // 3,
                        len(m.loop_triangles),
                        o["part"],
                        o.get("key"),
                        o.get("row"),
                        list(o.get("root", [])),
                    ]
                )
            for v in m.vertices:
                p = o.matrix_world @ v.co
                verts.extend(round(x * 1000) for x in p)
            for f in m.loop_triangles:
                faces.extend(i + base for i in f.vertices)
            item.to_mesh_clear()
        data[name] = [dst.tell(), len(faces), len(verts) // 3]
        print(name, data[name])
        assert max(faces) < 65535
        array.array("H", faces).tofile(dst)
        array.array("h", verts).tofile(dst)
        if dst.tell() % 4:
            dst.write(bytes(2))
json.dump(data, open("studio/bakes/layout.json", "w"))

json.dump(parts, open(out + "parts.json", "w"))
