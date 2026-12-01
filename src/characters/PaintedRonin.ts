import * as THREE from 'three';
import type { Fighter } from '../combat/Fighter';

/**
 * Painted 2.5D Ronin: eight hand-painted views of the character (cut from the reference sheet, see public/assets/ronin/r0..r7.png)
 * on a camera-facing card. The view shown depends on the angle between the fighter's facing and the camera, with a
 * cross-fade between neighbouring views, so he turns convincingly as the camera swings around.
 *
 * The limbs cannot move (they are a picture), so combat is sold with whole-body motion instead: weight lean, lunges, squash and
 * stretch, hit shake and tint, guard dip, a slash arc during active frames, falling and lying down. Gameplay is untouched:
 * this only replaces how Ronin is drawn, the simulation still owns every frame.
 *
 * SIDE ANIMATION: when the fighter is seen in profile (the normal fight view) the card plays a real frame animation cut from the
 * "Ronin Fighting Character Animation Sheet" (public/assets/ronin/anim.png: idle x8, walk x8, back-walk x8, jump x6, block x5, crouch x4;
 * the sheet has no attack frames, so attacks borrow its wind-up and lunge poses). The turnaround views cover front/back angles.
 *
 * View index = fighter yaw seen from the camera in 45 degree steps: 0 faces the camera, 2 faces screen-left, 4 shows the back, 6 faces screen-right.
 */
const H = 1.98;                 // card height in metres (the figure fills about 96% of the card)
const W = H * (322 / 427);
const BASE = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
const texCache: Array<THREE.Texture | null> = [];
let loading = false;
function loadTextures(): void {
  if (loading || typeof document === 'undefined') return; loading = true;
  const loader = new THREE.TextureLoader();
  for (let i = 0; i < 8; i++) loader.load(`${BASE}assets/ronin/r${i}.png`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache[i] = t; }, undefined, () => { texCache[i] = null; });
}

// ---- animation atlas (cells of 240 px: 8 columns, one row per animation)
const CELL_W = 2.4;             // world size of one atlas cell (the figure is about 80% of the cell height)
const ROWS = ['idle', 'walk', 'back', 'jump', 'block', 'crouch'] as const;
type AnimRow = (typeof ROWS)[number];
let animTex: THREE.Texture | null = null; let animLoading = false;
function loadAnim(): void {
  if (animLoading || typeof document === 'undefined') return; animLoading = true;
  new THREE.TextureLoader().load(`${BASE}assets/ronin/anim.png`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; animTex = t; });
}
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const clamp01 =(v: number) => Math.max(0, Math.min(1, v));
const ease = (t: number) => { t = clamp01(t); return t * t * (3 - 2 * t); };

function slashTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); if (!g) return null;
  const grad = g.createLinearGradient(0, 0, 256, 0); grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(0.55, 'rgba(255,200,210,.85)'); grad.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = grad; g.beginPath(); g.moveTo(0, 118); g.quadraticCurveTo(128, -30, 256, 64); g.quadraticCurveTo(128, 20, 0, 118); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class PaintedRonin {
  readonly group = new THREE.Group();
  private pivot = new THREE.Group();                 // lean / squash happen about the feet
  private a: THREE.Mesh; private b: THREE.Mesh;
  private matA = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
  private matB = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
  private shadow: THREE.Mesh; private slash: THREE.Mesh;
  private slashMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false, side: THREE.DoubleSide });
  private side: THREE.Mesh; private sideMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  private sideGeo = new THREE.PlaneGeometry(CELL_W, CELL_W).translate(0, CELL_W / 2, 0);
  private sideMap: THREE.Texture | null = null;
  private t = 0; private shake = 0; private lastHits = 0; private flash = 0; private lie = 0;
  private geo = new THREE.PlaneGeometry(W, H).translate(0, H / 2, 0);
  private sGeo = new THREE.PlaneGeometry(1.5, 0.75);
  private shGeo = new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2);
  private shMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false });

  constructor() {
    loadTextures(); loadAnim();
    this.a = new THREE.Mesh(this.geo, this.matA); this.b = new THREE.Mesh(this.geo, this.matB);
    this.a.renderOrder = 2; this.b.renderOrder = 3; this.a.frustumCulled = this.b.frustumCulled = false;
    this.side = new THREE.Mesh(this.sideGeo, this.sideMat); this.side.renderOrder = 2; this.side.frustumCulled = false; this.side.visible = false;
    this.pivot.add(this.a, this.b, this.side);
    const st = slashTexture(); if (st) this.slashMat.map = st;
    this.slash = new THREE.Mesh(this.sGeo, this.slashMat); this.slash.renderOrder = 4; this.slash.visible = false; this.slash.frustumCulled = false;
    this.shadow = new THREE.Mesh(this.shGeo, this.shMat); this.shadow.scale.set(1.0, 1, 0.6); this.shadow.position.y = 0.01;
    this.group.add(this.pivot, this.slash);
  }
  /** Ground shadow is parented to the fighter root (it must not billboard); the model adds it. */
  get groundShadow(): THREE.Object3D { return this.shadow; }

  update(dt: number, f: Fighter, rootYaw: number, camera: THREE.Camera | null, move: number): void {
    this.t += dt;
    // camera basis on the ground plane
    const fw = new THREE.Vector3(0, 0, -1); camera?.getWorldDirection(fw); fw.y = 0; if (fw.lengthSq() < 1e-6) fw.set(0, 0, -1); fw.normalize();
    const rx = -fw.z, rz = fw.x;                                              // camera right on the ground plane
    const dotR = f.fx * rx + f.fz * rz, dotF = f.fx * fw.x + f.fz * fw.z;
    const phi = ((Math.atan2(-dotR, -dotF) * 180) / Math.PI + 360) % 360;      // 0 = faces the camera, 90 = faces screen-left
    const s = dotR >= 0 ? 1 : -1;                                              // +1: faces screen-right
    this.group.rotation.y = Math.atan2(-fw.x, -fw.z) - rootYaw;                // billboard (yaw only)

    const pos = phi / 45, i0 = Math.floor(pos) % 8, i1 = (i0 + 1) % 8, k = ease(pos - Math.floor(pos));
    this.setView(this.matA, this.a, i0); this.setView(this.matB, this.b, i1);
    this.matA.opacity = 1; this.matB.opacity = k;
    if (k < 0.02) this.b.visible = false;
    // profile view -> play the side animation; front/back angles keep the turnaround views
    const sideW = animTex ? smooth(0.55, 0.85, Math.abs(Math.sin((phi * Math.PI) / 180))) : 0;
    this.matA.opacity = 1 - sideW; this.matB.opacity = k * (1 - sideW);
    this.a.visible = this.a.visible && sideW < 0.98; if (sideW > 0.98) this.b.visible = false;

    // ---------------- whole-body motion from the fight state
    let lean = 0, sy = 1, sx = 1, off = 0, alpha = 1, lift = 0, rot = 0, bright = 1.3; // the painting is dark, so it is lifted a little
    const breathe = Math.sin(this.t * 2.4) * 0.008;
    switch (f.state) {
      case 'idle': sy = 1 + breathe; lean = 0.02 + Math.sin(this.t * 1.3) * 0.015; break;
      case 'walk': { const ph = this.t * (f.running ? 13 : 9); lift = Math.abs(Math.sin(ph)) * (f.running ? 0.06 : 0.035); lean = f.running ? 0.16 : 0.07 + Math.sin(ph) * 0.02; break; }
      case 'crouch': sy = 0.76; sx = 1.07; lean = 0.08; break;
      case 'block': sy = 0.93; sx = 1.03; lean = -0.04; bright = 1.15; break;
      case 'jump': sy = 1.03; sx = 0.97; lean = f.vy > 0 ? 0.05 : -0.04; break;
      case 'dodge': alpha = 0.5; lean = 0.25 * (f.dodgeDir || 1); sx = 1.06; sy = 0.95; break;
      case 'attack': {
        const a = f.attack; if (!a) break;
        const fr = f.attackFrame, su = a.startup, ac = a.active, re = a.recovery;
        let p: number; // 0 neutral -> -1 wind-up -> +1 strike
        if (fr < su * 0.6) p = -ease(fr / (su * 0.6));
        else if (fr < su) p = -1 + 2 * ease((fr - su * 0.6) / (su * 0.4));
        else if (fr < su + ac) p = 1;
        else p = 1 - ease((fr - su - ac) / Math.max(1, re * 0.9));
        const big = a.button === 'heavy' || a.button === 'special' || a.button === 'ultimate';
        lean = p < 0 ? 0.18 * p : (big ? 0.42 : 0.3) * p; off = p > 0 ? 0.28 * p * (big ? 1.4 : 1) : -0.08 * -p; sx = 1 + 0.06 * Math.max(0, p); sy = 1 - (p < 0 ? 0.05 * -p : 0) - (big ? 0.05 * Math.max(0, p) : 0);
        if (a.height < 0.5) { sy *= 0.82; lean += 0.1; }                       // low attacks dip
        const showSlash = fr >= su - 1 && fr < su + ac + 4;
        this.slash.visible = showSlash;
        if (showSlash) {
          const q = clamp01((fr - su + 1) / (ac + 5));
          const ang = a.button === 'kick' || a.height < 0.5 ? 0.15 : a.button === 'heavy' ? -1.2 : a.button === 'special' || a.button === 'ultimate' ? -0.5 : -0.65;
          this.slash.position.set(s * (0.65 + 0.3 * q), a.height < 0.5 ? 0.35 : 1.15, 0.05);
          this.slash.rotation.set(0, 0, s * ang); this.slash.scale.set(s * (big ? 1.5 : 1.05) * (0.85 + 0.3 * q), big ? 1.4 : 1, 1);
          this.slashMat.opacity = (1 - q) * 0.95; this.slashMat.color.set(a.button === 'ultimate' || a.button === 'special' ? 0xff4d6d : 0xffffff);
        }
        break;
      }
      case 'hitstun': case 'blockstun': case 'grabbed': {
        const fr = f.stateFrame, rec = Math.exp(-fr / 6);
        const blocked = f.state === 'blockstun';
        lean = blocked ? -0.06 : -(f.hitZone === 'head' ? 0.32 : f.hitZone === 'leg' ? 0.1 : 0.2) * (0.5 + 0.5 * rec) * (f.hitFromBack ? -1 : 1);
        off = -0.1 * rec * (f.hitFromBack ? -1 : 1);
        if (!blocked && f.hitZone === 'body') { sy = 0.94; } if (!blocked && f.hitZone === 'leg') { sy = 0.88; }
        if (blocked) { sy = 0.93; bright = 1.15; }
        if (f.hitsTaken !== this.lastHits && !blocked) { this.shake = 1; this.flash = 1; }
        break;
      }
      case 'knockdown': case 'defeat': {
        const air = f.y > 0.05 || f.vy !== 0;
        if (air) { this.lie += (0.7 - this.lie) * Math.min(1, dt * 7); rot = this.lie * (f.vy > 0 ? 1.3 : 1.7); lift = 0.05; }
        else { this.lie += (1 - this.lie) * Math.min(1, dt * 14); rot = this.lie * Math.PI / 2; lift = 0.12 * this.lie; }
        break;
      }
      case 'getup': { const u = 1 - clamp01(f.stateFrame / 28); this.lie = u; rot = u * Math.PI / 2; lift = 0.12 * u; sy = 0.8 + 0.2 * (1 - u); break; }
      case 'victory': lift = Math.abs(Math.sin(this.t * 3)) * 0.04; sy = 1.02; break;
    }
    if (f.state !== 'knockdown' && f.state !== 'defeat' && f.state !== 'getup') this.lie *= Math.max(0, 1 - dt * 12);
    if (f.state !== 'attack') { this.slash.visible = false; }
    this.lastHits = f.hitsTaken;
    this.shake *= Math.exp(-dt * 14); this.flash *= Math.exp(-dt * 9);

    const shakeX = Math.sin(this.t * 90) * 0.045 * this.shake;
    // the side frames already carry their own motion: damp the synthetic idle / walk / guard / crouch / jump motion by how visible they are
    const own = f.state === 'idle' || f.state === 'walk' || f.state === 'crouch' || f.state === 'block' || f.state === 'jump';
    if (own) { const k2 = 1 - sideW; lean *= k2; lift *= k2; sy = 1 + (sy - 1) * k2; sx = 1 + (sx - 1) * k2; }
    this.playSide(f, move, sideW, s);
    this.pivot.position.set(s * off + shakeX, lift, 0);
    this.pivot.scale.set(sx, sy, 1);
    this.pivot.rotation.z = -s * (lean + rot);
    const tint = new THREE.Color(bright, bright - 0.45 * this.flash, bright - 0.45 * this.flash);
    this.matA.color.copy(tint); this.matB.color.copy(tint);
    this.matA.opacity *= alpha; this.matB.opacity *= alpha; this.sideMat.opacity = sideW * alpha; this.sideMat.color.copy(tint);
    // ground shadow: shrinks when the fighter is airborne
    const air = clamp01(f.y / 2);
    this.shadow.scale.set(1.0 - 0.3 * air, 1, 0.6 - 0.2 * air); this.shMat.opacity = 0.34 * (1 - 0.6 * air) * (rot > 0.8 ? 0.7 : 1);
  }

  /** Pick the side-animation frame from the fight state (all timing from simulation frames / time, never from the mixer). */
  private playSide(f: Fighter, move: number, w: number, s: number): void {
    if (!animTex || w <= 0.01) { this.side.visible = false; return; }
    if (!this.sideMap) { this.sideMap = animTex.clone(); this.sideMap.needsUpdate = true; this.sideMap.repeat.set(1 / 8, 1 / ROWS.length); this.sideMat.map = this.sideMap; this.sideMat.needsUpdate = true; }
    let row: AnimRow = 'idle', col = Math.floor(this.t * 9) % 8;
    switch (f.state) {
      case 'walk': if (move < 0) { row = 'back'; col = Math.floor(this.t * 12) % 8; } else { row = 'walk'; col = Math.floor(this.t * (f.running ? 17 : 12)) % 8; } break;
      case 'block': case 'blockstun': row = 'block'; col = f.stateFrame < 5 ? 0 : 1 + (Math.floor(this.t * 6) % 3); break;
      case 'crouch': row = 'crouch'; col = f.stateFrame < 6 ? 0 : 1 + (Math.floor(this.t * 3) % 2); break;
      case 'jump': row = 'jump'; col = f.vy > 0 ? (f.stateFrame < 5 ? 0 : Math.abs(f.vy) < 0.02 ? 2 : 1) : f.y > 0.5 ? 3 : 4; if (Math.abs(f.vy) < 0.02 && f.y > 0.3) col = 2; break;
      case 'dodge': row = 'back'; col = 3; break;
      case 'attack': {
        const a = f.attack; if (!a) break;
        const strike = f.attackFrame >= a.startup * 0.6 && f.attackFrame < a.startup + a.active + 3;
        if (f.attackFrame < a.startup * 0.6) { row = 'back'; col = 2; } else if (strike) { row = 'walk'; col = 3; } else { row = 'idle'; col = 0; }
        break;
      }
      case 'knockdown': case 'defeat': case 'getup': case 'hitstun': case 'grabbed': row = 'idle'; col = 0; break;
      default: if (f.landTimer > 0) { row = 'jump'; col = 5; } break;
    }
    if (f.state === 'idle' && f.landTimer > 0) { row = 'jump'; col = 5; }
    const ri = ROWS.indexOf(row);
    this.sideMap.offset.set(col / 8, 1 - (ri + 1) / ROWS.length);
    this.side.visible = true;
    this.side.scale.x = s;       // the sheet faces right; mirror when facing screen-left
  }

  private setView(mat: THREE.MeshBasicMaterial, mesh: THREE.Mesh, i: number): void {
    const t = texCache[i] ?? null;
    if (mat.map !== t) { mat.map = t; mat.needsUpdate = true; }
    mesh.visible = !!t;
  }

  dispose(): void {
    this.sideGeo.dispose(); this.sideMat.dispose(); this.sideMap?.dispose();
    this.geo.dispose(); this.sGeo.dispose(); this.shGeo.dispose(); this.matA.dispose(); this.matB.dispose(); this.slashMat.map?.dispose(); this.slashMat.dispose(); this.shMat.dispose();
  }
}
