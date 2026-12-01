import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Joint } from './AnimationController';
import type { Palette, WeaponKind } from './CharacterData';

/**
 * Procedural fighter bodies. One shared anatomy (tapered, muscle-shaped limbs, a modelled head with face, hands with fingers, boots)
 * dressed per character: Ronin (kimono, hakama, katana), Shinobi (hooded, wrapped, daggers), Titan (harness, pauldrons, gauntlets),
 * Akira (coat tails, braid, spear). Every character uses the SAME 11 animation joints at the SAME pivot heights, so all clips, hitboxes
 * and weapon trails keep working; only shoulder / hip width and the meshes differ. Parts are merged per joint + material so a fighter
 * is a few dozen draw calls. All colours come from the Palette, so store skins and boss recolours still apply.
 */
type JointMap = Record<Joint, THREE.Object3D>;
type Disposable = { dispose(): void };
export interface BodyOpts { id: string; palette: Palette; weapon: WeaponKind; glowBoost: number; setTrail: (g: THREE.Object3D, base: number, tip: number) => void }
/** A cloth / hair piece the model sways every frame (scarf tail, ponytail). Chained pivots lag behind each other for a flowing look. */
export interface Swayer { g: THREE.Object3D; amp: number; freq: number; phase: number; lean: number }
export interface BodyOut { joints: JointMap; disposables: Disposable[]; sway: Swayer[] }

interface Spec { sh: number; chest: number; waist: number; hip: number; arm: number; leg: number; head: number }
const SPECS: Record<string, Spec> = {
  ronin: { sh: 0.27, chest: 0.19, waist: 0.155, hip: 0.17, arm: 0.062, leg: 0.1, head: 1 },
  shinobi: { sh: 0.25, chest: 0.165, waist: 0.135, hip: 0.15, arm: 0.052, leg: 0.086, head: 0.97 },
  titan: { sh: 0.34, chest: 0.255, waist: 0.21, hip: 0.2, arm: 0.095, leg: 0.125, head: 1.08 },
  akira: { sh: 0.26, chest: 0.172, waist: 0.14, hip: 0.158, arm: 0.056, leg: 0.09, head: 0.98 },
};

const PI = Math.PI, HALF = Math.PI / 2;

// ------------------------------------------------------------------ geometry helpers
const ell = (rx: number, ry: number, rz: number, w = 14, h = 10): THREE.BufferGeometry => { const g = new THREE.SphereGeometry(1, w, h); g.scale(rx, ry, rz); return g; };
const rbox = (w: number, h: number, d: number, r = 0.01, seg = 2): THREE.BufferGeometry => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
const cylY = (r0: number, r1: number, len: number, seg = 12): THREE.BufferGeometry => new THREE.CylinderGeometry(r1, r0, len, seg); // r0 at the bottom (-y), r1 at the top
const cylZ = (r0: number, r1: number, len: number, seg = 10): THREE.BufferGeometry => { const g = new THREE.CylinderGeometry(r1, r0, len, seg); g.rotateX(HALF); return g; }; // axis along +z, r1 at +z
const lathe = (pts: Array<[number, number]>, seg = 14, phiStart = 0, phiLen = PI * 2): THREE.BufferGeometry =>
  new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, phiStart, phiLen);
/** A limb shell hanging from y=0 down to y=-len. r0 is the radius at the top, r1 at the bottom; bulge adds a muscle swell near `peak` (0..1 from the top). */
function limb(len: number, r0: number, r1: number, bulge = 0.12, peak = 0.3, seg = 14, phiStart = 0, phiLen = PI * 2): THREE.BufferGeometry {
  const n = 9, pts: Array<[number, number]> = [];
  for (let i = n; i >= 0; i--) { const t = i / n, swell = 1 + bulge * Math.exp(-Math.pow((t - peak) / 0.28, 2)); pts.push([(r0 + (r1 - r0) * t) * swell, -len * t]); } // bottom -> top
  return lathe(pts, seg, phiStart, phiLen);
}

// ------------------------------------------------------------------ textures (cached, skipped without a DOM)
const texCache = new Map<string, THREE.Texture | null>();
function canvasTex(key: string, size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = 2): THREE.Texture | null {
  if (texCache.has(key)) return texCache.get(key)!;
  let tex: THREE.Texture | null = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
    if (g) { draw(g, size); tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat, repeat); }
  }
  texCache.set(key, tex); return tex;
}
const weave = () => canvasTex('weave', 64, (g, s) => { g.fillStyle = '#808080'; g.fillRect(0, 0, s, s); for (let i = 0; i < s; i += 4) { g.fillStyle = i % 8 ? '#9a9a9a' : '#6a6a6a'; g.fillRect(i, 0, 2, s); g.fillStyle = i % 8 ? '#6a6a6a' : '#9a9a9a'; g.fillRect(0, i, s, 2); } }, 3);
const grain = () => canvasTex('grain', 64, (g, s) => { g.fillStyle = '#808080'; g.fillRect(0, 0, s, s); for (let i = 0; i < 400; i++) { const v = 90 + Math.floor(Math.random() * 90); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * s, Math.random() * s, 2, 2); } }, 2);
const brushed = () => canvasTex('brushed', 64, (g, s) => { g.fillStyle = '#808080'; g.fillRect(0, 0, s, s); for (let i = 0; i < 60; i++) { const v = 100 + Math.floor(Math.random() * 70); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, Math.random() * s, s, 1); } }, 2);

// ------------------------------------------------------------------ part batching
/** Collects geometry per (joint, material) with a transform baked in, then merges each group into one mesh. */
class Batch {
  private map = new Map<THREE.Object3D, Map<THREE.Material, THREE.BufferGeometry[]>>();
  readonly sway: Swayer[] = [];
  constructor(private disposables: Disposable[]) {}
  add(joint: THREE.Object3D, mat: THREE.Material, geo: THREE.BufferGeometry, o: { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number } = {}): void {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(o.x ?? 0, o.y ?? 0, o.z ?? 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)), new THREE.Vector3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1));
    const g = geo.index ? geo.toNonIndexed() : geo; if (g !== geo) geo.dispose();
    g.applyMatrix4(m);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    let byMat = this.map.get(joint); if (!byMat) this.map.set(joint, (byMat = new Map()));
    let list = byMat.get(mat); if (!list) byMat.set(mat, (list = []));
    list.push(g);
  }
  /** Mirror helper: add the same part for both sides (x flipped, and z-rotation / y-rotation mirrored). */
  pair(joint: THREE.Object3D, mat: THREE.Material, make: () => THREE.BufferGeometry, o: { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number } = {}): void {
    for (const s of [-1, 1]) this.add(joint, mat, make(), { ...o, x: (o.x ?? 0) * s, ry: (o.ry ?? 0) * s, rz: (o.rz ?? 0) * s });
  }
  /** Take ownership of a material so it is disposed with the body. */
  own<T extends THREE.Material>(mat: T): T { this.disposables.push(mat); return mat; }
  build(): void {
    for (const [joint, byMat] of this.map) for (const [mat, list] of byMat) {
      const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (!merged) continue;
      if (list.length > 1) list.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(merged, mat); mesh.castShadow = true; mesh.frustumCulled = false; joint.add(mesh); this.disposables.push(merged);
    }
    this.map.clear();
  }
}

