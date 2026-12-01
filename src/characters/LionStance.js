// Fixed-step posture shared by the player's body, first-person paws and patrols.
export const LION_RAISE_SECONDS = 0.46;
export const LION_READY_HOLD = 0.72;
export const LION_STOW_SECONDS = 0.38;

export class LionStance {
  constructor() {
    this.reset();
  }

  reset() {
    this.phase = 0;
    this.ready = 0;
    this.hold = 0;
  }

  advance(dt, engage, canRise = true) {
    if (!canRise) this.hold = 0;
    else if (engage) this.hold = LION_READY_HOLD;
    else this.hold = Math.max(0, this.hold - dt);

    this.phase = this.hold > 0
      ? Math.min(1, this.phase + dt / LION_RAISE_SECONDS)
      : Math.max(0, this.phase - dt / LION_STOW_SECONDS);
    this.ready = this.phase * this.phase * (3 - 2 * this.phase);
  }

  get walkMultiplier() {
    return 1.30 + (0.62 - 1.30) * this.ready;
  }
}
