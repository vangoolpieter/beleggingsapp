// Het cijferwiel van de kluis (0 tot 99). Draaien met de vinger, of met − en +.
import { h } from './ui.js';
import { geluid } from './audio.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; };

export function maakWiel({ start = 0, onWijzig } = {}) {
  let waarde = start;
  const labels = [];
  const svg = s('svg', { viewBox: '0 0 300 300', class: 'wiel', role: 'slider', 'aria-label': 'Cijferwiel', 'aria-valuemin': 0, 'aria-valuemax': 99, tabindex: 0 });
  svg.append(s('circle', { cx: 150, cy: 150, r: 146, fill: 'var(--vlak)' }));
  const draai = s('g');
  draai.append(s('circle', { cx: 150, cy: 150, r: 128, fill: 'var(--accent)' }));
  for (let i = 0; i < 100; i++) {
    const hoek = (i * 3.6 - 90) * Math.PI / 180;
    const lang = i % 10 === 0 ? 16 : (i % 5 === 0 ? 11 : 6);
    const r1 = 126, r2 = r1 - lang;
    draai.append(s('line', { x1: 150 + r1 * Math.cos(hoek), y1: 150 + r1 * Math.sin(hoek), x2: 150 + r2 * Math.cos(hoek), y2: 150 + r2 * Math.sin(hoek),
      stroke: 'var(--wiel-tekst)', 'stroke-width': i % 10 === 0 ? 3 : 1.5, 'stroke-linecap': 'round' }));
    if (i % 10 === 0) {
      const rt = 88;
      const x = 150 + rt * Math.cos(hoek), y = 150 + rt * Math.sin(hoek);
      const t = s('text', { x, y: y + 6, 'text-anchor': 'middle', 'font-size': 18, 'font-weight': 800, fill: 'var(--wiel-tekst)' });
      t.textContent = String(i);
      labels.push([t, x, y]);
      draai.append(t);
    }
  }
  draai.append(s('circle', { cx: 150, cy: 150, r: 46, fill: 'var(--accent-donker)', opacity: 0.25 }));
  draai.append(s('circle', { cx: 150, cy: 150, r: 38, fill: 'var(--accent)' }));
  draai.append(s('path', { d: 'M150 132a10 10 0 0 1 6 18l4 20h-20l4-20a10 10 0 0 1 6-18z', fill: 'var(--wiel-tekst)' }));
  svg.append(draai);
  svg.append(s('path', { d: 'M140 0h20l-10 16z', fill: 'var(--accent)', stroke: 'var(--vlak)', 'stroke-width': 2 }));

  const getal = h('div', { class: 'wiel-getal', 'aria-live': 'polite' }, String(waarde).padStart(2, '0'));
  const zet = (v, bericht = true) => {
    const nieuw = ((Math.round(v) % 100) + 100) % 100;
    if (bericht && nieuw !== waarde) geluid.tik(); // het klikje van de schijf, zoals in het welkomstfilmpje
    waarde = nieuw;
    draai.setAttribute('transform', `rotate(${-waarde * 3.6} 150 150)`);
    for (const [t, x, y] of labels) t.setAttribute('transform', `rotate(${waarde * 3.6} ${x} ${y})`); // cijfers blijven rechtop
    svg.setAttribute('aria-valuenow', waarde);
    getal.textContent = String(waarde).padStart(2, '0');
    if (bericht) onWijzig?.(waarde);
    if (navigator.vibrate) try { navigator.vibrate(4); } catch { /* niet overal */ }
  };

  // Slepen: de hoek van de vinger t.o.v. het midden bepaalt hoeveel het wiel draait.
  let vorige = null;
  const hoekVan = (e) => {
    const r = svg.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
  };
  svg.addEventListener('pointerdown', (e) => { geluid.klaarzetten(); vorige = hoekVan(e); svg.setPointerCapture(e.pointerId); });
  let rest = 0;
  svg.addEventListener('pointermove', (e) => {
    if (vorige === null) return;
    const nu = hoekVan(e);
    let d = nu - vorige; if (d > 180) d -= 360; if (d < -180) d += 360;
    vorige = nu;
    rest += -d / 3.6; // met de klok mee draaien = lager getal onder het pijltje
    const stap = Math.trunc(rest);
    if (stap) { rest -= stap; zet(waarde + stap); }
  });
  const los = () => { vorige = null; rest = 0; };
  svg.addEventListener('pointerup', los); svg.addEventListener('pointercancel', los);
  svg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { zet(waarde + 1); e.preventDefault(); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { zet(waarde - 1); e.preventDefault(); }
  });

  // − en + : één tik is één stap, ingedrukt houden gaat sneller.
  const houdKnop = (label, delta) => {
    let t1, t2;
    const stop = () => { clearTimeout(t1); clearInterval(t2); };
    return h('button', { class: 'rond', 'aria-label': label,
      onpointerdown: (e) => { e.preventDefault(); geluid.klaarzetten(); zet(waarde + delta); t1 = setTimeout(() => { t2 = setInterval(() => zet(waarde + delta), 90); }, 380); },
      onpointerup: stop, onpointerleave: stop, onpointercancel: stop,
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); zet(waarde + delta); } } },
    delta < 0 ? '−' : '+');
  };

  zet(start, false);
  const el = h('div', { class: 'wiel-wrap' }, svg, h('div', { class: 'wiel-knoppen' }, houdKnop('Eén lager', -1), getal, houdKnop('Eén hoger', 1)));
  el.waarde = () => waarde;
  return el;
}

// Een rij lampjes zoals op de kluisdeur.
export function lampjes(aan, totaal = 16) {
  return h('div', { class: 'lampjes', 'aria-label': `${aan} van ${totaal} lampjes branden` },
    Array.from({ length: totaal }, (_, i) => h('i', { class: i < aan ? 'aan' : '' })));
}
