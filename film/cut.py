# The social cut: every shot on the beat of the track (BPM=132 by default, clips to OUT=out/cut), and the transitions between them.
#   python cut.py still <frame...>   -> out/cut-still.png      python cut.py clips   -> out/cut/NN.mp4 and out/cut/cut.json
import json, os, subprocess, sys
import cv2, numpy as np

cv2.setNumThreads(2)
SW, SH = 1920, 1080  # the recorded clips
TALL = (
    os.environ.get("SHAPE") == "4:5"
)  # SHAPE=4:5 for LinkedIn: the site has its own tall recording, the rest is reframed
W, H = (1080, 1350) if TALL else (SW, SH)
BPM = float(os.environ.get("BPM", 132))
OUT = os.environ.get("OUT", "out/cut")
B = lambda n: int(round(n * 3600 / BPM))
END = B(80)
CARD = B(72)
full = (1, 0.5, 0.5)
C = lambda k: ("circles", k * 60)  # nozzle seal moon gas lava aurora night hole
SHOTS = []  # start, clip, first frame, speed, (zoom, x, y)


def shot(at, clip, src, speed=1, crop=full):
    SHOTS.append((at, clip, src, speed, crop))


opening = [
    (0, 0),
    (26, 1),
    (51, "v"),
    (77, 3),
    (90, 4),
    (103, 2),
    (116, 5),
    (129, 0),
    (137, 6),
    (146, "v"),
    (154, 4),
    (161, 3),
    (167, 2),
    (174, 5),
    (180, 6),
    (184, 4),
    (188, 2),
    (192, 3),
    (196, 6),
    (200, 7),
]
opening = [(int(round(f * 140 / BPM)), k) for f, k in opening]
for f, k in opening:
    shot(f, *(("visor", 8 + f % 25) if k == "v" else ("circles", k * 60 + 6)))
shot(B(8), "born", 8)
shot(B(10), "born", 58, 1, (1.8, 0.34, 0.5))
shot(B(11), "born", 86)
shot(B(12), "born", 122)
shot(B(14), "born", 172, 1, (1.9, 0.6, 0.52))
shot(B(15), "born", 188)
shot(B(16), "born", 216)
shot(B(18), "born", 272, 1, (1.8, 0.7, 0.42))
shot(B(19), "born", 298)
shot(B(20), "born", 342)
shot(B(24), "giant", 0)
shot(B(26), "circles", 306)
shot(B(27), "giant", 78, 1, (1.5, 0.42, 0.42))
shot(B(28), "vast", 20)
shot(B(30), "circles", 6)
shot(B(31), "vast", 86, 1, (1.7, 0.7, 0.55))
HIT = B(36)
shot(B(32), "visor", 12, 1, (1.5, 0.5, 0.42))
shot(HIT - 60, "crash", 0)
for i, (c, s, z) in enumerate(
    [
        ("crash", 62, (2.3, 0.47, 0.5)),
        ("circles", 10, full),
        ("crash", 66, (1.6, 0.5, 0.5)),
        ("visor", 40, (2, 0.5, 0.4)),
        ("crash", 70, (3, 0.45, 0.45)),
    ]
):
    shot(HIT + 3 * i, c, s, 1, z)
