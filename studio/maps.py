import json, os
from PIL import Image
import numpy as np
from scipy.ndimage import distance_transform_edt
from finish import denoise

layout = json.load(open("studio/bakes/layout.json"))
for name, info in layout.items():
    fn = "studio/bakes/" + name + ".png"
    src = Image.open(fn)
    w, h = src.size
    x, y, r, b = src.getbbox()
    info.extend([x / w, 1 - b / h, (r - x) / w, (b - y) / h])
    target = f"public/studio/{name}.webp"
    if os.path.exists(target) and os.stat(target).st_mtime > os.stat(fn).st_mtime:
        continue
    src = src.crop((x, y, r, b))
    # Pad the silhouette so subpixel motion and mip filtering pick up edge colours.
    if name != "room":
        rgb = np.array(src.convert("RGB"))
        yy, xx = distance_transform_edt(
            np.array(src.getchannel("A")) < 100,
            return_indices=True,
            return_distances=False,
        )
        src = Image.fromarray(rgb[yy, xx])
    denoise(src).save(target, quality=92, method=6)
    print(name, src.size)
json.dump(layout, open("public/studio/layout.json", "w"), indent=2)
