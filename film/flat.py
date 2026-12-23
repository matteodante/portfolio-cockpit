# The drawn subjects of the opening, with the arc of arcs.py: python flat.py crt postmark radar -> out/arcs/<name>/####.png
import os, sys
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont
from concurrent.futures import ProcessPoolExecutor

W, H, N = 1920, 2400, 45
R, CX, CY = 1536, W / 2, H / 2 + 1536
Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
RAD = np.hypot(X - CX, Y - CY)
ANG = np.arctan2(X - CX, CY - Y)
font = lambda n, s: ImageFont.truetype(f"../public/fonts/social-{n}.ttf", s)
BLACK, GROT = "unbounded-900", "space-grotesk-500"
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
line = lambda d, w: 1 - sm(w - 1, w + 1, np.abs(d))
blur = lambda x, s: cv2.GaussianBlur(x, (0, 0), s)


def ring_text(items, radius, size, name=BLACK):
    """Letters along the arc: (angle, text) pairs, the text centred on the angle."""
    f = font(name, size)
    im = np.zeros((H, W), np.float32)
    for a0, s in items:
        w = [f.getlength(c) for c in s]
        a = a0 - sum(w) / 2 / radius
        for c, k in zip(s, w):
            t = a + k / 2 / radius
            a += k / radius
            x, y = CX + radius * np.sin(t), CY - radius * np.cos(t)
            if not (-size < x < W + size and -size < y < H + size) or c == " ":
                continue
            g = Image.new("L", (size * 3, size * 3))
            ImageDraw.Draw(g).text((size * 1.5, size * 1.5), c, 255, f, anchor="mm" if c in "·•-" else "ms")
            m = cv2.getRotationMatrix2D((size * 1.5, size * 1.5), -np.degrees(t), 1)
            m[:, 2] += (x - size * 1.5, y - size * 1.5)
            im = np.maximum(
                im, cv2.warpAffine(np.asarray(g, np.float32) / 255, m, (W, H), flags=cv2.INTER_CUBIC)
            )
    return im