interface Mats { skin: THREE.Material; cloth: THREE.Material; dark: THREE.Material; accent: THREE.Material; hair: THREE.Material; metal: THREE.Material; leather: THREE.Material; glow: THREE.Material; eyeW: THREE.Material; iris: THREE.Material; lip: THREE.Material; gold: THREE.Material; red: THREE.Material }
function makeMats(p: Palette, boost: number, disposables: Disposable[]): Mats {
  const std = (color: number, rough: number, metal = 0.05, bump?: THREE.Texture | null, bs = 0.5): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }); if (bump) { m.bumpMap = bump; m.bumpScale = bs; } disposables.push(m); return m;
  };
  const lighten = (c: number, k: number) => new THREE.Color(c).lerp(new THREE.Color(0xffffff), k).getHex();
  const glow = new THREE.MeshStandardMaterial({ color: p.glow, emissive: p.glow, emissiveIntensity: 1.6 * boost }); disposables.push(glow);
  return {
    skin: std(p.skin, 0.55), cloth: std(p.cloth, 0.88, 0.02, weave(), 0.6), dark: std(p.clothDark, 0.9, 0.02, weave(), 0.6), accent: std(p.accent, 0.55, 0.05, weave(), 0.3),
    hair: std(p.hair, 0.65), metal: std(p.metal, 0.28, 0.9, brushed(), 0.4), leather: std(lighten(p.clothDark, 0.12), 0.8, 0.02, grain(), 0.7), glow,
    gold: std(0xd9a441, 0.32, 0.85), red: std(0xb3202e, 0.85, 0.02, weave(), 0.5),
    eyeW: std(0xf2efe8, 0.4), iris: std(0x1a1210, 0.3), lip: std(new THREE.Color(p.skin).multiplyScalar(0.78).getHex(), 0.6),
  };
}

const pivot = (parent: THREE.Object3D, x: number, y: number, z: number): THREE.Group => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

// ------------------------------------------------------------------ main entry
export function buildFighterBody(tilt: THREE.Group, o: BodyOpts): BodyOut {
  const disposables: Disposable[] = [];
  const m = makeMats(o.palette, o.glowBoost, disposables);
  const sp = SPECS[o.id] ?? SPECS.ronin;
  const b = new Batch(disposables);
  const J = {} as JointMap;

  const hips = pivot(tilt, 0, 0.97, 0); J.hips = hips;
  const torso = pivot(hips, 0, 0.05, 0); J.torso = torso;
  const head = pivot(torso, 0, 0.62, 0); J.head = head;
  const sx = sp.sh, hx = sp.hip * 0.7;
  const legs: Array<{ hp: THREE.Group; kn: THREE.Group; side: number }> = [];
  const arms: Array<{ sh: THREE.Group; el: THREE.Group; hand: THREE.Group; side: number }> = [];
  for (const side of [-1, 1] as const) {
    const hp = pivot(hips, hx * side, -0.02, 0); J[side < 0 ? 'hpR' : 'hpL'] = hp;
    const kn = pivot(hp, 0, -0.46, 0); J[side < 0 ? 'knR' : 'knL'] = kn;
    legs.push({ hp, kn, side });
    const sh = pivot(torso, sx * side, 0.52, 0); J[side < 0 ? 'shR' : 'shL'] = sh;
    const el = pivot(sh, 0, -0.3, 0); J[side < 0 ? 'elR' : 'elL'] = el;
    const hand = pivot(el, 0, -0.32, 0);
    arms.push({ sh, el, hand, side });
  }

  anatomy(b, m, sp, hips, torso, head, legs, arms, { pecs: o.id === 'titan', hands: o.id !== 'titan' }); // bare chest only on Titan; his gauntlets cover the hands
  const dress = { ronin: dressRonin, shinobi: dressShinobi, titan: dressTitan, akira: dressAkira }[o.id] ?? dressRonin;
  dress(b, m, sp, hips, torso, head, legs, arms);
  weapons(b, m, o, arms);
  b.build();
  return { joints: J, disposables, sway: b.sway };
}

type Legs = Array<{ hp: THREE.Group; kn: THREE.Group; side: number }>;
type Arms = Array<{ sh: THREE.Group; el: THREE.Group; hand: THREE.Group; side: number }>;

