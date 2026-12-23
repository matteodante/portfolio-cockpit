# The film: every shot on the beat of the track. SHAPE=4:5 for a tall one, clips to OUT (out/cut)
#   python cut.py still <frame...>   -> out/cut-still.jpg      python cut.py clips   -> out/cut/NN.mp4 and out/cut/cut.json
import json, os, subprocess, sys
from functools import lru_cache
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont

cv2.setNumThreads(2)
TALL = os.environ.get("SHAPE") == "4:5"
W, H = (1080, 1350) if TALL else (1920, 1080)
BPM = float(os.environ.get("BPM", 132))
OUT = os.environ.get("OUT", "out/cut-45" if TALL else "out/cut")
B = lambda n: int(round(n * 3600 / BPM))
SHOTS = []  # start, kind, source, first frame, speed
at = 0.0


def add(beats, kind, name, src=0, speed=1.0):
    global at
    SHOTS.append((B(at), kind, name, src, speed))
    at += beats


# 1. One arc, one place in the picture; under it everything changes. From black and white through every colour.
OPENING = [
    ("xray", 1.5), ("moon", 1.5), ("fabric", 1), ("wire", 0.5), ("clay", 0.5), ("crt", 1), ("giant", 1), ("night", 1),
    ("blueprint", 1), ("rings", 1), ("nozzle", 1), ("aurora", 1), ("prop", 1), ("plate", 1), ("pages", 1), ("film", 1),
    ("visor", 1.5), ("hatch", 0.5), ("hole", 1), ("lava", 1), ("thread", 1), ("postmark", 1), ("thermal", 1), ("radar", 1),
]  # fmt: skip
for n, b in OPENING:
    add(b, "arc", n)
# 2. The ship as lines, as clay, finished: one camera move of 218 frames goes on through the three
BORN = at
add(2, "born", "wire", 0)
add(2, "born", "clay", B(2))
add(4, "born", "render", B(4))
FLIGHT = at
for n, b, s in (("t6", 1, 0), ("t2", 2, 0), ("t3", 1, 0), ("t8", 1, 0), ("t9", 1, 0), ("t10", 2, 60 - B(2))):
    add(b, "clip", n, s)
HIT = B(at)
add(1, "clip", "t11", 0)
add(1, "clip", "t10", 64)
# 3. The site as a set of the film: one take from the drift to the Moon (hero.mjs, then stage.mjs)
DRIFT = SITE = at
HAND, PLAY, FIRST, BAR = (
    48.5,
    48,
    52,
    4,
)  # where the second set takes over, his start, the first project, beats for each
add(46, "site", "", 0)
CARD = at
add(8, "card", "moonlong")
END = B(at)
STARTS = [s[0] for s in SHOTS] + [END]

ss = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
blur = lambda x, s: cv2.GaussianBlur(x, (0, 0), s)
luma = lambda x: x @ np.float32([0.0722, 0.7152, 0.2126])
cache = {}


