// 'Beleg je startkapitaal': na de eindtest verdeelt de speler de € 1.000 één keer over de beleggingen uit de
// lessen. Daarna volgen we de portefeuille een jaar lang met echte koersen (app/data/bonus.json, elke dag bijgewerkt).
// In de achtergrond een echte ETF of ETP in euro (de jaarlijkse kost zit in de koers); de speler ziet enkel de index.
import { h, toon, toast, vraag, kop, avatarSrc } from './ui.js';
import { meldingVak } from './melding.js';
import * as data from './data.js';
import * as meting from './meting.js';

const INLEG = 1000;
const VOLGORDE = ['spaar', 'obligaties', 'aandelen', 'goud', 'nasdaq', 'bitcoin'];
const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const e0 = (x) => `€ ${Math.round(x).toLocaleString('nl-BE')}`;
const e2 = (x) => `€ ${x.toLocaleString('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
// Percentages heel, behalve onder 1% (anders zou een kleine beweging als 0% verschijnen).
const pct = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toLocaleString('nl-BE', { maximumFractionDigits: Math.abs(x) < 1 ? 1 : 0 })}%`;
const pctKaal = (x) => `${x.toLocaleString('nl-BE', { maximumFractionDigits: x < 1 ? 1 : 0 })}%`;
const datumTekst = (d) => { const [j, m, dag] = d.split('-').map(Number); return `${dag} ${MAANDEN[m - 1]} ${j}`; };
const vandaag = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dagenTussen = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

// Kosten bij de aankoop: broker per order en de Belgische beurstaks (bedragen in data/bonus.json).
export function kostenVan(b, bedrag) { return bedrag > 0 ? (b.broker || 0) + bedrag * (b.taks || 0) : 0; }

function koersOp(b, d) { // laatste slotkoers op of vóór dag d
  let k = null;
  for (const [dag, v] of b.punten) { if (dag > d) break; k = v; }
  return k;
}
function renteOp(b, d) { // spaarrente (% per jaar) van die maand, of de laatst gekende
  let r = b.rente[0]?.[1] || 0;
  for (const [m, v] of b.rente) { if (m > d.slice(0, 7)) break; r = v; }
  return r;
}

// Waarde van één belegging op dag d.
export function waardeOp(sleutel, a, b, d) {
  if (!a) return 0;
  if (!b || (sleutel !== 'spaar' && !b.punten)) return a.bedrag - (a.kosten || 0); // koers tijdelijk niet beschikbaar
  if (sleutel === 'spaar') { // rente per dag opgebouwd, met de spaarrente van elke maand
    let w = a.bedrag;
    for (let t = new Date(a.datum); t.toISOString().slice(0, 10) < d; t.setDate(t.getDate() + 1)) w *= 1 + renteOp(b, t.toISOString().slice(0, 10)) / 100 / 365;
    return w;
  }
  const k = koersOp(b, d);
  return k ? a.stukken * k : a.bedrag - a.kosten;
}

// De hoogste stand sinds de aankoop en hoeveel de belegging daar nu onder staat.
export function onderTop(sleutel, a, b, d) {
  if (sleutel === 'spaar' || !a?.stukken || !b?.punten) return { daling: 0 };
  let top = a.koers, topDag = a.datum;
  for (const [dag, v] of b.punten) { if (dag < a.datum || dag > d) continue; if (v > top) { top = v; topDag = dag; } }
  const nu = koersOp(b, d) || a.koers;
  return { daling: 1 - nu / top, topDag };
}