shot(HIT + 15, "crash", 72)
shot(B(38), "crash", 116, 1, (1.7, 0.45, 0.3))
shot(B(40), "drift", 8, 1, (1.9, 0.56, 0.52))
shot(B(42), "drift", 118, 2.1)
shot(B(44), "site", 0, BPM / 140)
shot(B(68), "name", 0, 0.7 * BPM / 140)
shot(CARD, "name", (CARD - B(68)) * 0.7 * BPM / 140, 0.7 * BPM / 140)
STARTS = [s[0] for s in SHOTS] + [END]
# Transitions: frame of the cut -> kind. A `twitch` is the jolt that follows the cut: strength, frames.
cuts = {
    B(8): "drop",
    B(10): "cut",
    B(11): "split",
    B(12): "sort",
    B(14): "cut",
    B(15): "neg",
    B(16): "split",
    B(18): "zoom",
    B(19): "cut",
    B(20): "whip",
    B(24): "zoom",
    B(26): "split",
    B(27): "sort",
    B(28): "whip",
    B(30): "thr",
    B(31): "split",
    B(32): "cut",
    HIT - 60: "sort",
    HIT: "neg",
    B(38): "sort",
    B(40): "zoom",
    B(42): "cut",
    B(44): "split",
    B(48) - 9: "sort",
    B(50) - 9: "bars",
    B(52) - 9: "thr",
    B(54) - 9: "bars",
    B(56) - 9: "sort",
    B(58) - 9: "thr",
    B(60) - 9: "bars",
    B(62) - 9: "sort",
    B(64) - 9: "bars",
    B(68): "split",
    CARD: "drop",
}
twitches = {
    **{
        B(b): (s, 12)
        for b, s in (
            (8, 1.2),
            (10, 0.7),
            (12, 0.6),
            (14, 0.8),
            (16, 0.5),
            (18, 0.7),
            (19, 0.6),
            (22, 1.1),
            (24, 0.8),
            (26, 0.6),
            (28, 0.7),
            (30, 0.7),
            (31, 0.5),
            (32, 0.8),
            (33, 0.5),
            (38, 0.8),
            (40, 0.5),
            (44, 1),
            (68, 1.1),
            (70, 0.5),
            (72, 1.3),
            (76, 0.6),
        )
    },
    **{B(b): (0.55, 9) for b in range(48, 66, 2)},
    HIT: (2.2, 34),
}
ss = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
PATH = {"site": [("scroll-0", 210), ("scroll-3.5", 210), ("scroll-7", 198)]}
if TALL:
    PATH["site"] = [("tall-" + c, n) for c, n in PATH["site"]]
cache = {}


def raw(clip, n):
    if clip in PATH:
        n = min(n, sum(c for _, c in PATH[clip]) - 1)
    for part, count in PATH.get(clip, [(clip, 10**9)]):
        if n < count:
            clip = part
            break
        n -= count
    key = (clip, n)
    if key not in cache:
        k = 24
        p = subprocess.run(
            [
                "ffmpeg",
                "-v",
                "error",
                "-ss",
                f"{max(0, n - 0.4) / 60:.5f}",
                "-i",
                f"out/clips/{clip}.mp4",
                "-frames:v",
                str(k),
                "-f",
                "rawvideo",
                "-pix_fmt",
                "bgr24",
                "-",
            ],
            capture_output=True,
        ).stdout
        a = np.frombuffer(p, np.uint8).reshape(-1, *((H, W) if clip.startswith("tall-") else (SH, SW)), 3)
        if not len(a):
            return raw(clip, n - 1)
        if len(cache) > 170:
            [cache.pop(q) for q in list(cache)[:60]]
        for i, x in enumerate(a):
            cache.setdefault((clip, n + i), x)
    return cache[key]


def warp(x, zoom=1, dx=0, dy=0, cx=0.5, cy=0.5):
    if zoom == 1 and not dx and not dy:
        return x
    m = np.float32([[zoom, 0, W / 2 - zoom * cx * W + dx], [0, zoom, H / 2 - zoom * cy * H + dy]])
    return cv2.warpAffine(
        x,
        m,
        (W, H),
        flags=cv2.INTER_CUBIC if zoom > 1.2 else cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REFLECT_101,
    )


# 4:5: shot start -> keys of (seconds of the shot 0..1, scale over the height, centre x). Under 1 the ship fits and black continues above and below.
REFRAME = {
    B(8): ((0, 0.66, 0.47), (1, 0.66, 0.50)),
    B(10): ((0, 1.55, 0.30), (1, 1.55, 0.38)),
    B(11): ((0, 0.66, 0.50), (1, 0.66, 0.51)),
    B(12): ((0, 0.66, 0.51), (1, 0.66, 0.51)),
    B(14): ((0, 1.7, 0.56), (1, 1.7, 0.62)),
    B(15): ((0, 0.66, 0.51), (1, 0.66, 0.51)),
    B(16): ((0, 0.66, 0.51), (1, 0.68, 0.51)),
    B(18): ((0, 1.5, 0.62), (1, 1.5, 0.72)),
    B(19): ((0, 0.78, 0.5), (1, 0.78, 0.5)),
    B(20): ((0, 0.80, 0.5), (0.45, 1, 0.53), (1, 1, 0.54)),
    B(24): ((0, 1, 0.30), (1, 1, 0.40)),
    B(27): ((0, 1.12, 0.42), (1, 1.12, 0.46)),
    B(28): ((0, 1, 0.74), (1, 1, 0.62)),
    B(31): ((0, 1.25, 0.62), (1, 1.25, 0.56)),
    B(32): ((0, 1.25, 0.5), (1, 1.3, 0.5)),
    HIT - 60: ((0, 1, 0.42), (0.8, 1, 0.46), (1, 1, 0.48)),
    HIT + 15: ((0, 1, 0.48), (1, 1, 0.44)),
    B(38): ((0, 1.2, 0.36), (1, 1.2, 0.32)),
    B(40): ((0, 1.5, 0.575), (1, 1.4, 0.57)),
    B(68): ((0, 0.915, 0.508), (1, 0.915, 0.508)),
    CARD: ((0, 0.915, 0.508), (1, 0.915, 0.508)),
}


