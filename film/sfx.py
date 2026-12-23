# Track + effects: python sfx.py [music dB] [effects dB] -> mix.wav, bed.wav and fxonly.wav in OUT
# The track comes from tracks.json: TRACK=<name>, halcyon by default, with BPM and OUT as in cut.py.
import json, os, subprocess, sys
import numpy as np
from scipy import signal
from scipy.io import wavfile
import cut as film

SR = 48000
N = int(film.END / 60 * SR)
db = lambda x: 10 ** (x / 20)
rng = np.random.default_rng(11)
TRACK = json.load(open("tracks.json"))[os.environ.get("TRACK", "halcyon")]
beat = 60 / film.BPM
t = np.arange(N) / SR
out = np.zeros((2, N))
wet = np.zeros((2, N))
unit = lambda x: x / np.max(np.abs(x))
flt = lambda x, k, f: signal.sosfilt(signal.butter(2, f, k, fs=SR, output="sos"), x)


def put(x, at, level, pan=0.0, send=None):
    x = (
        np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)]) * 1.2
        if x.ndim == 1
        else x
    )
    s = int(at * SR)
    a = max(0, -s)
    s = max(0, s)
    n = min(x.shape[1] - a, N - s)
    if n <= 0:
        return
    out[:, s : s + n] += x[:, a : a + n] * db(level)
    if send is not None:
        wet[:, s : s + n] += x[:, a : a + n] * db(level + send)


q = lambda d: np.arange(int(d * SR)) / SR


def shutter(p=1.0):
    x = np.zeros(int(0.16 * SR))
    for at, g in ((0, 1), (0.031, 0.7)):
        u = q(0.09)
        y = (
            flt(rng.standard_normal(len(u)), "band", [1800 * p, 9000]) * np.exp(-u / 0.006)
            + 0.6 * np.sin(2 * np.pi * 1250 * p * u) * np.exp(-u / 0.009)
            + 0.7 * np.sin(2 * np.pi * 210 * u) * np.exp(-u / 0.014)
        )
        i = int(at * SR)
        x[i : i + len(y)] += y * g
    return unit(x)