def video(clip, n, size):
    key = (clip, n)
    if key not in cache:
        p = subprocess.run(
            ["ffmpeg", "-v", "error", "-ss", f"{max(0, n - 0.4) / 60:.5f}", "-i", f"out/clips/{clip}.mp4",
             "-frames:v", "12", "-vf", f"scale={size[0]}:{size[1]}", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True).stdout  # fmt: skip
        a = np.frombuffer(p, np.uint8).reshape(-1, size[1], size[0], 3)
        if not len(a):
            assert n > 0, clip
            return video(clip, n - 1, size)
        for k in list(cache)[: max(0, len(cache) - 40)]:
            cache.pop(k)
        # the page keeps 10 px on the right for its scroll bar: scaled out of the picture
        k = 1 if "stage" in clip else size[0] / (size[0] - 10)
        m = np.float32([[k, 0, 0], [0, k, size[1] / 2 * (1 - k)]])
        for i, x in enumerate(a):
            if (clip, n + i) not in cache:
                cache[clip, n + i] = cv2.warpAffine(
                    x, m, size, flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE
                )
    return cache[key]


def arc(name, n):
    """The 4:5 picture of a subject, 1920x2400."""
    p = f"out/arcs/{name}/{min(n, 44):04d}.png"
    if os.path.exists(p):
        x = cv2.imread(p, cv2.IMREAD_UNCHANGED)
        return x[..., :3].astype(np.float32) / (65535 if x.dtype == np.uint16 else 255)
    last = 239 if name == "moonlong" else 44
    return video("arc_" + name, min(n, last), (1920, 2400)).astype(np.float32) / 255


YY, XX = np.mgrid[0:2400, 0:1920].astype(np.float32)
RAD, ANG = np.hypot(XX - 960, YY - 2736), np.arctan2(XX - 960, 2736 - YY)


@lru_cache(4)
def sheet():
    """Drawing paper: the grid, the arc's own dimension lines and the notes of an engineer."""
    g = np.zeros((2400, 1920), np.float32)
    for s, k in ((60, 0.10), (300, 0.22)):
        g = np.maximum(g, k * (((XX - 960) % s < 2) | ((YY - 1200) % s < 2)))
    ln = lambda d, w: np.clip(w + 0.5 - np.abs(d), 0, 1)
    g = np.maximum(g, 0.75 * ln(RAD - 1610, 1.5) * (np.abs(ANG) < 0.42))
    for t in np.arange(-0.42, 0.43, 0.07):
        g = np.maximum(g, 0.75 * ln((ANG - t) * RAD, 1.5) * (RAD > 1556) * (RAD < 1632))
    g = np.maximum(g, 0.6 * ln(XX - 960, 1.2) * ((YY // 26) % 3 != 1) * (YY > 860))
    im = Image.fromarray((g * 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype("../public/fonts/social-space-grotesk-500.ttf", 40)
    d.text((985, 1035), "R 0.575", 230, f)
    d.text((1480, 1040), "ION NOZZLE", 230, f)
    d.text((1480, 1088), "SHEET 02 / SCALE 1:4", 170, f)
    return np.asarray(im, np.float32)[..., None] / 255


def ramp(v, stops):
    k = [s[0] for s in stops]
    return np.stack([np.interp(v, k, [s[1][c] for s in stops]) for c in (2, 1, 0)], -1).astype(np.float32)


def look(name, x, n):
    """What each picture was taken with."""
    r = np.random.default_rng(n + 1000)
    g = luma(x)
    if name == "xray":
        v = np.clip((g - 0.12) * 1.25, 0, 1) ** 1.6
        return ramp(v + 0.02, [(0, (0.012, 0.014, 0.018)), (0.5, (0.42, 0.46, 0.50)), (1, (0.97, 1, 1))])
    if name.startswith("moon"):
        v = np.clip(g * 1.25, 0, 1) ** 1.1
        return np.repeat(v[..., None], 3, 2) * np.float32([1.02, 1, 0.98])
    if name == "wire":
        return g[..., None] * np.float32([1, 0.80, 0.86]) + np.float32([0.05, 0.022, 0.03])
    if name == "clay":
        return ramp(g, [(0, (0.03, 0.015, 0.06)), (0.45, (0.42, 0.33, 0.66)), (1, (0.98, 0.93, 1))])
    if name == "blueprint":
        v = np.clip(g * 1.3, 0, 1)[..., None]
        paper = np.float32([0.50, 0.20, 0.035]) * (
            0.92
            + 0.10
            * blur(r.standard_normal((300, 240)).astype(np.float32), 1).repeat(8, 0).repeat(8, 1)[..., None]
            * 0.6
        )
        ink = np.clip(v + sheet(), 0, 1)
        return paper * (1 - ink) + np.float32([1, 0.96, 0.90]) * ink
    if name == "prop":  # an image intensifier
        v = np.clip(g * 2.0, 0, 1) ** 0.75
        v = v + r.normal(0, 1, (1200, 960)).astype(np.float32).repeat(2, 0).repeat(2, 1) * (0.03 + 0.07 * v)
        v = v + 0.5 * blur(np.maximum(v - 0.6, 0), 40) + 0.02
        return ramp(
            v,
            [
                (0, (0, 0.03, 0.01)),
                (0.45, (0.05, 0.55, 0.16)),
                (0.8, (0.35, 0.98, 0.40)),
                (1.15, (0.92, 1, 0.85)),
            ],
        )
    if name == "thermal":
        v = blur(np.clip(g, 0, 1), 5)
        v = np.clip((v - 0.02) * 1.03, 0, 1) ** 1.5
        return ramp(
            v,
            [
                (0, (0.07, 0.01, 0.16)),
                (0.22, (0.36, 0.0, 0.42)),
                (0.48, (0.86, 0.02, 0.50)),
                (0.72, (1, 0.25, 0.42)),
                (0.9, (1, 0.60, 0.35)),
                (1, (1, 0.93, 0.70)),
            ],
        )
    if name == "thread":
        return np.clip(x, 0, 1) ** 1.45 * np.float32([0.85, 0.85, 1.05])
    if name == "giant":
        m = g[..., None]
        return m * 0.25 + 0.75 * ramp(
            g * 1.1,
            [(0, (0, 0, 0.01)), (0.35, (0.22, 0.10, 0.62)), (0.7, (0.52, 0.40, 0.98)), (1, (0.93, 0.90, 1))],
        )
    return x


def place(x, zoom):
    """Cuts the film's picture out of a 4:5 subject; the top of the arc never moves."""
    s = W / 1920 * zoom
    ty = H / 2 if TALL else 0.47 * H
    m = np.float32([[s, 0, W / 2 - s * 960], [0, s, ty - s * 1200]])
    if s < 0.8:
        x = blur(x, 0.7)
    return cv2.warpAffine(
        x, m, (W, H), flags=cv2.INTER_LINEAR if s < 1 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT_101
    )


def warp(x, zoom, dx=0.0, dy=0.0):
    m = np.float32([[zoom, 0, W / 2 * (1 - zoom) + dx], [0, zoom, H / 2 * (1 - zoom) + dy]])
    return cv2.warpAffine(x, m, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)


CREAM, ORANGE = (246, 240, 228), (255, 92, 40)
font = lambda n, s: ImageFont.truetype(f"../public/fonts/social-{n}.ttf", s)


@lru_cache(4)
def address(k):
    im = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(im)
    big, small = font("unbounded-900", 92 if TALL else 116), font("space-grotesk-500", 50 if TALL else 54)
    y = (H / 2 if TALL else 0.47 * H) - (135 if TALL else 110)
    if k > 0:
        d.text((W / 2, y - (118 if TALL else 142)), "visit", CREAM, small, anchor="ms")
    if k > 1:
        parts = [("matteodante", CREAM), (".", ORANGE), ("it", CREAM)]
        x = (W - sum(big.getlength(t) for t, _ in parts)) / 2
        for t, c in parts:
            d.text((x, y), t, c, big, anchor="ls")
            x += big.getlength(t)
    a = np.asarray(im, np.float32) / 255
    return a[..., 2::-1], a[..., 3:]


PARTS = [
    (B(HAND), "stage-48.5"),
    (B(60), "stage-60"),
    (B(68), "stage-68"),
    (B(76), "stage-76"),
    (B(CARD), ""),
]


def plain(f):
    """The take at a frame of the film. For a moment the two sets are both there, with him in the same place."""
    tall = "tall-" if TALL else ""
    x = None
    if f >= B(HAND):
        i = max(i for i in range(len(PARTS) - 1) if PARTS[i][0] <= f)
        x = video(tall + PARTS[i][1], f - PARTS[i][0], (W, H)).astype(np.float32) / 255
    k = float(ss((f - B(HAND)) / MIX))
    if k < 1:
        y = video(tall + "hero", f - B(DRIFT), (W, H)).astype(np.float32) / 255
        x = y if x is None else (y**2.2 * (1 - k) + x**2.2 * k) ** (1 / 2.2)
    return x


MIX = 14


def site(f):
    x = plain(f)
    for i in range(8):  # every arrival is a beat: a small jolt, colours apart
        d = f - B(FIRST + BAR * i)
        if 0 <= d < 10:
            r = np.random.default_rng(70 + i * 9 + d // 2)
            e = (1 - d / 10) ** 1.6
            s = int(round(9 * e * r.choice([-1, 1])))
            x = warp(x, 1 + 0.028 * e, r.normal(0, 12) * e, r.normal(0, 9) * e)
            x = np.dstack([warp(x[..., 0], 1, s), x[..., 1], warp(x[..., 2], 1, -s)]) * (1 + 0.22 * e)
    return x


VIGN = 1 - 0.20 * ss(
    (np.hypot((np.mgrid[0:H, 0:W][1] / W - 0.5) * 1.0, (np.mgrid[0:H, 0:W][0] / H - 0.5)) - 0.35) / 0.45
)[..., None].astype(np.float32)


def frame(f):
    i = int(np.searchsorted(STARTS, f, "right")) - 1
    start, kind, name, src, speed = SHOTS[i]
    d = f - start
    p = src + d * speed
    n = int(p)
    if kind in ("arc", "card"):
        slow = kind == "card"
        x = look(name, arc(name, n), n)
        x = place(x, 1 + 0.045 * np.exp(-d / 4.0) + 0.0007 * min(d, 240) * (0.4 if slow else 1))
        if slow:
            c, a = address((f >= B(CARD + 1)) + (f >= B(CARD + 2)))
            x = x * (1 - a) + c * a
    elif kind == "clip":
        x = video(("tall-" if TALL else "") + name, n, (W, H)).astype(np.float32) / 255
    elif kind == "born":
        x = cv2.imread(f"out/born{'-45' if TALL else ''}/{name}/{n:04d}.png").astype(np.float32) / 255
        glow = {"wire": (0.0, 1.5), "clay": (0.75, 0.25), "render": (0.72, 0.8)}[name]
        s = cv2.resize(np.clip(x - glow[0], 0, 1), (W // 4, H // 4), interpolation=cv2.INTER_AREA)
        x = x + glow[1] * cv2.resize(0.6 * blur(s, 3) + 0.4 * blur(s, 16), (W, H))
    else:
        x = site(f)
    if kind != "site" or f < B(50):
        q = (
            1 if kind != "site" else 1 - float(ss((f - B(44)) / B(5)))
        )  # the lens and the grain of the film leave with the hole
        x = x * (1 - q + q * VIGN)
        r = np.random.default_rng(f)
        g = blur(r.standard_normal((H, W)).astype(np.float32), 0.8)[..., None]
        x = x + q * g * (0.012 + 0.022 * np.sqrt(np.clip(luma(x), 0, 1))[..., None])
    e = f - HIT
    if 0 <= e < 32:  # the crash shakes the camera and pulls the colours apart
        r = np.random.default_rng(9 + e // 2)
        k = (1 - e / 32) ** 2
        x = warp(x, 1 + 0.07 * k, r.normal(0, 30) * k, r.normal(0, 24) * k)
        s = int(round(16 * k * r.choice([-1, 1])))
        x = np.dstack([warp(x[..., 0], 1, s), x[..., 1], warp(x[..., 2], 1, -s)])
    return (np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8)


def clips(i):
    e = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", "60", "-i", "-",
         "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "12",
         "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", f"{OUT}/{i + 1:02d}.mp4"],
        stdin=subprocess.PIPE)  # fmt: skip
    for f in range(STARTS[i], STARTS[i + 1]):
        e.stdin.write(frame(f).tobytes())
    e.stdin.close()
    assert e.wait() == 0


if __name__ == "__main__":
    mode, *rest = sys.argv[1:]
    from concurrent.futures import ProcessPoolExecutor

    if mode == "still":
        w = 300 if TALL else 480
        h = w * H // W
        with ProcessPoolExecutor(8) as p:
            T = [
                cv2.resize(x, (w, h), interpolation=cv2.INTER_AREA)
                for x in p.map(frame, [int(f) for f in rest])
            ]
        for x, f in zip(T, rest):
            cv2.putText(x, f, (8, h - 8), 0, 0.5, (0, 255, 0), 1)
        n = 8 if TALL else 5
        T += [np.zeros_like(T[0])] * (-len(T) % n)
        cv2.imwrite("out/cut-still.jpg", np.vstack([np.hstack(T[i : i + n]) for i in range(0, len(T), n)]))
    if mode == "clips":
        os.makedirs(OUT, exist_ok=True)
        size = lambda i: STARTS[i + 1] - STARTS[i]
        todo = [int(r) - 1 for r in rest] or sorted(range(len(SHOTS)), key=lambda i: -size(i))
        with ProcessPoolExecutor(10) as p:
            list(p.map(clips, todo))
        json.dump([[STARTS[i], size(i)] for i in range(len(SHOTS))], open(f"{OUT}/cut.json", "w"))
        print(len(SHOTS), "shots", END, "frames")
