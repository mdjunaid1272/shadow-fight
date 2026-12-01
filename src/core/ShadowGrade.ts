/**
 * The "shadow ability" colour treatment seen in all three reference videos: the scene desaturates and cools for a moment while a
 * shadow art plays, then returns. This is the pure timing envelope (0 = normal, 1 = full treatment); Game applies it as an eased
 * CSS colour filter on the canvas, so it costs nothing in the 3D scene.
 */
export const GRADE_IN = 0.12;   // seconds to reach full effect
export const GRADE_OUT = 0.5;   // seconds to fade back

/** Envelope at `t` seconds after the move started, for a treatment that holds at full strength for `hold` seconds. */
export function shadowGradeAmount(t: number, hold: number): number {
  if (t < 0) return 0;
  const ease = (x: number) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  if (t < GRADE_IN) return ease(t / GRADE_IN);
  if (t < GRADE_IN + hold) return 1;
  return 1 - ease((t - GRADE_IN - hold) / GRADE_OUT);
}

/** Total duration of the treatment, after which the filter should be removed. */
export const shadowGradeDuration = (hold: number): number => GRADE_IN + hold + GRADE_OUT;

/** CSS filter for a treatment strength 0..1: desaturate, slightly darker and cooler. Empty string when off. */
export function shadowGradeFilter(amount: number): string {
  if (amount < 0.01) return '';
  return `saturate(${(1 - 0.65 * amount).toFixed(3)}) brightness(${(1 - 0.12 * amount).toFixed(3)}) contrast(${(1 + 0.08 * amount).toFixed(3)}) hue-rotate(${(-14 * amount).toFixed(1)}deg)`;
}