// ------------------------------------------------------------------ shared anatomy (skin): everything is modelled bare, clothes are layered on top
function anatomy(b: Batch, m: Mats, sp: Spec, hips: THREE.Object3D, torso: THREE.Object3D, head: THREE.Object3D, legs: Legs, arms: Arms, opt: { pecs: boolean; hands: boolean }): void {
  // pelvis
  b.add(hips, m.skin, ell(sp.hip, 0.11, sp.hip * 0.78), { y: -0.02 });
  // legs: thigh (quad swell), calf (muscle swell), knee, ankle, bare foot
  for (const { hp, kn, side } of legs) {
    b.add(hp, m.skin, limb(0.46, sp.leg * 1.18, sp.leg * 0.78, 0.1, 0.28));
    b.add(hp, m.skin, ell(sp.leg * 0.62, sp.leg * 0.62, sp.leg * 0.66), { y: -0.46, z: 0.01 });        // knee cap
    b.add(kn, m.skin, limb(0.44, sp.leg * 0.8, sp.leg * 0.52, 0.16, 0.2));
    b.add(kn, m.skin, ell(sp.leg * 0.55, 0.04, sp.leg * 1.35), { y: -0.46, z: 0.07 });                  // foot
    void side;
  }
  // torso: waist -> ribs -> shoulders, flattened front to back; pecs and neck on top
  const pts: Array<[number, number]> = [[sp.waist * 0.96, 0], [sp.waist, 0.07], [sp.chest * 0.92, 0.22], [sp.chest, 0.36], [sp.chest * 0.98, 0.47], [sp.chest * 0.7, 0.56], [0.075, 0.62]];
  b.add(torso, m.skin, lathe(pts, 18), { sz: 0.74 });
  if (opt.pecs) b.pair(torso, m.skin, () => ell(sp.chest * 0.5, sp.chest * 0.34, sp.chest * 0.36), { x: sp.chest * 0.46, y: 0.4, z: sp.chest * 0.38 });
  b.add(head, m.skin, cylY(0.062, 0.058, 0.12, 10), { y: 0.02 });                                    // neck
  // arms: deltoid, biceps, forearm, hand with fingers
  for (const { sh, el, hand, side } of arms) {
    b.add(sh, m.skin, ell(sp.arm * 1.4, sp.arm * 1.3, sp.arm * 1.35));
    b.add(sh, m.skin, limb(0.3, sp.arm * 1.3, sp.arm * 0.95, 0.12, 0.35));
    b.add(el, m.skin, limb(0.3, sp.arm * 1.0, sp.arm * 0.66, 0.14, 0.25));
    b.add(el, m.skin, ell(sp.arm * 0.98, sp.arm * 0.98, sp.arm), { y: 0 });                          // elbow
    if (!opt.hands) continue;
    // hand: palm + four fingers curled slightly + thumb
    b.add(hand, m.skin, rbox(sp.arm * 1.7, sp.arm * 2.1, sp.arm * 0.95, 0.02), { y: -0.03 });
    for (let f = 0; f < 4; f++) b.add(hand, m.skin, new THREE.CapsuleGeometry(sp.arm * 0.2, sp.arm * 1.5, 3, 6), { x: (f - 1.5) * sp.arm * 0.4, y: -sp.arm * 2.2, z: sp.arm * 0.25, rx: -0.5 });
    b.add(hand, m.skin, new THREE.CapsuleGeometry(sp.arm * 0.22, sp.arm * 1.1, 3, 6), { x: sp.arm * 1.0 * -side, y: -0.02, z: sp.arm * 0.5, rz: 0.7 * side, rx: -0.4 });
  }
  face(b, m, sp, head);
}

function face(b: Batch, m: Mats, sp: Spec, head: THREE.Object3D): void {
  const k = sp.head;
  b.add(head, m.skin, ell(0.098 * k, 0.118 * k, 0.108 * k, 18, 14), { y: 0.14 * k });                  // skull
  b.add(head, m.skin, ell(0.074 * k, 0.062 * k, 0.082 * k), { y: 0.075 * k, z: 0.026 * k });           // jaw / chin
  b.add(head, m.skin, new THREE.ConeGeometry(0.019 * k, 0.05 * k, 6), { y: 0.118 * k, z: 0.108 * k, rx: HALF * 0.82 });  // nose
  b.add(head, m.skin, new THREE.CapsuleGeometry(0.012 * k, 0.1 * k, 3, 6), { y: 0.162 * k, z: 0.092 * k, rz: HALF });   // brow ridge
  b.pair(head, m.skin, () => ell(0.014 * k, 0.03 * k, 0.02 * k), { x: 0.099 * k, y: 0.13 * k });         // ears
  b.pair(head, m.eyeW, () => ell(0.016 * k, 0.011 * k, 0.01 * k), { x: 0.04 * k, y: 0.14 * k, z: 0.098 * k });
  b.pair(head, m.iris, () => ell(0.0085 * k, 0.0085 * k, 0.006 * k), { x: 0.04 * k, y: 0.14 * k, z: 0.106 * k });
  b.add(head, m.lip, new THREE.CapsuleGeometry(0.006 * k, 0.04 * k, 2, 6), { y: 0.074 * k, z: 0.098 * k, rz: HALF });  // mouth
}

/** Cover the bare pelvis with trousers / skirt cloth so no skin shows between the belt and the legs. */
function pelvisCover(b: Batch, mat: THREE.Material, sp: Spec, hips: THREE.Object3D, k = 1.22): void {
  b.add(hips, mat, lathe([[sp.hip * k * 0.96, -0.13], [sp.hip * k * 1.04, -0.02], [sp.hip * k, 0.09], [sp.hip * k * 0.92, 0.13]], 18), { sz: 0.8 });
}
/** Cloth cap over each shoulder so the bare deltoid never pokes out of a sleeve. */
function shoulderCaps(b: Batch, mat: THREE.Material, sp: Spec, arms: Arms, k = 1.65): void {
  for (const { sh } of arms) { const cap = new THREE.SphereGeometry(1, 14, 8, 0, PI * 2, 0, HALF * 1.25); cap.scale(sp.arm * k, sp.arm * k * 0.9, sp.arm * k); b.add(sh, mat, cap, { y: 0.01 }); }
}

