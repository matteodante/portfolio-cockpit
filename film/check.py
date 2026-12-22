# Jumps that are not cuts, black frames, frozen frames, loudness: python check.py out/film.mp4 [the folder of cut.json]
import re, subprocess, sys
import numpy as np

f = sys.argv[1]
W, H = 320, 180
raw = subprocess.run(
    [
        "ffmpeg",
        "-v",
        "error",
        "-i",
        f,
        "-vf",
        f"scale={W}:{H}:flags=area",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "gray",
        "-",
    ],
    capture_output=True,
).stdout
v = np.frombuffer(raw, np.uint8).reshape(-1, H, W).astype(np.float32)
d = np.abs(np.diff(v, axis=0)).mean((1, 2))
m = v.mean((1, 2))
import json

cuts = {a for a, n in json.load(open((sys.argv[2] if len(sys.argv) > 2 else "out/cut") + "/cut.json"))}
runs = lambda ok: [
    (a[0], a[-1])
    for a in np.split(np.flatnonzero(ok), np.flatnonzero(np.diff(np.flatnonzero(ok)) > 1) + 1)
    if len(a)
]
print("frames", len(v), "\nblack", runs(m < 1.0))
med = np.array([np.median(d[max(0, i - 8) : i + 9]) for i in range(len(d))])
print(
    "jumps off the cuts",
    [
        (i + 1, round(float(d[i]), 1), round(float(med[i]), 1))
        for i in np.flatnonzero((d > 3 * med + 1.5))
        if i + 1 not in cuts
    ],
)
print("cuts not seen", sorted(c for c in cuts if d[c - 1] < 2 * med[c - 1] and d[c - 1] < 4))
print("frozen (3+ frames)", [r for r in runs(d < 0.004) if r[1] - r[0] > 1])
r = subprocess.run(
    ["ffmpeg", "-hide_banner", "-i", f, "-af", "ebur128=peak=true", "-vn", "-f", "null", "-"],
    capture_output=True,
    text=True,
).stderr
print(re.sub(r"\s+", " ", r[r.rindex("Summary:") :]))

# Flashes that people with photosensitive epilepsy can feel: pairs of opposite luminance changes over a quarter of the picture, 3 a second at most.
lum = (v[:, : 178 // 1, :].reshape(len(v), -1)[:, ::7] / 255) ** 2.2
s = []
last = lum[0].copy()
way = 0
for i in range(1, len(lum)):
    up = ((lum[i] - last > 0.1) & (last < 0.8)).mean()
    dn = ((last - lum[i] > 0.1) & (lum[i] < 0.8)).mean()
    if max(up, dn) > 0.25:
        w = 1 if up > dn else -1
        if w != way:
            s.append(i)
            way = w
        last = lum[i].copy()
s = np.array(s)
n = [(int(a), int(((s >= a) & (s < a + 60)).sum())) for a in s]
print(
    "luminance swings",
    len(s),
    "worst second",
    max(n, key=lambda q: q[1]) if n else 0,
    "(6 swings = 3 flashes)",
    [q for q in n if q[1] > 6],
)
