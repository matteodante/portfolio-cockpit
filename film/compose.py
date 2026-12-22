# Joins the looks of the ship into one shot: edges -> clay -> unfinished render, tile by tile -> render -> the real game.
#   python compose.py still <frame...> | clip
# Frames count from the start of the shot (60 a second). The game's frames come from out/clips/birth.mp4.
import json, subprocess, sys
import numpy as np
from PIL import Image

W, H = 1920, 1080
TILE = 120
rng = np.random.default_rng(3)
ss = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
load = lambda look, f: (
    np.asarray(Image.open(f"out/birth/{look}/{f:04d}.png").convert("RGB"), np.float32) / 255
)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
CLAY = (84, 122)  # frames the edges take to become clay, nose to tail (film 5.4 to 6.0)
NOISE = (180, 208)  # tiles of unfinished render (film 7.0)
DONE = (210, 270)  # tiles that converge, one every 2.5 frames like the sound (film 7.5 to 8.5)
LIGHT = (356, 402)  # the hole lights the game's world (film 10.0 is frame 360)
cols, rows = W // TILE, H // TILE
order = sorted(
    ((r, c) for r in range(rows) for c in range(cols)),
    key=lambda q: np.hypot(q[1] - cols / 2 + 0.5, (q[0] - rows / 2 + 0.5) * 1.2) + rng.random() * 1.3,
)
rank = np.empty((rows, cols))
[rank.__setitem__(q, i / (len(order) - 1)) for i, q in enumerate(order)]
big = np.kron(rank, np.ones((TILE, TILE)))
ORANGE = np.array([1, 0.42, 0.12], np.float32)
birth = json.load(open("out/birth.json"))


def hole(f):
    """Where the hole is on the screen."""
    x = birth["frames"][min(len(birth["frames"]) - 1, f * 4)]
    eye, to = np.array(x[:3]), np.array(x[3:6])
    z = to - eye
    z /= np.linalg.norm(z)
    r = np.cross(z, [0, 1, 0])
    r /= np.linalg.norm(r)
    u = np.cross(r, z)
    p = -eye
    k = H / 2 / np.tan(np.radians(x[6]) / 2)
    d = p @ z
    return W / 2 + k * (p @ r) / d, H / 2 - k * (p @ u) / d


def brackets(img, f, a, b):
    """The corners Blender draws around the tiles it is working on."""
    now = (f - a) / (b - a)
    for i, (r, c) in enumerate(order):
        q = i / (len(order) - 1)
        if not 0 < q - now < 0.055:
            continue
        x, y, L = c * TILE, r * TILE, 20
        for X, sx in ((x + 2, 1), (x + TILE - 4, -1)):
            for Y, sy in ((y + 2, 1), (y + TILE - 4, -1)):
                x0, x1 = sorted((X, X + sx * L))
                y0, y1 = sorted((Y, Y + sy * L))
                img[Y : Y + 2, x0 : x1 + 2] = ORANGE
                img[y0 : y1 + 2, X : X + 2] = ORANGE


