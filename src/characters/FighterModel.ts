import * as THREE from 'three';
import { AnimationController, IDX_ROOTY, IDX_ROOTZ, IDX_TILT, JOINTS, type Joint, type Pose } from './AnimationController';
import type { AttackData } from '../combat/types';
import { registerClips } from './ProceduralClips';
import { LayeredAnimator, type LayerPlan } from './AnimationLayers';
import type { GltfAvatar } from './GltfAvatar';
import { Fighter } from '../combat/Fighter';
import type { CharacterDef } from './CharacterData';
import { buildFighterBody, type Swayer } from './FighterBody';
import { PaintedRonin } from './PaintedRonin';

/**
 * Temporary articulated stylized warrior (procedural, no cubes as limbs).
 * Real GLB models can replace this by providing the same joint map
 * (see `joints`) - gameplay code only touches Fighter + FighterModel API.
 */
/**
 * A rigged GLB is authored in its own stance (the Titan model stands in a wide crouch), so the procedural pose is applied as a
 * damped delta on top of it: leg bends and the root drop are reduced so the stance does not stack into a deep squat.
 */
const GLB_POSE_SCALE: Partial<Record<Joint, number>> = { hpL: 0.45, hpR: 0.45, knL: 0.4, knR: 0.4, hips: 0.7 };
const GLB_ROOTY_SCALE = 0.4;

export class FighterModel {
  readonly root = new THREE.Group();
  private tilt = new THREE.Group();
  private joints = {} as Record<Joint, THREE.Object3D>;
  readonly anim = new AnimationController();
  /** Base / upper-body / lower-body layers over the pose controller (see AnimationLayers.ts). */
  readonly layers = new LayeredAnimator(this.anim);
  private lastPos = { x: NaN, z: NaN };
  /** Ronin can be drawn as a painted 2.5D sprite (PaintedRonin.ts) instead of the 3D body; set from Settings. */
  static roninArt: 'painted' | 'model' = 'painted';
  /** Camera used to pick the painted view and billboard it (set by Game). */
  static viewCamera: THREE.Camera | null = null;
  private painted: PaintedRonin | null = null;
  private sway: Swayer[] = [];
  private swayT = 0;
  private swaySpeed = 0;
  private bladeBase = new THREE.Object3D();
  private bladeTip = new THREE.Object3D();
  private trail: WeaponTrail;
  private disposables: Array<{ dispose(): void }> = [];
  /** When set, a loaded GLB replaces the procedural body (see attachGltf). */
  avatar: GltfAvatar | null = null;

  /** @param glowBoost cosmetic weapon-tier multiplier for the weapon's emissive glow. */
  constructor(def: CharacterDef, scene: THREE.Scene, private glowBoost = 1) {
    const attacks: Record<string, AttackData> = def.stats.attacks;
    this.build(def);
    this.tilt.scale.setScalar(def.scale);
    registerClips(this.anim, def);
    this.trail = new WeaponTrail(scene, def.palette.glow);
    this.root.add(this.tilt);
    if (def.id === 'ronin' && FighterModel.roninArt === 'painted' && typeof document !== 'undefined') {
      this.painted = new PaintedRonin(); this.root.add(this.painted.group, this.painted.groundShadow); this.tilt.visible = false;
    }
    scene.add(this.root);
  }

  /** Build the procedural body (see FighterBody.ts): same 11 animation joints for every character, dressed per character. */
  private build(def: CharacterDef): void {
    const out = buildFighterBody(this.tilt, { id: def.id, palette: def.palette, weapon: def.weapon, glowBoost: this.glowBoost, setTrail: (g, base, tip) => this.setTrail(g, base, tip) });
    Object.assign(this.joints, out.joints);
    this.disposables.push(...out.disposables); this.sway = out.sway;
    for (const j of JOINTS) if (!this.joints[j]) throw new Error(`rig missing joint ${j}`);
  }
  private setTrail(g: THREE.Object3D, base: number, tip: number): void {
    this.bladeBase.position.z = base; this.bladeTip.position.z = tip;
    g.add(this.bladeBase, this.bladeTip);
  }

