import { AnimationController, IDX_ROOTY, IDX_ROOTZ, JOINTS, POSE_SIZE, type Joint, type Pose } from './AnimationController';

/**
 * Layered animation on top of the pose controller.
 *
 *   BASE  (always)  - the clip the fight state asks for; owns every joint, the tilt and the crossfade.
 *   UPPER           - torso, head, both arms. Guard / weapon hand while the legs do something else.
 *   LOWER           - hips, both legs and the root height / forward shift. Footwork under a guard.
 *   FULL BODY       - a clip with priority >= FULL (attacks, reactions, jumps, knockdowns, specials) switches the
 *                     layers off, so incompatible full-body poses are never mixed.
 *
 * Each layer has its own AnimationController (own crossfade) sharing the base clip table, and a weight that eases
 * toward 0/1, so a layer fades in and out instead of popping. Combat timing never reads this: the simulation owns
 * attack frames and hitboxes, the layers only decide how the body looks.
 */
export type LayerName = 'upper' | 'lower';
export interface LayerRequest { clip: string; frame: number }
export interface LayerPlan { base: LayerRequest; upper?: LayerRequest; lower?: LayerRequest }

const idx = (js: Joint[]): number[] => js.flatMap((j) => { const i = JOINTS.indexOf(j) * 3; return [i, i + 1, i + 2]; });
export const UPPER_MASK = idx(['torso', 'head', 'shL', 'shR', 'elL', 'elR']);
export const LOWER_MASK = [...idx(['hips', 'hpL', 'hpR', 'knL', 'knR']), IDX_ROOTY, IDX_ROOTZ];

/** Clip priorities: higher wins. A layer is only allowed while the base clip's priority is below FULL. */
export const PRIORITY = { LOCOMOTION: 0, GUARD: 1, FULL: 2, REACTION: 3, DOWN: 4 } as const;
const GUARD_CLIPS = new Set(['BLOCK', 'PARRY', 'CROUCH']);
const LOCO_CLIPS = new Set(['IDLE', 'IDLE_B', 'WALK', 'BACKWARD', 'RUN', 'LAND']);
const DOWN_CLIPS = new Set(['LAUNCH', 'KNOCKDOWN', 'DEFEAT', 'GETUP', 'VICTORY']);
export function clipPriority(clip: string): number {
  if (LOCO_CLIPS.has(clip)) return PRIORITY.LOCOMOTION;
  if (GUARD_CLIPS.has(clip)) return PRIORITY.GUARD;
  if (DOWN_CLIPS.has(clip)) return PRIORITY.DOWN;
  if (clip.startsWith('HIT_') || clip === 'STAGGER') return PRIORITY.REACTION;
  return PRIORITY.FULL; // attacks, jump/fall, dodge: full-body
}

export class LayeredAnimator {
  readonly base: AnimationController;
  private upperC = new AnimationController();
  private lowerC = new AnimationController();
  private w = { upper: 0, lower: 0 };
  private last: { upper?: LayerRequest; lower?: LayerRequest } = {};
  readonly output: Pose = new Float32Array(POSE_SIZE);
  /** Fade time of a layer in/out (seconds). */
  fade = 0.1;

  constructor(base: AnimationController) {
    this.base = base;
    this.upperC.shareClips(base); this.lowerC.shareClips(base); // one clip table; clips registered later are seen too
  }

  weight(l: LayerName): number { return this.w[l]; }

  update(dt: number, plan: LayerPlan): Pose {
    const base = this.base.update(dt, plan.base.clip, plan.base.frame);
    const compatible = clipPriority(plan.base.clip) < PRIORITY.FULL;
    // layers keep evaluating (mirroring base when unused) so their crossfades start from a sensible pose
    // while a layer fades out it keeps playing its last clip, so only its weight changes (no second crossfade underneath)
    const uReq = plan.upper ?? (this.w.upper > 0 ? this.last.upper : undefined), lReq = plan.lower ?? (this.w.lower > 0 ? this.last.lower : undefined);
    if (plan.upper) this.last.upper = plan.upper; if (plan.lower) this.last.lower = plan.lower;
    const up = this.upperC.update(dt, uReq?.clip ?? plan.base.clip, uReq?.frame ?? plan.base.frame);
    const lo = this.lowerC.update(dt, lReq?.clip ?? plan.base.clip, lReq?.frame ?? plan.base.frame);
    const step = dt / Math.max(0.001, this.fade);
    this.w.upper = approach(this.w.upper, compatible && plan.upper ? 1 : 0, step);
    this.w.lower = approach(this.w.lower, compatible && plan.lower ? 1 : 0, step);
    this.output.set(base);
    if (this.w.upper > 0) blend(this.output, up, UPPER_MASK, ease(this.w.upper));
    if (this.w.lower > 0) blend(this.output, lo, LOWER_MASK, ease(this.w.lower));
    return this.output;
  }
}

const approach = (v: number, target: number, step: number) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));
const ease = (t: number) => t * t * (3 - 2 * t);
function blend(out: Pose, src: Pose, mask: number[], k: number): void {
  for (const i of mask) out[i] += (src[i] - out[i]) * k;
}
