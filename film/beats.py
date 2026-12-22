# Tempo, first beat and energy per bar of a track: python beats.py out/beats/262.mp3 [bpm]
import subprocess, sys
import numpy as np
from scipy import signal

f = sys.argv[1]
SR = 48000
x = np.frombuffer(
    subprocess.run(
        ["ffmpeg", "-v", "error", "-i", f, "-f", "f32le", "-ac", "1", "-ar", "48000", "-"],
        capture_output=True,
    ).stdout,
    np.float32,
)
bp = lambda lo, hi: signal.sosfiltfilt(signal.butter(4, [lo, hi], "band", fs=SR, output="sos"), x)
hop = 240
e = {
    n: np.sqrt(np.add.reduceat(b**2, np.arange(0, len(b), hop)) / hop + 1e-12)
    for n, b in (("low", bp(35, 110)), ("mid", bp(200, 2500)), ("high", bp(5000, 14000)))
}
o = {n: np.maximum(np.diff(20 * np.log10(v + 1e-3), prepend=-60), 0) for n, v in e.items()}
on = o["high"] + o["mid"] + o["low"]
T = np.arange(len(on)) * hop / SR
best = max(
    (
        (abs(np.sum(on * np.exp(-2j * np.pi * T * b / 60 * 2))), b)
        for b in np.arange(
            float(sys.argv[3]) if len(sys.argv) > 3 else 120,
            float(sys.argv[4]) if len(sys.argv) > 4 else 155,
            0.01,
        )
    )
)
bpm = float(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[2] != "0" else best[1]
ph = np.angle(np.sum(on * np.exp(-2j * np.pi * T * bpm / 60 * 2)))
first = (-ph / (2 * np.pi) * 60 / bpm / 2) % (30 / bpm)
print(f, f"{len(x) / SR:.2f} s", "bpm", round(bpm, 2), "eighth phase", round(first, 3))
s = np.argsort(-o["low"])[:400]
k = sorted(T[i] for i in range(1, len(T) - 1) if o["low"][i] > 9 and e["low"][min(i + 4, len(T) - 1)] > 0.05)
g = []
for a in k:
    if not g or a - g[-1] > 0.12:
        g.append(a)
print("low hits", [round(float(a), 2) for a in g if a < 50])
bar = 240 / bpm
print("bar  time   low   mid  high")
for b in range(int(min(len(x) / SR, 75) / bar)):
    i = slice(int((first + b * bar) * SR / hop), int((first + (b + 1) * bar) * SR / hop))
    print(
        f"{b:3d} {first + b * bar:6.2f}",
        *(f"{20 * np.log10(np.sqrt(np.mean(e[n][i] ** 2))):6.1f}" for n in ("low", "mid", "high")),
    )
