import * as THREE from 'three';
import type { Arena } from './Arena';
import { ArenaBase, canvasTex } from './ArenaBase';

/** Arena 1: Japanese temple courtyard at night - moonlit mist, deep blue shadows, warm lantern glow, a cold rim light that outlines the fighters, muted blossoms and drifting petals. */
export class TempleCourtyard extends ArenaBase implements Arena {
  readonly id = 'temple'; readonly name = 'Temple Courtyard';
  readonly bounds = { x: 7.2, z: 2.4 };
  private petals!: THREE.Points;
  private petalData!: Float32Array;
  private static PETALS = 260;
  private bgTex?: THREE.Texture;

  build(scene: THREE.Scene, renderer: THREE.WebGLRenderer): void {
    // ---- background + atmosphere
    this.bgTex = canvasTex(8, 256, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, '#0a1020'); g.addColorStop(0.5, '#1f3048'); g.addColorStop(0.8, '#4a5f78'); g.addColorStop(1, '#6a7a88');
      c.fillStyle = g; c.fillRect(0, 0, 8, 256);
    });
    this.bgTex.wrapS = this.bgTex.wrapT = THREE.ClampToEdgeWrapping;
    scene.background = this.bgTex;
    scene.fog = new THREE.Fog(0x2a3a52, 12, 58);
    renderer.toneMappingExposure = 1.0;

    // ---- lights
    const hemi = new THREE.HemisphereLight(0x7f9cc8, 0x1a1626, 0.55);
    const sun = new THREE.DirectionalLight(0xbcd0f0, 2.0); // cold moonlight, the only shadow caster
    sun.position.set(-7, 13, 9); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -11; sc.right = 11; sc.top = 8; sc.bottom = -6; sc.near = 1; sc.far = 40;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    const rim = new THREE.DirectionalLight(0x6fb4ff, 1.3); rim.position.set(5, 4, -10);     // strong back light: bright edges on the fighters' silhouettes
    const rim2 = new THREE.DirectionalLight(0xff7a5c, 0.9); rim2.position.set(-8, 3, -6);   // warm counter rim from the lantern side
    this.group.add(hemi, sun, rim, rim2);
    // warm lantern light spilling onto the platform
    for (const x of [-7.5, 7.5]) { const pl = new THREE.PointLight(0xffa850, 14, 9, 2); pl.position.set(x, 1.8, 2.5); this.group.add(pl); }
    // a big pale moon with a soft halo, far behind the gate (not fogged)
    const moonTex = canvasTex(256, 256, (c) => {
      const g = c.createRadialGradient(128, 128, 10, 128, 128, 128);
      g.addColorStop(0, 'rgba(255,252,240,1)'); g.addColorStop(0.22, 'rgba(240,244,255,.95)'); g.addColorStop(0.26, 'rgba(190,210,255,.35)'); g.addColorStop(1, 'rgba(120,150,220,0)');
      c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    }, false);
    const moon = new THREE.Mesh(this.track(new THREE.PlaneGeometry(26, 26)), this.track(new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, depthWrite: false, fog: false })));
    moon.position.set(14, 24, -70); moon.renderOrder = -1; this.group.add(moon);
    // low ground mist
    const puff = canvasTex(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }, false);
    const mp = new Float32Array(70 * 3);
    for (let i = 0; i < 70; i++) { mp[i * 3] = (Math.random() - 0.5) * 44; mp[i * 3 + 1] = 0.2 + Math.random() * 1.2; mp[i * 3 + 2] = -12 + Math.random() * 14; }
    const mg = this.track(new THREE.BufferGeometry()); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    const mist = new THREE.Points(mg, this.track(new THREE.PointsMaterial({ map: puff, color: 0x8fa4c4, size: 3.2, transparent: true, opacity: 0.1, depthWrite: false })));
    mist.frustumCulled = false; this.group.add(mist);

    // ---- ground: tiled stone courtyard + raised fighting platform
    const stoneTex = canvasTex(512, 512, (c) => {
      c.fillStyle = '#55555e'; c.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 4000; i++) { const v = 70 + Math.random() * 50; c.fillStyle = `rgba(${v},${v},${v + 6},0.25)`; c.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 3, 2 + Math.random() * 3); }
      c.strokeStyle = 'rgba(40,34,30,0.75)'; c.lineWidth = 3;
      for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * 128, 0); c.lineTo(i * 128, 512); c.moveTo(0, i * 128); c.lineTo(512, i * 128); c.stroke(); }
    });
    stoneTex.repeat.set(6, 2);
    const platform = this.add(new THREE.BoxGeometry(18, 0.3, 7), this.track(new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.8, metalness: 0.02 })), 0, -0.15, 0, false);
    platform.castShadow = false;
    const trimMat = this.mat(0x7a1020, 0.6, { emissive: 0x3a0610, emissiveIntensity: 0.6 });
    this.add(new THREE.BoxGeometry(18.2, 0.06, 0.12), trimMat, 0, 0.01, 3.5, false);
    this.add(new THREE.BoxGeometry(18.2, 0.06, 0.12), trimMat, 0, 0.01, -3.5, false);
    const gravelTex = canvasTex(256, 256, (c) => {
      c.fillStyle = '#3a3a42'; c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 3000; i++) { const v = 40 + Math.random() * 40; c.fillStyle = `rgb(${v},${v},${v + 6})`; c.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
    });
    gravelTex.repeat.set(30, 20);
    const ground = this.add(new THREE.PlaneGeometry(160, 120), this.track(new THREE.MeshStandardMaterial({ map: gravelTex, roughness: 1 })), 0, -0.31, -20, false);
    ground.rotation.x = -Math.PI / 2; ground.castShadow = false;

    // ---- torii gate
    const red = this.mat(0x8f1a24, 0.55), black = this.mat(0x15110f, 0.7);
    for (const x of [-3.4, 3.4]) {
      this.add(new THREE.CylinderGeometry(0.28, 0.34, 6.2, 14), red, x, 3, -7.5);
      this.add(new THREE.CylinderGeometry(0.34, 0.34, 0.25, 14), black, x, 0.1, -7.5);
    }
    this.add(new THREE.BoxGeometry(9.6, 0.4, 0.5), red, 0, 5.2, -7.5);
    const kasagi = this.add(new THREE.BoxGeometry(11.4, 0.4, 0.8), black, 0, 6.2, -7.5);
    kasagi.scale.set(1, 1, 1);
    for (const s of [-1, 1]) { const tip = this.add(new THREE.BoxGeometry(1.4, 0.4, 0.8), black, 5.9 * s, 6.45, -7.5); tip.rotation.z = 0.25 * s; }
    this.add(new THREE.BoxGeometry(7, 0.3, 0.4), red, 0, 4.4, -7.5);

    // ---- temple hall in the distance
    const wood = this.mat(0x2c1c16, 0.8), roofMat = this.mat(0x14161c, 0.6), plaster = this.mat(0x8a8590, 0.9);
    this.add(new THREE.BoxGeometry(22, 0.8, 9), this.mat(0x7d756a), 0, 0.1, -17);
    this.add(new THREE.BoxGeometry(16, 4.4, 6), plaster, 0, 2.9, -17);
    for (let i = -3; i <= 3; i++) this.add(new THREE.BoxGeometry(0.35, 4.4, 0.35), wood, i * 2.5, 2.9, -13.8);
    const roof = this.add(new THREE.ConeGeometry(11.5, 3.4, 4), roofMat, 0, 6.7, -17); roof.rotation.y = Math.PI / 4; roof.scale.set(1.15, 1, 0.82);
    const roof2 = this.add(new THREE.ConeGeometry(8, 2.2, 4), roofMat, 0, 9, -17); roof2.rotation.y = Math.PI / 4; roof2.scale.set(1.2, 1, 0.8);
    // distant mountains
    const mtn = this.mat(0x1c2a42, 1, { fog: true });
    [[-32, 11, -55, 16], [-8, 15, -62, 20], [26, 12, -58, 17], [48, 9, -50, 13]].forEach(([x, h, z, r]) => this.add(new THREE.ConeGeometry(r, h * 2, 6), mtn, x, h - 4, z, false));

    // ---- stone lanterns (toro) with warm glow
    const stone = this.mat(0x8a8378, 0.95), glowMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffb860, emissive: 0xffa040, emissiveIntensity: 1.8 }));
    for (const [x, z] of [[-8.2, 3.8], [8.2, 3.8], [-8.2, -3.8], [8.2, -3.8]]) {
      this.add(new THREE.CylinderGeometry(0.25, 0.32, 0.5, 8), stone, x, 0.25, z);
      this.add(new THREE.CylinderGeometry(0.12, 0.12, 0.9, 8), stone, x, 0.95, z);
      this.add(new THREE.BoxGeometry(0.55, 0.45, 0.55), stone, x, 1.65, z, true);
      this.add(new THREE.BoxGeometry(0.34, 0.3, 0.34), glowMat, x, 1.65, z, false);
      this.add(new THREE.ConeGeometry(0.55, 0.38, 4), stone, x, 2.05, z).rotation.y = Math.PI / 4;
    }

    // ---- cherry blossom trees
    const bark = this.mat(0x3b2a22, 1);
    const blossoms = [0x9a6a86, 0xa87892, 0x8a5a78].map((c) => this.mat(c, 0.9, { flatShading: true, emissive: 0x3a1a2c, emissiveIntensity: 0.4 })); // muted, moonlit blossoms
    const trees: Array<[number, number, number]> = [[-9.5, -4.5, 1.2], [-5.5, -9, 1.0], [6.5, -9.5, 1.15], [10.5, -3.5, 1.3], [-12.5, -9, 1.1], [1.5, -11, 0.9]];
    trees.forEach(([x, z, s], i) => {
      const trunk = this.add(new THREE.CylinderGeometry(0.22 * s, 0.38 * s, 3.4 * s, 8), bark, x, 1.7 * s, z);
      trunk.rotation.z = (i % 2 ? 0.1 : -0.1);
      for (let k = 0; k < 5; k++) {
        const r = (1.5 + (k % 3) * 0.35) * s;
        this.add(new THREE.IcosahedronGeometry(r, 1), blossoms[(i + k) % 3], x + Math.cos(k * 1.9) * 1.4 * s, 3.8 * s + Math.sin(k * 2.3) * 0.5, z + Math.sin(k * 1.9) * 1.1 * s, true);
      }
    });

    // ---- falling petals (single Points draw call)
    const n = TempleCourtyard.PETALS;
    this.petalData = new Float32Array(n * 3);
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 30; pos[i * 3 + 1] = Math.random() * 9; pos[i * 3 + 2] = -8 + Math.random() * 18;
      this.petalData[i * 3] = Math.random() * 6.28; this.petalData[i * 3 + 1] = 0.4 + Math.random() * 0.6; this.petalData[i * 3 + 2] = 0.5 + Math.random();
    }
    const pg = this.track(new THREE.BufferGeometry()); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.petals = new THREE.Points(pg, this.track(new THREE.PointsMaterial({ color: 0xd8a8c4, size: 0.1, transparent: true, opacity: 0.75, depthWrite: false })));
    this.petals.frustumCulled = false;
    this.group.add(this.petals);

    scene.add(this.group);
  }

  update(dt: number, time: number): void {
    const p = this.petals.geometry.attributes.position as THREE.BufferAttribute;
    const a = p.array as Float32Array;
    for (let i = 0; i < TempleCourtyard.PETALS; i++) {
      const ph = this.petalData[i * 3], fall = this.petalData[i * 3 + 1], sway = this.petalData[i * 3 + 2];
      a[i * 3] += Math.sin(time * sway + ph) * dt * 0.6 + dt * 0.25;
      a[i * 3 + 1] -= fall * dt;
      a[i * 3 + 2] += Math.cos(time * sway * 0.7 + ph) * dt * 0.3;
      if (a[i * 3 + 1] < 0) { a[i * 3 + 1] = 9; a[i * 3] = (Math.random() - 0.5) * 30; }
      if (a[i * 3] > 15) a[i * 3] = -15;
    }
    p.needsUpdate = true;
  }

  dispose(scene: THREE.Scene): void {
    this.bgTex?.dispose();
    this.disposeAll(scene);
  }
}

