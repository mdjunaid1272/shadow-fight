import { Game } from './core/Game';
import { installFullscreenOnTouch } from './core/Fullscreen';

const host = document.getElementById('app');
if (!host) throw new Error('#app container missing');
installFullscreenOnTouch();
if (new URLSearchParams(location.search).has('gltftest')) {
  // dev: ?gltftest runs the GLB pipeline self-test instead of the game
  void import('./dev/gltfSelfTest').then((m) => m.runGltfSelfTest());
} else if (new URLSearchParams(location.search).has('bodyview')) {
  // dev: ?bodyview=<character>&ry=<deg>&zoom=<n>&pose=<clip>:<frame> renders a single fighter for inspection
  void import('./dev/bodyViewer').then((m) => m.runBodyViewer(host));
} else new Game(host);