def reframe(x, i, f):
    keys = REFRAME.get(
        SHOTS[i][0],
        ((0, max(1, SHOTS[i][4][0] * 0.8), 0.326 if SHOTS[i][1:3] == ("circles", 66) else SHOTS[i][4][1]),)
        * 2,
    )
    u = min(1, max(0, (f - SHOTS[i][0]) / (STARTS[i + 1] - SHOTS[i][0])))
    k = [q[0] + 1e-9 * j for j, q in enumerate(keys)]
    z, cx = np.interp(u, k, [q[1] for q in keys]), np.interp(u, k, [q[2] for q in keys])
    cy = SHOTS[i][4][2]
    s = z * H / SH
    h = 0.5 / z
    cy = 0.5 if z <= 1 else min(max(cy, h), 1 - h)
    dark = SHOTS[i][1] == "born" and z < 1
    m = np.float32([[s, 0, W / 2 - s * cx * SW], [0, s, H / 2 - s * cy * SH]])
    y = cv2.warpAffine(
        x,
        m,
        (W, H),
        flags=cv2.INTER_CUBIC,
        borderMode=cv2.BORDER_CONSTANT if dark else cv2.BORDER_REFLECT_101,
    )
    if dark:
        top = (H - s * SH) / 2
        r = np.arange(H, dtype=np.float32)
        y = y * ss(np.minimum(r - top, H - top - r) / (0.16 * s * SH))[:, None, None]
    y = y.astype(np.float32)
    return np.clip(y * 1.35 - cv2.GaussianBlur(y, (0, 0), 1.6) * 0.35, 0, 1)


def base(i, f):
    """Shot i at film frame f, also a little before and after its own frames."""
    at, clip, src, speed, (z, cx, cy) = SHOTS[i]
    p = max(0, src + (f - at) * speed)
    n = int(p)
    q = p - n
    x = raw(clip, n).astype(np.float32) / 255
    if clip in ("site", "name") and 0.1 < q:
        x = x * (1 - q) + raw(clip, n + 1).astype(np.float32) / 255 * q
    if TALL and clip != "site":
        x = reframe(x, i, f)
    if at == CARD:
        return card(x, f - at)
    if z > 1 and not TALL:
        h = 0.5 / z
        x = warp(x, z * (1 + 0.0012 * (f - at)), 0, 0, min(max(cx, h), 1 - h), min(max(cy, h), 1 - h))
        x = np.clip(x * 1.45 - cv2.GaussianBlur(x, (0, 0), 2.2) * 0.45, 0, 1)
    return x


def letters():
    from PIL import Image, ImageDraw, ImageFont

    big, small = (
        ImageFont.truetype("../public/fonts/social-unbounded-900.ttf", 94 if TALL else 132),
        ImageFont.truetype("../public/fonts/social-space-grotesk-500.ttf", 58),
    )
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    parts = [("matteodante", (246, 240, 228)), (".", (255, 92, 40)), ("it", (246, 240, 228))]
    x = (W - sum(d.textlength(t, big) for t, _ in parts)) / 2
    y = H // 2 + 50
    d.text((W / 2, y - (150 if TALL else 195)), "visit", (246, 240, 228), small, anchor="ms")
    for t, c in parts:
        d.text((x, y), t, c, big, anchor="ls")
        x += d.textlength(t, big)
    a = np.asarray(im, np.float32) / 255
    return a[..., 2::-1], a[..., 3:]


TEXT = []


def card(x, d):
    """The last picture: the hole, dimmed, behind the address."""
    if not TEXT:
        TEXT.extend(letters())
    x = cv2.GaussianBlur(warp(x, (1 if TALL else 1.22) + 0.0004 * d, 0, 0, 0.5, 0.5), (0, 0), 3) * 0.30
    c, a = TEXT
    return x * (1 - a) + c * a


