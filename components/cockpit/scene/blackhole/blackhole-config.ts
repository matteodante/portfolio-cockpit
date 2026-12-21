import { BH_DEATH_RADIUS } from '@/components/cockpit/scene/player/player-constants'

// Use the capture boundary as one Schwarzschild radius. The apparent
// shadow is larger than the horizon, even for a distant observer.
export const HORIZON = BH_DEATH_RADIUS
export const CRITICAL_IMPACT = (3 * Math.sqrt(3)) / 2
export const SHADOW_RADIUS = HORIZON * CRITICAL_IMPACT
// Emitting radii in Schwarzschild units, orbital rate at the inner edge.
export const DISK_AXIS = [-0.085, 1, -0.068] as const
export const DISK_INNER = 3
export const DISK_OUTER = 10.5
export const DISK_POWER = 2.45
export const DISK_SPEED = 0.79
// Strength of the weak-field vertex lens and limit of the orbit table.
export const LENS_STRENGTH = 2.36
export const LENS_OUTER = 4.9