export async function speelBonus({ profiel, gebruiker, naarHuis }) {
  let koersen, port;
  try {
    koersen = await fetch(`data/bonus.json?v=${Date.now()}`).then((r) => r.json());
  } catch { toast('De koersen konden niet geladen worden.'); return naarHuis(); }
  try { port = await data.laadBonus(gebruiker.id); } catch (e) {
    return toon(h('main', { class: 'scherm' }, kop(), h('div', { class: 'kaart' }, h('b', {}, 'Bijna klaar'),
      h('p', {}, e.message === 'niet-klaar' ? (profiel.rol === 'beheerder' ? 'Voer eerst supabase/bonus.sql uit in Supabase (SQL Editor). Daarna kan je je € 1.000 verdelen.' : 'Het beleggen van je startkapitaal wordt nog klaargezet. Probeer het later opnieuw.') : 'Je portefeuille kon niet geladen worden. Probeer het later opnieuw.')),
      h('button', { class: 'knop', onclick: naarHuis }, 'Terug')));
  }
  return port ? overzicht({ profiel, gebruiker, naarHuis, koersen, port }) : verdeel({ profiel, gebruiker, naarHuis, koersen });
}

function coach(profiel, tekst) {
  return h('div', { class: 'paneel', style: { display: 'flex', gap: '12px', alignItems: 'flex-end' } },
    h('img', { class: 'avatar', src: avatarSrc(profiel), alt: profiel.begeleider_naam || '' }), h('div', { class: 'ballon' }, tekst));
}

// ---------- Verdelen (één keer) ----------
function verdeel({ profiel, gebruiker, naarHuis, koersen }) {
  meting.scherm('beleg-verdelen');
  const B = koersen.beleggingen;
  const sleutels = VOLGORDE.filter((k) => B[k]);
  const bedrag = Object.fromEntries(sleutels.map((k) => [k, 0]));
  const somEl = h('b', {}); const kostEl = h('span', { class: 'klein' });
  const knop = h('button', { class: 'knop', disabled: true, onclick: bevestig }, 'Bevestig mijn verdeling');
  const rijen = sleutels.map((k) => {
    const b = B[k]; const toonBedrag = h('b', { class: 'bonus-bedrag' }, e0(0));
    const kostRij = h('small', { class: 'klein bonus-kost' }, '');
    const toonKost = (v) => { kostRij.textContent = !v ? '' : k === 'spaar' ? 'Geen kosten' : `Kosten bij aankoop: ${e2(kostenVan(b, v))} (${pctKaal(kostenVan(b, v) / v * 100)})`; };
    const schuif = h('input', { type: 'range', min: 0, max: INLEG, step: 10, value: 0, 'aria-label': b.naam,
      oninput: (e) => {
        const rest = INLEG - Object.entries(bedrag).reduce((s, [kk, v]) => s + (kk === k ? 0 : v), 0);
        const v = Math.min(Number(e.target.value), rest); e.target.value = v; bedrag[k] = v; toonBedrag.textContent = e0(v); toonKost(v); werkBij();
      } });
    return h('div', { class: 'bonus-rij' },
      h('div', { class: 'bonus-rij-kop' }, h('span', { 'aria-hidden': 'true' }, b.icoon), h('span', { class: 'bonus-naam' }, b.naam, h('small', { class: 'klein' }, b.uitleg)), toonBedrag),
      schuif, kostRij);
  });
  function werkBij() {
    const som = Object.values(bedrag).reduce((s, v) => s + v, 0);
    const kost = sleutels.reduce((s, k) => s + kostenVan(B[k], bedrag[k]), 0);
    somEl.textContent = som === INLEG ? `Alles verdeeld: ${e0(som)}` : `Verdeeld: ${e0(som)} van ${e0(INLEG)} · nog ${e0(INLEG - som)}`;
    kostEl.textContent = kost ? `Kosten bij de aankoop samen: ${e2(kost)} (${pctKaal(kost / INLEG * 100)} van je € 1.000)` : '';
    knop.disabled = som !== INLEG;
  }
  async function bevestig() {
    if (!await vraag(`Je verdeelt één keer. Daarna kan je niets meer veranderen en volgen we je portefeuille een jaar lang.\n\nKosten bij de aankoop samen: ${e2(sleutels.reduce((s, k) => s + kostenVan(B[k], bedrag[k]), 0))}.`, { ja: 'Bevestigen', nee: 'Nog aanpassen' })) return;
    knop.disabled = true; knop.textContent = 'Even geduld…';
    const aankoop = {};
    for (const k of sleutels) {
      const v = bedrag[k]; if (!v) continue; const b = B[k];
      if (k === 'spaar') { aankoop[k] = { bedrag: v, kosten: 0, datum: vandaag() }; continue; }
      const [datum, koers] = b.punten[b.punten.length - 1];
      const kosten = Math.round(kostenVan(b, v) * 100) / 100;
      aankoop[k] = { bedrag: v, kosten, koers, datum, stukken: (v - kosten) / koers, product: b.product };
    }
    try {
      await data.bewaarBonus({ speler: gebruiker.id, start: vandaag(), inleg: INLEG, verdeling: bedrag, aankoop });
      data.meld('bonus_verdeeld', { waarde: { beleggingen: Object.keys(aankoop).length } });
      overzicht({ profiel, gebruiker, naarHuis, koersen, port: { speler: gebruiker.id, start: vandaag(), inleg: INLEG, verdeling: bedrag, aankoop } });
    } catch (e) { toast(e.message); knop.disabled = false; knop.textContent = 'Bevestig mijn verdeling'; }
  }
  werkBij();
  toon(h('main', { class: 'scherm' }, kop(),
    h('div', {}, h('h2', {}, 'Beleg je startkapitaal'), h('span', { class: 'klein' }, 'Verdeel je geld over de beleggingen die je leerde')),
    coach(profiel, `${profiel.voornaam ? `${profiel.voornaam}, je` : 'Je'} hebt je startkapitaal vrijgespeeld. Verdeel nu de € 1.000 zoals jij wil. Je kiest één keer; daarna volgen we een jaar lang wat je beleggingen echt doen. Er is geen goed of fout antwoord.`),
    h('p', { class: 'klein bonus-geen-advies', style: { margin: 0 } }, 'Deze beleggingen staan hier om van te leren, niet omdat wij ze aanraden. Koersen kunnen vertraagd zijn of een fout bevatten.'),
    h('div', { class: 'kaart bonus-verdeel' }, rijen, h('div', { class: 'bonus-som' }, somEl, kostEl)),
    h('p', { class: 'klein', style: { margin: 0 } }, 'Achter elke keuze zit één product dat de index volgt: een ETF, voor goud een ETC en voor bitcoin een ETN. Dat product heeft een kleine jaarlijkse kost, die al in de koers zit. Per belegging betaal je bij de aankoop € 2 aan de broker en beurstaks: 0,12% voor de ETF’s en voor bitcoin, 0,35% voor goud. De spaarrekening kost niets en krijgt de gemiddelde Belgische spaarrente.'),
    knop, h('button', { class: 'knop tweede', onclick: naarHuis }, 'Later')));
}

