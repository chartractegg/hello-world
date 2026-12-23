import { Game } from './game.js';
const q = new URLSearchParams(location.search), dev = q.has('dev'), canvas = document.getElementById('c');
let g; try { g = new Game(canvas, dev ? { noAudio: !q.has('audio'), noSave: !q.has('save'), dpr: +q.get('dpr') || 1, fixed: true, quality: +q.get('q') || .85 } : {}); }
catch (e) { document.getElementById('load').textContent = 'This needs WebGL 2, which this browser does not seem to have.'; throw e; }
window.G = g;
addEventListener('pointerdown', e => { if (e.target.closest('button,.slip')) return; e.preventDefault(); g.down(e.pointerId, e.clientX, e.clientY); }, { passive: false });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => g.up(e.pointerId));
// iOS lets sound start only when a finger leaves the glass, never when it lands
for (const n of ['pointerup', 'touchend']) addEventListener(n, e => { if (g.state !== 'title' && !e.target.closest?.('button')) g.audio.start(); }, { passive: true });
for (const n of ['touchstart', 'touchmove', 'gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(n, e => { if (!e.target.closest('.slip,button')) e.preventDefault(); }, { passive: false });
const KEY = { ArrowLeft: 'L', KeyA: 'L', KeyF: 'L', ArrowRight: 'R', KeyD: 'R', KeyJ: 'R', Space: 'B' };
addEventListener('keydown', e => { const k = KEY[e.code]; if (!k || e.repeat || e.target.closest('button')) return; e.preventDefault(); if (k !== 'R') g.down('k' + e.code + 'L', innerWidth * .22, innerHeight * .8); if (k !== 'L') g.down('k' + e.code + 'R', innerWidth * .78, innerHeight * .8); });
addEventListener('keyup', e => { g.up('k' + e.code + 'L'); g.up('k' + e.code + 'R'); });
addEventListener('blur', () => { for (const id of [...g.touches.keys()]) g.touches.delete(id); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { g.save(); g.audio.suspend(); } else g.audio.resume(); });
addEventListener('pagehide', () => g.save());
let last = 0; const loop = t => { const dt = last ? (t - last) / 1000 : 1 / 60; last = t; g.frame(dt); requestAnimationFrame(loop); };
try { g.audio.prepare(); } catch (e) { console.warn('no sound', e); }      // the slow part, behind the loading screen, not under the first tap
g.frame(1 / 60); if (!dev) { requestAnimationFrame(loop); } document.getElementById('load').classList.add('off'); setTimeout(() => document.getElementById('load').remove(), 800); window.READY = true;
