from finish import denoise
from PIL import Image
import numpy as np, json
from scipy.ndimage import distance_transform_edt

for name, (_, _, _, x, y, dx, dy) in json.load(
    open("public/studio/layout.json")
).items():
    image = Image.open(f"studio/bakes/night-{name}.png")
    w, h = image.size
    src = image.crop(
        tuple(round(u) for u in (x * w, (1 - y - dy) * h, (x + dx) * w, (1 - y) * h))
    )
    if name != "room":
        yy, xx = distance_transform_edt(
            np.array(src.getchannel("A")) < 100,
            return_indices=True,
            return_distances=False,
        )
        src = Image.fromarray(np.array(src.convert("RGB"))[yy, xx])
    denoise(src).save(f"public/studio/night-{name}.webp", quality=92, method=6)
