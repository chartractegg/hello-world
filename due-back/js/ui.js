// Words, thumb rings and the receipt.
import { OWNERS, YOU } from './people.js';
const $ = s => document.querySelector(s);
export class UI {
  constructor(game) { this.g = game; this.cap = $('#say'); this.t = 0; this.blocking = false; this.ringL = $('#ringL'); this.ringR = $('#ringR'); this.tone(0, 0); this.rings('L');
    const fresh = () => { game.saved = true; try { localStorage.removeItem('due-back-1'); } catch {} location.reload(); }; $('#again').onclick = $('#restart').onclick = fresh;
    $('#receipt').addEventListener('click', e => { if (e.target.closest('button')) return; clearTimeout(this.rise); this.slip(e.target.closest('.slip') ? true : !this.slipUp); });
    $('#how').onclick = () => { $('#about').hidden = false; $('#receipt').classList.add('under'); }; $('#back').onclick = () => { $('#about').hidden = true; $('#receipt').classList.remove('under'); };
    $('#mute').onclick = e => { e.stopPropagation(); this.muted = !this.muted; game.audio.setMuted(this.muted); $('#mute').setAttribute('aria-pressed', this.muted); $('#mute').textContent = this.muted ? 'Unmute' : 'Mute'; }; }
  resumed() { $('#title').hidden = true; $('#restart').hidden = false; this.taught = 8; this.rings('next'); }          // no welcome back: nothing happened in between
  start() { $('#restart').hidden = true; $('#title').classList.add('gone'); if (this.g.resumed) this.rings(null); else this.taught = 0; }
  tone(d, night) { const t = d < 74 || night > .5 ? 'light' : 'dark'; if (t !== this.toned) document.documentElement.dataset.tone = this.toned = t; }      // lettering follows the sky, not the border
  say(text, secs = 0, big = false) { this.t = secs || 1e9; clearTimeout(this.to); const c = this.cap; if (!text) { c.classList.remove('on'); return; } c.classList.remove('on'); this.to = setTimeout(() => { c.textContent = text; c.classList.toggle('big', big); c.classList.add('on'); }, 140); }
  touch(side, on) { (side === 'L' ? this.ringL : this.ringR).classList.toggle('down', on); }
  rings(mode) { this.mode = mode; const L = this.ringL, R = this.ringR; for (const r of [L, R]) r.className = 'ring'; if (!mode) return; if (mode === 'L') L.classList.add('on', 'ask'); else if (mode === 'R') R.classList.add('on', 'ask'); else if (mode === 'empty') { L.classList.add('on', 'empty'); R.classList.add('on', 'empty'); } else if (mode === 'next') { L.classList.add('on'); R.classList.add('on'); } else { L.classList.add('on', 'ask'); R.classList.add('on', 'ask'); } }
  update(dt, act) { if (this.t < 1e8) { this.t -= dt; if (this.t <= 0) { this.t = 1e9; this.cap.classList.remove('on'); } }
    const g = this.g; if (g.state === 'walk' && this.taught < 8 && !this.mode?.startsWith?.('B')) { const n = g.trail[g.idx]; if (n && n.foot !== this.shownFoot) { this.shownFoot = n.foot; this.taught++; this.rings(this.taught >= 8 ? null : n.foot); } }
    if (this.mode === 'B' && g.state === 'walk' && g.walker.leap) this.rings(null);
    if (this.mode === 'empty' && g.finale && g.finale.n > 12) this.rings(null); }
  slip(up) { this.slipUp = up; $('#receipt').classList.toggle('low', !up); }
  receipt(r) {
    const f = $('#lines'), row = (a, b, c) => { const li = document.createElement('li'); const s = document.createElement('i'); s.style.background = c; const x = document.createElement('span'); x.textContent = a; const y = document.createElement('b'); y.textContent = b; li.append(s, x, y); f.append(li); };
    f.textContent = ''; const names = ['Umbrella', 'Kettle', 'Broom', 'Oar', 'Concertina']; OWNERS.forEach((o, i) => row(names[i], i === 3 ? 'never lent' : `${r.perPart[o.part] || 0} steps`, o.color));
    const cols = [...OWNERS.map(o => o.color), YOU], who = [...OWNERS.map(o => o.who), 'you']; const bar = $('#share'), key = $('#key'); bar.textContent = key.textContent = '';
    const pct = r.share.map(v => Math.floor(v * 100)); let left = 100 - pct.reduce((a, b) => a + b, 0); r.share.map((v, i) => [v * 100 % 1, i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left-- > 0) pct[i]++; });
    pct.forEach((v, i) => { const s = document.createElement('i'); s.style.cssText = `flex:${v} 0 0;background:${cols[i]}`; bar.append(s); const li = document.createElement('li'); li.style.setProperty('--c', cols[i]); li.textContent = `${who[i]} ${v}%`; key.append(li); });
    const ms = Math.round(Math.abs(r.diff) * 1000); $('#even').textContent = ms < 6 ? 'I would have said your feet were uneven. I counted, and they are not.' : `I would have said your feet were even. I counted: your ${r.diff > 0 ? 'left' : 'right'} is ${ms} thousandths of a second later.`;
    this.slip(false); $('#receipt').hidden = false; requestAnimationFrame(() => $('#receipt').classList.add('on')); this.rise = setTimeout(() => this.slip(true), 6500);      // it arrives folded, so you can look at them first
  }
}
