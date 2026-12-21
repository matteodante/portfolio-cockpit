// The HUD and the game share a single input controller.
export const COCKPIT_EVENT_JUMP = 'cockpit:jump' as const
export const COCKPIT_EVENT_VEHICLE = 'cockpit:vehicle' as const
export const COCKPIT_EVENT_MOVE = 'cockpit:move' as const

export type MoveButton = 'left' | 'right' | 'forward' | 'back'
export type MoveEvent = CustomEvent<{ button: MoveButton; down: boolean }>

export function setMoveButton(button: MoveButton, down: boolean) {
  window.dispatchEvent(
    new CustomEvent(COCKPIT_EVENT_MOVE, { detail: { button, down } })
  )
}
