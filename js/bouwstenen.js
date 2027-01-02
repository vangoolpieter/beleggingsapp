// Herbruikbare beelden voor de levels. Elk level beschrijft zijn beelden in zijn inhoudsbestand
// ({ "type": "staven", ... }); deze bouwstenen tekenen ze. Een bewegend beeld krijgt start(),
// dat de motor oproept als de begeleider uitgesproken is (of als je op het beeld tikt).
import { h, euro, toonIcoon } from './ui.js';
import { LANDEN as KAART, PUNTEN as KAART_PUNTEN, KAART_W, KAART_H } from './wereldkaart.js';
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
    h('div', { class: 'groot-icoon', 'aria-hidden': 'true', style: spec.spiegel ? { transform: 'scaleX(-1)' } : undefined }, toonIcoon(spec.icoon)),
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
    // Met 'deel': de balk in twee kleuren, onderaan het vaste deel (grijs), erboven de rest (goud), bv. de winst op winst.
    const tweeKleuren = it.deel != null && it.waarde > 0 ? `linear-gradient(to top, var(--paneel-rand) ${Math.min(100, (it.deel / it.waarde) * 100)}%, var(--accent) 0)` : undefined;
    const balk = h('i', { class: it.accent ? 'accent' : it.kleur || '', style: { height: '4px', background: tweeKleuren || (it.kleur ? kleurVan(it.kleur) : undefined) } });
    const lab = h('b', {}, spec.statisch && !spec.verborgenWaarden ? (it.tekst ?? opmaak(it.waarde, spec.eenheid, spec.decimalen)) : '');
    return { it, balk, lab, el: h('div', { class: 'staaf' }, h('div', { class: 'staaf-top' }, lab, balk), h('span', {}, it.label)) };
  });
  const zet = (aan) => delen.forEach((d, k) => {
    const doe = () => { if (!d.balk.isConnected) return; d.balk.style.height = `${Math.max(4, (Math.abs(d.it.waarde) / max) * hoogte)}px`; d.lab.textContent = d.it.tekst ?? opmaak(d.it.waarde, spec.eenheid, spec.decimalen); };
    if (!aan) { d.balk.style.height = '4px'; d.lab.textContent = ''; return; }
    if (spec.opeenvolgend) setTimeout(doe, k * (spec.tempo || 350)); else doe();
  });
  const onder = spec.onder ? h('div', { class: 'rij' }, spec.onder.map((o) => h('div', { class: 'vakje' }, h('span', {}, o.label), h('b', {}, o.waarde)))) : null;
  const legende = spec.legende ? h('div', { class: 'staaf-legende' }, spec.legende.map((l) => h('span', {}, h('i', { style: { background: l.kleur === 'accent' ? 'var(--accent)' : l.kleur === 'grijs' ? 'var(--paneel-rand)' : kleurVan(l.kleur) } }), l.tekst))) : null;
  const el = h('div', { class: 'kaart visual' }, kop(spec),
    h('div', { class: 'staven compact', style: { height: 'auto', minHeight: `${hoogte + 50}px`, paddingTop: '4px' } }, delen.map((d) => d.el)),
    legende,
    onder,
    voet(spec));
  if (spec.statisch) { setTimeout(() => zet(true), 0); return el; }
  onder?.classList.add('verborgen-zacht');
  const duur = 60 + (spec.opeenvolgend ? delen.length * (spec.tempo || 350) : 600);
  return bewegend(el, () => { zet(false); onder?.classList.add('verborgen-zacht'); setTimeout(() => zet(true), 60); setTimeout(() => onder?.classList.remove('verborgen-zacht'), duur); });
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
  if (r.bron === 'wereldCorona') { // dagstanden rond corona (per week, met de top en de laagste dag)
    const w = KOERSEN.wereldCorona.waarden, schaal = (r.start || w[0]) / w[0];
    return w.map((x) => x * schaal);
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
// Een mooie stap voor de y-as: 1, 2, 2,5 of 5 maal een macht van tien.
function mooieStap(bereik, aantal = 4) {
  const ruw = bereik / aantal, macht = 10 ** Math.floor(Math.log10(ruw));
  return [1, 2, 2.5, 5, 10].map((f) => f * macht).find((st) => st >= ruw) || 10 * macht;
}
const euroKort = (v) => `€ ${Math.round(v).toLocaleString('nl-BE')}`;

function lijnen(spec) {
  const W = 300, H = spec.hoogte || 170, ml = spec.yAs ? (spec.yBreed || 44) : 6, mr = 6, mt = 12, mb = 22;
  const reeksen = spec.series.map((r) => ({ ...r, p: reeksUit(r) }));
  const alle = reeksen.flatMap((r) => r.p);
  const log = !!spec.log;
  const tf = (v) => (log ? Math.log10(Math.max(v, 1e-6)) : v);
  let lo = Math.min(...alle.map(tf)), hi = Math.max(...alle.map(tf));
  if (!log && spec.vanNul !== false) lo = Math.min(lo, 0);
  if (spec.yMin != null) lo = spec.yMin; // de y-as start bij dit bedrag in plaats van bij 0
  const pad = (hi - lo) * 0.06; if (spec.yMin == null) lo -= pad; hi += pad;
  const loEind = lo, hiEind = hi;
  // Meeschalen: de y-as groeit mee met de hoogste waarde die al getekend is (geen logaritmische schaal nodig).
  const zetSchaal = (top) => { lo = 0; hi = top; const p = (hi - lo) * 0.06; lo -= p; hi += p; };
  const n = Math.max(...reeksen.map((r) => r.p.length));
  const x = (i, len) => ml + (i / Math.max(1, (len || n) - 1)) * (W - ml - mr);
  const y = (v) => mt + (1 - (tf(v) - lo) / (hi - lo)) * (H - mt - mb);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafiek', role: 'img', 'aria-label': spec.titel || 'Grafiek' });
  svg.append(s('line', { x1: ml, x2: W - mr, y1: H - mb, y2: H - mb, stroke: 'var(--rand)', 'stroke-width': 1 }));
  const raster = s('g', {}); svg.append(raster);
  const tekenRaster = () => { // lichte hulplijnen met bedragen, zodat je kan aflezen hoeveel het waard is
    raster.replaceChildren();
    if (!spec.yAs || log) return;
    const stap = mooieStap(hi - Math.max(lo, 0));
    for (let v = Math.ceil(Math.max(lo, 0) / stap) * stap; v <= hi; v += stap) {
      if (v === 0 && lo <= 0) continue;
      raster.append(s('line', { x1: ml, x2: W - mr, y1: y(v), y2: y(v), stroke: 'var(--rand)', 'stroke-width': 1, 'stroke-dasharray': '2 3' }));
      const t = s('text', { x: ml - 4, y: y(v) + 3.5, 'font-size': 9.5, fill: 'var(--zacht)', 'text-anchor': 'end' });
      t.textContent = spec.yAs === '€' ? euroKort(v) : `${Math.round(v).toLocaleString('nl-BE')}`; raster.append(t);
    }
  };
  tekenRaster();
  const paden = reeksen.map((r) => {
    const d = r.p.map((v, i) => `${i ? 'L' : 'M'}${x(i, r.p.length).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
    const pd = s('path', { d, fill: 'none', stroke: kleurVan(r.kleur), 'stroke-width': r.dik || 2.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': r.stippel ? '5 4' : undefined });
    svg.append(pd);
    return pd;
  });
  reeksen.forEach((r, k) => { if (r.boven) paden[k].parentNode.append(paden[k]); }); // deze lijn ligt bovenop waar lijnen samenvallen
  (spec.xLabels || []).forEach((t, k, arr) => { // een label is tekst (gelijk verdeeld) of { tekst, positie } (0 tot 1)
    const pos = typeof t === 'object' ? t.positie : arr.length === 1 ? 0.5 : k / (arr.length - 1);
    const tx = s('text', { x: ml + pos * (W - ml - mr), y: H - 6, 'font-size': 10, fill: 'var(--zacht)',
      'text-anchor': pos <= 0.02 ? 'start' : pos >= 0.98 ? 'end' : 'middle' });
    tx.textContent = typeof t === 'object' ? t.tekst : t; svg.append(tx);
  });
  // Eindwaarden naast de lijnen
  if (spec.eindWaarde) reeksen.forEach((r, k) => { // de eindwaarde automatisch, afgerond
    if (r.eindLabel || r.stippel || (k > 0 && !r.naam)) return;
    const v = r.p[r.p.length - 1], st = v >= 10000 ? 1000 : v >= 1000 ? 100 : v >= 100 ? 10 : 1; // afrondingsregel
    r.eindLabel = `± ${euroKort(Math.round(v / st) * st)}`;
  });
  const eindLabels = reeksen.filter((r) => r.eindLabel).map((r) => {
    const v = r.p[r.p.length - 1];
    const t = s('text', { x: W - mr - 2, y: y(v) + (r.eindOnder ? (r.eindAfstand || 14) : -6), 'font-size': 11, 'font-weight': 800, fill: kleurVan(r.kleur), 'text-anchor': 'end' });
    t.textContent = r.eindLabel; svg.append(t); return t;
  });
  // Waarden bij enkele punten (bv. € 100 aan de start, ± € 30 twintig jaar later)
  const waardeLabels = (spec.waarden || []).map((w) => {
    const r = reeksen[w.reeks || 0]; const i = Math.round((w.positie ?? 0) * (r.p.length - 1));
    const px = x(i, r.p.length), py = y(r.p[i]);
    const g = s('g', {});
    g.append(s('circle', { cx: px, cy: py, r: 3, fill: kleurVan(r.kleur) }));
    const t = s('text', { x: px, y: w.onder ? py + 15 : py - 7, 'font-size': 11, 'font-weight': 800, fill: 'var(--tekst)',
      'text-anchor': px > W - 40 ? 'end' : px < ml + 30 ? 'start' : 'middle' });
    t.textContent = w.tekst; g.append(t); svg.append(g); return g;
  });
  // De uitleg bij een markering ligt als een laag over de grafiek: de kaart wordt er niet groter door.
  const infoTekst = h('div', {});
  const info = h('div', { class: 'melding grafiek-info laag verborgen', onclick: (e) => { e.stopPropagation(); info.classList.add('verborgen'); } },
    h('button', { class: 'sluit-info', 'aria-label': 'Sluiten' }, '✕'), infoTekst);
  const markeringen = (spec.markers || []).map((m) => {
    const r = reeksen[m.reeks || 0]; const i = Math.round((m.positie ?? 0) * (r.p.length - 1));
    const g = s('g', { class: 'marker', tabindex: 0, role: 'button', 'aria-label': m.label });
    g.append(s('circle', { cx: x(i, r.p.length), cy: y(r.p[i]), r: 9, fill: 'var(--fout)', opacity: 0.18 }),
      s('circle', { cx: x(i, r.p.length), cy: y(r.p[i]), r: 4.5, fill: 'var(--fout)' }));
    const mx = x(i, r.p.length);
    const t = s('text', { x: mx, y: Math.min(H - mb - 4, y(r.p[i]) + 20), 'font-size': 10, 'font-weight': 800, fill: 'var(--fout)', 'text-anchor': mx > W - 40 ? 'end' : mx < 40 ? 'start' : 'middle' });
    t.textContent = m.label; g.append(t);
    const toon = (e) => { e?.stopPropagation(); infoTekst.textContent = m.tekst; info.classList.remove('verborgen'); };
    g.addEventListener('click', toon); g.addEventListener('keydown', (e) => { if (e.key === 'Enter') toon(e); });
    svg.append(g); return g;
  });
  const legende = reeksen.some((r) => r.naam) ? h('div', { class: 'legende' }, reeksen.filter((r) => r.naam).map((r) =>
    h('span', {}, h('i', { style: { background: kleurVan(r.kleur) } }), r.naam))) : null;
  const verschil = spec.verschil ? h('div', { class: 'jr-verschil' }, spec.verschil) : null; // verschijnt samen met de eindwaarden
  const el = h('div', { class: 'kaart visual' }, kop(spec), legende, h('div', { class: 'grafiek-vak' }, svg, info), verschil,
    spec.markers?.length ? h('p', { class: 'klein', style: { margin: 0 } }, 'Tik op een rood bolletje voor meer uitleg.') : null, voet(spec));
  const teken = () => {
    paden.forEach((pd) => {
      const len = pd.getTotalLength?.() || 1000;
      pd.style.transition = 'none'; pd.style.strokeDasharray = `${len} ${len}`; pd.style.strokeDashoffset = `${len}`;
      void pd.getBoundingClientRect();
      pd.style.transition = `stroke-dashoffset ${spec.duur || 2200}ms ease-in-out`; pd.style.strokeDashoffset = '0';
    });
    [...markeringen, ...eindLabels, ...waardeLabels, ...(verschil ? [verschil] : [])].forEach((m) => { m.style.opacity = 0; setTimeout(() => { m.style.transition = 'opacity .4s'; m.style.opacity = 1; }, spec.duur || 2200); });
  };
  if (spec.statisch) return el;
  if (spec.meeschalen) { // de lijn groeit punt per punt en de y-as schuift mee omhoog
    let beeld = 0;
    const toonLabels = (aan) => [...markeringen, ...eindLabels, ...waardeLabels, ...(verschil ? [verschil] : [])].forEach((m) => { m.style.transition = aan ? 'opacity .4s' : 'none'; m.style.opacity = aan ? 1 : 0; });
    const speelMee = () => {
      const mijn = ++beeld, t0 = performance.now(), D = spec.duur || 2200;
      toonLabels(false);
      const stap = (nu) => {
        if (mijn !== beeld) return;
        const f = Math.min(1, (nu - t0) / D), e = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2;
        const stukken = reeksen.map((r) => {
          const m = e * (r.p.length - 1), i = Math.floor(m), rest = m - i;
          const zicht = r.p.slice(0, i + 1);
          if (i < r.p.length - 1) zicht.push(r.p[i] + (r.p[i + 1] - r.p[i]) * rest);
          return { r, zicht, m };
        });
        zetSchaal(Math.max(spec.schaalMin || 0, ...stukken.flatMap((st) => st.zicht)));
        if (f >= 1) { lo = loEind; hi = hiEind; }
        tekenRaster();
        stukken.forEach(({ r, zicht, m }, k) => {
          const d = zicht.map((v, j) => `${j ? 'L' : 'M'}${x(Math.min(j, m), r.p.length).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
          paden[k].setAttribute('d', d); paden[k].style.opacity = '1';
        });
        if (f < 1) requestAnimationFrame(stap); else toonLabels(true);
      };
      requestAnimationFrame(stap);
    };
    paden.forEach((pd) => { pd.style.opacity = '0'; });
    toonLabels(false);
    return bewegend(el, speelMee);
  }
  // Vóór de start: enkel de assen; de lijnen en labels verschijnen pas als de animatie loopt.
  paden.forEach((pd) => { pd.style.opacity = '0'; });
  [...markeringen, ...eindLabels, ...waardeLabels, ...(verschil ? [verschil] : [])].forEach((m) => { m.style.opacity = 0; });
  return bewegend(el, () => { paden.forEach((pd) => { pd.style.opacity = '1'; }); teken(); });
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

// Een koersbord van één aandeel. Links de kopers, rechts de verkopers met elk hun prijs. Elke koper neemt het
// goedkoopste aandeel dat nog te koop is, en de laatste prijs is de koers.
function koersbord(spec) {
  const n = spec.stappen.length, B = 120, H = 40;
  const lijn = s('polyline', { fill: 'none', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  const koers = h('b', { class: 'kb-koers' }), pijl = h('span', { class: 'kb-pijl', 'aria-hidden': 'true' }, '▲');
  const svg = s('svg', { viewBox: `0 0 ${B} ${H}`, class: 'kb-lijn', 'aria-hidden': 'true' }); svg.append(lijn);
  const bord = h('div', { class: 'kb-bord' }, h('span', { class: 'kb-naam' }, spec.naam), h('div', { class: 'kb-stand' }, koers, pijl, svg));
  const koper = h('span', { class: 'kb-koper' });
  const verkopers = spec.stappen.map((st) => { const staat = h('span', {}, '1 aandeel'); return { staat, el: h('div', { class: 'kb-verkoper' }, staat, h('b', {}, opmaak(st.koers, '€'))) }; });
  const uitleg = h('p', { class: 'klein kb-uitleg' });
  const min = spec.stappen[0].koers, max = spec.stappen[n - 1].koers;
  const punt = (k) => `${6 + k * ((B - 12) / n)},${H - 6 - (spec.stappen[Math.max(0, k - 1)].koers - min) / (max - min) * (H - 12)}`;
  const zet = (i) => {
    const st = spec.stappen[i];
    koers.textContent = opmaak(st.koers, '€'); pijl.style.visibility = i ? 'visible' : 'hidden';
    lijn.setAttribute('points', Array.from({ length: i + 2 }, (_, k) => punt(k)).join(' '));
    koper.textContent = `🧑 ${st.kopers}`; koper.classList.toggle('nieuw', !!st.nieuw);
    verkopers.forEach((v, k) => { v.el.classList.toggle('weg', k < i); v.el.classList.toggle('nu', k === i); v.staat.textContent = k < i ? 'verkocht' : '1 aandeel'; });
    uitleg.textContent = st.tekst;
  };
  let timer;
  const speel = () => {
    clearInterval(timer); let i = 0; zet(0);
    timer = setInterval(() => { if (!bord.isConnected || ++i >= n) { clearInterval(timer); return; } zet(i); }, spec.tempo || 1700);
  };
  zet(0);
  return bewegend(h('div', { class: 'kaart visual koersbord' }, kop(spec), bord,
    h('div', { class: 'kb-markt' }, h('div', { class: 'kb-kolom' }, h('span', { class: 'klein' }, 'Kopers'), koper),
      h('div', { class: 'kb-kolom' }, h('span', { class: 'klein' }, 'Verkopers vragen'), verkopers.map((v) => v.el))), uitleg, voet(spec)), speel);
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

// Honderd muntjes van € 1 die per laag (land, bedrijf, munt) anders kleuren. De lagen lopen vanzelf na elkaar,
// daarna kan je zelf tikken op een laag.
function honderd(spec) {
  const bol = Array.from({ length: 100 }, () => h('i', {}));
  const tekst = h('p', { class: 'klein', style: { margin: 0, minHeight: '3.2em' } });
  const legende = h('div', { class: 'legende' });
  let huidig = -1, timers = [];
  const knoppen = spec.lagen.map((l, k) => h('button', { class: 'chip', 'aria-pressed': 'false', onclick: () => { timers.forEach(clearTimeout); toon(k); } }, l.knop));
  const toon = (k) => {
    huidig = k; const l = spec.lagen[k];
    knoppen.forEach((b, j) => { b.classList.toggle('gekozen', j === k); b.setAttribute('aria-pressed', String(j === k)); });
    bol.forEach((b) => { b.style.background = ''; });
    bol.forEach((b, i) => setTimeout(() => { if (b.isConnected && huidig === k) b.style.background = i < l.aan ? kleurVan(l.kleur || 'accent') : 'var(--rand)'; }, 120 + i * 9));
    legende.replaceChildren(h('span', {}, h('i', { style: { background: kleurVan(l.kleur || 'accent') } }), l.aanTekst), h('span', {}, h('i', { style: { background: 'var(--rand)' } }), l.restTekst));
    tekst.textContent = l.tekst;
  };
  const el = h('div', { class: 'kaart visual' }, kop(spec), h('div', { class: 'chips', style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } }, knoppen),
    h('div', { class: 'bolletjes', style: { gridTemplateColumns: 'repeat(10, 1fr)', width: '100%', maxWidth: '230px', margin: '0 auto' } }, bol), legende, tekst, voet(spec));
  toon(0);
  return bewegend(el, () => {
    timers.forEach(clearTimeout); timers = [];
    spec.lagen.forEach((_, k) => timers.push(setTimeout(() => { if (el.isConnected) toon(k); }, k * (spec.tempo || 3200))));
  });
}

// Een kassabon of overzicht: regels met bedragen, die één voor één verschijnen.
function lijst(spec) {
  const regels = spec.regels.map((r) => h('div', { class: `bonregel${r.accent ? ' accent' : ''}` }, h('span', {}, r.label), h('b', {}, r.waarde)));
  const totaal = spec.totaal ? h('div', { class: 'bonregel totaal' }, h('span', {}, spec.totaal.label), h('b', {}, spec.totaal.waarde)) : null;
  const el = h('div', { class: 'kaart visual bon' }, kop(spec), regels, totaal, voet(spec));
  [...regels, totaal].filter(Boolean).forEach((r) => r.classList.add('verborgen-zacht')); // pas zichtbaar als de animatie start
  return bewegend(el, () => {
    [...regels, totaal].filter(Boolean).forEach((r) => r.classList.add('verborgen-zacht'));
    [...regels, totaal].filter(Boolean).forEach((r, k) => setTimeout(() => { if (r.isConnected) r.classList.remove('verborgen-zacht'); }, 300 + k * 550));
  });
}

// Twee kolommen naast elkaar om te vergelijken. Beide kolommen delen dezelfde rijen (subgrid), zodat
// titel en regels links en rechts altijd op gelijke hoogte beginnen, ook als er één over meer lijnen loopt.
function vergelijk(spec) {
  const kanten = [spec.links, spec.rechts];
  const n = Math.max(...kanten.map((k) => (k.regels || []).length));
  const rij = (el, r) => { el.style.gridRow = String(r); return el; };
  const kolom = (k) => {
    const el = h('div', { class: `vakje vergelijk-kolom${k.accent ? ' accent' : ''}` },
      k.icoon ? rij(h('div', { class: 'kaartje-icoon', 'aria-hidden': 'true' }, k.icoon), 1) : null, rij(h('b', {}, k.titel), 2),
      (k.regels || []).map((r, i) => rij(h('span', {}, r), 3 + i)),
      k.onder ? rij(h('div', { class: 'kaartje-waarde' }, k.onder), 3 + n) : null);
    el.style.gridRow = `1 / span ${3 + n}`;
    return el;
  };
  const vakken = h('div', { class: 'rij vergelijk-rij' }, kanten.map(kolom));
  const el = h('div', { class: 'kaart visual' }, kop(spec), vakken, voet(spec));
  if (spec.naZin) { // eerst enkel de titel; de vakken komen pas als de alinea uit is
    vakken.classList.add('verborgen-zacht');
    el.start = () => vakken.classList.remove('verborgen-zacht');
  }
  return el;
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
  delen.forEach((d) => d.classList.add('verborgen-zacht')); // pas zichtbaar als de animatie start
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
  const W = 300, H = 222, ml = 44, mb = 38, mt = 10, mr = 12;
  const x = (v) => ml + (v / spec.xMax) * (W - ml - mr), y = (v) => mt + (1 - v / spec.yMax) * (H - mt - mb);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafiek', role: 'img', 'aria-label': spec.titel });
  svg.append(s('line', { x1: ml, x2: W - mr, y1: y(0), y2: y(0), stroke: 'var(--rand)' }), s('line', { x1: ml, x2: ml, y1: mt, y2: y(0), stroke: 'var(--rand)' }));
  // Waarden op beide assen, met lichte hulplijnen.
  const as = (t, o) => { const e = s('text', { 'font-size': 9.5, fill: 'var(--zacht)', ...o }); e.textContent = t; svg.append(e); };
  for (let v = 0; v <= spec.yMax; v += spec.yStap) {
    if (v) svg.append(s('line', { x1: ml, x2: W - mr, y1: y(v), y2: y(v), stroke: 'var(--rand)', 'stroke-width': 0.7, opacity: 0.7 }));
    as(`${v}%`, { x: ml - 5, y: y(v) + 3.5, 'text-anchor': 'end' });
  }
  for (let v = 0; v <= spec.xMax; v += spec.xStap) {
    if (v) svg.append(s('line', { x1: x(v), x2: x(v), y1: y(0), y2: y(0) + 4, stroke: 'var(--rand)' }));
    as(`${v}%`, { x: x(v), y: y(0) + 14, 'text-anchor': 'middle' });
  }
  // De trendlijn is berekend uit de punten zelf (kleinste kwadraten), niet zomaar van hoek tot hoek.
  const n = spec.punten.length, gx = spec.punten.reduce((a, p) => a + p.x, 0) / n, gy = spec.punten.reduce((a, p) => a + p.y, 0) / n;
  const helling = spec.punten.reduce((a, p) => a + (p.x - gx) * (p.y - gy), 0) / spec.punten.reduce((a, p) => a + (p.x - gx) ** 2, 0);
  const lijnY = (v) => gy + helling * (v - gx), x0 = Math.max(0, gx - gy / helling);
  const trend = s('line', { x1: x(x0), y1: y(lijnY(x0)), x2: x(spec.xMax), y2: y(lijnY(spec.xMax)), stroke: 'var(--accent)', 'stroke-width': 2, 'stroke-dasharray': '5 5', opacity: 0, style: 'transition: opacity .6s' });
  svg.append(trend);
  const ax = s('text', { x: W - mr, y: H - 6, 'font-size': 10, 'text-anchor': 'end', fill: 'var(--zacht)' }); ax.textContent = `${spec.xLabel} →`;
  const ay = s('text', { x: 10, y: mt, 'font-size': 10, fill: 'var(--zacht)', 'text-anchor': 'end', transform: `rotate(-90 10 ${mt})` }); ay.textContent = `${spec.yLabel} →`;
  svg.append(ax, ay);
  const punten = spec.punten.map((p) => {
    const g = s('g', { style: 'transition: opacity .4s' });
    const ic = s('text', { x: x(p.x), y: y(p.y) + 6, 'font-size': 18, 'text-anchor': 'middle' }); ic.textContent = p.icoon;
    const dx = p.dx ?? (p.x > spec.xMax * 0.75 ? -14 : 14);
    const lab = s('text', { x: x(p.x) + dx, y: y(p.y) + 4 + (p.dy || 0), 'font-size': 10.5, 'font-weight': 700, fill: 'var(--tekst)', stroke: 'var(--card)', 'stroke-width': 3, 'paint-order': 'stroke', 'text-anchor': dx < 0 ? 'end' : 'start' });
    lab.textContent = `${p.label} (${p.y}%)`;
    g.append(ic, lab); svg.append(g); return g;
  });
  const el = h('div', { class: 'kaart visual' }, kop(spec), svg,
    spec.buiten ? h('div', { class: 'klein', style: { fontWeight: 700 } }, `${spec.buiten.icoon} ${spec.buiten.tekst}`) : null, voet(spec));
  punten.forEach((g) => { g.style.opacity = 0; });
  return bewegend(el, () => {
    trend.setAttribute('opacity', 0); punten.forEach((g) => { g.style.opacity = 0; });
    punten.forEach((g, k) => setTimeout(() => { g.style.opacity = 1; }, 250 + k * 450));
    setTimeout(() => trend.setAttribute('opacity', 0.6), 250 + punten.length * 450);
  });
}

// Het verloop van één waarde als verhaal: de lijn tekent zich stuk per stuk en stopt bij elke gebeurtenis,
// met het label in de grafiek. Onderaan een vloer (bv. € 0) met een eigen uitleg.
function verloop(spec) {
  const W = 300, H = 210, ml = 14, mr = 14, mt = 20, mb = 44;
  const pts = spec.punten; // [{ waarde, label? }]
  const hi = Math.max(...pts.map((p) => p.waarde)) * 1.08, lo = Math.min(0, ...pts.map((p) => p.waarde));
  const x = (i) => ml + (i / (pts.length - 1)) * (W - ml - mr);
  const y = (v) => mt + (1 - (v - lo) / (hi - lo)) * (H - mt - mb);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafiek', role: 'img', 'aria-label': spec.titel });
  const vloerY = y(spec.vloer ?? 0);
  svg.append(s('line', { x1: ml, x2: W - mr, y1: vloerY, y2: vloerY, stroke: 'var(--fout)', 'stroke-width': 3, 'stroke-linecap': 'round' }));
  const lijn = s('polyline', { fill: 'none', stroke: 'var(--accent)', 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', points: '' });
  svg.append(lijn);
  const lagen = pts.map((p, i) => {
    const g = s('g', { style: 'opacity:0; transition: opacity .35s' });
    const cx = x(i), cy = y(p.waarde);
    g.append(s('circle', { cx, cy, r: 4.5, fill: 'var(--accent)', stroke: 'var(--card)', 'stroke-width': 2 }));
    const waarde = s('text', { x: cx + (i === pts.length - 1 ? -6 : 6), y: cy - 8, 'font-size': 12, 'font-weight': 800, fill: 'var(--tekst)', 'text-anchor': i === pts.length - 1 ? 'end' : 'start' });
    waarde.textContent = `€ ${p.waarde.toLocaleString('nl-BE')}`;
    g.append(waarde);
    if (p.label) { // de gebeurtenis onder de grafiek, recht onder het punt, met een stippellijn ernaartoe
      if (cy < vloerY - 6) g.append(s('line', { x1: cx, x2: cx, y1: cy + 6, y2: vloerY - 2, stroke: 'var(--zacht)', 'stroke-dasharray': '2 3', 'stroke-width': 1 }));
      const anker = i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle';
      const lx = i === 0 ? cx - 6 : i === pts.length - 1 ? cx + 6 : cx;
      p.label.split('\n').forEach((r, k) => {
        const t = s('text', { x: lx, y: vloerY + 16 + k * 12, 'font-size': 10.5, 'font-weight': 700, fill: 'var(--tekst)', 'text-anchor': anker });
        t.textContent = r; g.append(t);
      });
    }
    svg.append(g); return g;
  });
  const vloerTekst = h('div', { class: 'vloer-tekst', style: { opacity: 0, transition: 'opacity .4s' } }, spec.vloerTekst);
  let timers = [];
  const speel = () => {
    timers.forEach(clearTimeout); timers = [];
    lagen.forEach((g) => { g.style.opacity = 0; }); vloerTekst.style.opacity = 0; lijn.setAttribute('points', '');
    let tot = []; const stap = spec.tempo || 2200;
    pts.forEach((p, i) => {
      timers.push(setTimeout(() => {
        if (!lijn.isConnected) return;
        const van = tot.length ? tot[tot.length - 1] : null; const naar = [x(i), y(p.waarde)];
        if (!van) { tot.push(naar); lijn.setAttribute('points', naar.join(',')); lagen[i].style.opacity = 1; return; }
        const t0 = performance.now(), duur = 700;
        const anim = (t) => {
          const f = Math.min(1, (t - t0) / duur);
          const tussen = [van[0] + (naar[0] - van[0]) * f, van[1] + (naar[1] - van[1]) * f];
          lijn.setAttribute('points', [...tot, tussen].map((q) => q.join(',')).join(' '));
          if (f < 1) requestAnimationFrame(anim); else { tot.push(naar); lagen[i].style.opacity = 1; if (i === pts.length - 1) vloerTekst.style.opacity = 1; }
        };
        requestAnimationFrame(anim);
      }, 300 + i * stap));
    });
  };
  const el = h('div', { class: 'kaart visual' }, kop(spec), svg, vloerTekst, voet(spec));
  return bewegend(el, speel);
}

// Twee even grote pizza's: de ene in weinig grote stukken, de andere in veel kleine. Voor hetzelfde geld
// licht bij allebei evenveel pizza op.
function pizza(spec) {
  const W = 300, H = 150, r = 58;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafiek', role: 'img', 'aria-label': spec.titel });
  const taart = (cx, n, aanN) => {
    const g = s('g');
    g.append(s('circle', { cx, cy: 72, r: r + 4, fill: '#E9B36A' }));
    g.append(s('circle', { cx, cy: 72, r, fill: '#F6D27A' }));
    for (let k = 0; k < n; k++) {
      const a = -Math.PI / 2 + (k / n) * 2 * Math.PI;
      g.append(s('line', { x1: cx, y1: 72, x2: cx + r * Math.cos(a), y2: 72 + r * Math.sin(a), stroke: '#C98F43', 'stroke-width': n > 20 ? 0.6 : 1.6 }));
    }
    const stukken = [];
    for (let k = 0; k < aanN; k++) {
      const a0 = -Math.PI / 2 + (k / n) * 2 * Math.PI, a1 = -Math.PI / 2 + ((k + 1) / n) * 2 * Math.PI;
      const d = `M${cx},72 L${cx + r * Math.cos(a0)},${72 + r * Math.sin(a0)} A${r},${r} 0 0 1 ${cx + r * Math.cos(a1)},${72 + r * Math.sin(a1)} Z`;
      const p = s('path', { d, fill: 'var(--accent)', stroke: '#B0702A', 'stroke-width': 0.5, style: 'opacity:0; transition: opacity .25s' }); g.append(p); stukken.push(p);
    }
    svg.append(g); return stukken;
  };
  const links = taart(78, spec.links.stukken, spec.links.aan), rechts = taart(222, spec.rechts.stukken, spec.rechts.aan);
  const onder = (cx, t, t2) => { const a = s('text', { x: cx, y: H - 2, 'font-size': 11.5, 'font-weight': 800, 'text-anchor': 'middle', fill: 'var(--tekst)' }); a.textContent = t; svg.append(a); };
  onder(78, spec.links.label); onder(222, spec.rechts.label);
  const uitleg = h('div', { class: 'vergelijk-uitleg', style: { opacity: 0, transition: 'opacity .4s', fontWeight: 700, textAlign: 'center' } }, spec.conclusie);
  let timers = [];
  const speel = () => {
    timers.forEach(clearTimeout); timers = []; [...links, ...rechts].forEach((p) => { p.style.opacity = 0; }); uitleg.style.opacity = 0;
    links.forEach((p, k) => timers.push(setTimeout(() => { p.style.opacity = 1; }, 500 + k * 250)));
    rechts.forEach((p, k) => timers.push(setTimeout(() => { p.style.opacity = 1; }, 1500 + k * 180)));
    timers.push(setTimeout(() => { uitleg.style.opacity = 1; }, 1500 + rechts.length * 180 + 400));
  };
  const el = h('div', { class: 'kaart visual' }, kop(spec), svg, uitleg, voet(spec));
  return bewegend(el, speel);
}

// Winst en verlies per groep (bv. per jaar): balken vanaf een nullijn, omhoog of omlaag, met een kleur per reeks.
function plusmin(spec) {
  const W = 300, H = 220, mt = 18, mb = 46;
  const alle = spec.groepen.flatMap((g) => g.waarden);
  const hi = Math.max(0, ...alle), lo = Math.min(0, ...alle);
  const y = (v) => mt + (1 - (v - lo) / (hi - lo)) * (H - mt - mb);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafiek', role: 'img', 'aria-label': spec.titel });
  const breed = W / spec.groepen.length, n = spec.reeksen.length, bw = Math.min(34, (breed * 0.7) / n);
  const balken = [];
  spec.groepen.forEach((g, gi) => {
    const x0 = gi * breed + (breed - bw * n - 4 * (n - 1)) / 2;
    g.waarden.forEach((v, ri) => {
      const x = x0 + ri * (bw + 4);
      const rect = s('rect', { x, width: bw, y: y(0), height: 0, rx: 3, fill: kleurVan(spec.reeksen[ri].kleur), style: 'transition: all .6s' });
      const t = s('text', { x: x + bw / 2, y: v >= 0 ? y(v) - 5 : y(v) + 13, 'font-size': 11, 'font-weight': 800, 'text-anchor': 'middle', fill: v >= 0 ? 'var(--juist)' : 'var(--fout)', style: 'opacity:0; transition: opacity .3s' });
      t.textContent = `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}${spec.eenheid || ''}`;
      svg.append(rect, t); balken.push({ v, rect, t });
    });
    const lab = s('text', { x: gi * breed + breed / 2, y: H - 6, 'font-size': 12, 'font-weight': 800, 'text-anchor': 'middle', fill: 'var(--tekst)' });
    lab.textContent = g.label; svg.append(lab);
  });
  svg.append(s('line', { x1: 0, x2: W, y1: y(0), y2: y(0), stroke: 'var(--tekst)', 'stroke-width': 1.5 }));
  const zet = (aan) => balken.forEach(({ v, rect, t }, k) => {
    if (!aan) { rect.setAttribute('y', y(0)); rect.setAttribute('height', 0); t.style.opacity = 0; return; }
    setTimeout(() => { rect.setAttribute('y', v >= 0 ? y(v) : y(0)); rect.setAttribute('height', Math.abs(y(v) - y(0))); t.style.opacity = 1; }, 200 + k * 350);
  });
  zet(false);
  const legende = h('div', { class: 'legende' }, spec.reeksen.map((r) => h('span', {}, h('i', { style: { background: kleurVan(r.kleur) } }), r.naam)));
  const el = h('div', { class: 'kaart visual' }, kop(spec), legende, svg, voet(spec));
  return bewegend(el, () => { zet(false); setTimeout(() => zet(true), 60); });
}

// Eén grote mand met tien eieren tegenover tien kleine manden met elk één ei. Je laat een mand vallen en ziet welke eieren breken.
function manden(spec) {
  const W = 300, H = 180, GROND = 152;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafiek', role: 'img', 'aria-label': spec.titel });
  svg.append(s('line', { x1: 0, x2: W, y1: GROND, y2: GROND, stroke: 'var(--rand)', 'stroke-width': 2 }));
  const laag = s('g'); // gebroken eieren op de grond, boven alles
  // Een ei: heel in de mand, of als gebroken ei (plas met dooier en scherven) op de grond
  const ei = (x, y, r) => {
    const heel = s('ellipse', { cx: x, cy: y, rx: r * 0.78, ry: r, fill: '#F3E3C6', stroke: '#C9A877', 'stroke-width': 1, style: 'transition: opacity .2s' });
    return {
      heel,
      breek: (gx) => {
        heel.style.opacity = 0;
        const g = s('g', { transform: `translate(${gx} ${GROND - 3})`, class: 'splat' });
        g.append(s('path', { d: 'M-13 2 C-14 -4 -6 -7 0 -6 C7 -8 15 -4 13 1 C15 5 6 7 0 6 C-7 8 -15 6 -13 2Z', fill: '#FFFBF2', stroke: '#E6D6B8', 'stroke-width': 0.8 }),
          s('circle', { cx: 1, cy: -0.5, r: 4.6, fill: '#F2B21B' }),
          s('path', { d: 'M-12 -2 l3 -7 l2.5 4 l2.5 -5 l2 7Z', fill: '#F3E3C6', stroke: '#C9A877', 'stroke-width': 0.8 }),
          s('path', { d: 'M6 -1 l2.5 -6 l2.5 3.5 l2.5 -3 l1 6Z', fill: '#F3E3C6', stroke: '#C9A877', 'stroke-width': 0.8 }));
        laag.append(g);
      },
      herstel: () => { heel.style.opacity = 1; },
    };
  };
  const mand = (x, y, b, hgt) => {
    const g = s('g', { style: 'transition: transform .45s cubic-bezier(.5,0,1,1)' });
    g.append(s('path', { d: `M${x} ${y} L${x + b} ${y} L${x + b * 0.86} ${y + hgt} L${x + b * 0.14} ${y + hgt}Z`, fill: '#C98F43', stroke: '#8A5A22', 'stroke-width': 1.2 }));
    for (let k = 1; k < 3; k++) g.append(s('line', { x1: x + b * 0.05 * k, y1: y + (hgt * k) / 3, x2: x + b - b * 0.05 * k, y2: y + (hgt * k) / 3, stroke: '#8A5A22', 'stroke-width': 0.8, opacity: 0.6 }));
    return g;
  };
  // Links: één grote mand met tien eieren
  const groot = mand(18, 96, 118, 46);
  const grootEieren = [[0, 0], [1, 0], [2, 0], [3, 0], [0.5, -1], [1.5, -1], [2.5, -1], [1, -2], [2, -2], [1.5, -3]].map(([c, r]) => {
    const e = ei(44 + c * 22, 92 + r * 13, 8); groot.append(e.heel); return e; });
  svg.append(groot);
  // Rechts: tien kleine manden met elk één ei
  const klein = [];
  for (let k = 0; k < 10; k++) {
    const x = 160 + (k % 5) * 27, y = 56 + Math.floor(k / 5) * 50;
    const m = mand(x, y, 23, 15); const e = ei(x + 11.5, y - 4, 6); m.append(e.heel); svg.append(m); klein.push({ m, e, x });
  }
  svg.append(laag);
  const lab = (x, t) => { const tx = s('text', { x, y: H - 4, 'font-size': 11, 'font-weight': 800, 'text-anchor': 'middle', fill: 'var(--tekst)' }); tx.textContent = t; svg.append(tx); };
  lab(77, '1 mand, 10 eieren'); lab(225, '10 manden, elk 1 ei');
  const uitkomst = h('div', { class: 'melding verborgen', style: { textAlign: 'center' } });
  const reset = () => {
    laag.replaceChildren(); groot.style.transform = ''; grootEieren.forEach((e) => e.herstel());
    klein.forEach(({ m, e }) => { m.style.transform = ''; e.herstel(); });
  };
  const val = (welk) => {
    reset();
    requestAnimationFrame(() => {
      if (welk === 'groot') {
        groot.style.transformOrigin = '77px 142px'; groot.style.transform = 'translateY(6px) rotate(-14deg)';
        setTimeout(() => {
          grootEieren.forEach((e, k) => setTimeout(() => e.breek(12 + k * 15), k * 70));
          setTimeout(() => { uitkomst.className = 'melding tekort'; uitkomst.style.textAlign = 'center'; uitkomst.textContent = 'Alle tien eieren zijn stuk.'; }, 800);
        }, 400);
      } else {
        const { m, e, x } = klein[7]; m.style.transformOrigin = `${x + 11}px 128px`; m.style.transform = 'translateY(20px) rotate(-60deg)';
        setTimeout(() => {
          e.breek(x - 4);
          uitkomst.className = 'melding goed'; uitkomst.style.textAlign = 'center'; uitkomst.textContent = 'Eén ei is stuk, de andere negen zijn heel.';
        }, 450);
      }
    });
  };
  const knoppen = [['groot', 'Laat de grote mand vallen'], ['klein', 'Laat één kleine mand vallen']].map(([w, t]) =>
    h('button', { class: 'knop tweede klein-knop', onclick: (e) => { knoppen.forEach((k) => k.classList.toggle('gekozen', k === e.currentTarget)); val(w); } }, t));
  return h('div', { class: 'kaart visual' }, kop(spec), svg, h('div', { class: 'keuzeknoppen kolom' }, knoppen), uitkomst);
}

// Een wereldkaart die landen inkleurt, groep per groep (bv. eerst de ontwikkelde landen, dan de groeilanden).
function wereld(spec) {
  const svg = s('svg', { viewBox: `0 0 ${KAART_W} ${KAART_H}`, class: 'grafiek kaart-wereld', role: 'img', 'aria-label': spec.titel });
  const vak = {};
  for (const [naam, d] of Object.entries(KAART)) { const p = s('path', { d, fill: 'var(--paneel-rand)', stroke: 'var(--card)', 'stroke-width': 0.4 }); vak[naam] = p; svg.append(p); }
  const groepen = spec.groepen.map((g) => {
    const delen = g.landen.map((naam) => {
      if (vak[naam]) return vak[naam];
      const pt = KAART_PUNTEN[naam]; if (!pt) return null;
      const c = s('circle', { cx: pt[0], cy: pt[1], r: 2.2, fill: 'var(--paneel-rand)', stroke: 'var(--card)', 'stroke-width': 0.6 }); svg.append(c); return c;
    }).filter(Boolean);
    return { ...g, delen };
  });
  const legende = h('div', { class: 'legende' }, groepen.map((g) => h('span', { style: { opacity: 0.25, transition: 'opacity .4s' } }, h('i', { style: { background: kleurVan(g.kleur) } }), g.naam)));
  const uitleg = h('div', { class: 'kaart-feiten' }, (spec.feiten || []).map((f) => h('div', { class: 'vakje', style: { opacity: 0.25, transition: 'opacity .4s' } }, h('b', {}, f.titel), h('span', {}, f.tekst))));
  let timers = [];
  const speel = () => {
    timers.forEach(clearTimeout); timers = [];
    groepen.forEach((g) => g.delen.forEach((p) => { p.style.transition = 'fill .35s'; p.setAttribute('fill', 'var(--paneel-rand)'); }));
    [...legende.children, ...uitleg.children].forEach((x) => { x.style.opacity = 0.25; });
    let t = 300;
    groepen.forEach((g, gi) => {
      timers.push(setTimeout(() => { legende.children[gi].style.opacity = 1; if (uitleg.children[gi]) uitleg.children[gi].style.opacity = 1; }, t));
      g.delen.forEach((p, k) => timers.push(setTimeout(() => p.setAttribute('fill', kleurVan(g.kleur)), t + k * 55)));
      t += g.delen.length * 55 + 900;
    });
  };
  const el = h('div', { class: 'kaart visual' }, kop(spec), svg, legende, uitleg, voet(spec));
  return bewegend(el, speel);
}

// Een ranglijst die jaar na jaar herschikt: elke rij schuift naar zijn nieuwe plaats.
// De top 3 van het eerste jaar blijft goud omrand, met hun spoor van plaatsen; de medailles gaan naar wie dat jaar bovenaan staat.
function ranglijst(spec) {
  const jaren = spec.jaren; // [[naam, ...] van plaats 1 tot laatste] per jaar
  const wie = spec.deelnemers; // { naam: icoon }
  const n = jaren[0].length, RIJ = 23, tempo = spec.tempo || 2600;
  const volgers = jaren[0].slice(0, 3);
  const plaats = (j, naam) => jaren[j].indexOf(naam);
  const pct = (j, r) => { const m = spec.markt[j]; const v = Math.round((m + (n / 2 - 0.5 - r) * 1.7) * 10) / 10; return `${v > 0 ? '+' : ''}${v.toLocaleString('nl-BE')}%`; };
  const medaille = ['🥇', '🥈', '🥉'];
  const kolom = h('div', { class: 'rl-nrs' }, ...jaren[0].map((_, r) => h('div', { class: 'rl-nr', style: { height: RIJ + 'px' } }, r < 3 ? medaille[r] : String(r + 1))));
  const rijen = {};
  const veld = h('div', { class: 'rl-veld', style: { height: n * RIJ + 'px' } });
  jaren[0].forEach((naam) => {
    const volgt = volgers.includes(naam);
    const spoor = h('span', { class: 'rl-spoor' });
    const waarde = h('span', { class: 'rl-pct' });
    const rij = h('div', { class: 'rl-rij' + (volgt ? ' volgt' : ''), style: { height: (RIJ - 3) + 'px' } },
      h('span', { class: 'rl-icoon', 'aria-hidden': 'true' }, wie[naam]), h('span', { class: 'rl-naam' }, naam), spoor, waarde);
    rijen[naam] = { rij, spoor, waarde, volgt };
    veld.append(rij);
  });
  const jaarLabel = h('div', { class: 'rl-jaar' });
  const stippen = h('div', { class: 'rl-stippen' }, ...jaren.map(() => h('i')));
  const teller = h('div', { class: 'rl-teller' });
  function toon(j, zacht) {
    jaarLabel.textContent = `Jaar ${j + 1}`;
    [...stippen.children].forEach((d, k) => d.classList.toggle('aan', k <= j));
    Object.entries(rijen).forEach(([naam, o]) => {
      const r = plaats(j, naam);
      o.rij.style.transition = zacht ? 'transform .9s cubic-bezier(.5,0,.2,1)' : 'none';
      o.rij.style.transform = `translateY(${r * RIJ}px)`;
      o.rij.classList.toggle('top', r < 3);
      o.waarde.textContent = pct(j, r);
      o.waarde.classList.toggle('neg', pct(j, r).startsWith('-'));
      if (o.volgt) o.spoor.textContent = jaren.slice(0, j + 1).map((_, k) => plaats(k, naam) + 1).join(' → ');
    });
    const nog = volgers.filter((v) => plaats(j, v) < 3).length;
    teller.innerHTML = '';
    if (j > 0) teller.append(h('b', {}, `${nog} van 3`), ` van de eerste top 3 staat in jaar ${j + 1} nog in de top 3.`);
    else teller.append('Goud omrand: de top 3 van jaar 1. Volg ze.');
  }
  toon(0, false);
  const el = h('div', { class: 'kaart visual ranglijst' },
    h('div', { class: 'rl-kop' }, h('h3', {}, spec.titel), h('div', { class: 'rl-rechts' }, jaarLabel, stippen)),
    h('div', { class: 'rl-lijst' }, kolom, veld), teller, voet(spec));
  let timers = [];
  return bewegend(el, () => {
    timers.forEach(clearTimeout); timers = [];
    toon(0, false);
    jaren.forEach((_, j) => { if (j) timers.push(setTimeout(() => { if (el.isConnected) toon(j, true); }, j * tempo)); });
  });
}

// Honderd fondsen als bolletjes, periode na periode: groen wie de index versloeg, rood wie het minder goed deed.
// Elk bolletje heeft een vaste plaats in de rangorde, zodat je ziet hoe de groene groep krimpt naarmate de periode langer wordt.
function periodes(spec) {
  const N = 100;
  let zaad = 7; const toeval = () => { zaad = (zaad * 16807) % 2147483647; return zaad / 2147483647; };
  const rang = Array.from({ length: N }, (_, i) => i).sort(() => toeval() - 0.5);
  const bol = Array.from({ length: N }, () => h('i'));
  const chips = spec.stappen.map((st) => h('span', { class: 'pd-chip' }, st.label));
  const groot = h('div', { class: 'pd-groot' });
  const uitleg = h('div', { class: 'pd-uitleg' });
  function toon(k) {
    chips.forEach((c, j) => { c.classList.toggle('aan', j === k); c.classList.toggle('voorbij', j < k); });
    if (k < 0) { bol.forEach((b) => { b.className = ''; }); groot.textContent = ''; uitleg.textContent = 'Tik op Start'; return; }
    const st = spec.stappen[k];
    bol.forEach((b, i) => { b.className = rang[i] < st.wint ? 'wint' : 'verliest'; });
    groot.innerHTML = '';
    groot.append(h('b', {}, String(st.wint)), ' van 100');
    uitleg.textContent = st.tekst || `versloegen de index over ${st.label}`;
  }
  toon(-1);
  const el = h('div', { class: 'kaart visual periodes' }, kop(spec),
    h('div', { class: 'pd-chips' }, chips),
    h('div', { class: 'pd-midden' }, h('div', { class: 'bolletjes pd-bollen', style: { gridTemplateColumns: 'repeat(10, 1fr)' } }, bol),
      h('div', { class: 'pd-tekst' }, groot, uitleg)),
    h('div', { class: 'legende' }, h('span', {}, h('i', { style: { background: 'var(--juist)' } }), 'versloeg de index'), h('span', {}, h('i', { style: { background: 'var(--fout)' } }), 'deed het minder goed')),
    voet(spec));
  let timers = [];
  return bewegend(el, () => {
    timers.forEach(clearTimeout); timers = []; toon(-1);
    spec.stappen.forEach((_, k) => timers.push(setTimeout(() => { if (el.isConnected) toon(k); }, 300 + k * (spec.tempo || 2600))));
  });
}

// Twee kassabonnen naast elkaar: de jaarrekening van twee beleggers. Regels verschijnen één voor één,
// daarna de totalen, het verschil per jaar en wat dat na vele jaren wordt.
function jaarrekening(spec) {
  const bon = (k, cls) => {
    const regels = k.regels.map(([l, w]) => h('div', { class: 'jr-regel' }, h('span', {}, l), h('b', {}, w)));
    const totaal = h('div', { class: 'jr-regel jr-totaal' }, h('span', {}, 'Kosten dit jaar'), h('b', {}, k.totaal));
    return { el: h('div', { class: `jr-bon ${cls}` }, h('div', { class: 'jr-kop' }, h('span', { 'aria-hidden': 'true' }, k.icoon), h('b', {}, k.naam)), ...regels, totaal), regels, totaal };
  };
  const L = bon(spec.links, 'goed'), R = bon(spec.rechts, 'duur');
  const verschil = h('div', { class: 'jr-verschil' }, spec.verschil);
  const later = h('div', { class: 'jr-later' }, spec.later);
  const el = h('div', { class: 'kaart visual jaarrekening' }, kop(spec), h('div', { class: 'jr-bonnen' }, L.el, R.el), verschil, later, voet(spec));
  const stappen = [];
  for (let i = 0; i < Math.max(L.regels.length, R.regels.length); i++) stappen.push([L.regels[i], R.regels[i]].filter(Boolean));
  stappen.push([L.totaal, R.totaal], [verschil], [later]);
  const alles = stappen.flat();
  const verberg = () => alles.forEach((x) => x.classList.add('verborgen-zacht'));
  verberg();
  let timers = [];
  return bewegend(el, () => {
    timers.forEach(clearTimeout); timers = []; verberg();
    stappen.forEach((groep, k) => timers.push(setTimeout(() => { if (el.isConnected) groep.forEach((x) => x.classList.remove('verborgen-zacht')); }, 400 + k * 900)));
  });
}


// FOMO: berichten en koppen komen binnen en de 'FOMO-meter' loopt vol; het plan ernaast verandert niet.
function fomo(spec) {
  const koppen = spec.koppen || [];
  const lijst = h('div', { class: 'fomo-lijst' }, koppen.map((k) => h('div', { class: 'fomo-kop' }, k)));
  const vul = h('i', {});
  const meter = h('div', { class: 'fomo-meter' }, h('small', {}, 'FOMO-meter'), h('div', { class: 'fomo-balk' }, vul));
  const plan = h('div', { class: 'fomo-plan' }, h('b', {}, '📋 Mijn plan'), (spec.plan || []).map((r) => h('span', {}, r)));
  const kaart = h('div', { class: 'kaart visual' }, spec.titel ? h('h3', {}, spec.titel) : null,
    h('div', { class: 'fomo' }, h('div', { class: 'fomo-scherm' }, h('small', { class: 'fomo-app' }, '📱 nieuws en berichten'), lijst, meter), plan));
  const kop = [...lijst.children];
  const reset = () => { kop.forEach((k) => k.classList.remove('zichtbaar')); vul.style.transition = 'none'; vul.style.width = '0%'; plan.classList.remove('licht'); };
  reset();
  return bewegend(kaart, () => {
    reset();
    kop.forEach((k, i) => setTimeout(() => {
      k.classList.add('zichtbaar');
      vul.style.transition = 'width .6s ease'; vul.style.width = `${Math.round(((i + 1) / kop.length) * 100)}%`;
    }, 500 + i * 900));
    setTimeout(() => plan.classList.add('licht'), 700 + kop.length * 900);
  });
}

// Records: de wereldbeurs sinds 2001, met een stip voor elke maand die op een record eindigde.
function records(spec) {
  const W = KOERSEN.wereldMaand.waarden, j0 = Number(KOERSEN.wereldMaand.start.slice(0, 4));
  const Wb = 300, H = 105, ml = 6, mr = 6, mt = 6, mb = 16;
  const reeks = [100, ...W]; // december 2000 = 100
  let top = 0; const rec = reeks.map((v) => { const r = v >= top; if (r) top = v; return r; });
  const lo = Math.min(...reeks) * 0.95, hi = Math.max(...reeks) * 1.03;
  const x = (i) => ml + (i / (reeks.length - 1)) * (Wb - ml - mr), y = (v) => mt + (1 - (v - lo) / (hi - lo)) * (H - mt - mb);
  const svg = s('svg', { viewBox: `0 0 ${Wb} ${H}`, class: 'grafiek', 'aria-hidden': 'true' });
  const lijn = s('path', { fill: 'none', stroke: 'var(--tekst)', 'stroke-width': 1.6, 'stroke-linejoin': 'round' });
  const stippen = s('g', {});
  svg.append(lijn, stippen);
  for (const jaar of [2005, 2010, 2015, 2020, 2025]) {
    const i = (jaar - j0) * 12 + 1, t = s('text', { x: x(i), y: H - 4, 'font-size': 10, fill: 'var(--zacht)', 'text-anchor': 'middle' });
    t.textContent = String(jaar); svg.append(t);
  }
  const teller = h('p', { class: 'klein', style: { margin: '2px 0 0', textAlign: 'center' } });
  const vakken = h('div', { class: 'rij' }, (spec.vakken || []).map(([t, g]) => h('div', { class: 'vakje vergelijk-kolom gelijk' }, h('b', {}, t), h('span', {}, g))));
  vakken.style.opacity = 0;
  const kaart = h('div', { class: 'kaart visual' }, spec.titel ? h('h3', {}, spec.titel) : null, svg, teller, vakken,
    spec.voetnoot ? h('p', { class: 'klein', style: { margin: 0 } }, spec.voetnoot) : null);
  let beeld = 0;
  const teken = (tot) => {
    lijn.setAttribute('d', reeks.slice(0, tot + 1).map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' '));
    stippen.replaceChildren(...reeks.slice(0, tot + 1).map((v, i) => rec[i] ? s('circle', { cx: x(i), cy: y(v), r: 2.6, fill: 'var(--accent)' }) : null).filter(Boolean));
    const n = rec.slice(0, tot + 1).filter(Boolean).length;
    teller.textContent = `${n} van de ${tot + 1} maanden eindigden op een record`;
  };
  teken(0); lijn.setAttribute('d', ''); stippen.replaceChildren(); teller.textContent = ' ';
  return bewegend(kaart, () => {
    const mijn = ++beeld, t0 = performance.now(), D = 4500; vakken.style.transition = 'none'; vakken.style.opacity = 0;
    const stap = (nu) => {
      if (mijn !== beeld) return;
      const f = Math.min(1, (nu - t0) / D); teken(Math.round(f * (reeks.length - 1)));
      if (f < 1) requestAnimationFrame(stap); else { vakken.style.transition = 'opacity .6s'; vakken.style.opacity = 1; }
    };
    requestAnimationFrame(stap);
  });
}

const BOUWSTENEN = { koersbord, honderd, fomo, records, jaarrekening, periodes, ranglijst, plusmin, manden, wereld, emoji, kaarten, staven, lijnen, teller, raster, lijst, vergelijk, keuze, stroom, bereik, puntenwolk, verloop, pizza };

// Extra beelden die een eigen tekening nodig hebben, worden door visuals.js en simulaties.js aangevuld.
export function bouwBeeld(spec, ctx = {}, extra = {}) {
  if (!spec) return null;
  if (typeof spec === 'string') return extra[spec] ? extra[spec](ctx) : null;
  const maak = BOUWSTENEN[spec.type] || extra[spec.type];
  return maak ? maak(spec, ctx) : h('div', { class: 'kaart' }, spec.titel || '');
}
