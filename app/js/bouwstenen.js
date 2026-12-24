// Herbruikbare beelden voor de levels. Elk level beschrijft zijn beelden in zijn inhoudsbestand
// ({ "type": "staven", ... }); deze bouwstenen tekenen ze. Een bewegend beeld krijgt start(),
// dat de motor oproept als de begeleider uitgesproken is (of als je op het beeld tikt).
import { h, euro } from './ui.js';
import { KOERSEN } from './koersen.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== undefined) el.setAttribute(k, v); return el; };
const kleurVan = (k) => ({ accent: 'var(--accent)', zacht: 'var(--paneel-rand)', juist: 'var(--juist)', fout: 'var(--fout)', navy: 'var(--navy)', grijs: 'var(--zachter)' }[k] || k || 'var(--accent)');
export const getal = (x, dec = 0) => Number(x).toLocaleString('nl-BE', { minimumFractionDigits: dec, maximumFractionDigits: dec });
const opmaak = (w, eenheid = '', dec = 0) => (eenheid === '€' ? euro(w, dec) : `${getal(w, dec)}${eenheid}`);

// Maakt van een kaart een bewegend beeld: één keer starten, daarna opnieuw afspelen.
export function bewegend(kaart, speel) {
  const knop = h('button', { class: 'linkknop speelknop', onclick: (e) => { e.stopPropagation(); start(true); } }, '▶ Start');
  let gestart = false;
  function start(opnieuw = false) {
    if (gestart && !opnieuw) return;
    gestart = true;
    knop.textContent = '↻ Speel opnieuw';
    speel();
  }
  kaart.append(knop);
  kaart.classList.add('tikbaar');
  kaart.addEventListener('click', (e) => { if (!e.target.closest('button, input')) start(); });
  kaart.start = () => start();
  return kaart;
}

const kop = (spec) => [spec.titel ? h('h3', {}, spec.titel) : null, spec.label ? h('span', { class: 'label' }, spec.label) : null];
const voet = (spec) => (spec.voetnoot ? h('p', { class: 'klein', style: { margin: 0 } }, spec.voetnoot) : null);

// Een groot icoon met titel en tekst (startschermen, eenvoudige beelden).
function emoji(spec) {
  return h('div', { class: 'kaart visual', style: { alignItems: 'center', textAlign: 'center' } },
    h('div', { class: 'groot-icoon', 'aria-hidden': 'true' }, spec.icoon),
    spec.titel ? h('h3', {}, spec.titel) : null,
    spec.tekst ? h('p', { class: 'klein', style: { margin: 0 } }, spec.tekst) : null);
}

// Kaartjes naast of onder elkaar. Met "opeenvolgend" verschijnen ze één voor één.
function kaarten(spec) {
  const items = spec.items.map((it) => h('div', { class: `vakje kaartje${it.accent ? ' accent' : ''}` },
    it.icoon ? h('div', { class: 'kaartje-icoon', 'aria-hidden': 'true' }, it.icoon) : null,
    it.titel ? h('b', {}, it.titel) : null,
    it.waarde ? h('div', { class: 'kaartje-waarde' }, it.waarde) : null,
    it.tekst ? h('span', {}, it.tekst) : null));
  const raster = h('div', { class: `kaartjes${spec.rijen ? ' rijen' : ''}`, style: { gridTemplateColumns: spec.rijen ? '1fr' : `repeat(${spec.kolommen || Math.min(items.length, 3)}, 1fr)` } }, items);
  const el = h('div', { class: 'kaart visual' }, kop(spec), raster, voet(spec));
  if (!spec.opeenvolgend) return el;
  items.forEach((i) => i.classList.add('verborgen-zacht'));
  return bewegend(el, () => {
    items.forEach((i) => i.classList.add('verborgen-zacht'));
    items.forEach((i, k) => setTimeout(() => { if (i.isConnected) { i.classList.remove('verborgen-zacht'); i.classList.add('feest'); } }, 450 + k * 700));
  });
}