grey = lambda x: cv2.cvtColor(x, cv2.COLOR_BGR2GRAY)
three = lambda g: cv2.merge([g, g, g])


def sweep(x, dx, dy, n=9):
    """Blur of a camera that moves by dx, dy while the shutter is open."""
    k = int(max(abs(dx), abs(dy)))
    if k < 3:
        return x
    s = cv2.resize(x, (W // 2, H // 2), interpolation=cv2.INTER_AREA) if k > 40 else x
    r = s.shape[1] / W
    k = max(3, int(k * r)) | 1
    y = cv2.blur(s, (k, 1) if abs(dx) > abs(dy) else (1, k), borderType=cv2.BORDER_REFLECT_101)
    return cv2.resize(y, (W, H)) if s is not x else y


def radial(x, amount):
    y = x.copy()
    n = 8
    for i in range(1, n):
        y += warp(x, 1 + amount * i / n)
    return y / n


def smear(x, t, seed, right=True):
    """Every row stops at an edge of its own and drags that pixel to the side."""
    r = np.random.default_rng(seed)
    rows = (
        np.repeat(r.normal(0, 1, H // 6 + 1), 6)[:H] * 90
        + np.repeat(r.normal(0, 1, H // 54 + 1), 54)[:H] * 130
        + r.normal(0, 18, H)
    )
    edge = np.clip(W * (1 - t) + rows, 4, W - 1).astype(np.float32)
    X = np.broadcast_to(np.arange(W, dtype=np.float32), (H, W))
    X = np.minimum(X, edge[:, None])
    Y = np.broadcast_to(np.arange(H, dtype=np.float32)[:, None], (H, W))
    x = x if right else x[:, ::-1]
    y = cv2.remap(np.ascontiguousarray(x), X.astype(np.float32), Y.astype(np.float32), cv2.INTER_LINEAR)
    return y if right else y[:, ::-1]


def slices(x, amount, seed):
    r = np.random.default_rng(seed)
    y = x.copy()
    a = 0
    while a < H:
        b = min(H, a + int(r.integers(18, 150)))
        if r.random() < 0.6:
            y[a:b] = np.roll(x[a:b], int(r.normal(0, amount)), 1)
        a = b
    return y


ink = lambda x: three(np.clip((grey(x) - 0.24) * 9, 0, 1)) * 0.92
negative = lambda x: (1 - np.clip(x * 1.15, 0, 1)) * np.float32([0.86, 0.84, 0.80])


def rgb(x, d):
    d = int(round(d))
    if not d:
        return x
    y = x.copy()
    a, b = (2, 0) if d > 0 else (0, 2)
    d = abs(d)
    y[:, d:, a] = x[:, :-d, a]
    y[:, :-d, b] = x[:, d:, b]
    return y


def frame(f):
    i = int(np.searchsorted(STARTS, f, "right")) - 1
    x = None
    near = [c for c in cuts if c - 8 <= f < c + 8]
    if near:
        c = min(near, key=lambda c: abs(c - f))
        k = cuts[c]
        d = f - c
        j = int(np.searchsorted(STARTS, c, "right")) - 1
        same = c not in STARTS
        old, new = (j, j) if same else (j - 1, j)
        A = lambda: base(old, f)
        Z = lambda: base(new, f)
        if k == "split" and -2 <= d < 4:
            if d < 0:
                x = A()
                x[: H // 2] = 0.02
            elif d < 2:
                x = Z()
                x[H // 2 :] = np.float32([0.80, 0.84, 0.86])
            else:
                x = Z()
                x[H // 2 :] = A()[H // 2 :]
        elif k == "bars" and -2 <= d < 4:
            x = base(new, f)
            s = [H // 2, -H // 2][(d // 2) % 2] if d < 2 else 0
            y = np.roll(x, s, 0)
            x = y
            x[(H // 2 - 5) : (H // 2 + 5)] = 0.85 if d < 2 else x[(H // 2 - 5) : (H // 2 + 5)]
            x = rgb(x, 10)
        elif k == "drop" and 0 <= d < 7:
            x = (
                negative(warp(A(), 1.25))
                if d < 2
                else ink(warp(A(), 1.6))
                if d < 4
                else radial(warp(A(), 2.2), 0.3)
            )
        elif k == "neg" and 0 <= d < 2:
            x = negative(Z())
        elif k == "neg" and 2 <= d < 4:
            x = ink(Z())
        elif k == "thr" and 0 <= d < 4:
            x = ink(warp(Z(), 1.12 if d < 2 else 1))
        elif k == "sort" and -5 <= d < 0:
            x = smear(A(), ss((d + 6) / 6) * 0.92, c + d // 2)
        elif k == "sort" and 0 <= d < 4:
            x = smear(Z(), 0.75 * (1 - d / 4) ** 1.5, c + d // 2 + 50, False)
        elif k == "whip" and -6 <= d < 6:
            u = lambda q: 4 * q**3 if q < 0.5 else 1 - (2 - 2 * q) ** 3 / 2
            p = u((d + 6.5) / 12)
            v = (u(min(1, (d + 7) / 12)) - u(max(0, (d + 6) / 12))) * W
            q = int(p * W)
            a, z = A(), Z()
            x = np.concatenate([a, z], 1)[:, q : q + W]
            x = sweep(np.ascontiguousarray(x), v * 1.1, 0)
        elif k == "zoom" and -6 <= d < 7:
            if d < 0:
                q = ((d + 7) / 7) ** 2.2
                x = radial(warp(A(), 1 + 1.1 * q), 0.32 * q)
            else:
                q = (1 - d / 7) ** 2.4
                x = radial(warp(Z(), 1 + 0.55 * q), 0.28 * q)
    if x is None:
        x = base(i, f)
    jolt = [(f - c, *twitches[c], c) for c in twitches if 0 <= f - c < twitches[c][1]]
    if jolt:
        d, s, n, c = jolt[-1]
        r = np.random.default_rng(c * 7 + d // 2)
        e = (1 - d / n) ** 1.6 * s
        dx, dy = r.normal(0, 26) * e, r.normal(0, 20) * e
        x = warp(x, 1 + 0.055 * e + abs(r.normal(0, 0.02)) * e, dx, dy)
        x = sweep(x, dx * 1.3, 0)
        x = rgb(x, 13 * e * r.choice([-1, 1]))
        if s >= 0.7 and d < 6 and r.random() < 0.6:
            x = slices(x, 60 * e, c + d // 2)
        x = x * (1 + 0.32 * e * np.exp(-d / 3) + r.normal(0, 0.06) * e)
    return (np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8)


def clips(ids):
    for i in ids:
        a, b = STARTS[i], STARTS[i + 1]
        e = subprocess.Popen(
            [
                "ffmpeg",
                "-v",
                "error",
                "-y",
                "-f",
                "rawvideo",
                "-pix_fmt",
                "bgr24",
                "-s",
                f"{W}x{H}",
                "-r",
                "60",
                "-i",
                "-",
                "-vf",
                "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "12",
                "-colorspace",
                "bt709",
                "-color_primaries",
                "bt709",
                "-color_trc",
                "bt709",
                f"{OUT}/{i + 1:02d}.mp4",
            ],
            stdin=subprocess.PIPE,
        )
        for f in range(a, b):
            e.stdin.write(frame(f).tobytes())
        e.stdin.close()
        assert e.wait() == 0


if __name__ == "__main__":
    mode, *rest = sys.argv[1:]
    if mode == "still":
        T = [
            cv2.putText(
                cv2.resize(frame(int(f)), (480, 480 * H // W), interpolation=cv2.INTER_AREA),
                f,
                (8, 480 * H // W - 8),
                0,
                0.6,
                (0, 255, 0),
                1,
            )
            for f in rest
        ]
        n = 7 if TALL else 4
        while len(T) % n:
            T.append(np.zeros_like(T[0]))
        cv2.imwrite("out/cut-still.png", np.vstack([np.hstack(T[i : i + n]) for i in range(0, len(T), n)]))
    if mode == "clips":
        from concurrent.futures import ProcessPoolExecutor

        os.makedirs(OUT, exist_ok=True)
        size = lambda i: STARTS[i + 1] - STARTS[i]
        todo = sorted(range(len(SHOTS)), key=lambda i: -size(i))
        todo = [int(r) - 1 for r in rest] or todo
        with ProcessPoolExecutor(9) as p:
            list(p.map(clips, [[i] for i in todo]))
        json.dump([[STARTS[i], size(i)] for i in range(len(SHOTS))], open(f"{OUT}/cut.json", "w"))
        print(len(SHOTS), "shots", END, "frames")
