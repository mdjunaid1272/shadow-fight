import * as THREE from 'three';
import { getCharacter } from '../characters/CharacterData';
import { FighterModel } from '../characters/FighterModel';
import { applyStyle, normalizeStyle } from '../combat/Styles';

/**
 * Dev tool: ?bodyview=ronin&ry=35&zoom=1&pose=idle|<clip>:<frame> renders ONE fighter on a neutral background so the model can be inspected
 * (and screenshot) from any angle. ry = camera angle around the fighter in degrees (0 = front, 90 = his left side).
 */
export function runBodyViewer(host: HTMLElement): void {
  const q = new URLSearchParams(location.search);
  const def = getCharacter(q.get('bodyview') || 'ronin');
  const styled = { ...def, stats: applyStyle(def.stats, normalizeStyle(q.get('style'))) };
  const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(1); renderer.setSize(window.innerWidth, window.innerHeight); renderer.shadowMap.enabled = true;
  host.append(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8f98a8);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x55505a, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(3, 6, 4); sun.castShadow = true; scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 32), new THREE.MeshStandardMaterial({ color: 0x6a6f7a, roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const model = new FighterModel(styled, scene, 1);
  model.root.rotation.y = 0;
  // pose: idle or a clip frame (the fighter model's own animation controller)
  const [clip, frame] = (q.get('pose') || 'idle:0').split(':');
  const pose = model.anim.update(0.016, clip === 'idle' ? 'IDLE' : clip.toUpperCase(), Number(frame || 0));
  (model as unknown as { apply(p: Float32Array): void }).apply(pose);
  const ry = (Number(q.get('ry') ?? 30) * Math.PI) / 180, zoom = Number(q.get('zoom') ?? 1), focusY = Number(q.get('fy') ?? 1.0) * def.scale;
  const cam = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.1, 50);
  const d = 4.4 / zoom * def.scale;
  cam.position.set(Math.sin(ry) * d, focusY + 0.25, Math.cos(ry) * d); cam.lookAt(0, focusY, 0);
  renderer.render(scene, cam);
  (window as unknown as { __bodyviewReady?: boolean }).__bodyviewReady = true;
}