def frame(f, game):
    if f < CLAY[0]:
        return load("wire", f)
    if f <= CLAY[1] + 2:
        p = np.asarray(Image.open(f"out/birth/pos/{f:04d}.png"), np.float32) / 65535
        wire, clay = load("wire", f), load("clay", f)
        edge = 1.02 - 1.0 * ss((f - CLAY[0]) / (CLAY[1] - CLAY[0]))
        d = p - edge + (np.sin(yy * 0.021) + np.sin(yy * 0.0077 + 2)) * 0.006
        ship = p > 0.02
        m = np.where(ship, ss(d / 0.02 + 0.5), ss((f - CLAY[0]) / (CLAY[1] - CLAY[0])))[..., None]
        glow = np.where(ship, np.exp(-np.abs(d) / 0.014), 0)[..., None] * (0 if f > CLAY[1] else 1)
        return wire * (1 - m) + clay * m + glow * ORANGE * 0.9
    if f < NOISE[0]:
        return load("clay", f)
    if f <= DONE[1] + 4:
        clay, noise, done = load("clay", min(f, 275)), load("noise", min(f, 275)), load("render", f)
        a = (big < (f - NOISE[0]) / (NOISE[1] - NOISE[0]))[..., None]
        b = (big < (f - DONE[0]) / (DONE[1] - DONE[0]))[..., None]
        img = np.where(b, done, np.where(a, noise, clay)).copy()
        brackets(img, f, *NOISE)
        brackets(img, f, *DONE)
        return img
    if f < LIGHT[0]:
        return load("render", f)
    if f <= LIGHT[1]:
        cx, cy = hole(f)
        r = np.hypot(xx - cx, (yy - cy) * 1.05)
        k = (f - LIGHT[0]) / (LIGHT[1] - LIGHT[0])
        edge = 60 + 1750 * k**1.7
        ang = np.arctan2(yy - cy, xx - cx)
        soft = 90 + 160 * k
        d = edge * (1 + 0.035 * np.sin(ang * 3 + f * 0.05) + 0.02 * np.sin(ang * 7 - f * 0.07)) - r
        m = ss(d / soft + 0.5)[..., None]
        glow = np.exp(-((d / (soft * 0.55)) ** 2))[..., None] * (1 - k) ** 0.8
        lit = load("render", f) * (1 + 0.5 * np.exp(-np.maximum(-d, 0) / 260)[..., None] * (1 - k))
        return lit * (1 - m) + game * m + glow * np.array([1, 0.5, 0.2], np.float32) * 0.55
    return game


def games(first=0):
    p = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", "out/clips/birth.mp4", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        stdout=subprocess.PIPE,
    )
    f = first
    while (b := p.stdout.read(W * H * 3)) and len(b) == W * H * 3:
        yield f, np.frombuffer(b, np.uint8).reshape(H, W, 3).astype(np.float32) / 255
        f += 1


START = 340  # the first frame in out/clips/birth.mp4
END = 450


def one(job):
    f, g = job
    return (
        (
            np.clip(frame(f, None if g is None else g.astype(np.float32) / 255), 0, 1) * 255
            + np.random.default_rng(f).random((H, W, 1), np.float32)
        )
        .clip(0, 255)
        .astype(np.uint8)
    ).tobytes()


def jobs():
    g = games(START)
    cur = (-1, None)
    for f in range(END):
        while f >= LIGHT[0] and cur[0] < f:
            cur = next(g)
        yield f, (None if f < LIGHT[0] else (cur[1] * 255 + 0.5).astype(np.uint8))


if __name__ == "__main__":
    if sys.argv[1] == "still":
        want = [int(x) for x in sys.argv[2:]]
        g = dict((f, i) for f, i in games(START) if f in want) if max(want) >= LIGHT[0] else {}
        for f in want:
            Image.fromarray((np.clip(frame(f, g.get(f)), 0, 1) * 255).astype(np.uint8)).save(
                f"out/stills/compose-{f:04d}.jpg", quality=93
            )
    else:
        from concurrent.futures import ProcessPoolExecutor
        from collections import deque

        enc = subprocess.Popen(
            [
                "ffmpeg",
                "-v",
                "error",
                "-y",
                "-f",
                "rawvideo",
                "-pix_fmt",
                "rgb24",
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
                "fast",
                "-crf",
                "10",
                "-g",
                "15",
                "-colorspace",
                "bt709",
                "-color_primaries",
                "bt709",
                "-color_trc",
                "bt709",
                "-color_range",
                "tv",
                "out/clips/born.mp4",
            ],
            stdin=subprocess.PIPE,
        )
        with ProcessPoolExecutor(5) as pool:
            q = deque()
            for j in jobs():
                q.append(pool.submit(one, j))
                if len(q) > 10:
                    enc.stdin.write(q.popleft().result())
            while q:
                enc.stdin.write(q.popleft().result())
        enc.stdin.close()
        enc.wait()
        print("born", END)
