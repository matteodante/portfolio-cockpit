// Tuning values for the player controller. Kept as a dedicated module so
// the physics functions stay pure and easy to tweak.

// Flight
export const ACCEL_FLY = 40
export const VMAX_FLY = 30
export const VMAX_SHIP = 48
export const DRAG_TANG = 0.978
export const TURN_RATE_FLY = 1.64

// Walking on a planet
export const WALK_SPEED = 2.25
export const RUN_MULT = 1.6
// The scaled suit covers about 0.76 world units from heel to heel.
export const STRIDE_RATE = Math.PI / 0.76
export const TURN_RATE_LANDED = 2.4

// Land / takeoff transition
export const LAND_GAP = 1.2
export const LAND_VEL_MAX = 12
export const LAND_DIST_EXTRA = 14
export const TAKEOFF_CLEARANCE = 2.5
export const TRANS_DURATION = 0.75

// Collision margin
export const COLLISION_EXTRA = 1.5

// Black hole gravity & death
// Pull kicks in when the player is within BH_GRAV_RADIUS of the origin;
// acceleration magnitude follows BH_GRAV_STRENGTH / d^2. At or inside
// BH_DEATH_RADIUS the player is captured. Rocks only stun the pilot.
export const BH_GRAV_STRENGTH = 420
export const BH_GRAV_RADIUS = 80
export const BH_DEATH_RADIUS = 5

// Active simulation seconds: the pilot can steer again before another hit.
export const STUN_DURATION = 1.65
export const IMPACT_GRACE = 1.2
export const BOARD_RANGE = 12
export const SHIP_CLEARANCE = 5.3
export const CRASH_SPEED = 14
export const EJECTION_DURATION = 2.15
export const WINDSHIELD_TIME = 0.045

// Death + respawn
export const DEATH_DURATION = 3
export const RESPAWN_POS: readonly [number, number, number] = [0, 0, -114]
