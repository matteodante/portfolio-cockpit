export type QualityPreset = 'low' | 'mid' | 'high'

export type SceneQuality = {
  preset: QualityPreset
  /** Hard cap for renderer + RenderPipeline pixel ratio. Lowering this is the
   *  single biggest fragment-cost saving on retina/high-DPR displays. */
  dprMax: number
  /** Maximum drawing-buffer pixel budget for this tier. Prevents high-DPR
   *  phones, tablets and 4K/Retina displays from raymarching millions of
   *  excess fragments, and ensures runtime downgrades scale resolution even
   *  on 1x-DPR displays. */
  maxPixels: number
  /** Integration steps per visible branch of the curved ray. */
  gasSamples: number
  /** Turbulence octave tier inside the accretion raymarch (0 = low, 1 = mid, 2 = high). */
  gasDetail: 0 | 1 | 2
}

export const QUALITY_PRESETS: Record<QualityPreset, SceneQuality> = {
  low: {
    preset: 'low',
    dprMax: 1,
    maxPixels: 925_000,
    gasSamples: 13,
    gasDetail: 0,
  },
  mid: {
    preset: 'mid',
    dprMax: 1.5,
    maxPixels: 1_150_000,
    gasSamples: 17,
    gasDetail: 1,
  },
  high: {
    preset: 'high',
    dprMax: 2,
    maxPixels: 3_000_000,
    gasSamples: 33,
    gasDetail: 2,
  },
}

// If even low cannot sustain a playable frame rate, keep the same ray paths
// and sample count but reduce the 3D buffer. DOM controls stay full resolution.
export const REDUCED_RESOLUTION: SceneQuality = {
  ...QUALITY_PRESETS.low,
  dprMax: 0.8,
  maxPixels: 450_000,
}

const TIER_ORDER: readonly QualityPreset[] = ['high', 'mid', 'low']
const MIN_BUDGET_DPR = 0.75

type NavigatorHint = Navigator & {
  deviceMemory?: number
  connection?: {
    saveData?: boolean
  }
}

/** Compute the effective pixel ratio bounded by device DPR, the preset's
 *  `dprMax`, and the preset's total fragment budget `maxPixels`. */
export function resolvePixelRatio(
  quality: SceneQuality,
  width: number,
  height: number,
  devicePixelRatio = 1
): number {
  const dpr = Math.max(
    1,
    Number.isFinite(devicePixelRatio) ? devicePixelRatio : 1
  )
  const capped = Math.min(dpr, quality.dprMax)
  const area = width * height
  if (!(area > 0 && Number.isFinite(area))) return capped
  const budgetDpr = Math.sqrt(quality.maxPixels / area)
  const floor = quality.dprMax < 1 ? 0.5 : MIN_BUDGET_DPR
  return Math.min(capped, Math.max(floor, budgetDpr))
}

export function hasQualityOverride(): boolean {
  if (typeof window === 'undefined') return false
  const override = new URLSearchParams(window.location.search).get('quality')
  return override === 'low' || override === 'mid' || override === 'high'
}

/** Initial preset: honours explicit `?quality=low|mid|high`, otherwise picks
 *  `low` for Save-Data / very low-memory devices, `mid` for touch-primary
 *  phones/tablets or low-core CPUs so high-DPR mobile and integrated GPUs
 *  do not start overloaded, and `high` for capable desktops. The adaptive
 *  monitor in the scene loop still downgrades runtime when measured fps stays
 *  below threshold. */
export function getInitialQuality(): SceneQuality {
  if (typeof window === 'undefined') return QUALITY_PRESETS.high
  const override = new URLSearchParams(window.location.search).get('quality')
  if (override === 'low' || override === 'mid' || override === 'high') {
    return QUALITY_PRESETS[override]
  }
  const nav =
    typeof navigator !== 'undefined' ? (navigator as NavigatorHint) : undefined
  if (nav?.connection?.saveData) return QUALITY_PRESETS.low
  if (typeof nav?.deviceMemory === 'number' && nav.deviceMemory <= 3) {
    return QUALITY_PRESETS.low
  }
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  const minDim = Math.min(window.innerWidth || 0, window.innerHeight || 0)
  const compactTouch =
    minDim > 0 && minDim <= 820 && (nav?.maxTouchPoints ?? 0) > 0
  const lowCoreCount =
    typeof nav?.hardwareConcurrency === 'number' &&
    nav.hardwareConcurrency > 0 &&
    nav.hardwareConcurrency <= 4
  if (coarsePointer || compactTouch || lowCoreCount) {
    return QUALITY_PRESETS.mid
  }
  return QUALITY_PRESETS.high
}

/** Returns the next-lower tier, or null when already at the lowest. */
export function nextLowerPreset(current: QualityPreset): QualityPreset | null {
  const idx = TIER_ORDER.indexOf(current)
  if (idx === -1) {
    throw new Error(`Unknown quality preset: ${current}`)
  }
  if (idx === TIER_ORDER.length - 1) return null
  return TIER_ORDER[idx + 1] ?? null
}
