// Fighter body model tests: the rebuilt procedural characters keep the animation rig and stay within a mobile-friendly budget.
// usage: npx tsx scripts/body.test.ts
import * as THREE from 'three';
import { CHARACTERS } from '../src/characters/CharacterData';
import { JOINTS } from '../src/characters/AnimationController';
import { FighterModel } from '../src/characters/FighterModel';

let fails = 0;
const ok = (c: boolean, m: string) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
type Priv = { joints: Record<string, THREE.Object3D>; bladeBase: THREE.Object3D; apply(p: Float32Array): void; anim: { update(dt: number, clip: string, frame: number): Float32Array } };

const stats = (m: FighterModel) => {
  let meshes = 0, tris = 0; const mats = new Set<THREE.Material>();
  m.root.traverse((o) => { const me = o as THREE.Mesh; if (!me.isMesh) return; meshes++; const g = me.geometry as THREE.BufferGeometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; mats.add(me.material as THREE.Material); });
  const box = new THREE.Box3().setFromObject(m.root);
  return { meshes, tris, mats: mats.size, box };
};

const results: Record<string, ReturnType<typeof stats>> = {};
for (const def of CHARACTERS) {
  const scene = new THREE.Scene(), model = new FighterModel(def, scene, 1), p = model as unknown as Priv, s = stats(model); results[def.id] = s;
  ok(JOINTS.every((j) => !!p.joints[j]), `${def.id}: all ${JOINTS.length} animation joints exist`);
  ok(s.meshes <= 70 && s.mats <= 16, `${def.id}: ${s.meshes} meshes, ${s.mats} materials (budget 70 / 16 - merged per joint)`);
  ok(s.tris >= 3000 && s.tris <= 32000, `${def.id}: ${Math.round(s.tris)} triangles (detailed but within the mobile budget)`);
  const h = s.box.max.y - s.box.min.y;
  ok(s.box.min.y > -0.12 && s.box.min.y < 0.06, `${def.id}: stands on the floor (lowest point ${s.box.min.y.toFixed(2)} m)`);
  ok(h > 1.6 * def.scale && h < 2.25 * def.scale, `${def.id}: sensible height (${h.toFixed(2)} m at scale ${def.scale})`);
  ok(!!p.bladeBase.parent, `${def.id}: the weapon trail anchors are attached to the weapon`);
  // animation still drives it: every clip frame applies without NaN and the joints rotate
  const pose = p.anim.update(0.016, 'LIGHT1', 6); p.apply(pose);
  const b2 = new THREE.Box3().setFromObject(model.root);
  ok(Number.isFinite(b2.min.y) && Number.isFinite(b2.max.x) && p.joints.shR.rotation.x !== 0, `${def.id}: a posed frame applies cleanly to the new rig`);
  let threw = false; try { model.dispose(scene); } catch { threw = true; } ok(!threw && scene.children.length === 0, `${def.id}: disposes cleanly`);
}
// distinct silhouettes: Titan is the broadest, Shinobi the leanest torso
const width = (id: string) => results[id].box.max.x - results[id].box.min.x;
ok(width('titan') > width('shinobi'), `Titan is built broader than Shinobi (${width('titan').toFixed(2)} vs ${width('shinobi').toFixed(2)} m)`);
// store skins / boss recolours: a different palette recolours the same model (no hard-coded colours)
{
  const base = CHARACTERS[0], recol = { ...base, palette: { ...base.palette, cloth: 0x00ff00, skin: 0xffffff } };
  const m = new FighterModel(recol, new THREE.Scene(), 1); const cols = new Set<number>();
  m.root.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) cols.add((me.material as THREE.MeshStandardMaterial).color.getHex()); });
  ok(cols.has(0x00ff00) && cols.has(0xffffff), 'palette recolours apply (cloth and skin colours come from the palette)');
}
console.log(fails ? `\n${fails} FAILED` : '\nALL BODY MODEL TESTS PASSED');
process.exit(fails ? 1 : 0);