  /**
   * Swap the procedural body for a loaded GLB. Gameplay code is unaffected: update() still maps the
   * fighter state to a clip name, which the avatar plays (or falls back to its IDLE, reported in the console).
   * Weapon trails are disabled for GLB avatars until trail sockets are authored; cosmetic palettes apply to procedural bodies only.
   */
  attachGltf(avatar: GltfAvatar): void {
    this.avatar?.root.removeFromParent();
    this.tilt.children.forEach((c) => { c.visible = false; });
    this.tilt.add(avatar.root); avatar.root.visible = true;
    this.avatar = avatar;
    const r = avatar.report();
    console.info(`[Avatar] GLB attached: ${r.mappedJoints.length}/11 joints mapped, clips: ${r.clips.join(', ') || 'none'}${r.missingJoints.length ? ` (unmapped joints: ${r.missingJoints.join(', ')})` : ''}`);
  }

  /** Map fighter simulation state to a clip name. */
  static clipFor(f: Fighter): string {
    switch (f.state) {
      case 'idle': return f.landTimer > 0 ? 'LAND' : Math.floor(f.stateFrame / 420) % 2 === 1 ? 'IDLE_B' : 'IDLE';
      case 'walk': return f.running ? 'RUN' : 'WALK'; // direction decided by caller via backward flag
      case 'jump': return f.vy < 0 ? 'FALL' : 'JUMP';
      case 'block': return f.counterWindow > 0 ? 'PARRY' : 'BLOCK';
      case 'crouch': return 'CROUCH';
      case 'grabbed': return 'HIT_HEAVY';
      case 'blockstun': return f.stunFrames >= 18 ? 'STAGGER' : 'BLOCK';
      case 'dodge': return f.dodgeDir > 0 ? 'DODGE_RIGHT' : 'DODGE_LEFT';
      case 'attack': return f.attack?.clip ?? 'IDLE';
      case 'hitstun': return f.guardBroken || f.stagger ? 'STAGGER' : f.hitFromBack ? 'HIT_BACK' : f.hitZone === 'head' ? 'HIT_HEAD' : f.hitZone === 'leg' ? 'HIT_LEG' : f.stunFrames >= 28 ? 'HIT_HEAVY' : f.hitsTaken % 2 ? 'HIT_BODY' : 'HIT_FRONT';
      case 'knockdown': case 'defeat': return f.grounded && f.vy === 0 ? (f.state === 'defeat' ? 'DEFEAT' : 'KNOCKDOWN') : 'LAUNCH';
      case 'getup': return 'GETUP';
      case 'victory': return 'VICTORY';
    }
  }

  /** Sync transform + pose from simulation state. frozen => hitstop: animation does not advance. */
  update(dt: number, f: Fighter, backward: boolean, frozen: boolean): void {
    // footwork under a guard: while the fighter is blocking and moving, the legs walk (lower layer) and the arms keep the guard (base)
    let move = 0; // +1 forward, -1 backward, 0 none (relative to facing)
    if (dt > 0 && !frozen && Number.isFinite(this.lastPos.x)) {
      const dx = f.x - this.lastPos.x, dz = f.z - this.lastPos.z;
      if (Math.hypot(dx, dz) / dt > 0.6) move = dx * f.fx + dz * f.fz >= 0 ? 1 : -1;
    }
    this.lastPos.x = f.x; this.lastPos.z = f.z;
    this.animateSway(frozen ? 0 : dt, move);
    this.root.position.set(f.x, f.y, f.z);
    this.root.rotation.y = Math.atan2(f.fx, f.fz);
    let clip = FighterModel.clipFor(f);
    if (clip === 'WALK' && backward) clip = 'BACKWARD';
    const frameOf = f.state === 'attack' ? f.attackFrame : f.stateFrame;
    const plan: LayerPlan = { base: { clip, frame: frameOf } };
    if (this.painted) { this.painted.update(frozen ? 0 : dt, f, this.root.rotation.y, FighterModel.viewCamera, move); return; }
    if (move !== 0 && (clip === 'BLOCK' || clip === 'PARRY')) plan.lower = { clip: move > 0 ? 'WALK' : 'BACKWARD', frame: frameOf };
    if (this.avatar && !this.avatar.hasClips) { // rigged GLB without clips: drive its bones from the procedural poses
      const frame = f.state === 'attack' ? f.attackFrame : f.stateFrame;
      const pose = this.layers.update(frozen ? 0 : dt, plan);
      this.avatar.applyPose(pose, GLB_POSE_SCALE);
      this.tilt.position.y = pose[IDX_ROOTY] * GLB_ROOTY_SCALE; this.tilt.position.z = pose[IDX_ROOTZ]; this.tilt.rotation.x = pose[IDX_TILT];
      this.trail.update(this.bladeBase, this.bladeTip, false);
      return;
    }
    if (this.avatar) { // GLB path: the AnimationMixer drives the skeleton
      this.tilt.position.set(0, 0, 0); this.tilt.rotation.x = 0;
      this.avatar.play(clip === 'DODGE' ? 'DODGE_LEFT' : clip); this.avatar.update(frozen ? 0 : dt); return;
    }
    const frame = f.state === 'attack' ? f.attackFrame : f.stateFrame;
    const pose = this.layers.update(frozen ? 0 : dt, plan);
    this.apply(pose);
    this.trail.update(this.bladeBase, this.bladeTip, f.state === 'attack' && f.attackPhase !== 'recovery' && f.attackFrame > (f.attack?.startup ?? 0) * 0.5);
  }

