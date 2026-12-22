/** Monotone cubic through [t, value]: never turns back, still at both ends. */
export function pchip(keys) {
  const x = keys.map((k) => k[0]),
    y = keys.map((k) => k[1]),
    n = x.length,
    h = x.slice(1).map((v, i) => v - x[i]),
    d = h.map((v, i) => (y[i + 1] - y[i]) / v)
  const m = x.map((_, i) => {
    if (i === 0 || i === n - 1 || d[i - 1] * d[i] <= 0) return 0
    const a = 2 * h[i] + h[i - 1],
      b = h[i] + 2 * h[i - 1]
    return (a + b) / (a / d[i - 1] + b / d[i])
  })
  return (t) => {
    t = Math.max(x[0], Math.min(x[n - 1], t))
    let i = 0
    while (i < n - 2 && t > x[i + 1]) i++
    const u = (t - x[i]) / h[i],
      v = 1 - u
    return (
      y[i] * (1 + 2 * u) * v * v +
      m[i] * h[i] * u * v * v +
      y[i + 1] * u * u * (3 - 2 * u) -
      m[i + 1] * h[i] * u * u * v
    )
  }
}
