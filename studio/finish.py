"""Denoise the Cycles passes and encode projection maps."""

import oidn, sys
import numpy as np
from PIL import Image

device = oidn.NewDevice()
oidn.CommitDevice(device)


def denoise(image):
    rgb = np.array(image.convert("RGB"), dtype=np.float32) / 255
    out = np.zeros_like(rgb)
    f = oidn.NewFilter(device, "RT")
    for name, array in [("color", rgb), ("output", out)]:
        oidn.SetSharedFilterImage(f, name, array, oidn.FORMAT_FLOAT3, *image.size)
    oidn.CommitFilter(f)
    oidn.ExecuteFilter(f)
    oidn.ReleaseFilter(f)
    return Image.fromarray(
        (255 * np.clip(out * 0.87 + rgb * 0.13, 0, 1)).astype(np.uint8)
    )


if __name__ == "__main__":
    denoise(Image.open(sys.argv[1])).save(sys.argv[2], quality=93)