def boom(d=1.1, f0=130, f1=42):
    u = q(d)
    f = f1 + (f0 - f1) * np.exp(-u / 0.045)
    return unit(
        np.tanh(1.8 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.exp(-u / (d / 4))
        + 0.35 * flt(rng.standard_normal(len(u)), "low", 2500) * np.exp(-u / 0.03)
    )


def whoosh(up=0.22, down=0.2, lo=350, hi=5200):
    n = int((up + down) * SR)
    u = np.arange(n) / SR
    e = np.where(u < up, (u / up) ** 2.4, np.exp(-(u - up) / (down / 4)))
    c = lo * (hi / lo) ** np.where(u < up, u / up, 1 - 0.5 * (u - up) / down)
    x = rng.standard_normal((2, n))
    y = np.zeros((2, n))
    L = 1024
    w = np.hanning(L)
    for i in range(0, n - L, L // 2):
        f = np.fft.rfftfreq(L, 1 / SR)
        g = np.exp(-((np.log2((f + 1) / c[i + L // 2]) / 0.8) ** 2))
        y[:, i : i + L] += np.fft.irfft(np.fft.rfft(x[:, i : i + L] * w) * g, L)
    return y / np.max(np.abs(y)) * e


def glitch(d=0.11):
    """Digital stutter: a tone and noise held in steps."""
    n = int(d * SR)
    x = np.zeros(n)
    i = 0
    while i < n:
        m = int(rng.uniform(0.006, 0.022) * SR)
        u = np.arange(min(m, n - i)) / SR
        f = rng.choice([420, 840, 1300, 2600, 3900])
        x[i : i + len(u)] = (
            np.sign(np.sin(2 * np.pi * f * u)) * 0.5
            + np.repeat(rng.standard_normal(len(u) // 9 + 1), 9)[: len(u)] * 0.6
        ) * rng.choice([0, 0.5, 1], p=[0.2, 0.4, 0.4])
        i += m
    return unit(flt(x, "band", [350, 7500])) * np.linspace(1, 0.4, n)


def riser(d):
    u = q(d)
    k = u / d
    x = whoosh(d * 0.98, d * 0.02 + 0.03, 300, 8000)[:, : len(u)]
    tone = np.sin(2 * np.pi * np.cumsum(180 * 2 ** (2 * k)) / SR) * k**3 * 0.25
    x[:, : len(tone)] += tone[: x.shape[1]]
    return x


S = lambda f: f / 60


def tick(p=1.0):
    """The cut of the opening: dry, short, a little higher each time."""
    u = q(0.07)
    y = flt(rng.standard_normal(len(u)), "band", [2200 * p, 11000]) * np.exp(-u / 0.004)
    return unit(
        y
        + 0.8 * np.sin(2 * np.pi * 185 * p * u) * np.exp(-u / 0.012)
        + 0.25 * np.sin(2 * np.pi * 2100 * p * u) * np.exp(-u / 0.006)
    )


T = [S(s[0]) for s in film.SHOTS]
kinds = [s[1] for s in film.SHOTS]
for i, k in enumerate(kinds):
    prev = kinds[i - 1] if i else ""
    if k == "arc":
        put(tick(1 + 0.012 * (i % 24)), T[i], -9 if i else -5, 0.22 * (-1) ** i, -14)
    elif k == "clip" and prev != "born" and T[i] != S(film.HIT):
        put(whoosh(0.16, 0.24, 250, 3200), T[i] - 0.16, -13, 0, -10)
at = lambda b: S(film.B(b))
for b, g in (
    (0, -10),
    (film.BORN, -9),
    (film.BORN + 2, -8),
    (film.FLIGHT, -6),
    (44, -4),
    (film.PLAY + 0.5, -7),
    (film.CARD, -5),
    (film.CARD + 2, -8),
):
    put(boom(1.3), at(b), g, 0, -8)
put(riser(4 * beat), at(film.BORN - 4), -17)
# the ship: a pencil of light, a studio lamp, three banks of lamps, the engines
born = at(film.BORN)
for i in range(26):
    u = q(0.05)
    put(
        np.sin(2 * np.pi * 2600 * 1.03**i * u) * np.exp(-u / 0.008),
        born + 1.7 * beat * (i + rng.random() * 0.6) / 26,
        -27,
        rng.uniform(-0.6, 0.6),
        -4,
    )
put(riser(1.6 * beat), born, -19)
for i in range(3):
    put(boom(0.45, 150, 62), at(film.BORN + 4) + S(14 * i), -7, (-0.35, 0, 0.35)[i], -2)
    put(shutter(0.7), at(film.BORN + 4) + S(14 * i), -12, (-0.35, 0, 0.35)[i], -4)
fire = at(film.BORN + 6)
put(boom(1.4, 110, 38), fire, -5, 0, -6)
u = q(2 * beat + 0.12)
e = np.minimum(1, u / 0.03) * (0.45 + 0.55 * (u / u[-1]) ** 2) * np.interp(u, [0, 2 * beat, u[-1]], [1, 1, 0])
put(np.stack([unit(flt(rng.standard_normal(len(u)), "band", [70, 900])) * e for _ in (0, 1)]), fire, -13)
put(riser(2 * beat), S(film.HIT) - 2 * beat, -10)
put(riser(2 * beat), at(42), -12)
put(whoosh(0.5, 0.9, 160, 2600), at(44) - 0.42, -7, 0, -6)  # the turn around him
for i in range(4):  # the words of the title
    put(tick(0.8 + 0.1 * i), at(42) + 1.47 + 0.09 * i, -15, -0.4, -10)
put(shutter(1.1), at(film.PLAY), -9, -0.4, -10)
put(riser(1.2 * beat), at(film.PLAY + 0.3), -13)
put(whoosh(0.4, 0.9, 200, 6000), at(50.9) - 0.4, -8, 0, -6)  # through the letters
SOFT = -4  # dB: the passages between the projects stay under the music
for i in range(8):
    b = film.FIRST + film.BAR * i
    p = 0.35 * (-1) ** i
    if i:
        put(whoosh(0.3, 0.3, 260, 5200), at(b) - 0.33, -10 + SOFT, 0, -8)
    put(boom(0.7, 120, 46), at(b), -9 + SOFT, 0, -8)
    put(glitch(0.09), at(b), -19 + SOFT, p)
    for k in (1, 2):
        put(tick(0.9 + 0.12 * k), at(b + k), -17 + SOFT, -p, -10)
put(whoosh(0.7, 0.8, 120, 1500), at(85.4), -12, 0, -6)
put(boom(1.2, 90, 40), at(86.3), -8, 0, -4)  # the boots on the Moon
h = S(film.HIT)
u = q(0.5)
put(boom(1.8, 170, 36), h, -1, 0, -4)
put(
    np.round(unit(flt(rng.standard_normal(len(u)), "band", [200, 1800])) * 7) / 7 * np.exp(-u / 0.06),
    h,
    -6,
    0,
    -8,
)
for i in range(22):  # the glass
    f = rng.choice([1900, 2700, 4300, 6100]) * rng.uniform(0.93, 1.07)
    u = q(0.3)
    put(
        np.sin(2 * np.pi * f * u) * np.exp(-u / rng.uniform(0.02, 0.07)),
        h + 0.03 + 0.4 * rng.random() ** 2,
        -23,
        rng.uniform(-0.7, 0.7),
        -6,
    )
n = int(1.6 * SR)
room = rng.standard_normal((2, n)) * np.exp(-np.arange(n) / (0.28 * SR))
room = flt(room, "band", [200, 6000])
room /= np.sqrt((room**2).sum(1, keepdims=True))
out += np.stack([signal.fftconvolve(wet[c], room[c])[:N] for c in (0, 1)])
speed = film.BPM / TRACK["bpm"]
raw = subprocess.run(
    ["ffmpeg", "-v", "error", "-i", TRACK["file"], "-f", "f32le", "-ac", "2", "-ar", "48000", "-"],
    capture_output=True,
).stdout
whole = np.frombuffer(raw, np.float32).reshape(-1, 2).T.astype(float)
if abs(speed - 1) > 1e-4:
    p = np.arange(0, whole.shape[1] - 1, speed)
    whole = np.array([np.interp(p, np.arange(whole.shape[1]), c) for c in whole])
music = np.zeros((2, N))
L = int(0.006 * SR)
for a, b, at in TRACK["parts"]:  # bars a..b of the film play the track from bar `at`
    s0, n = int(a * 4 * beat * SR), min(int((b - a) * 4 * beat * SR) + L, N - int(a * 4 * beat * SR))
    o = int((TRACK["first"] / speed + at * 4 * beat) * SR) - (L if a else 0)
    s0 -= L if a else 0
    k = whole[:, max(0, o) : o + n].copy()
    w = np.ones(k.shape[1])
    w[:L] = np.linspace(0, 1, L) if a else 1
    w[-L:] = np.linspace(1, 0, L)
    music[:, s0 : s0 + k.shape[1]] += k * w
thin = signal.sosfilt(
    signal.butter(4, 420, "high", fs=SR, output="sos"), music, axis=1
)  # no bass before the two drops
for a, b in TRACK["thin"]:
    m = np.interp(t, [a * 4 * beat - 0.004, a * 4 * beat, b * 4 * beat - 0.004, b * 4 * beat], [0, 1, 1, 0])
    music = music * (1 - m) + thin * m * 1.15
end = (film.CARD + 4) * beat
music = music * np.interp(t, [0, end - 0.004, end + 0.02, N / SR], [1, 1, 0, 0])
tail = music[:, int((end - beat) * SR) : int(end * SR)]
echo = signal.fftconvolve(tail, room[:, : int(1.4 * SR)], axes=1) * 1.6
e = int((end - beat) * SR)
n = min(echo.shape[1], N - e)
echo = echo[:, :n] * np.interp(np.arange(n) / SR, [0, beat * 0.9, beat], [0, 0, 1])
music[:, e : e + n] += echo
env = np.sqrt(signal.sosfilt(signal.butter(1, 12, fs=SR, output="sos"), (out**2).mean(0)).clip(0))
duck = 1 - 0.4 * np.clip(env / db(-14), 0, 1)  # the track makes room for the big hits
MUSIC, FX = (float(x) for x in (sys.argv[1:3] if len(sys.argv) > 2 else (0, 6)))
mix = music * duck * db(MUSIC) + out * db(FX)
from scipy.ndimage import minimum_filter1d, uniform_filter1d


def limit(x, ceiling=-4):
    p = np.maximum(np.abs(signal.resample_poly(x, 4, 1, axis=1)).max(0).reshape(-1, 4).max(1), 1e-9)
    w = int(0.003 * SR)
    g = uniform_filter1d(minimum_filter1d(np.minimum(1, db(ceiling) / p), 2 * w + 1), w)
    y = np.empty(N)
    a = 1.0
    rel = np.exp(-1 / (0.09 * SR))
    for i in range(N):
        a = min(g[i], 1 - (1 - a) * rel)
        y[i] = a
    return x * y, y


def lufs(x):
    wavfile.write(f"{film.OUT}/tmp-lufs.wav", SR, x.T.astype(np.float32))
    r = subprocess.run(
        [
            "ffmpeg",
            "-hide_banner",
            "-i",
            f"{film.OUT}/tmp-lufs.wav",
            "-af",
            "ebur128=peak=true",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
    ).stderr
    s = r[r.rindex("Summary:") :].split()
    return float(s[s.index("I:") + 1]), float(s[s.index("Peak:") + 1])


drive = -14 - lufs(mix)[0]
for _ in range(2):
    y, g = limit(mix * db(drive))
    l = lufs(y)
    drive += -14 - l[0]
y, g = limit(mix * db(drive))
print(
    "LUFS, peak",
    lufs(y),
    f"drive {drive:.1f} dB, limiter {20 * np.log10(g.min()):.1f} dB at most, over 3 dB for {100 * np.mean(g < 0.71):.1f} %",
)
for name, x in (("mix", y), ("fxonly", out * db(FX + drive)), ("bed", music * db(MUSIC + drive))):
    wavfile.write(f"{film.OUT}/{name}.wav", SR, (np.clip(x.T, -1, 1) * 2147483000).astype(np.int32))
