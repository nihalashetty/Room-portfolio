import os

exec(open("studio/room.py").read())
w = int(os.getenv("WIDTH", 1000))
s.render.resolution_x = w
s.render.resolution_y = int(w * 0.7)
s.cycles.samples = int(os.getenv("SPP", 5))
os.makedirs("studio/bakes", exist_ok=True)
s.render.filepath = os.path.abspath("studio/bakes/preview.png")
bpy.ops.render.render(write_still=True)
