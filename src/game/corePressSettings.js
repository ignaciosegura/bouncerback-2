// Tunable values of the core press animation: the core shrinks while it's pressed, so the player
// sees it reacts even when the press does nothing. Explained in "Visual feedback" in
// docs/graphical-specs.md. Change them here and reload.
export const CORE_PRESS_SETTINGS = Object.freeze({
  // Core radius while pressed, as a fraction of its normal radius (e.g. 0.9 is 90%)
  PRESSED_SCALE: 0.9,
  // Seconds the core takes to shrink from its normal radius to the pressed one (linear)
  PRESS_SECONDS: 0.25,
  // Seconds the core takes to grow back from the pressed radius to its normal one (linear)
  RELEASE_SECONDS: 0.1
})
