import { afterEach, describe, expect, test } from 'bun:test'
import {
  getInitialQuality,
  nextLowerPreset,
  QUALITY_PRESETS,
  REDUCED_RESOLUTION,
  resolvePixelRatio,
} from '@/lib/utils/scene-quality'

const savedWindow = globalThis.window
const savedNavigator = globalThis.navigator

function setEnv(
  win: Partial<Window> | undefined,
  nav?: Record<string, unknown>
) {
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: win,
  })
  if (nav !== undefined) {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: nav,
    })
  }
}

afterEach(() => {
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: savedWindow,
  })
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: savedNavigator,
  })
})

describe('nextLowerPreset', () => {
  test('high → mid', () => {
    expect(nextLowerPreset('high')).toBe('mid')
  })

  test('mid → low', () => {
    expect(nextLowerPreset('mid')).toBe('low')
  })

  test('low → null (already lowest)', () => {
    expect(nextLowerPreset('low')).toBeNull()
  })

  test('throws on unknown preset', () => {
    // @ts-expect-error — testing the runtime guard against an invalid value
    expect(() => nextLowerPreset('ultra')).toThrow(/Unknown quality preset/)
  })
})

describe('QUALITY_PRESETS', () => {
  test('every preset matches its key', () => {
    for (const [key, preset] of Object.entries(QUALITY_PRESETS)) {
      expect(preset.preset).toBe(key as typeof preset.preset)
    }
  })

  test('higher tiers have higher dprMax and maxPixels', () => {
    expect(QUALITY_PRESETS.high.dprMax).toBeGreaterThan(
      QUALITY_PRESETS.mid.dprMax
    )
    expect(QUALITY_PRESETS.mid.dprMax).toBeGreaterThan(
      QUALITY_PRESETS.low.dprMax
    )
    expect(QUALITY_PRESETS.high.maxPixels).toBeGreaterThan(
      QUALITY_PRESETS.mid.maxPixels
    )
    expect(QUALITY_PRESETS.mid.maxPixels).toBeGreaterThan(
      QUALITY_PRESETS.low.maxPixels
    )
  })

  test('each tier increases the integration budget along the light path', () => {
    const { low, mid, high } = QUALITY_PRESETS
    for (const preset of [low, mid, high])
      expect(Number.isInteger(preset.gasSamples)).toBe(true)
    expect(low.gasSamples).toBeGreaterThanOrEqual(13)
    expect(mid.gasSamples).toBeGreaterThan(low.gasSamples)
    expect(high.gasSamples).toBeGreaterThan(mid.gasSamples)
  })
})