// ---------- Overzicht en maandrapporten ----------
function lijn(punten) { // grafiek van de totale waarde, met euro-as en begin- en einddatum
  const W = 320, H = 150, L = 46, R = 8, T = 10, O = 22; if (punten.length < 2) return null;
  const waarden = punten.map((p) => p[1]).concat(INLEG);
  const lo = Math.min(...waarden), hi = Math.max(...waarden), mar = Math.max((hi - lo) * 0.12, 5);
  const y = (v) => T + (1 - (v - (lo - mar)) / (hi - lo + 2 * mar)) * (H - T - O);
  const x = (i) => L + (i / (punten.length - 1)) * (W - L - R);
  const ns = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'grafiek');
  const el = (tag, at, tekst) => { const e = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); if (tekst) e.textContent = tekst; svg.append(e); return e; };
  for (const v of [hi, INLEG, lo]) { // as: hoogste, inleg en laagste waarde
    if (v !== INLEG && Math.abs(y(v) - y(INLEG)) < 14) continue;
    el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: 'var(--rand)', 'stroke-dasharray': v === INLEG ? '4 3' : '1 3' });
    el('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end', 'font-size': 11, fill: 'var(--zacht)' }, e0(v));
  }
  el('path', { d: punten.map((q, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(q[1]).toFixed(1)}`).join(' '), fill: 'none', stroke: 'var(--accent-donker)', 'stroke-width': 2.2, 'stroke-linejoin': 'round' });
  const kort = (d) => { const [j, m, dag] = d.split('-').map(Number); return `${dag} ${MAANDEN[m - 1].slice(0, 3)} ${j}`; };
  el('text', { x: L, y: H - 6, 'font-size': 11, fill: 'var(--zacht)' }, kort(punten[0][0]));
  el('text', { x: W - R, y: H - 6, 'text-anchor': 'end', 'font-size': 11, fill: 'var(--zacht)' }, kort(punten[punten.length - 1][0]));
  return svg;
}

export function maandeinden(start, laatste) { // laatste dag van elke volledige maand sinds de start
  const uit = []; const d = new Date(start); d.setDate(1);
  for (;;) {
    d.setMonth(d.getMonth() + 1); const eind = new Date(d); eind.setDate(0);
    const s = eind.toISOString().slice(0, 10); if (s > laatste) break; if (s >= start) uit.push(s);
  }
  return uit;
}

// ---------- Vergelijken binnen het gezin ----------
const KLEUR = { spaar: '#9AA3AF', obligaties: '#3B82F6', aandelen: '#16A34A', goud: '#D4A017', nasdaq: '#8B5CF6', bitcoin: '#F97316' };

// Stand van één portefeuille: waarde nu, verandering sinds de start en de grootste daling onderweg (van een top tot een dal).
export function stand(port, koersen) {
  const A = port.aankoop;
  const B = koersen.beleggingen;
  const sleutels = VOLGORDE.filter((k) => A[k]);
  const laatste = Object.values(B).filter((b) => b.punten).map((b) => b.punten[b.punten.length - 1][0]).sort().pop() || vandaag();
  const totaalOp = (d) => sleutels.reduce((s, k) => s + waardeOp(k, A[k], B[k], d), 0);
  const dagenSet = [...new Set(sleutels.flatMap((k) => (B[k]?.punten || []).map((q) => q[0])).filter((d) => d >= port.start))].sort();
  let top = 0, maxDaling = 0;
  for (const d of dagenSet) { const w = totaalOp(d); top = Math.max(top, w); if (top) maxDaling = Math.max(maxDaling, 1 - w / top); }
  const inleg = port.inleg || INLEG;
  const nu = totaalOp(laatste);
  return { nu, verandering: (nu / inleg - 1) * 100, maxDaling: maxDaling * 100,
    verdeling: sleutels.map((k) => ({ k, deel: (port.verdeling?.[k] ?? A[k].bedrag) / inleg })) };
}

function gezinVak(gebruiker, koersen) {
  const vak = h('div', { class: 'bonus-lijst' });
  data.laadGezin(gebruiker.id).then((leden) => {
    if (!leden.length) return;
    const B = koersen.beleggingen;
    const op = [...leden].sort((a, b) => a.voornaam.localeCompare(b.voornaam, 'nl'));
    const gebruikt = new Set();
    const kaarten = op.map((l) => {
      const naam = h('b', {}, `${l.voornaam}${l.speler === gebruiker.id ? ' (jij)' : l.ouder ? ' (ouder)' : ''}`);
      if (!l.port) return h('div', { class: 'bonus-kaart' }, naam, h('small', { class: 'klein' }, 'Nog niet verdeeld'));
      const s = stand(l.port, koersen);
      s.verdeling.forEach((v) => gebruikt.add(v.k));
      return h('div', { class: 'bonus-kaart', style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
        h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' } }, naam, h('small', { class: 'klein' }, `gestart op ${datumTekst(l.port.start)}`)),
        h('div', { class: 'gezin-balk', role: 'img', 'aria-label': s.verdeling.map((v) => `${B[v.k]?.naam || v.k} ${Math.round(v.deel * 100)}%`).join(', ') },
          s.verdeling.map((v) => h('i', { style: { width: `${v.deel * 100}%`, background: KLEUR[v.k] }, title: `${B[v.k]?.naam || v.k}: ${Math.round(v.deel * 100)}%` }))),
        h('div', { class: 'rij', style: { gap: '8px' } },
          h('div', { class: 'vakje' }, h('span', {}, 'Sinds de start'), h('b', { class: s.verandering >= 0 ? 'plus' : 'min' }, pct(s.verandering))),
          h('div', { class: 'vakje' }, h('span', {}, 'Grootste daling onderweg'), h('b', {}, s.maxDaling >= 0.5 ? `−${Math.round(s.maxDaling)}%` : '0%'))));
    });
    const legende = h('div', { class: 'gezin-legende' }, VOLGORDE.filter((k) => gebruikt.has(k)).map((k) =>
      h('span', {}, h('i', { style: { background: KLEUR[k] } }), B[k]?.naam || k)));
    vak.replaceChildren(h('h3', { style: { margin: 0 } }, 'Je gezin'),
      h('p', { class: 'klein', style: { margin: 0 } }, 'Iedereen met dezelfde gezinslink, op naam en niet op resultaat.'),
      ...kaarten, legende,
      h('p', { class: 'klein', style: { margin: 0 } }, 'Eén jaar zegt weinig over welke verdeling beter is. Kijk ook naar hoe diep elke portefeuille onderweg zakte.'));
  }).catch(() => {});
  return vak;
}

function overzicht({ profiel, gebruiker, naarHuis, koersen, port }) {
  meting.scherm('beleg-rapport'); data.meld('rapport_bekeken');
  const A = port.aankoop;
  const B = { ...koersen.beleggingen };
  for (const k of Object.keys(A)) if (!B[k]) B[k] = { naam: k[0].toUpperCase() + k.slice(1), zin: k, icoon: '•' }; // koers tijdelijk niet beschikbaar
  const sleutels = VOLGORDE.filter((k) => A[k]);
  const laatste = Object.values(B).filter((b) => b.punten).map((b) => b.punten[b.punten.length - 1][0]).sort().pop() || vandaag();
  const totaalOp = (d) => sleutels.reduce((s, k) => s + waardeOp(k, A[k], B[k], d), 0);
  const nu = totaalOp(laatste);
  const dagen = Math.max(0, 365 - dagenTussen(port.start, vandaag()));
  const dagenSet = [...new Set(sleutels.flatMap((k) => (B[k]?.punten || []).map((p) => p[0])).filter((d) => d >= port.start))].sort();
  const reeks = dagenSet.map((d) => [d, totaalOp(d)]);
  const dalingen = sleutels.map((k) => ({ k, ...onderTop(k, A[k], B[k], laatste) })).filter((x) => x.daling >= 0.1);
  const kaarten = sleutels.map((k) => {
    const w = waardeOp(k, A[k], B[k], laatste), v = (w / A[k].bedrag - 1) * 100, t = onderTop(k, A[k], B[k], laatste);
    return h('div', { class: 'bonus-kaart' },
      h('div', { class: 'bonus-rij-kop' }, h('span', { 'aria-hidden': 'true' }, B[k].icoon), h('span', { class: 'bonus-naam' }, B[k].naam, h('small', { class: 'klein' }, `ingelegd ${e0(A[k].bedrag)}`)),
        h('span', { style: { textAlign: 'right' } }, h('b', {}, e0(w)), h('small', { class: `klein ${v >= 0 ? 'plus' : 'min'}`, style: { display: 'block' } }, pct(v)))),
      t.daling > 0.005 ? h('small', { class: t.daling >= 0.1 ? 'klein bonus-let-op' : 'klein' }, `${t.daling >= 0.1 ? '⚠️ ' : ''}${Math.round(t.daling * 100)}% onder de hoogste stand sinds je aankoop`) : null);
  });
  const rapporten = maandeinden(port.start, laatste).reverse().map((eind, i, lijst) => {
    const vorige = lijst[i + 1] || port.start;
    const rij = sleutels.map((k) => { const w = waardeOp(k, A[k], B[k], eind), wv = waardeOp(k, A[k], B[k], vorige); return { k, w, d: (w / wv - 1) * 100 }; });
    const tot = totaalOp(eind), totV = totaalOp(vorige);
    const [j, m] = eind.split('-').map(Number);
    return h('details', { class: 'bonus-rapport' }, h('summary', {}, `Rapport ${MAANDEN[m - 1]} ${j} · ${e0(tot)} (${pct((tot / totV - 1) * 100)} deze maand)`),
      h('table', { class: 'tabel klein-tabel' }, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Waarde'), h('th', {}, 'Deze maand'))),
        h('tbody', {}, rij.map((r) => h('tr', {}, h('td', {}, `${B[r.k].icoon} ${B[r.k].naam}`), h('td', {}, e0(r.w)), h('td', {}, pct(r.d)))),
          h('tr', {}, h('td', {}, h('b', {}, 'Totaal')), h('td', {}, h('b', {}, e0(tot))), h('td', {}, h('b', {}, pct((tot / totV - 1) * 100)))))));
  });
  const verschil = nu - INLEG;
  const ballonTekst = dalingen.length
    ? `${(() => { const z = dalingen.map((x) => B[x.k].zin || B[x.k].naam); const t = z.length > 1 ? `${z.slice(0, -1).join(', ')} en ${z[z.length - 1]}` : z[0]; return t[0].toUpperCase() + t.slice(1); })()} ${dalingen.length > 1 ? 'staan' : 'staat'} 10% of meer onder de hoogste stand sinds je aankoop. Zulke dalingen komen geregeld voor. Je verdeling ligt vast, dus je hoeft niets te doen: kijk gewoon hoe het verder loopt.`
    : dagen > 0 ? `Je portefeuille is ${e0(nu)} waard. Elke maand komt hier een rapport bij. Staat een belegging 10% of meer onder haar top, dan zie je dat hier.`
      : `Het jaar is om. Je € 1.000 is nu ${e0(nu)} waard. Bekijk de maandrapporten om te zien hoe het liep.`;
  toon(h('main', { class: 'scherm' }, kop(),
    h('div', {}, h('h2', {}, 'Jouw startkapitaal'), h('span', { class: 'klein' }, `Gestart op ${datumTekst(port.start)} · ${dagen > 0 ? `nog ${dagen} dagen` : 'het jaar is om'}`)),
    coach(profiel, ballonTekst),
    h('div', { class: 'kaart bonus-totaal' }, h('small', { class: 'klein' }, laatste < port.start ? 'Waarde na de aankoop, kosten betaald' : `Waarde op ${datumTekst(laatste)}`), h('b', { class: 'bonus-groot' }, e0(nu)),
      h('span', { class: verschil >= 0 ? 'plus' : 'min' }, `${verschil >= 0 ? '+' : '−'}${e0(Math.abs(verschil))} (${pct((nu / INLEG - 1) * 100)}) sinds de start`), lijn(reeks)),
    h('h3', {}, 'Per belegging'), h('div', { class: 'bonus-lijst' }, kaarten),
    gezinVak(gebruiker, koersen),
    dagen > 0 ? meldingVak(gebruiker.id, { vragen: true }) : null,
    h('h3', {}, 'Maandrapporten'), rapporten.length ? h('div', { class: 'bonus-lijst' }, rapporten) : h('p', { class: 'klein', style: { margin: 0 } }, 'Je eerste rapport verschijnt na de eerste volledige maand.'),
    h('p', { class: 'klein', style: { margin: 0 } }, 'Elke belegging volgt in de achtergrond een echt product in euro (een ETF, voor goud een ETC en voor bitcoin een ETN): de jaarlijkse kost zit al in de koers. De spaarrekening krijgt de gemiddelde Belgische spaarrente. Het verleden is geen garantie voor de toekomst.'),
    profiel.rol === 'beheerder' ? h('button', { class: 'knop tweede', onclick: async () => {
      if (!await vraag('Je eigen verdeling wissen om opnieuw te testen?', { ja: 'Wissen' })) return;
      try { await data.wisBonus(gebruiker.id); speelBonus({ profiel, gebruiker, naarHuis }); } catch (e) { toast(e.message); }
    } }, 'Beheerder: mijn verdeling wissen') : null,
    h('button', { class: 'knop', onclick: naarHuis }, 'Terug naar het leerpad')));
}
