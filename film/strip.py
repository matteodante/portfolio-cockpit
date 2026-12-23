# The strip of film used by arcs.py: twelve frames of the author's own work, sprocket holes cut out.
import numpy as np
from PIL import Image, ImageDraw
import os

os.makedirs("out/arcs", exist_ok=True)
R = ".."
H = 600
F = 500
im = Image.new("RGBA", (F * 12, H), (34, 12, 3, 255))
d = ImageDraw.Draw(im)
src = [
    f"{R}/public/blog/images/{n}"
    for n in (
        "droneclean.jpg",
        "video-editor.jpg",
        "filo-memory.jpg",
        "gymtree.jpg",
        "maestro.jpg",
        "portfolio-cockpit-desktop.jpg",
        "miniform.jpg",
        "video-editor-timeline.jpg",
        "portico-direct3d9-webgl2.jpg",
        "droneclean-landing.jpg",
        "maestro-lesson.jpg",
        "portfolio-cockpit.jpg",
    )
]
for i, s in enumerate(src):
    a = Image.open(s).convert("L")
    w, h = 460, 400
    k = max(w / a.width, h / a.height)
    a = a.resize((int(a.width * k) + 1, int(a.height * k) + 1))
    a = a.crop(((a.width - w) // 2, (a.height - h) // 2, (a.width - w) // 2 + w, (a.height - h) // 2 + h))
    g = np.asarray(a, np.float32) / 255
    g = np.clip((g - 0.04) * 1.15, 0, 1)
    rgb = np.stack([g**0.75 * 255, g**1.25 * 158, g**2.3 * 48], -1).astype(np.uint8)
    im.paste(Image.fromarray(rgb), (i * F + 20, 100))
    for k in range(4):
        for y in (24, H - 24 - 46):
            d.rounded_rectangle(
                (i * F + k * 125 + 32, y, i * F + k * 125 + 32 + 60, y + 46), 12, fill=(0, 0, 0, 0)
            )
im.save("out/arcs/strip.png")
print(im.size)