// ------------------------------------------------------------------ RONIN (from the "Armored Ronin with Golden Dragon Details" art):
// charcoal short-sleeved kimono, crossed red chest sash, red scarf, big gold-edged pauldrons, black-gold bracers,
// braided red obi with tassels, dragon-embroidered hakama panels (textured from the art), baggy trousers into tall gold-banded boots,
// a high ponytail with a flowing tail, stubble, a katana at the hip. Scarf tails and ponytail sway (see FighterModel.animateSway).
const RONIN_DECALS = ['panel_a', 'panel_b'];
const decalCache = new Map<string, THREE.Texture | null>();
function decalTex(name: string): THREE.Texture | null {
  if (typeof document === 'undefined') return null; // headless tests have no images
  if (decalCache.has(name)) return decalCache.get(name)!;
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const t = new THREE.TextureLoader().load(`${base}assets/ronin/${name}.png`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  decalCache.set(name, t); return t;
}
function dressRonin(b: Batch, m: Mats, sp: Spec, hips: THREE.Object3D, torso: THREE.Object3D, head: THREE.Object3D, legs: Legs, arms: Arms): void {
  const gap = 1.15;
  const body: Array<[number, number]> = [[sp.waist * 1.12, 0.0], [sp.waist * 1.16, 0.08], [sp.chest * 1.0, 0.22], [sp.chest * 1.07, 0.36], [sp.chest * 1.05, 0.47], [sp.chest * 0.76, 0.56], [0.085, 0.605]];
  b.add(torso, m.cloth, lathe(body, 20, HALF + gap / 2, PI * 2 - gap), { sz: 0.78 });                     // kimono with an open V at the chest
  pelvisCover(b, m.dark, sp, hips, 1.3);
  // crossed red chest sash (two diagonal bands) with gold trim along the V
  for (const s of [-1, 1]) {
    b.add(torso, m.red, rbox(0.06, 0.52, 0.014, 0.004), { x: 0.0, y: 0.34, z: sp.chest * 0.82 + 0.012, rz: 0.62 * s });
    b.add(torso, m.gold, rbox(0.008, 0.5, 0.012, 0.002), { x: 0.036 * s, y: 0.36, z: sp.chest * 0.82 + 0.02, rz: 0.62 * s });
  }
  // red scarf: a thick cowl around the neck plus two tails that sway
  const cowl = new THREE.TorusGeometry(0.115, 0.046, 10, 24); cowl.rotateX(HALF);
  b.add(torso, m.red, cowl, { y: 0.58, z: 0.0, sz: 0.92 });
  b.add(torso, m.red, new THREE.SphereGeometry(0.06, 10, 8), { x: 0.07, y: 0.55, z: sp.chest * 0.62, sy: 0.8 });
  // belt: dark band with gold edges, then the braided red obi with a knot and two tassels
  const belt = new THREE.TorusGeometry(sp.waist * 1.2, 0.034, 8, 26); belt.rotateX(HALF);
  b.add(hips, m.dark, belt, { y: 0.15, sz: 0.82 });
  const edge = new THREE.TorusGeometry(sp.waist * 1.2, 0.007, 6, 26); edge.rotateX(HALF);
  b.add(hips, m.gold, edge, { y: 0.19, sz: 0.82 }); b.add(hips, m.gold, edge.clone(), { y: 0.11, sz: 0.82 });
  const obi = new THREE.TorusGeometry(sp.waist * 1.22, 0.05, 8, 26); obi.rotateX(HALF);
  b.add(hips, m.red, obi, { y: 0.04, sz: 0.82 });
  b.add(hips, m.red, new THREE.SphereGeometry(0.07, 10, 8), { x: 0.03, y: 0.05, z: sp.waist * 1.0 + 0.04, sy: 0.9 });
  for (const s of [-1, 1]) {
    b.add(hips, m.red, rbox(0.05, 0.3, 0.02, 0.008), { x: 0.05 + 0.03 * s, y: -0.14, z: sp.waist * 0.98 + 0.05, rz: 0.1 * s });
    b.add(hips, m.gold, new THREE.SphereGeometry(0.022, 6, 6), { x: 0.05 + 0.03 * s + 0.01 * s, y: -0.3, z: sp.waist * 0.98 + 0.05 });
  }
  // embroidered hakama front panels, textured from the art
  const ta = decalTex(RONIN_DECALS[0]), tb = decalTex(RONIN_DECALS[1]);
  const mk = (t: THREE.Texture | null): THREE.Material => b.own(new THREE.MeshStandardMaterial({ color: t ? 0xffffff : 0x2a2c37, map: t ?? undefined, emissive: t ? 0xffffff : 0x000000, emissiveMap: t ?? undefined, emissiveIntensity: 0.35, roughness: 0.8, side: THREE.DoubleSide }));
  const mA = mk(ta), mB = mk(tb);
  b.add(hips, mA, new THREE.PlaneGeometry(0.2, 0.42), { x: -0.095, y: -0.22, z: sp.hip * 1.3 * 0.8 + 0.035, rz: 0.04 });
  b.add(hips, mB, new THREE.PlaneGeometry(0.15, 0.42), { x: 0.115, y: -0.22, z: sp.hip * 1.3 * 0.8 + 0.035, rz: -0.04 });
  b.add(hips, m.red, rbox(0.03, 0.44, 0.012, 0.004), { x: 0.225, y: -0.24, z: sp.hip * 0.9, rz: -0.18 });       // red under-layer showing at the sides
  b.add(hips, m.red, rbox(0.03, 0.44, 0.012, 0.004), { x: -0.225, y: -0.24, z: sp.hip * 0.9, rz: 0.18 });
  // baggy trousers gathered into tall gold-banded boots
  for (const { hp, kn } of legs) {
    b.add(hp, m.dark, limb(0.46, sp.leg * 1.5, sp.leg * 1.45, 0.04, 0.4, 16));
    b.add(kn, m.dark, limb(0.24, sp.leg * 1.45, sp.leg * 1.7, 0.0, 0.5, 16), { y: 0 });
    b.add(kn, m.dark, ell(sp.leg * 1.7, 0.07, sp.leg * 1.7), { y: -0.24 });                               // the puffed gather above the boot
    b.add(kn, m.dark, limb(0.26, sp.leg * 1.25, sp.leg * 1.1, 0.0, 0.5, 14), { y: -0.2 });             // boot shaft
    b.add(kn, m.gold, limb(0.02, sp.leg * 1.3, sp.leg * 1.3, 0, 0.5), { y: -0.22 });                      // gold bands
    b.add(kn, m.gold, limb(0.02, sp.leg * 1.2, sp.leg * 1.2, 0, 0.5), { y: -0.34 });
    b.add(kn, m.dark, rbox(sp.leg * 1.9, 0.07, sp.leg * 3.4, 0.03), { y: -0.455, z: 0.075 });          // toe box / sole
    b.add(kn, m.gold, rbox(sp.leg * 1.6, 0.012, sp.leg * 2.4, 0.004), { y: -0.42, z: 0.09 });
  }
  // short sleeves, bare forearms with large black-gold bracers and fists
  for (const { sh, el } of arms) {
    b.add(sh, m.cloth, limb(0.2, sp.arm * 1.75, sp.arm * 1.7, 0.04, 0.3));
    b.add(el, m.dark, limb(0.27, sp.arm * 1.45, sp.arm * 1.3, 0.0, 0.5), { y: -0.04 });                // bracer
    b.add(el, m.gold, limb(0.018, sp.arm * 1.55, sp.arm * 1.55, 0, 0.5), { y: -0.06 });
    b.add(el, m.gold, limb(0.018, sp.arm * 1.4, sp.arm * 1.4, 0, 0.5), { y: -0.26 });
  }
  // large layered pauldrons with gold rims on both shoulders
  for (const { sh, side } of arms) {
    for (let i = 0; i < 3; i++) {
      b.add(sh, m.dark, rbox(0.21 - i * 0.015, 0.05, 0.19, 0.016), { x: 0.035 * side, y: 0.07 - i * 0.055, rz: -0.22 * side, sx: 1 });
      b.add(sh, m.gold, rbox(0.215 - i * 0.015, 0.011, 0.195, 0.004), { x: 0.035 * side, y: 0.095 - i * 0.055, rz: -0.22 * side });
    }
    b.add(sh, m.gold, new THREE.SphereGeometry(0.03, 8, 6), { x: 0.09 * side, y: 0.09, z: 0.08 });
  }
  // hair: tied high with a red band, long flowing tail; stubble on the jaw
  b.add(head, m.hair, ell(0.1, 0.092, 0.108, 16, 12), { y: 0.185, z: -0.012 });
  b.add(head, m.hair, ell(0.045, 0.055, 0.045), { y: 0.275, z: -0.045 });
  b.add(head, m.red, new THREE.TorusGeometry(0.03, 0.011, 6, 12), { y: 0.3, z: -0.055, rx: 0.5 });
  b.add(head, m.hair, ell(0.05, 0.024, 0.055), { y: 0.052, z: 0.062 });                                       // stubble beard (a dark shell over the jaw)
  const tail = (parent: THREE.Object3D, w: number, segs: number, segLen: number, o: { x: number; y: number; z: number; rz?: number }, mat: THREE.Material, amp: number, freq: number, lean: number, cap = false): void => {
    let p: THREE.Object3D = parent;
    for (let i = 0; i < segs; i++) {
      const g = new THREE.Group(); g.position.set(i === 0 ? o.x : 0, i === 0 ? o.y : -segLen, i === 0 ? o.z : 0); if (i === 0 && o.rz) g.rotation.z = o.rz; p.add(g);
      if (cap) b.add(g, mat, new THREE.CapsuleGeometry(w * (1 - i * 0.14), segLen * 0.9, 3, 6), { y: -segLen / 2 });
      else b.add(g, mat, rbox(w * (1 - i * 0.07), segLen * 1.06, 0.014, 0.004), { y: -segLen / 2 });
      b.sway.push({ g, amp: amp * (1 + i * 0.7), freq: freq + i * 0.25, phase: i * 0.9 + o.x * 9, lean }); p = g;
    }
  };
  tail(torso, 0.1, 4, 0.14, { x: 0.05, y: 0.57, z: -sp.chest * 0.7, rz: 0.06 }, m.red, 0.07, 2.1, 0.5);       // scarf tails
  tail(torso, 0.07, 3, 0.12, { x: -0.07, y: 0.56, z: -sp.chest * 0.62, rz: -0.12 }, m.red, 0.09, 2.6, 0.5);
  tail(head, 0.03, 4, 0.1, { x: 0, y: 0.3, z: -0.06 }, m.hair, 0.1, 1.9, 0.6, true);                           // ponytail
  // katana in the obi at the left hip: black scabbard, gold fittings
  b.add(hips, m.dark, new THREE.CapsuleGeometry(0.026, 0.72, 4, 8), { x: 0.2, y: 0.02, z: -0.3, rx: HALF * 0.96, rz: 0.1 });
  b.add(hips, m.gold, new THREE.CylinderGeometry(0.034, 0.034, 0.03, 10), { x: 0.2, y: 0.02, z: -0.02, rx: HALF * 0.96 });
}
// ------------------------------------------------------------------ SHINOBI: hooded and masked, crisscross straps, wrapped limbs, scarf, crossed back sheaths
function dressShinobi(b: Batch, m: Mats, sp: Spec, hips: THREE.Object3D, torso: THREE.Object3D, head: THREE.Object3D, legs: Legs, arms: Arms): void {
  const shirt: Array<[number, number]> = [[sp.waist * 1.06, 0], [sp.waist * 1.08, 0.07], [sp.chest * 1.0, 0.22], [sp.chest * 1.06, 0.36], [sp.chest * 1.04, 0.47], [sp.chest * 0.74, 0.56], [0.07, 0.6]];
  b.add(torso, m.dark, lathe(shirt, 20), { sz: 0.76 }); pelvisCover(b, m.dark, sp, hips, 1.1); shoulderCaps(b, m.dark, sp, arms, 1.5);
  for (const s of [-1, 1]) b.add(torso, m.accent, rbox(0.04, 0.5, 0.012, 0.004), { y: 0.3, z: sp.chest * 0.8, rz: 0.7 * s });  // chest straps
  b.add(torso, m.metal, ell(0.03, 0.03, 0.015), { y: 0.32, z: sp.chest * 0.8 + 0.01 });
  // belt and pouches
  const belt = new THREE.TorusGeometry(sp.waist * 1.1, 0.035, 8, 24); belt.rotateX(HALF);
  b.add(hips, m.leather, belt, { y: 0.07, sz: 0.8 });
  for (const x of [-0.14, 0, 0.14]) b.add(hips, m.cloth, rbox(0.07, 0.07, 0.045, 0.012), { x, y: 0.04, z: sp.waist * 0.95 });
  // scarf with trailing tails
  const scarf = new THREE.TorusGeometry(0.085, 0.035, 8, 18); scarf.rotateX(HALF);
  b.add(torso, m.accent, scarf, { y: 0.575, sz: 0.9 });
  for (let i = 0; i < 2; i++) b.add(torso, m.accent, rbox(0.06, 0.42 - i * 0.1, 0.01, 0.003), { x: 0.03 - i * 0.06, y: 0.42, z: -0.12 - i * 0.02, rx: 0.2 + i * 0.1, rz: 0.1 - i * 0.2 });
  // tight sleeves, forearm wraps, fingerless gloves
  for (const { sh, el, hand } of arms) {
    b.add(sh, m.dark, limb(0.3, sp.arm * 1.45, sp.arm * 1.1, 0.1, 0.35));
    b.add(el, m.dark, limb(0.3, sp.arm * 1.12, sp.arm * 0.8, 0.12, 0.25));
    for (let i = 0; i < 4; i++) { const r = new THREE.TorusGeometry(sp.arm * (1.0 - i * 0.07), 0.009, 5, 12); r.rotateX(HALF); b.add(el, m.accent, r, { y: -0.13 - i * 0.045 }); }
    b.add(hand, m.dark, rbox(sp.arm * 1.9, sp.arm * 1.9, sp.arm * 1.15, 0.02), { y: -0.03 });
  }
  // tight trousers, shin wraps, knee guards, split-toe boots
  for (const { hp, kn } of legs) {
    b.add(hp, m.dark, limb(0.46, sp.leg * 1.35, sp.leg * 0.92, 0.1, 0.28));
    b.add(kn, m.dark, limb(0.4, sp.leg * 0.95, sp.leg * 0.66, 0.14, 0.2));
    for (let i = 0; i < 5; i++) { const r = new THREE.TorusGeometry(sp.leg * (0.72 + i * 0.01), 0.01, 5, 12); r.rotateX(HALF); b.add(kn, m.accent, r, { y: -0.17 - i * 0.045 }); }
    b.add(kn, m.metal, ell(sp.leg * 0.85, sp.leg * 0.85, sp.leg * 0.5), { y: 0.0, z: sp.leg * 0.6 });
    b.add(kn, m.dark, ell(sp.leg * 0.62, 0.05, sp.leg * 1.5), { y: -0.455, z: 0.075 });
    b.add(kn, m.leather, rbox(sp.leg * 1.2, 0.025, sp.leg * 2.8, 0.01), { y: -0.495, z: 0.07 });
  }
  // hood, mask (eyes stay visible), headband knot with tails
  const k = sp.head, gapH = 1.5;
  const hood = new THREE.SphereGeometry(1, 22, 16, HALF + gapH / 2, PI * 2 - gapH, 0, PI * 0.8); hood.scale(0.118 * k, 0.15 * k, 0.126 * k);
  b.add(head, m.dark, hood, { y: 0.15 * k });
  const brow = new THREE.SphereGeometry(1, 16, 6, HALF - gapH / 2 - 0.05, gapH + 0.1, PI * 0.14, PI * 0.2); brow.scale(0.12 * k, 0.152 * k, 0.128 * k);
  b.add(head, m.dark, brow, { y: 0.15 * k });                                                              // closes the hood above the headband
  const mask = new THREE.SphereGeometry(1, 16, 8, HALF - 0.95, 1.9, PI * 0.53, PI * 0.3); mask.scale(0.107 * k, 0.12 * k, 0.114 * k);
  b.add(head, m.dark, mask, { y: 0.13 * k, z: 0.002 });
  const band = new THREE.TorusGeometry(0.108 * k, 0.014, 6, 20); band.rotateX(HALF);
  b.add(head, m.accent, band, { y: 0.2 * k, z: 0.004 });
  for (const s of [-1, 1]) b.add(head, m.accent, rbox(0.022, 0.22, 0.008, 0.003), { x: 0.03 * s, y: 0.1, z: -0.13, rz: 0.2 * s, rx: 0.4 });
  b.pair(head, m.glow, () => ell(0.014, 0.006, 0.004), { x: 0.04 * k, y: 0.14 * k, z: 0.112 * k });        // glowing eyes
  // two sheaths crossed on the back
  for (const s of [-1, 1]) {
    b.add(torso, m.leather, rbox(0.045, 0.5, 0.03, 0.01), { x: 0.0, y: 0.3, z: -sp.chest * 0.85, rz: 0.5 * s });
    b.add(torso, m.metal, new THREE.TorusGeometry(0.022, 0.007, 6, 12), { x: -0.1 * s, y: 0.52 + 0.04, z: -sp.chest * 0.85, rz: 0.5 * s });
  }
}

// ------------------------------------------------------------------ TITAN: bare broad chest, leather harness, dome pauldrons, tassets, buckled belt, beard, topknot, heavy boots
function dressTitan(b: Batch, m: Mats, sp: Spec, hips: THREE.Object3D, torso: THREE.Object3D, head: THREE.Object3D, legs: Legs, arms: Arms): void {
  pelvisCover(b, m.dark, sp, hips, 1.15);
  // harness straps over the bare chest
  for (const s of [-1, 1]) {
    b.add(torso, m.leather, rbox(0.075, 0.52, 0.025, 0.008), { x: 0.1 * s, y: 0.34, z: sp.chest * 0.8, rz: 0.2 * s });
    b.add(torso, m.leather, rbox(0.07, 0.4, 0.025, 0.008), { x: 0.08 * s, y: 0.32, z: -sp.chest * 0.8, rz: -0.2 * s });
    for (let i = 0; i < 3; i++) b.add(torso, m.metal, ell(0.014, 0.014, 0.01), { x: (0.12 - i * 0.012) * s, y: 0.5 - i * 0.12, z: sp.chest * 0.8 + 0.014 });
  }
  b.add(torso, m.metal, new THREE.TorusGeometry(0.045, 0.012, 8, 16), { y: 0.3, z: sp.chest * 0.8 + 0.02 });
  // big belt, buckle and hanging tassets
  const belt = new THREE.TorusGeometry(sp.waist * 1.12, 0.055, 8, 24); belt.rotateX(HALF);
  b.add(hips, m.leather, belt, { y: 0.07, sz: 0.85 });
  b.add(hips, m.accent, rbox(0.15, 0.12, 0.04, 0.02), { y: 0.07, z: sp.waist * 0.95 });
  b.add(hips, m.metal, ell(0.035, 0.035, 0.02), { y: 0.07, z: sp.waist * 0.95 + 0.025 });
  for (const [x, z, ry] of [[0, 0.2, 0], [0.19, 0.13, 0.7], [-0.19, 0.13, -0.7]] as Array<[number, number, number]>) b.add(hips, m.dark, rbox(0.14, 0.26, 0.025, 0.012), { x, y: -0.16, z, ry, rx: 0.12 });
  // trousers, knee guards, heavy boots with toe caps
  for (const { hp, kn } of legs) {
    b.add(hp, m.dark, limb(0.46, sp.leg * 1.32, sp.leg * 0.92, 0.08, 0.28));
    b.add(kn, m.dark, limb(0.3, sp.leg * 0.95, sp.leg * 0.78, 0.1, 0.2));
    b.add(kn, m.metal, ell(sp.leg * 0.9, sp.leg * 0.95, sp.leg * 0.55), { y: 0.0, z: sp.leg * 0.65 });
    b.add(kn, m.leather, limb(0.2, sp.leg * 1.15, sp.leg * 1.0, 0.0, 0.5), { y: -0.26 });             // boot shaft
    b.add(kn, m.leather, ell(sp.leg * 0.85, 0.055, sp.leg * 1.65), { y: -0.46, z: 0.085 });
    b.add(kn, m.metal, ell(sp.leg * 0.7, 0.04, sp.leg * 0.7), { y: -0.455, z: 0.2 });
    b.add(kn, m.dark, rbox(sp.leg * 1.6, 0.03, sp.leg * 3.0, 0.012), { y: -0.5, z: 0.085 });
  }
  // dome pauldrons with rims, bare arms with metal bands
  for (const { sh, el } of arms) {
    const dome = new THREE.SphereGeometry(1, 18, 10, 0, PI * 2, 0, HALF); dome.scale(0.16, 0.12, 0.15);
    b.add(sh, m.metal, dome, { y: 0.01, rz: 0.0 });
    const rim = new THREE.TorusGeometry(0.155, 0.014, 6, 20); rim.rotateX(HALF); b.add(sh, m.accent, rim, { y: 0.0, sz: 0.95 });
    const band = new THREE.TorusGeometry(sp.arm * 1.45, 0.014, 6, 14); band.rotateX(HALF); b.add(sh, m.accent, band, { y: -0.14 });
    b.add(el, m.leather, limb(0.05, sp.arm * 1.15, sp.arm * 1.1, 0, 0.5), { y: -0.02 });
  }
  // bald head, heavy beard, brows, topknot braid
  const k = sp.head;
  b.add(head, m.hair, ell(0.082 * k, 0.07 * k, 0.09 * k), { y: 0.052 * k, z: 0.045 * k });               // beard mass
  b.add(head, m.hair, ell(0.066 * k, 0.04 * k, 0.07 * k), { y: 0.03 * k, z: 0.065 * k });
  b.add(head, m.hair, new THREE.CapsuleGeometry(0.012 * k, 0.07 * k, 3, 6), { y: 0.1 * k, z: 0.105 * k, rz: HALF });  // moustache
  b.add(head, m.hair, new THREE.CapsuleGeometry(0.014 * k, 0.11 * k, 3, 6), { y: 0.172 * k, z: 0.096 * k, rz: HALF });  // thick brows
  b.add(head, m.hair, ell(0.04 * k, 0.045 * k, 0.04 * k), { y: 0.265 * k, z: -0.02 });
  b.add(head, m.hair, new THREE.CapsuleGeometry(0.018, 0.14, 3, 6), { y: 0.25, z: -0.09, rx: -0.5 });
  b.add(head, m.dark, rbox(0.006, 0.07, 0.004, 0.001), { x: -0.05 * k, y: 0.17 * k, z: 0.1 * k, rz: 0.4 });  // scar
}

// ------------------------------------------------------------------ AKIRA: green mandarin-collar tunic, cream sash, coat tails, vambraces, long braid
function dressAkira(b: Batch, m: Mats, sp: Spec, hips: THREE.Object3D, torso: THREE.Object3D, head: THREE.Object3D, legs: Legs, arms: Arms): void {
  const tunic: Array<[number, number]> = [[sp.waist * 1.1, 0], [sp.waist * 1.12, 0.07], [sp.chest * 1.02, 0.22], [sp.chest * 1.08, 0.36], [sp.chest * 1.06, 0.47], [sp.chest * 0.76, 0.56], [0.075, 0.6]];
  b.add(torso, m.cloth, lathe(tunic, 20), { sz: 0.78 }); pelvisCover(b, m.dark, sp, hips, 1.12); shoulderCaps(b, m.cloth, sp, arms, 1.6);
  b.add(head, m.cloth, cylY(0.07, 0.066, 0.09, 12), { y: -0.01 });                                         // mandarin collar
  b.add(head, m.accent, new THREE.TorusGeometry(0.068, 0.008, 6, 14), { y: 0.035, rx: HALF });
  b.add(torso, m.accent, rbox(0.075, 0.62, 0.012, 0.004), { y: 0.3, z: sp.chest * 0.82, rz: 0.55 });         // diagonal cream sash
  const obi = new THREE.TorusGeometry(sp.waist * 1.18, 0.034, 8, 24); obi.rotateX(HALF);
  b.add(hips, m.accent, obi, { y: 0.09, sz: 0.82 });
  // coat tails (front, back and sides), hanging from the hips
  b.add(hips, m.cloth, rbox(0.2, 0.5, 0.015, 0.006), { y: -0.2, z: sp.waist * 0.9, rx: 0.1 });
  b.add(hips, m.cloth, rbox(0.22, 0.55, 0.015, 0.006), { y: -0.22, z: -sp.waist * 0.9, rx: -0.1 });
  for (const s of [-1, 1]) b.add(hips, m.dark, rbox(0.015, 0.38, 0.17, 0.006), { x: sp.waist * 1.0 * s, y: -0.13, rz: 0.08 * s });
  b.add(hips, m.accent, rbox(0.2, 0.025, 0.018, 0.006), { y: -0.44, z: sp.waist * 0.9 + 0.01, rx: 0.1 });
  // sleeves, leather vambraces, tapered trousers, knee-high wrapped boots
  for (const { sh, el } of arms) {
    b.add(sh, m.cloth, limb(0.3, sp.arm * 1.5, sp.arm * 1.2, 0.08, 0.3));
    b.add(el, m.cloth, limb(0.14, sp.arm * 1.2, sp.arm * 1.0, 0.0, 0.5));
    b.add(el, m.leather, limb(0.17, sp.arm * 1.05, sp.arm * 0.82, 0.05, 0.4), { y: -0.14 });
    for (let i = 0; i < 2; i++) { const r = new THREE.TorusGeometry(sp.arm * 0.95, 0.008, 5, 12); r.rotateX(HALF); b.add(el, m.accent, r, { y: -0.17 - i * 0.1 }); }
  }
  for (const { hp, kn } of legs) {
    b.add(hp, m.dark, limb(0.46, sp.leg * 1.36, sp.leg * 0.95, 0.1, 0.28));
    b.add(kn, m.dark, limb(0.26, sp.leg * 0.96, sp.leg * 0.78, 0.1, 0.2));
    b.add(kn, m.leather, limb(0.22, sp.leg * 0.84, sp.leg * 0.62, 0.06, 0.3), { y: -0.22 });             // boot
    b.add(kn, m.accent, limb(0.02, sp.leg * 0.88, sp.leg * 0.88, 0, 0.5), { y: -0.04 });
    b.add(kn, m.leather, ell(sp.leg * 0.66, 0.05, sp.leg * 1.6), { y: -0.455, z: 0.078 });
    b.add(kn, m.dark, rbox(sp.leg * 1.25, 0.025, sp.leg * 2.9, 0.01), { y: -0.495, z: 0.075 });
  }
  // hair, headband, earring and a long braid
  const k = sp.head;
  b.add(head, m.hair, ell(0.1 * k, 0.095 * k, 0.11 * k, 16, 12), { y: 0.19 * k, z: -0.01 });
  b.add(head, m.hair, ell(0.05, 0.065, 0.05), { y: 0.205, z: -0.1 });
  for (let i = 0; i < 6; i++) b.add(head, m.hair, ell(0.038 - i * 0.002, 0.05, 0.036 - i * 0.002), { y: 0.12 - i * 0.075, z: -0.125 - i * 0.015 });
  const band = new THREE.TorusGeometry(0.1 * k, 0.014, 6, 20); band.rotateX(HALF);
  b.add(head, m.accent, band, { y: 0.2 * k, z: -0.004 });
  b.add(head, m.metal, ell(0.012, 0.012, 0.012), { x: 0.1 * k, y: 0.1 * k });
}

// ------------------------------------------------------------------ weapons (held in the hand group; blade runs along +z; trail anchors keep the old numbers)
function weapons(b: Batch, m: Mats, o: BodyOpts, arms: Arms): void {
  for (const { hand, side } of arms) {
    const right = side < 0, g = new THREE.Group(); hand.add(g);
    const cyl = (r0: number, r1: number, len: number, z: number, mat: THREE.Material, seg = 10) => b.add(g, mat, cylZ(r0, r1, len, seg), { z });
    if (o.weapon === 'katana') {
      if (!right) continue;
      cyl(0.024, 0.024, 0.3, 0.02, m.dark);                                                                  // tsuka
      for (let i = 0; i < 6; i++) { const w = new THREE.TorusGeometry(0.026, 0.005, 5, 10); b.add(g, m.accent, w, { z: -0.1 + i * 0.06 }); } // wrap
      b.add(g, m.metal, ell(0.03, 0.03, 0.014), { z: -0.14 });                                              // kashira
      b.add(g, m.metal, rbox(0.1, 0.1, 0.012, 0.01, 3), { z: 0.18 });                                         // tsuba
      b.add(g, m.accent, new THREE.TorusGeometry(0.052, 0.006, 5, 14), { z: 0.18 });
      b.add(g, m.metal, rbox(0.012, 0.044, 0.84, 0.003), { z: 0.62 });                                        // blade
      b.add(g, m.metal, new THREE.ConeGeometry(0.022, 0.07, 4), { z: 1.07, rx: HALF, sx: 0.28 });             // kissaki
      b.add(g, m.glow, rbox(0.0065, 0.008, 0.83, 0.002), { y: -0.0215, z: 0.62 });                            // edge glow
      b.add(g, m.accent, rbox(0.0125, 0.006, 0.7, 0.002), { y: 0.008, z: 0.55 });                             // hamon line
      o.setTrail(g, 0.25, 1.02);
    } else if (o.weapon === 'daggers') {
      cyl(0.02, 0.02, 0.16, 0, m.dark);
      for (let i = 0; i < 3; i++) b.add(g, m.accent, new THREE.TorusGeometry(0.022, 0.005, 5, 10), { z: -0.05 + i * 0.05 });
      b.add(g, m.metal, new THREE.TorusGeometry(0.03, 0.007, 6, 12), { z: -0.09 });                          // ring pommel
      b.add(g, m.metal, rbox(0.1, 0.014, 0.012, 0.004), { z: 0.09 });                                         // crossguard
      b.add(g, m.metal, rbox(0.012, 0.04, 0.34, 0.003), { z: 0.27 });
      b.add(g, m.metal, new THREE.ConeGeometry(0.02, 0.08, 4), { z: 0.48, rx: HALF, sx: 0.3 });
      b.add(g, m.glow, rbox(0.006, 0.008, 0.34, 0.002), { y: -0.02, z: 0.27 });
      if (right) o.setTrail(g, 0.12, 0.48);
    } else if (o.weapon === 'gauntlets') {
      // heavy fist: knuckle block, finger plates, forearm guard with glow ring and spikes
      b.add(g, m.metal, rbox(0.2, 0.17, 0.2, 0.05, 3), { y: -0.01, z: 0.07 });
      for (let i = 0; i < 4; i++) b.add(g, m.metal, rbox(0.04, 0.05, 0.05, 0.012), { x: (i - 1.5) * 0.047, y: -0.03, z: 0.2 });
      b.add(g, m.accent, rbox(0.17, 0.05, 0.03, 0.01), { y: 0.0, z: 0.17 });
      b.add(g, m.metal, cylY(0.115, 0.13, 0.24, 14), { y: 0.17 });
      const ring = new THREE.TorusGeometry(0.118, 0.016, 6, 18); ring.rotateX(HALF); b.add(g, m.glow, ring, { y: 0.1 });
      const ring2 = new THREE.TorusGeometry(0.13, 0.014, 6, 18); ring2.rotateX(HALF); b.add(g, m.accent, ring2, { y: 0.27 });
      for (const a of [0.5, 2.6, 4.7]) b.add(g, m.metal, new THREE.ConeGeometry(0.018, 0.07, 5), { x: Math.cos(a) * 0.13, y: 0.17, z: Math.sin(a) * 0.13, rz: -Math.cos(a) * 1.2, rx: Math.sin(a) * 1.2 });
      if (right) o.setTrail(g, 0.0, 0.3);
    } else {
      if (!right) continue;
      cyl(0.02, 0.02, 1.9, 0.6, m.dark, 8);                                                                   // shaft
      for (let i = 0; i < 4; i++) b.add(g, m.accent, new THREE.TorusGeometry(0.023, 0.005, 5, 10), { z: 0.1 + i * 0.08 });  // grip wrap
      b.add(g, m.metal, ell(0.032, 0.032, 0.05), { z: -0.36 });                                               // butt cap
      cyl(0.034, 0.034, 0.12, 1.4, m.accent, 8);                                                              // collar
      b.add(g, m.metal, rbox(0.09, 0.012, 0.03, 0.004), { z: 1.47 });                                         // cross guard
      const blade = new THREE.ConeGeometry(0.05, 0.4, 6); blade.rotateX(HALF);
      b.add(g, m.metal, blade, { z: 1.72, sy: 0.3 });                                                          // leaf blade
      b.add(g, m.glow, rbox(0.006, 0.006, 0.34, 0.002), { z: 1.7 });
      b.add(g, m.hair, new THREE.CapsuleGeometry(0.028, 0.18, 3, 8), { y: -0.1, z: 1.38 });                   // tassel
      b.add(g, m.accent, new THREE.CapsuleGeometry(0.018, 0.14, 3, 8), { y: -0.18, z: 1.39 });
      o.setTrail(g, 1.5, 1.95);
    }
  }
}