// Staafjes die groeien als het beeld start.
function staven(spec) {
  const max = spec.max || Math.max(...spec.items.map((i) => Math.abs(i.waarde)));
  const hoogte = spec.hoogte || 120;
  const delen = spec.items.map((it) => {
    const balk = h('i', { class: it.accent ? 'accent' : it.kleur || '', style: { height: '4px', background: it.kleur ? kleurVan(it.kleur) : undefined } });
    const lab = h('b', {}, spec.verborgenWaarden ? '' : (it.tekst ?? opmaak(it.waarde, spec.eenheid, spec.decimalen)));
    return { it, balk, lab, el: h('div', { class: 'staaf' }, lab, balk, h('span', {}, it.label)) };
  });
  const zet = (aan) => delen.forEach((d, k) => {
    const doe = () => { if (!d.balk.isConnected) return; d.balk.style.height = `${Math.max(4, (Math.abs(d.it.waarde) / max) * hoogte)}px`; d.lab.textContent = d.it.tekst ?? opmaak(d.it.waarde, spec.eenheid, spec.decimalen); };
    if (!aan) { d.balk.style.height = '4px'; if (spec.verborgenWaarden) d.lab.textContent = ''; return; }
    if (spec.opeenvolgend) setTimeout(doe, k * (spec.tempo || 350)); else doe();
  });
  const el = h('div', { class: 'kaart visual' }, kop(spec),
    h('div', { class: 'staven compact', style: { height: `${hoogte + 50}px` } }, delen.map((d) => d.el)),
    spec.onder ? h('div', { class: 'rij' }, spec.onder.map((o) => h('div', { class: 'vakje' }, h('span', {}, o.label), h('b', {}, o.waarde)))) : null,
    voet(spec));
  if (spec.statisch) { setTimeout(() => zet(true), 0); return el; }
  return bewegend(el, () => { zet(false); setTimeout(() => zet(true), 60); });
}

// Reeksen ophalen: rechtstreeks in de inhoud, of uit de koersbenaderingen.
function reeksUit(r) {
  if (r.punten) return r.punten;
  if (r.bron === 'wereldMaand') {
    const w = KOERSEN.wereldMaand.waarden; const [j0, m0] = KOERSEN.wereldMaand.start.split('-').map(Number);
    const van = (r.van ? (r.van[0] - j0) * 12 + r.van[1] - m0 : 0), tot = (r.tot ? (r.tot[0] - j0) * 12 + r.tot[1] - m0 : w.length - 1);
    const stuk = w.slice(van, tot + 1); const schaal = (r.start || stuk[0]) / stuk[0];
    return stuk.map((x) => x * schaal);
  }
  if (r.bron === 'goud') return Object.entries(KOERSEN.goudJaar).filter(([j]) => (!r.vanJaar || j >= r.vanJaar)).map(([, v]) => v);
  if (r.bron === 'bitcoin') return KOERSEN.bitcoin.map(([, v]) => v);
  if (r.groei) { // { groei: 7, kost: 0.2, start: 10000, jaren: 30, instap: 2 }
    const g = r.groei, out = [r.start * (1 - (r.instap || 0) / 100)];
    for (let i = 1; i <= r.jaren; i++) out.push(out[i - 1] * (1 + (g - (r.kost || 0)) / 100)); // kost van het rendement afgetrokken
    return out;
  }
  return [];
}