  /** Sway the scarf tails and ponytail: idle flutter, streaming backward while running, flung by quick moves. */
  private animateSway(dt: number, move: number): void {
    if (!this.sway.length) return;
    this.swayT += dt;
    this.swaySpeed += (Math.abs(move) - this.swaySpeed) * Math.min(1, dt * 6);
    for (const s of this.sway) {
      const flutter = Math.sin(this.swayT * s.freq * 2.4 + s.phase) * s.amp;
      s.g.rotation.x = flutter * (1 + this.swaySpeed * 1.4) + this.swaySpeed * s.lean * 0.5;
      s.g.rotation.z = Math.cos(this.swayT * s.freq * 1.7 + s.phase) * s.amp * 0.5;
    }
  }

  private apply(p: Pose): void {
    JOINTS.forEach((j, i) => this.joints[j].rotation.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]));
    this.tilt.position.y = p[IDX_ROOTY];
    this.tilt.position.z = p[IDX_ROOTZ];
    this.tilt.rotation.x = p[IDX_TILT];
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.root);
    this.avatar?.dispose(); this.painted?.dispose();
    this.trail.dispose(scene);
    this.disposables.forEach((d) => d.dispose());
  }
}

/** Ribbon trail following a blade; fades out when inactive. Single reused geometry. */
class WeaponTrail {
  private static N = 14;
  private pts: Array<[THREE.Vector3, THREE.Vector3]> = [];
  private mesh: THREE.Mesh;
  private geo = new THREE.BufferGeometry();
  private pos = new Float32Array(WeaponTrail.N * 2 * 3);
  private col = new Float32Array(WeaponTrail.N * 2 * 4);
  private a = new THREE.Vector3(); private b = new THREE.Vector3();

  constructor(scene: THREE.Scene, color: number) {
    const N = WeaponTrail.N;
    const idx: number[] = [];
    for (let i = 0; i < N - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    const c = new THREE.Color(color);
    for (let i = 0; i < N * 2; i++) {
      const fade = 1 - Math.floor(i / 2) / (N - 1);
      this.col.set([c.r, c.g, c.b, fade * 0.7], i * 4);
    }
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
    scene.add(this.mesh);
  }

  update(base: THREE.Object3D, tip: THREE.Object3D, on: boolean): void {
    const N = WeaponTrail.N;
    if (on) {
      base.getWorldPosition(this.a); tip.getWorldPosition(this.b);
      this.pts.unshift([this.a.clone(), this.b.clone()]);
      if (this.pts.length > N) this.pts.pop();
    } else if (this.pts.length) this.pts.pop();
    this.mesh.visible = this.pts.length > 1;
    if (!this.mesh.visible) return;
    for (let i = 0; i < N; i++) {
      const p = this.pts[Math.min(i, this.pts.length - 1)];
      this.pos.set([p[0].x, p[0].y, p[0].z, p[1].x, p[1].y, p[1].z], i * 6);
    }
    this.geo.attributes.position.needsUpdate = true;
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.mesh); this.geo.dispose(); (this.mesh.material as THREE.Material).dispose();
  }
}

