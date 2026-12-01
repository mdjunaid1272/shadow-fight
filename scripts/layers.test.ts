import { AnimationController, JOINTS, POSE_SIZE, IDX_ROOTY } from '../src/characters/AnimationController';
import { LayeredAnimator, LOWER_MASK, UPPER_MASK, clipPriority, PRIORITY } from '../src/characters/AnimationLayers';
import { CHARACTERS } from '../src/characters/CharacterData';
import { registerClips } from '../src/characters/ProceduralClips';

let fails = 0;
const ok = (c: boolean, m: string) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const DT = 1 / 60;
const maxDiff = (a: Float32Array, b: Float32Array, mask: number[]) => mask.reduce((m, i) => Math.max(m, Math.abs(a[i] - b[i])), 0);
const run = (la: LayeredAnimator, n: number, plan: Parameters<LayeredAnimator['update']>[1] | ((i: number) => Parameters<LayeredAnimator['update']>[1])) => {
  let p = la.output; for (let i = 0; i < n; i++) p = la.update(DT, typeof plan === 'function' ? plan(i) : plan); return p;
};

for (const def of CHARACTERS) {
  const base = new AnimationController(); registerClips(base, def);
  const la = new LayeredAnimator(base);
  // reference poses from independent controllers
  const ref = (clip: string) => { const c = new AnimationController(); registerClips(c, def); let p = c.output; for (let i = 0; i < 90; i++) p = c.update(DT, clip, i); return p.slice(); };
  const block = ref('BLOCK'), walk = ref('WALK'), back = ref('BACKWARD');

  // masks are disjoint (a joint belongs to at most one layer) and cover only real joints
  ok(UPPER_MASK.every((i) => !LOWER_MASK.includes(i)), `${def.id}: upper and lower masks do not overlap`);

  // block + retreat: arms keep the BLOCK guard, legs follow BACKWARD
  const p = run(la, 90, (i) => ({ base: { clip: 'BLOCK', frame: i }, lower: { clip: 'BACKWARD', frame: i } }));
  const armJoints = UPPER_MASK;
  ok(maxDiff(p, block, armJoints) < 1e-3, `${def.id}: guard arms/torso stay in the BLOCK pose while the legs move`);
  const legIdx = LOWER_MASK.filter((i) => i < JOINTS.length * 3);
  const legsNowBack = maxDiff(p, back, legIdx);
  ok(la.weight('lower') === 1 && legsNowBack < 0.35, `${def.id}: legs follow the BACKWARD cycle (max diff ${legsNowBack.toFixed(2)} rad, includes base crossfade phase)`);
  ok(maxDiff(p, block, legIdx) > 0.1, `${def.id}: legs differ from the static block stance (footwork visible)`);

  // lower layer off again: the layer fades out smoothly (no pop) and the pose returns to the base
  let prev = la.output.slice(), worst = 0;
  for (let i = 0; i < 40; i++) { const q = la.update(DT, { base: { clip: 'BLOCK', frame: i } }); for (let j = 0; j < POSE_SIZE; j++) worst = Math.max(worst, Math.abs(q[j] - prev[j])); prev = q.slice(); }
  ok(la.weight('lower') === 0 && worst < 0.2, `${def.id}: lower layer fades out without a pop (worst step ${(worst * 57.3).toFixed(1)} deg/frame)`);
  ok(maxDiff(prev, block, [...Array(POSE_SIZE).keys()]) < 0.05, `${def.id}: after the fade the pose equals the plain BLOCK pose`);

  // priority: a full-body clip switches the layers off even if a layer is requested
  const la2 = new LayeredAnimator(base);
  run(la2, 30, (i) => ({ base: { clip: 'BLOCK', frame: i }, lower: { clip: 'WALK', frame: i } }));
  ok(la2.weight('lower') > 0.9, `${def.id}: layer is active under a guard`);
  const atk = Object.values(def.stats.attacks)[0].clip;
  run(la2, 20, (i) => ({ base: { clip: atk, frame: i }, lower: { clip: 'WALK', frame: i }, upper: { clip: 'BLOCK', frame: i } }));
  ok(la2.weight('lower') === 0 && la2.weight('upper') === 0, `${def.id}: an attack (full body) disables the layers`);
  ok(clipPriority('HIT_HEAD') === PRIORITY.REACTION && clipPriority('KNOCKDOWN') === PRIORITY.DOWN && clipPriority('BLOCK') === PRIORITY.GUARD && clipPriority('WALK') === PRIORITY.LOCOMOTION && clipPriority(atk) === PRIORITY.FULL, `${def.id}: clip priorities classify correctly`);

  // upper layer isolation: legs never change when only the upper layer is active
  const la3 = new LayeredAnimator(base);
  const p3 = run(la3, 60, (i) => ({ base: { clip: 'IDLE', frame: i }, upper: { clip: 'BLOCK', frame: i } }));
  const idle = ref('IDLE');
  ok(maxDiff(p3, block, UPPER_MASK) < 0.02 && maxDiff(p3, idle, legIdx) < 0.08, `${def.id}: upper layer changes only the arms/torso/head (legs stay in idle)`);
  ok(Math.abs(p3[IDX_ROOTY] - idle[IDX_ROOTY]) < 0.02, `${def.id}: upper layer does not move the root`);
  ok(Array.from(p3).every(Number.isFinite), `${def.id}: layered output is finite`);
}
console.log(fails ? `${fails} FAILED` : 'ALL LAYER TESTS PASSED');
process.exit(fails ? 1 : 0);