def crt(f):
    """The glass of an old monitor from a few centimetres: only the red and the blue phosphors burn."""
    r = np.random.default_rng(3)
    inside = sm(-4, 4, R - RAD)
    depth = np.clip((R - RAD) / 900, 0, 1)
    v = inside * (0.16 + 1.0 * np.exp(-depth * 9))
    rows = ((RAD - 0) // 64).astype(int)
    for k in range(int(R - 1200) // 64, R // 64):  # rings of bits that run under the arc
        bits = r.random(400) < 0.45
        cell = ((ANG + 2 + f * 0.0012 * (1 if k % 2 else -1.6)) * R / 62).astype(int) % 400
        on = (rows == k) & (RAD < R - 70)
        v = np.where(on, v + bits[cell] * 0.75 * np.exp(-depth * 1.6), v)
    v = blur(v.astype(np.float32), 9) + 0.35 * blur(v.astype(np.float32), 60)
    v *= 0.86 + 0.14 * np.sin(Y / H * 6.28 * 1.5 - f * 0.35)
    pw, ph = 30, 84
    col = (X // pw).astype(int)
    y = Y + (col // 3 % 2) * ph / 2
    dx, dy = np.abs(X % pw - pw / 2) / (pw * 0.36), np.abs(y % ph - ph / 2) / (ph * 0.43)
    slot = np.exp(-(dx**4)) * np.exp(-(dy**10))
    cx, cy = (
        (X // pw * pw + pw / 2).astype(np.float32),
        np.clip((y // ph) * ph + ph / 2 - (col // 3 % 2) * ph / 2, 0, H - 1).astype(np.float32),
    )
    lit = 0.55 * cv2.remap(v, cx, cy, cv2.INTER_LINEAR) + 0.45 * v
    o = np.zeros((H, W, 3), np.float32)
    for c, g in ((2, 0.80), (1, 0.16), (0, 1.25)):
        o[..., c] = slot * lit * g * (col % 3 == {2: 0, 1: 1, 0: 2}[c])
    o = o * 1.9
    o += blur(o, 14) * 0.9 + blur(o, 70) * 0.7
    o += np.maximum(o - 0.75, 0).sum(2, keepdims=True) * 0.25
    return 1 - np.exp(-1.55 * o)


def paper(seed, scale=1.0):
    r = np.random.default_rng(seed)
    n = sum(
        blur(r.standard_normal((H, W)).astype(np.float32), s) * s * k
        for s, k in ((1.2, 0.5), (4, 0.35), (30, 0.4), (150, 0.8))
    )
    return n * scale


def postmark(f):
    """A postmark on red paper; every five frames the stamp falls again."""
    k = f // 5
    r = np.random.default_rng(40 + k)
    turn = r.normal(0, 0.006) + 0.05
    ink = np.zeros((H, W), np.float32)
    for q, w in ((R - 14, 14), (R - 46, 4), (R - 330, 7)):
        ink = np.maximum(ink, line(RAD - q, w))
    per = 2 * np.pi / 5
    ink = np.maximum(
        ink,
        ring_text(
            [(turn + i * per / 1.5 - 0.0, "MINIFORM · PARIS · 1888 ·"[:8]) for i in range(-2, 3)],
            R - 246,
            150,
        ),
    )
    ink = np.maximum(
        ink, ring_text([(turn + (i + 0.5) * per / 1.5, "·") for i in range(-3, 3)], R - 192, 150)
    )
    y0 = CY - R + 470
    for i in range(12):
        yy = y0 + i * 74 + 22 * np.sin(X / 118 + i * 0.2 + 1)
        ink = np.maximum(ink, line(Y - yy, 9) * (RAD < R - 370))
    g = paper(7)
    wear = sm(-0.9, 0.55, paper(90 + k) * 0.8 + 0.5 * g + 0.35)
    ink = blur(ink, 1.3) * wear
    light = 1 + 0.045 * g + 0.10 * (0.5 - Y / H) - 0.35 * (np.hypot(X / W - 0.42, Y / H - 0.4)) ** 2
    red = np.float32([0.075, 0.075, 0.80]) * light[..., None]
    return red * (1 - 0.93 * ink[..., None]) + np.float32([0.03, 0.012, 0.03]) * ink[..., None]


def radar(f):
    """The site's own chart: five places around the hole."""
    cream, orange = np.float32([0.86, 0.93, 0.97]), np.float32([0.14, 0.36, 1.0])
    a = ANG + 0.0035 * f
    m = np.zeros((H, W), np.float32)
    o = np.zeros((H, W), np.float32)
    m = np.maximum(m, line(RAD - R, 5))
    for q, k in ((R - 260, 0.45), (R - 560, 0.35), (R - 900, 0.3)):
        m = np.maximum(m, line(RAD - q, 1.8) * k)
    for step, L, w, k in ((np.pi / 360, 26, 1.6, 0.6), (np.pi / 72, 58, 3, 0.95)):
        d = (a / step - np.round(a / step)) * step * RAD
        m = np.maximum(m, line(d, w) * (RAD < R - 14) * (RAD > R - 14 - L) * k)
    d = (a / (np.pi / 12) - np.round(a / (np.pi / 12))) * (np.pi / 12) * RAD
    m = np.maximum(m, line(d, 1.5) * (RAD < R - 90) * 0.28)
    pos = [
        (-0.0035 * f + (i - 2) * 0.42 + 0.16, n)
        for i, n in enumerate(["CONTACT", "SKILLS", "PROJECTS", "ABOUT", "EXPERIENCE"])
    ]
    m = np.maximum(m, ring_text(pos, R - 176, 58, GROT))
    s = -0.62 + f * 0.030
    q = s - ANG
    sweep = np.where((q > 0) & (q < 0.7), (1 - q / 0.7) ** 2.2, 0) * (RAD < R) * 0.42
    o = np.maximum(o, line(q * RAD, 3) * (RAD < R))
    for t, rr, z in ((-0.17, R - 420, 15), (0.13, R - 330, 22), (0.02, R - 700, 13), (0.29, R - 640, 17)):
        t = t - 0.0035 * f
        x, y = CX + rr * np.sin(t), CY - rr * np.cos(t)
        hot = 0.35 + 0.65 * np.exp(-max(0, s - t) * 5) * (s > t)
        r = np.hypot(X - x, Y - y)
        o = np.maximum(o, (1 - sm(z - 1, z + 1, r)) * hot)
        o = np.maximum(o, line(r - z * 2.4, 2) * hot)
    p = m[..., None] * cream * 0.92 + (o + sweep)[..., None] * orange
    p += np.float32([0.052, 0.036, 0.030]) + (RAD < R)[..., None] * np.float32([0.020, 0.018, 0.02])
    return p + 0.5 * blur(p, 6) * (p > 0) + 0.55 * blur(p, 45)


def one(a):
    n, f = a
    cv2.setNumThreads(2)
    x = globals()[n](f)
    os.makedirs(f"out/arcs/{n}", exist_ok=True)
    cv2.imwrite(
        f"out/arcs/{n}/{f:04d}.png",
        (np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8),
        [cv2.IMWRITE_PNG_COMPRESSION, 1],
    )


if __name__ == "__main__":
    frames = [20] if os.environ.get("TRY") else range(N)
    with ProcessPoolExecutor(6) as p:
        list(p.map(one, [(n, f) for n in sys.argv[1:] for f in frames]))
