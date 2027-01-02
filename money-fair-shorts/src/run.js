// Shared entry: builds a scene and draws it from timeline time only.
import { stage } from './kit.js';
export function clock(beats, words) {
  const b = Object.fromEntries(beats.beats.map(x => [x.id, x])); const norm = s => s.toLowerCase().replace(/[^a-z0-9.%]/g, '').replace(/\.$/, '');
  return { b, end: beats.duration, word(w, beat, n = 0) { const k = b[beat]; const m = words.filter(x => x.start >= k.start - 0.25 && x.start <= k.end + 0.3 && norm(x.text) === norm(w)); if (!m[n]) throw new Error(`word "${w}" not in beat ${beat}`); return m[n].start; } };
}
export async function run(build, beats, words) {
  await Promise.all(['400 40px Bungee', '800 40px Rubik'].map(f => document.fonts.load(f)));
  const s = stage(document.getElementById('stage')); const update = build(s, clock(beats, words));
  let last = -1; // the renderer may ask for the same moment more than once
  const draw = t => { if (t === last) return; last = t; update(t); s.r.render(s.scene, s.camera); };
  window.addEventListener('hf-seek', e => draw(e.detail.time)); window.__draw = draw; draw(0);
}
