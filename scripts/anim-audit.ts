// Dev tool: audit the real animation set per character (does not trust names referenced in code).
// usage: npx tsx scripts/anim-audit.ts
import { CHARACTERS } from '../src/characters/CharacterData';
import { AnimationController } from '../src/characters/AnimationController';
import { registerClips } from '../src/characters/ProceduralClips';
import { existsSync, readdirSync } from 'node:fs';

console.log('GLB files in public/:', existsSync('public') ? readdirSync('public', { recursive: true }).filter((f) => /\.(glb|gltf)$/i.test(String(f))) : 'no public dir');
const sig = new Map<string, string[]>();
for (const def of CHARACTERS) {
  const ctrl = new AnimationController(); registerClips(ctrl, def);
  const atks = Object.values(def.stats.attacks);
  const byPose = new Map<string, string[]>();
  for (const a of atks) { const k = a.poseSet ?? a.clip; (byPose.get(k) ?? byPose.set(k, []).get(k)!).push(a.id); }
  const shared = [...byPose].filter(([, v]) => v.length > 1);
  console.log(`\n${def.id} (${def.weapon}): ${ctrl.report().length} clips, ${atks.length} attacks, ${byPose.size} distinct key-pose sets`);
  console.log('  attacks sharing one pose set:', shared.map(([k, v]) => `${k}<-[${v.join(',')}]`).join('  ') || 'none');
  // poses per attack, compared across characters
  for (const a of atks) { const k = a.poseSet ?? a.clip; const w = (sig.get(k) ?? sig.set(k, []).get(k)!); w.push(def.id); }
}
console.log('\nkey-pose sets used by ALL four characters (shared silhouette):', [...sig].filter(([, v]) => v.length === CHARACTERS.length).map(([k]) => k).join(', '));
console.log('character-unique key-pose sets:', [...sig].filter(([, v]) => v.length === 1).map(([k, v]) => `${k}(${v[0]})`).join(', '));
const c0 = new AnimationController(); registerClips(c0, CHARACTERS[0]);
console.log('\nclip sources:', [...new Set(c0.report().map((r) => r.split(': ')[1]))].join(','));
console.log('base clips:', c0.report().map((r) => r.split(':')[0]).filter((n) => !Object.values(CHARACTERS[0].stats.attacks).some((a) => a.clip === n)).join(', '));
