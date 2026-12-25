// Het cijferwiel van de kluis (0 tot 99), zoals in het design: een donkere rand met 16 lampjes rondom,
// een draaiende schijf met de cijfers, en in het midden de knop met het sleutelgat.
// Draaien met de vinger, of met − en +. Bij het vastzetten van het juiste getal gaat een lampje aan,
// met een klik en sprankels.
import { h } from './ui.js';
import { geluid } from './audio.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; };
let teller = 0;

export function maakWiel({ start = 0, aan = 0, onWijzig, alleenTonen = false, knoppen = true, doel = null, onJuist } = {}) {
  // doel: blijft het wiel 1 seconde op dit getal staan, dan valt het vast (onJuist)
  let waarde = start;
  let vast = alleenTonen;
  const id = `w${++teller}`;
  const labels = [];
  const svg = s('svg', { viewBox: '0 0 300 300', class: `wiel${alleenTonen ? ' tonen' : ''}` });
  if (!alleenTonen) Object.entries({ role: 'slider', 'aria-label': 'Cijferwiel', 'aria-valuemin': 0, 'aria-valuemax': 99, tabindex: 0 }).forEach(([k, v]) => svg.setAttribute(k, v));
  else { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', `Kluiswiel met ${aan} van 16 lampjes aan`); }

  // Kleurverlopen voor de schijf en de knop, in de kleur van het thema.
  const defs = s('defs');
  const verloop = (naam, stops) => {
    const g = s('radialGradient', { id: `${id}-${naam}`, cx: '42%', cy: '38%', r: '68%' });
    stops.forEach(([o, kleur]) => g.append(s('stop', { offset: o, style: `stop-color:${kleur}` })));
    defs.append(g);
  };
  verloop('schijf', [[0, 'color-mix(in srgb, var(--accent) 55%, #fff)'], [1, 'var(--accent)']]);
  verloop('knop', [[0, 'color-mix(in srgb, var(--accent) 40%, #fff)'], [1, 'color-mix(in srgb, var(--accent) 85%, #000)']]);
  svg.append(defs);

  // De rand met de 16 lampjes. Het eerste lampje staat bovenaan, daarna met de klok mee.
  svg.append(s('circle', { cx: 150, cy: 150, r: 140, fill: 'var(--vlak)', stroke: 'var(--vlak-rand)', 'stroke-width': 2 }));
  const lampen = [];
  for (let i = 0; i < 16; i++) {
    const hoek = (i * 22.5 - 90) * Math.PI / 180;
    const x = 150 + 128 * Math.cos(hoek), y = 150 + 128 * Math.sin(hoek);
    const halo = s('circle', { cx: x, cy: y, r: 9, class: 'lamp-halo' });
    const lamp = s('circle', { cx: x, cy: y, r: 5, class: 'lamp' });
    svg.append(halo, lamp);
    lampen.push({ lamp, halo, x, y });
  }
  const zetLampjes = (n) => lampen.forEach((l, i) => { l.lamp.classList.toggle('aan', i < n); l.halo.classList.toggle('aan', i < n); });
  zetLampjes(aan);

  svg.append(s('circle', { cx: 150, cy: 150, r: 112, fill: 'var(--vlak-binnen)' }));
  const draai = s('g');
  draai.append(s('circle', { cx: 150, cy: 150, r: 102, fill: `url(#${id}-schijf)` }));
  for (let i = 0; i < 100; i++) {
    const hoek = (i * 3.6 - 90) * Math.PI / 180;
    const lang = i % 10 === 0 ? 16 : (i % 5 === 0 ? 12 : 8);
    const r1 = 100, r2 = r1 - lang;
    draai.append(s('line', { x1: 150 + r1 * Math.cos(hoek), y1: 150 + r1 * Math.sin(hoek), x2: 150 + r2 * Math.cos(hoek), y2: 150 + r2 * Math.sin(hoek),
      stroke: 'var(--wiel-tekst)', 'stroke-width': i % 10 === 0 ? 2.4 : 1.2, 'stroke-linecap': 'round' }));
    if (i % 10 === 0) {
      const rt = 70;
      const x = 150 + rt * Math.cos(hoek), y = 150 + rt * Math.sin(hoek);
      const t = s('text', { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 15, 'font-weight': 800, fill: 'var(--wiel-tekst)' });
      t.textContent = String(i);
      labels.push([t, x, y]);
      draai.append(t);
    }
  }
  svg.append(draai);
  svg.append(s('circle', { cx: 150, cy: 150, r: 44, fill: `url(#${id}-knop)`, stroke: 'color-mix(in srgb, var(--accent) 70%, #000)', 'stroke-width': 2 }));
  svg.append(s('path', { d: 'M150 132a9 9 0 0 1 5.2 16.3l3.3 15.2h-17l3.3-15.2A9 9 0 0 1 150 132z', fill: 'var(--wiel-tekst)' }));
  svg.append(s('path', { d: 'M150 46l-9-16h18z', fill: 'var(--accent)', stroke: 'var(--vlak)', 'stroke-width': 2 }));

  const getal = h('div', { class: 'wiel-getal', 'aria-live': 'polite' }, String(waarde).padStart(2, '0'));
  const zet = (v, bericht = true) => {
    const nieuw = ((Math.round(v) % 100) + 100) % 100;
    if (bericht && nieuw !== waarde) geluid.tik(); // het klikje van de schijf, zoals in het welkomstfilmpje
    waarde = nieuw;
    draai.setAttribute('transform', `rotate(${-waarde * 3.6} 150 150)`);
    for (const [t, x, y] of labels) t.setAttribute('transform', `rotate(${waarde * 3.6} ${x} ${y})`); // cijfers blijven rechtop
    if (!alleenTonen) svg.setAttribute('aria-valuenow', waarde);
    getal.textContent = String(waarde).padStart(2, '0');
    if (bericht) onWijzig?.(waarde);
    if (bericht && navigator.vibrate) try { navigator.vibrate(4); } catch { /* niet overal */ }
    // Op het juiste getal: pas vastzetten als het wiel er 1 seconde blijft staan. Draai je erover, dan gebeurt er niets.
    if (bericht && doel !== null && !vast) {
      clearTimeout(wachtVast);
      if (waarde === doel) wachtVast = setTimeout(() => { if (!vast && waarde === doel && svg.isConnected) { vast = true; onJuist?.(); } }, 1000);
    }
  };
  let wachtVast = null;
  // Stap voor stap draaien, zodat je het juiste getal nooit overslaat.
  const stappen = (n) => { const r = Math.sign(n); for (let k = 0; k < Math.abs(n) && !vast; k++) zet(waarde + r); };

  if (!alleenTonen) {
    // Slepen: de hoek van de vinger t.o.v. het midden bepaalt hoeveel het wiel draait.
    let vorige = null;
    const hoekVan = (e) => {
      const r = svg.getBoundingClientRect();
      return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
    };
    svg.addEventListener('pointerdown', (e) => { if (vast) return; geluid.klaarzetten(); vorige = hoekVan(e); svg.setPointerCapture(e.pointerId); });
    let rest = 0;
    svg.addEventListener('pointermove', (e) => {
      if (vorige === null || vast) return;
      const nu = hoekVan(e);
      let d = nu - vorige; if (d > 180) d -= 360; if (d < -180) d += 360;
      vorige = nu;
      rest += -d / 3.6; // met de klok mee draaien = lager getal onder het pijltje
      const stap = Math.trunc(rest);
      if (stap) { rest -= stap; stappen(stap); }
    });
    const los = () => { vorige = null; rest = 0; };
    svg.addEventListener('pointerup', los); svg.addEventListener('pointercancel', los);
    svg.addEventListener('keydown', (e) => {
      if (vast) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { stappen(1); e.preventDefault(); }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { stappen(-1); e.preventDefault(); }
    });
  }

  // − en + : één tik is één stap, ingedrukt houden gaat sneller.
  const houdKnop = (label, delta) => {
    let t1, t2;
    const stop = () => { clearTimeout(t1); clearInterval(t2); };
    return h('button', { class: 'rond', 'aria-label': label,
      onpointerdown: (e) => { e.preventDefault(); if (vast) return; geluid.klaarzetten(); zet(waarde + delta); t1 = setTimeout(() => { t2 = setInterval(() => { if (!vast) zet(waarde + delta); }, 90); }, 380); },
      onpointerup: stop, onpointerleave: stop, onpointercancel: stop,
      onkeydown: (e) => { if ((e.key === 'Enter' || e.key === ' ') && !vast) { e.preventDefault(); zet(waarde + delta); } } },
    delta < 0 ? '−' : '+');
  };

  zet(start, false);
  const schijf = h('div', { class: 'wiel-schijf' }, svg);
  if (!knoppen && !alleenTonen) svg.classList.add('groot');
  const el = h('div', { class: 'wiel-wrap' }, schijf,
    alleenTonen || !knoppen ? null : h('div', { class: 'wiel-knoppen' }, houdKnop('Eén lager', -1), getal, houdKnop('Eén hoger', 1)));
  el.waarde = () => waarde;
  el.zetLampjes = zetLampjes;

  // Het juiste getal staat vast: klik, het volgende lampje gaat aan en er vliegen sprankels uit.
  el.vergrendel = (lampNr) => {
    vast = true;
    geluid.vast();
    if (navigator.vibrate) try { navigator.vibrate([30, 40, 80]); } catch { /* niet overal */ }
    schijf.classList.add('vergrendeld');
    const l = lampen[Math.min(15, Math.max(0, lampNr))];
    setTimeout(() => {
      l.lamp.classList.add('aan', 'nieuw'); l.halo.classList.add('aan', 'nieuw');
      sprankels(schijf, (l.x / 300) * 100, (l.y / 300) * 100, 10);
    }, 180);
    sprankels(schijf, 50, 50, 18);
  };
  return el;
}

// Sprankels die vanuit een punt (in procent van de schijf) naar buiten vliegen.
function sprankels(houder, xPct, yPct, aantal) {
  for (let i = 0; i < aantal; i++) {
    const hoek = (i / aantal) * Math.PI * 2 + Math.random() * 0.5;
    const afstand = 40 + Math.random() * 70;
    const sp = h('i', { class: `sprankel${i % 3 === 0 ? ' ster' : ''}`, 'aria-hidden': 'true' });
    sp.style.left = `${xPct}%`; sp.style.top = `${yPct}%`;
    sp.style.setProperty('--dx', `${Math.cos(hoek) * afstand}px`);
    sp.style.setProperty('--dy', `${Math.sin(hoek) * afstand}px`);
    sp.style.animationDelay = `${Math.round(Math.random() * 120)}ms`;
    houder.append(sp);
    setTimeout(() => sp.remove(), 1400);
  }
}

// Een rij lampjes zoals op de kluisdeur.
export function lampjes(aan, totaal = 16) {
  return h('div', { class: 'lampjes', 'aria-label': `${aan} van ${totaal} lampjes branden` },
    Array.from({ length: totaal }, (_, i) => h('i', { class: i < aan ? 'aan' : '' })));
}