describe('getInitialQuality', () => {
  test('defaults to high on desktop', () => {
    setEnv(
      {
        innerWidth: 1440,
        innerHeight: 900,
        location: { search: '' } as Location,
        matchMedia: () => ({ matches: false }) as MediaQueryList,
      },
      { maxTouchPoints: 0, deviceMemory: 8 }
    )
    expect(getInitialQuality()).toEqual(QUALITY_PRESETS.high)
  })

  test('starts at mid on coarse-pointer high-DPR phones', () => {
    setEnv(
      {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 3,
        location: { search: '' } as Location,
        matchMedia: (q) =>
          ({ matches: q === '(pointer: coarse)' }) as MediaQueryList,
      },
      { maxTouchPoints: 5 }
    )
    expect(getInitialQuality()).toEqual(QUALITY_PRESETS.mid)
  })

  test('starts at low on Save-Data or very low-memory devices', () => {
    setEnv(
      {
        innerWidth: 390,
        innerHeight: 844,
        location: { search: '' } as Location,
        matchMedia: () => ({ matches: true }) as MediaQueryList,
      },
      { maxTouchPoints: 5, connection: { saveData: true } }
    )
    expect(getInitialQuality()).toEqual(QUALITY_PRESETS.low)

    setEnv(
      {
        innerWidth: 390,
        innerHeight: 844,
        location: { search: '' } as Location,
        matchMedia: () => ({ matches: true }) as MediaQueryList,
      },
      { maxTouchPoints: 5, deviceMemory: 2 }
    )
    expect(getInitialQuality()).toEqual(QUALITY_PRESETS.low)
  })

  test('starts at mid on low-core desktops without UA sniffing', () => {
    setEnv(
      {
        innerWidth: 1920,
        innerHeight: 1080,
        location: { search: '' } as Location,
        matchMedia: () => ({ matches: false }) as MediaQueryList,
      },
      { maxTouchPoints: 0, deviceMemory: 8, hardwareConcurrency: 4 }
    )
    expect(getInitialQuality()).toEqual(QUALITY_PRESETS.mid)
  })

  test('explicit ?quality= override always wins even on mobile or Save-Data', () => {
    setEnv(
      {
        innerWidth: 390,
        innerHeight: 844,
        location: { search: '?quality=high' } as Location,
        matchMedia: () => ({ matches: true }) as MediaQueryList,
      },
      { maxTouchPoints: 5, deviceMemory: 2, connection: { saveData: true } }
    )
    expect(getInitialQuality()).toEqual(QUALITY_PRESETS.high)

    setEnv(
      {
        innerWidth: 1440,
        innerHeight: 900,
        location: { search: '?quality=low' } as Location,
        matchMedia: () => ({ matches: false }) as MediaQueryList,
      },
      { maxTouchPoints: 0, deviceMemory: 16 }
    )
    expect(getInitialQuality()).toEqual(QUALITY_PRESETS.low)
  })
})

describe('resolvePixelRatio', () => {
  test('keeps crisp 1.5x on high-DPR phones in mid and caps tablets/Retina desktops to pixel budget', () => {
    const phoneMid = resolvePixelRatio(QUALITY_PRESETS.mid, 390, 844, 3)
    expect(phoneMid).toBe(1.5)

    const tabletMid = resolvePixelRatio(QUALITY_PRESETS.mid, 820, 1180, 2)
    expect(tabletMid).toBeLessThan(1.5)
    expect(Math.round(820 * tabletMid * 1180 * tabletMid)).toBeLessThanOrEqual(
      QUALITY_PRESETS.mid.maxPixels + 1
    )

    const retinaHigh = resolvePixelRatio(QUALITY_PRESETS.high, 1440, 900, 2)
    expect(retinaHigh).toBeLessThan(2)
    expect(retinaHigh).toBeGreaterThan(1.4)
    expect(
      Math.round(1440 * retinaHigh * 900 * retinaHigh)
    ).toBeLessThanOrEqual(QUALITY_PRESETS.high.maxPixels + 1)
  })

  test('scales down 1x-DPR 1080p displays on downgrade without dropping below 0.75', () => {
    const high = resolvePixelRatio(QUALITY_PRESETS.high, 1920, 1080, 1)
    const mid = resolvePixelRatio(QUALITY_PRESETS.mid, 1920, 1080, 1)
    const low = resolvePixelRatio(QUALITY_PRESETS.low, 1920, 1080, 1)
    expect(high).toBe(1)
    expect(mid).toBeLessThan(high)
    expect(low).toBe(0.75)
  })

  test('a stalled low tier can reduce fill cost without dropping disk samples', () => {
    expect(REDUCED_RESOLUTION.gasSamples).toBe(QUALITY_PRESETS.low.gasSamples)
    expect(resolvePixelRatio(REDUCED_RESOLUTION, 390, 844, 3)).toBe(0.8)
    expect(resolvePixelRatio(REDUCED_RESOLUTION, 1366, 768)).toBeLessThan(0.7)
    expect(resolvePixelRatio(REDUCED_RESOLUTION, 3840, 2160)).toBe(0.5)
  })

  test('handles zero or invalid dimensions safely', () => {
    expect(resolvePixelRatio(QUALITY_PRESETS.mid, 0, 0, 3)).toBe(1.5)
    expect(resolvePixelRatio(QUALITY_PRESETS.low, 1280, 720, Number.NaN)).toBe(
      1
    )
  })
})
