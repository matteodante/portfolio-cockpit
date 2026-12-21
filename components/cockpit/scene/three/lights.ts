import * as THREE from 'three/webgpu'
import {
  DISK_AXIS,
  HORIZON,
} from '@/components/cockpit/scene/blackhole/blackhole-config'

type LightsBundle = {
  /** Primary radial glow from the accretion disc — pulse via `setDiskGlow`. */
  diskLight: THREE.PointLight
  /** Cool "photon ring" kicker that picks out silhouette highlights. */
  ringLight: THREE.PointLight
  /** Apply a [0..1] pulse multiplier to the disc + ring glow. */
  setDiskGlow(pulse: number, position: THREE.Vector3, home?: number): void
  dispose(): void
}

const DISK_COLOR = 0xffbb88
const RING_COLOR = 0xc7d4ff

// Linear falloff (decay=1) so the disc-lit side of every planet picks up
// a warm rim even at ~95u away, balanced against the neutral sky fill.
const DISK_BASE = 155
const DISK_AMPL = 24
const RING_BASE = 60
const RING_AMPL = 18

export function createLights(scene: THREE.Scene): LightsBundle {
  // Neutral, shadowless fill preserves material colour on the night side.
  // Reuse the existing light budget: no shadow maps or extra light passes.
  const ambient = new THREE.AmbientLight(0xc3d1e6, 0.12)
  const skyFill = new THREE.HemisphereLight(0xf2f4ff, 0x697b94, 0.49)

  // Cold counter-rim (a distant cold star) so silhouettes stay readable
  // on the BH-shadowed side.
  const rim = new THREE.DirectionalLight(0xd7e6ff, 0.68)
  rim.position.set(-45, 65, -110)

  // Accretion-disc PointLight at the origin. `distance: 0` + `decay: 1`
  // gives linear falloff with no hard cutoff — the warm rim reaches
  // every planet in the scene.
  const diskLight = new THREE.PointLight(DISK_COLOR, DISK_BASE, 0, 1)

  // Cool accent slightly above the disc axis — picks out the photon-ring
  // side the shader renders blueish.
  const ringLight = new THREE.PointLight(RING_COLOR, RING_BASE, 0, 1)
  ringLight.position.set(0, 2.5, 0)

  const all = [ambient, skyFill, rim, diskLight, ringLight]
  const axis = new THREE.Vector3(...DISK_AXIS).normalize()
  const normalDisk = diskLight.color.clone()
  const hotDisk = new THREE.Color(0xff481c)
  const hotRing = new THREE.Color(0xff9b54)
  const normalRim = rim.color.clone()
  const polarRim = new THREE.Color(0x71dcff)
  const normalRing = ringLight.color.clone()
  const polarRing = new THREE.Color(0x62ffd7)
  for (const l of all) {
    l.layers.enableAll()
    scene.add(l)
  }

  return {
    diskLight,
    ringLight,
    setDiskGlow(pulse, position, home = 0) {
      const p = Math.max(0, Math.min(1, pulse))
      // Let the cold sky fill fall away in the inner system. The warm
      // kicker tracks the approaching, Doppler-bright edge of the disk.
      const close =
        1 -
        THREE.MathUtils.smoothstep(position.length(), 2 * HORIZON, 13 * HORIZON)
      ambient.intensity = 0.12 * (1 - 0.93 * close)
      skyFill.intensity = 0.49 * (1 - 0.96 * close)
      diskLight.intensity =
        (DISK_BASE + p * DISK_AMPL + home * 138) * (1 - 0.55 * close)
      diskLight.color.lerpColors(normalDisk, hotDisk, close)
      ringLight.intensity = RING_BASE + p * RING_AMPL + home * 285
      ringLight.color
        .lerpColors(normalRing, polarRing, home)
        .lerp(hotRing, close)
      if (close > 0) {
        ringLight.position
          .crossVectors(axis, position)
          .normalize()
          .multiplyScalar(2.4 * HORIZON * close)
        ringLight.position.y += 2.5 + close * 3
      } else {
        ringLight.position.set(-80 * home, 2.5 + 70 * home, 0)
      }
      rim.color.lerpColors(normalRim, polarRim, home)
      rim.intensity = 0.68 * (1 - 0.98 * close + home)
      rim.position.set(-45 + home * 110, 65, -110)
    },
    dispose() {
      for (const l of all) scene.remove(l)
    },
  }
}