// Een lijngrafiek. Markeringen kan je aantikken voor uitleg.
function lijnen(spec) {
  const W = 300, H = 170, ml = 6, mr = 6, mt = 12, mb = 22;
  const reeksen = spec.series.map((r) => ({ ...r, p: reeksUit(r) }));
  const alle = reeksen.flatMap((r) => r.p);
  const log = !!spec.log;
  const tf = (v) => (log ? Math.log10(Math.max(v, 1e-6)) : v);
  let lo = Math.min(...alle.map(tf)), hi = Math.max(...alle.map(tf));
  if (!log && spec.vanNul !== false) lo = Math.min(lo, 0);
  const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
  const n = Math.max(...reeksen.map((r) => r.p.length));
  const x = (i, len) => ml + (i / Math.max(1, (len || n) - 1)) * (W - ml - mr);
  const y = (v) => mt + (1 - (tf(v) - lo) / (hi - lo)) * (H - mt - mb);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafiek', role: 'img', 'aria-label': spec.titel || 'Grafiek' });
  svg.append(s('line', { x1: ml, x2: W - mr, y1: H - mb, y2: H - mb, stroke: 'var(--rand)', 'stroke-width': 1 }));
  const paden = reeksen.map((r) => {
    const d = r.p.map((v, i) => `${i ? 'L' : 'M'}${x(i, r.p.length).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
    const pd = s('path', { d, fill: 'none', stroke: kleurVan(r.kleur), 'stroke-width': r.dik || 2.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': r.stippel ? '5 4' : undefined });
    svg.append(pd);
    return pd;
  });
  (spec.xLabels || []).forEach((t, k, arr) => {
    const tx = s('text', { x: arr.length === 1 ? W / 2 : ml + (k / (arr.length - 1)) * (W - ml - mr), y: H - 6, 'font-size': 10, fill: 'var(--zacht)',
      'text-anchor': k === 0 ? 'start' : k === arr.length - 1 ? 'end' : 'middle' });
    tx.textContent = t; svg.append(tx);
  });
  // Eindwaarden naast de lijnen
  const eindLabels = reeksen.filter((r) => r.eindLabel).map((r) => {
    const v = r.p[r.p.length - 1];
    const t = s('text', { x: W - mr - 2, y: y(v) - 6, 'font-size': 11, 'font-weight': 800, fill: kleurVan(r.kleur), 'text-anchor': 'end' });
    t.textContent = r.eindLabel; svg.append(t); return t;
  });
  const info = h('div', { class: 'melding grafiek-info verborgen' });
  const markeringen = (spec.markers || []).map((m) => {
    const r = reeksen[m.reeks || 0]; const i = Math.round((m.positie ?? 0) * (r.p.length - 1));
    const g = s('g', { class: 'marker', tabindex: 0, role: 'button', 'aria-label': m.label });
    g.append(s('circle', { cx: x(i, r.p.length), cy: y(r.p[i]), r: 9, fill: 'var(--fout)', opacity: 0.18 }),
      s('circle', { cx: x(i, r.p.length), cy: y(r.p[i]), r: 4.5, fill: 'var(--fout)' }));
    const t = s('text', { x: x(i, r.p.length), y: Math.min(H - mb - 4, y(r.p[i]) + 20), 'font-size': 10, 'font-weight': 800, fill: 'var(--fout)', 'text-anchor': 'middle' });
    t.textContent = m.label; g.append(t);
    const toon = (e) => { e?.stopPropagation(); info.textContent = m.tekst; info.classList.remove('verborgen'); };
    g.addEventListener('click', toon); g.addEventListener('keydown', (e) => { if (e.key === 'Enter') toon(e); });
    svg.append(g); return g;
  });
  const legende = reeksen.some((r) => r.naam) ? h('div', { class: 'legende' }, reeksen.filter((r) => r.naam).map((r) =>
    h('span', {}, h('i', { style: { background: kleurVan(r.kleur) } }), r.naam))) : null;
  const el = h('div', { class: 'kaart visual' }, kop(spec), legende, svg, info,
    spec.markers?.length ? h('p', { class: 'klein', style: { margin: 0 } }, 'Tik op een rood bolletje voor meer uitleg.') : null, voet(spec));
  const teken = () => {
    paden.forEach((pd) => {
      const len = pd.getTotalLength?.() || 1000;
      pd.style.transition = 'none'; pd.style.strokeDasharray = `${len} ${len}`; pd.style.strokeDashoffset = `${len}`;
      void pd.getBoundingClientRect();
      pd.style.transition = `stroke-dashoffset ${spec.duur || 2200}ms ease-in-out`; pd.style.strokeDashoffset = '0';
    });
    [...markeringen, ...eindLabels].forEach((m) => { m.style.opacity = 0; setTimeout(() => { m.style.transition = 'opacity .4s'; m.style.opacity = 1; }, spec.duur || 2200); });
  };
  if (spec.statisch) return el;
  return bewegend(el, teken);
}

// Een teller die stap voor stap verspringt (bv. jaar per jaar).
function teller(spec) {
  const lab = h('b', {}, spec.stappen[0].label);
  const waarde = h('div', { class: 'groot-getal' }, spec.stappen[0].tekst ?? opmaak(spec.stappen[0].waarde, spec.eenheid, spec.decimalen));
  const sub = h('div', { class: 'klein', style: { textAlign: 'center', minHeight: '18px' } }, spec.stappen[0].sub || '');
  let timer;
  const speel = () => {
    clearInterval(timer); let i = 0;
    const zet = () => { const st = spec.stappen[i]; lab.textContent = st.label; waarde.textContent = st.tekst ?? opmaak(st.waarde, spec.eenheid, spec.decimalen); sub.textContent = st.sub || ''; waarde.classList.remove('feest'); void waarde.offsetWidth; waarde.classList.add('feest'); };
    zet();
    timer = setInterval(() => { if (!waarde.isConnected || ++i >= spec.stappen.length) { clearInterval(timer); return; } zet(); }, spec.tempo || 1000);
  };
  return bewegend(h('div', { class: 'kaart visual' }, kop(spec), spec.icoon ? h('div', { class: 'groot-icoon', 'aria-hidden': 'true' }, spec.icoon) : null,
    h('div', { style: { textAlign: 'center' } }, lab), waarde, sub, voet(spec)), speel);
}

// Een raster van bolletjes, waarvan er een aantal oplichten (bv. 200 stukjes, 4 op 100).
function raster(spec) {
  const bol = Array.from({ length: spec.totaal }, (_, i) => h('i', { class: i === spec.jij ? 'jij' : '' }));
  const el = h('div', { class: 'kaart visual' }, kop(spec),
    h('div', { class: 'bolletjes', style: { gridTemplateColumns: `repeat(${spec.kolommen || 20}, 1fr)` } }, bol),
    spec.legende ? h('div', { class: 'legende' }, spec.legende.map((l) => h('span', {}, h('i', { style: { background: kleurVan(l.kleur) } }), l.tekst))) : null,
    voet(spec));
  const kleur = () => bol.forEach((b, i) => { b.style.background = i === spec.jij ? 'var(--navy)' : i < (spec.aan || 0) ? kleurVan(spec.kleur || 'accent') : ''; });
  if (!spec.aan) { kleur(); return el; }
  return bewegend(el, () => { bol.forEach((b) => { b.style.background = ''; }); bol.forEach((b, i) => setTimeout(() => { if (b.isConnected) b.style.background = i === spec.jij ? 'var(--navy)' : i < spec.aan ? kleurVan(spec.kleur || 'accent') : ''; }, 300 + i * (1200 / spec.totaal))); });
}

// Een kassabon of overzicht: regels met bedragen, die één voor één verschijnen.
function lijst(spec) {
  const regels = spec.regels.map((r) => h('div', { class: `bonregel${r.accent ? ' accent' : ''}` }, h('span', {}, r.label), h('b', {}, r.waarde)));
  const totaal = spec.totaal ? h('div', { class: 'bonregel totaal' }, h('span', {}, spec.totaal.label), h('b', {}, spec.totaal.waarde)) : null;
  const el = h('div', { class: 'kaart visual bon' }, kop(spec), regels, totaal, voet(spec));
  return bewegend(el, () => {
    [...regels, totaal].filter(Boolean).forEach((r) => r.classList.add('verborgen-zacht'));
    [...regels, totaal].filter(Boolean).forEach((r, k) => setTimeout(() => { if (r.isConnected) r.classList.remove('verborgen-zacht'); }, 300 + k * 550));
  });
}

// Twee kolommen naast elkaar om te vergelijken.
function vergelijk(spec) {
  const kolom = (k) => h('div', { class: `vakje vergelijk-kolom${k.accent ? ' accent' : ''}` },
    k.icoon ? h('div', { class: 'kaartje-icoon', 'aria-hidden': 'true' }, k.icoon) : null, h('b', {}, k.titel),
    (k.regels || []).map((r) => h('span', {}, r)),
    k.onder ? h('div', { class: 'kaartje-waarde' }, k.onder) : null);
  return h('div', { class: 'kaart visual' }, kop(spec), h('div', { class: 'rij' }, kolom(spec.links), kolom(spec.rechts)), voet(spec));
}

// Knoppen die een uitkomst tonen (bv. verkopen of laten staan).
function keuze(spec) {
  const uitkomst = h('div', { class: 'melding verborgen' });
  const knoppen = spec.opties.map((o) => h('button', { class: 'knop tweede klein-knop', onclick: (e) => {
    e.stopPropagation();
    knoppen.forEach((k) => k.classList.toggle('gekozen', k === e.currentTarget));
    uitkomst.className = `melding ${o.kleur === 'fout' ? 'tekort' : o.kleur === 'juist' ? 'goed' : ''}`;
    if (!o.kleur) uitkomst.style.background = 'var(--spoor)'; else uitkomst.style.background = '';
    uitkomst.textContent = o.resultaat;
  } }, o.label));
  return h('div', { class: 'kaart visual' }, kop(spec),
    spec.icoon ? h('div', { class: 'groot-icoon', 'aria-hidden': 'true' }, spec.icoon) : null,
    spec.waarde ? h('div', { class: 'groot-getal', style: { fontSize: '28px' } }, spec.waarde) : null,
    spec.tekst ? h('p', { class: 'klein', style: { margin: 0, textAlign: 'center' } }, spec.tekst) : null,
    h('div', { class: 'keuzeknoppen' }, knoppen), uitkomst, voet(spec));
}

// Een stroom: stappen die één voor één verschijnen, met pijlen ertussen (bv. omzet → kosten → winst).
function stroom(spec) {
  const stappen = spec.stappen.map((st) => h('div', { class: `stroomstap${st.accent ? ' accent' : ''}` },
    st.icoon ? h('span', { 'aria-hidden': 'true' }, st.icoon, ' ') : null, h('b', {}, st.titel), st.tekst ? h('span', { class: 'klein' }, st.tekst) : null));
  const delen = [];
  stappen.forEach((st, k) => { if (k) delen.push(h('div', { class: 'stroompijl', 'aria-hidden': 'true' }, '↓')); delen.push(st); });
  const el = h('div', { class: 'kaart visual' }, kop(spec), h('div', { class: 'stroom' }, delen), voet(spec));
  return bewegend(el, () => {
    delen.forEach((d) => d.classList.add('verborgen-zacht'));
    delen.forEach((d, k) => setTimeout(() => { if (d.isConnected) d.classList.remove('verborgen-zacht'); }, 300 + k * 420));
  });
}

// Balkjes van het slechtste tot het beste resultaat (bv. per beleggingsduur), met een duidelijke nullijn.
function bereik(spec) {
  const W = 300, H = 200, mt = 18, mb = 40;
  const lo = Math.min(0, ...spec.items.map((i) => i.min)), hi = Math.max(...spec.items.map((i) => i.max));
  const y = (v) => mt + (1 - (v - lo) / (hi - lo)) * (H - mt - mb);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafiek', role: 'img', 'aria-label': spec.titel });
  svg.append(s('line', { x1: 0, x2: W, y1: y(0), y2: y(0), stroke: 'var(--tekst)', 'stroke-width': 1.5 }));
  const t0 = s('text', { x: 2, y: y(0) - 4, 'font-size': 10, fill: 'var(--zacht)' }); t0.textContent = '0%'; svg.append(t0);
  const kol = (W - 30) / spec.items.length;
  const balken = spec.items.map((it, k) => {
    const x = 30 + k * kol + kol * 0.25, w = kol * 0.5;
    const g = s('g');
    const neg = s('rect', { x, width: w, y: y(0), height: 0, rx: 3, fill: 'var(--fout)' });
    const pos = s('rect', { x, width: w, y: y(0), height: 0, rx: 3, fill: 'var(--juist)' });
    const tMax = s('text', { x: x + w / 2, y: y(it.max) - 5, 'font-size': 11, 'font-weight': 800, 'text-anchor': 'middle', fill: 'var(--tekst)' });
    tMax.textContent = `${it.max > 0 ? '+' : ''}${it.max}${spec.eenheid || ''}`;
    const binnen = it.min > 0;  // een balk die volledig boven nul zweeft: ondergrens in de balk zelf
    const tMin = s('text', { x: x + w / 2, y: binnen ? y(it.min) - 4 : y(it.min) + 13, 'font-size': binnen ? 10 : 11, 'font-weight': 800, 'text-anchor': 'middle', fill: binnen ? '#fff' : 'var(--fout)' });
    tMin.textContent = `${it.min > 0 ? '+' : it.min < 0 ? '−' : ''}${Math.abs(it.min)}${spec.eenheid || ''}`;
    const lab = s('text', { x: x + w / 2, y: H - 4, 'font-size': 11, 'text-anchor': 'middle', fill: 'var(--zacht)', 'font-weight': 700 });
    lab.textContent = it.label;
    g.append(neg, pos, tMax, tMin, lab); svg.append(g);
    return { it, neg, pos, tMax, tMin };
  });
  const zet = (aan) => balken.forEach(({ it, neg, pos, tMax, tMin }, k) => {
    const doe = () => {
      const bovenkant = Math.max(it.min, 0), onderkant = Math.min(it.max, 0);
      pos.setAttribute('y', y(it.max)); pos.setAttribute('height', Math.max(0, y(bovenkant) - y(it.max)));
      neg.setAttribute('y', y(onderkant)); neg.setAttribute('height', Math.max(0, y(it.min) - y(onderkant)));
      tMax.style.opacity = 1; tMin.style.opacity = 1;
    };
    if (!aan) { pos.setAttribute('height', 0); neg.setAttribute('height', 0); pos.setAttribute('y', y(0)); neg.setAttribute('y', y(0)); tMax.style.opacity = 0; tMin.style.opacity = 0; return; }
    setTimeout(doe, 200 + k * 500);
  });
  zet(false);
  const el = h('div', { class: 'kaart visual bereik' }, kop(spec), svg,
    h('div', { class: 'legende' }, h('span', {}, h('i', { style: { background: 'var(--juist)' } }), 'winst'), h('span', {}, h('i', { style: { background: 'var(--fout)' } }), 'verlies')), voet(spec));
  return bewegend(el, () => { zet(false); setTimeout(() => zet(true), 60); });
}

// Een puntenwolk: elke belegging als bolletje, schommeling tegenover rendement.
function puntenwolk(spec) {
  const W = 300, H = 200, ml = 26, mb = 24, mt = 10, mr = 10;
  const x = (v) => ml + (v / spec.xMax) * (W - ml - mr), y = (v) => mt + (1 - v / spec.yMax) * (H - mt - mb);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafiek', role: 'img', 'aria-label': spec.titel });
  svg.append(s('line', { x1: ml, x2: W - mr, y1: y(0), y2: y(0), stroke: 'var(--rand)' }), s('line', { x1: ml, x2: ml, y1: mt, y2: y(0), stroke: 'var(--rand)' }));
  svg.append(s('line', { x1: x(0), y1: y(0), x2: x(spec.xMax), y2: y(spec.yMax), stroke: 'var(--accent)', 'stroke-width': 2, 'stroke-dasharray': '5 5', opacity: 0.6 }));
  const ax = s('text', { x: W - mr, y: H - 6, 'font-size': 10, 'text-anchor': 'end', fill: 'var(--zacht)' }); ax.textContent = `${spec.xLabel} →`;
  const ay = s('text', { x: 4, y: mt + 4, 'font-size': 10, fill: 'var(--zacht)', transform: `rotate(90 4 ${mt + 4})` }); ay.textContent = `${spec.yLabel} →`;
  svg.append(ax, ay);
  const punten = spec.punten.map((p) => {
    const g = s('g', { style: 'transition: opacity .4s' });
    const ic = s('text', { x: x(p.x), y: y(p.y) + 6, 'font-size': 18, 'text-anchor': 'middle' }); ic.textContent = p.icoon;
    const dx = p.dx ?? (p.x > spec.xMax * 0.75 ? -14 : 14);
    const lab = s('text', { x: x(p.x) + dx, y: y(p.y) + 4 + (p.dy || 0), 'font-size': 10.5, 'font-weight': 700, fill: 'var(--tekst)', 'text-anchor': dx < 0 ? 'end' : 'start' });
    lab.textContent = `${p.label} (${p.y}%)`;
    g.append(ic, lab); svg.append(g); return g;
  });
  const el = h('div', { class: 'kaart visual' }, kop(spec), svg,
    spec.buiten ? h('div', { class: 'klein', style: { fontWeight: 700 } }, `${spec.buiten.icoon} ${spec.buiten.tekst}`) : null, voet(spec));
  return bewegend(el, () => { punten.forEach((g) => { g.style.opacity = 0; }); punten.forEach((g, k) => setTimeout(() => { g.style.opacity = 1; }, 250 + k * 450)); });
}

const BOUWSTENEN = { emoji, kaarten, staven, lijnen, teller, raster, lijst, vergelijk, keuze, stroom, bereik, puntenwolk };

// Extra beelden die een eigen tekening nodig hebben, worden door visuals.js en simulaties.js aangevuld.
export function bouwBeeld(spec, ctx = {}, extra = {}) {
  if (!spec) return null;
  if (typeof spec === 'string') return extra[spec] ? extra[spec](ctx) : null;
  const maak = BOUWSTENEN[spec.type] || extra[spec.type];
  return maak ? maak(spec, ctx) : h('div', { class: 'kaart' }, spec.titel || '');
}
