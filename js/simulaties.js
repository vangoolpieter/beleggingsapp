// De simulaties en interactieve beelden van level 2 tot 16.
// Elke simulatie krijgt ctx: { zeg(sleutel) } om de begeleider te laten reageren (één keer per sleutel,
// tenzij opnieuw: true), en { geboortejaar }. zeg() onderbreekt de vorige zin: enkel na een tik van de speler.
// Voor alles wat vanzelf gebeurt: zegStraks(sleutel) en zodraStil(functie), die wachten tot de begeleider uitgesproken is.
import { LANDEN as KAART, PUNTEN as KAART_PUNTEN, KAART_W, KAART_H } from './wereldkaart.js';
import { h, euro } from './ui.js';
import { KOERSEN } from './koersen.js';
import { getal } from './bouwstenen.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== undefined) el.setAttribute(k, v); return el; };
const e0 = (x) => euro(x, 0);
// Afrondingsregel van de app: tot 100 op € 1, tot 1.000 op € 10, tot 10.000 op € 100, daarboven op € 1.000, met ±.
const eRond = (x) => { const a = Math.abs(x), st = a < 100 ? 1 : a < 1000 ? 10 : a < 10000 ? 100 : 1000; return `± ${e0(Math.round(x / st) * st)}`; };
const pct = (x, d = 1) => `${String(Number(x).toFixed(d)).replace('.', ',').replace(/,0$/, '').replace('-', '−')}%`;

function schuif({ label, min, max, stap, waarde, toon, opWijzig }) {
  const w = h('b', {}, toon(waarde));
  const inp = h('input', { type: 'range', min, max, step: stap, value: waarde, 'aria-label': label,
    oninput: (e) => { const v = Number(e.target.value); w.textContent = toon(v); opWijzig(v); } });
  const el = h('div', { class: 'schuif' }, h('div', { class: 'boven' }, h('span', { style: { fontWeight: 800 } }, label,
    h('span', { class: 'klein', style: { fontWeight: 600 } }, ` (${toon(min)} tot ${toon(max)})`)), w), inp);
  el.zet = (v) => { inp.value = v; w.textContent = toon(v); };
  return el;
}
const vak = (label, ...waarde) => h('div', { class: 'vakje' }, h('span', {}, label), ...waarde);

// Een eenvoudige lijngrafiek die opnieuw getekend kan worden.
function miniGrafiek({ hoogte = 120 } = {}) {
  const W = 300;
  const svg = s('svg', { viewBox: `0 0 ${W} ${hoogte}`, class: 'grafiek', 'aria-hidden': 'true' });
  // totaal: vaste breedte (de lijn groeit van links naar rechts); jaren: [{ i, tekst }] onder de as, zichtbaar zodra de lijn er is
  svg.teken = (reeksen, { vanNul = true, max, totaal, jaren, nu } = {}) => {
    svg.replaceChildren();
    const H = hoogte + (jaren ? 14 : 0); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const alle = reeksen.flatMap((r) => r.p);
    const lo = vanNul ? 0 : Math.min(...alle), hi = max || Math.max(...alle) * 1.05 || 1;
    const n = totaal || Math.max(...reeksen.map((r) => r.p.length));
    const x = (i) => 4 + (i / Math.max(1, n - 1)) * (W - 8);
    const y = (v) => 6 + (1 - (v - lo) / (hi - lo || 1)) * (hoogte - 12);
    svg.append(s('line', { x1: 4, x2: W - 4, y1: hoogte - 6, y2: hoogte - 6, stroke: 'var(--rand)' }));
    const tot = Math.max(...reeksen.map((r) => r.p.length)) - 1;
    for (const j of jaren || []) {
      if (j.i > tot || (nu && Math.abs(x(j.i) - x(tot)) < 26)) continue; // niet over het meelopende jaartal
      svg.append(s('line', { x1: x(j.i), x2: x(j.i), y1: hoogte - 6, y2: hoogte - 2, stroke: 'var(--zachter)' }));
      const t = s('text', { x: Math.min(W - 14, Math.max(14, x(j.i))), y: H - 2, 'font-size': 10, fill: 'var(--zacht)', 'text-anchor': 'middle' }); t.textContent = j.tekst; svg.append(t);
    }
    if (nu && tot >= 0) { // het huidige jaar loopt mee onder de lijn
      const t = s('text', { x: Math.min(W - 14, Math.max(14, x(tot))), y: H - 2, 'font-size': 11, 'font-weight': 800, fill: 'var(--tekst)', 'text-anchor': 'middle' });
      t.textContent = nu; svg.append(t);
    }
    for (const r of reeksen) {
      if (!r.p.length) continue;
      svg.append(s('path', { d: r.p.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' '), fill: 'none',
        stroke: r.kleur || 'var(--accent)', 'stroke-width': r.dik || 2.6, 'stroke-dasharray': r.stippel ? '5 4' : undefined, 'stroke-linejoin': 'round' }));
      if (r.stip) svg.append(s('circle', { cx: x(r.p.length - 1), cy: y(r.p[r.p.length - 1]), r: 4, fill: r.kleur || 'var(--accent)' }));
    }
  };
  return svg;
}

// ---------- Level 2: maak je eigen rentesneeuwbal ----------
function sneeuwbal(sim, ctx) {
  const st = { bedrag: 100, rendement: 7, jaren: 10, opnemen: false };
  const eind = h('div', { class: 'groot-getal' }); const sub = h('div', { class: 'klein', style: { textAlign: 'center' } });
  const graf = miniGrafiek({ hoogte: 70 });
  let vorigeJaren = st.jaren;
  const reken = () => {
    const r = st.rendement / 100;
    const samen = [st.bedrag], enkel = [st.bedrag];
    for (let j = 1; j <= st.jaren; j++) { samen.push(st.opnemen ? st.bedrag : samen[j - 1] * (1 + r)); enkel.push(st.bedrag * (1 + r * j)); }
    const e = samen[samen.length - 1];
    eind.textContent = e0(e);
    sub.textContent = st.opnemen ? `Je nam elk jaar je winst op: samen ${e0(st.bedrag * r * st.jaren)}. De bal bleef even groot.`
      : `Daarvan is ${e0(Math.max(0, e - enkel[enkel.length - 1]))} winst op winst.`;
    graf.teken([...(!st.opnemen ? [{ p: enkel, kleur: 'var(--zachter)', stippel: true, dik: 2 }] : []), { p: samen, stip: true }]);
  };
  const wijzig = (sleutel) => (v) => {
    st[sleutel] = v; reken();
    if (sleutel === 'jaren' && v > 30) ctx.zeg('steil');
    if (sleutel === 'jaren' && vorigeJaren >= 10 && v >= vorigeJaren * 2) ctx.zeg('verdubbel');
    if (sleutel === 'jaren') vorigeJaren = v;
    if (sleutel === 'rendement' && v === 0) ctx.zeg('nul');
  };
  const knoppen = ['Winst laten staan', 'Winst elk jaar opnemen'].map((t, i) => h('button', { class: `knop tweede klein-knop${i === 0 ? ' gekozen' : ''}`, onclick: (e) => {
    st.opnemen = i === 1; knoppen.forEach((k) => k.classList.toggle('gekozen', k === e.currentTarget)); reken(); if (st.opnemen) ctx.zeg('opnemen');
  } }, t));
  const el = h('div', { class: 'kaart visual sim' }, eind, sub, graf,
    h('div', { class: 'keuzeknoppen' }, knoppen),
    schuif({ label: 'Startbedrag', min: 10, max: 1000, stap: 10, waarde: st.bedrag, toon: (v) => `€ ${v}`, opWijzig: wijzig('bedrag') }),
    schuif({ label: 'Rendement per jaar', min: 0, max: 10, stap: 0.5, waarde: st.rendement, toon: (v) => pct(v), opWijzig: wijzig('rendement') }),
    schuif({ label: 'Jaren', min: 1, max: 50, stap: 1, waarde: st.jaren, toon: (v) => `${v}`, opWijzig: wijzig('jaren') }),
    h('p', { class: 'klein', style: { margin: 0 } }, 'Stippellijn: enkelvoudige rente (zonder rente op rente).'));
  reken();
  return el;
}

// ---------- Level 3: jouw stukje van de frituur ----------
function frituur(sim, ctx) {
  let st;
  const waarde = h('b', {}); const div = h('b', {});
  const verhaal = h('div', { class: 'verhaal' });
  const toon = () => { waarde.textContent = e0(st.waarde); div.textContent = e0(st.dividend); };
  const stap = (tekst, keuzes) => {
    verhaal.replaceChildren(h('p', { style: { margin: 0 } }, h('b', {}, `Jaar ${st.jaar}. `), tekst),
      h('div', { class: 'keuzeknoppen kolom' }, keuzes.map(([label, actie]) => h('button', { class: 'knop tweede klein-knop', onclick: actie }, label))));
  };
  const start = () => { st = { waarde: 1000, dividend: 0, jaar: 1, tweede: false }; toon(); jaar1(); };
  const jaar1 = () => stap('Een warme zomer, veel klanten. De frituur maakt winst. Waarvoor stem jij?', [
    ['Een deel van de winst uitdelen als dividend', () => { st.dividend += 50; st.waarde *= 1.03; toon(); ctx.zeg('dividend', true); jaar2(); }],
    ['Investeren in een nieuwe frietmachine', () => { st.waarde *= 1.08; toon(); ctx.zeg('investering', true); jaar2(); }]]);
  // Jaar 2 wisselt, zodat opnieuw spelen anders aanvoelt.
  const JAAR2 = [
    ['Naast de frituur opent een nieuwe hamburgerzaak. De winst daalt.', 0.88],
    ['Een regenachtige zomer: minder klanten. De winst daalt wat.', 0.94],
    ['Vlakbij opent een nieuwe school: meer klanten. De winst stijgt.', 1.08]];
  const jaar2 = () => { st.jaar = 2; const [tekst, factor] = JAAR2[Math.floor(Math.random() * JAAR2.length)];
    stap(tekst, [['Verder', () => { st.waarde *= factor; toon(); jaar3(); }]]); };
  const jaar3 = () => { st.jaar = 3; stap('De eigenares twijfelt. Waarvoor stem jij?', [
    ['Een tweede frituur openen', () => { st.tweede = true; jaar45(); }],
    ['Voorzichtig blijven', () => { st.tweede = false; jaar45(); }]]); };
  const jaar45 = () => {
    st.jaar = 4;
    if (!st.tweede) { st.waarde *= 1.04 * 1.04; st.dividend += 60; toon(); return einde('De frituur blijft klein en maakt elk jaar een beetje winst. Je kreeg nog wat dividend.', 'klein'); }
    if (Math.random() < 0.5) { st.waarde *= 1.35 * 1.2; toon(); return einde('De tweede frituur loopt goed. Kopers willen meer betalen voor jouw stukje.', 'groei'); }
    st.waarde = 30; toon(); return einde('De tweede frituur verliest geld. Er komen schulden bij en de frituur gaat bijna failliet.', 'failliet');
  };
  const einde = (tekst, sleutel) => {
    st.jaar = 5;
    verhaal.replaceChildren(h('p', { style: { margin: 0 } }, h('b', {}, 'Jaar 4 en 5. '), tekst),
      h('div', { class: 'melding', style: { background: 'var(--spoor)' } }, `Je stukje: ${e0(st.waarde)} · dividend: ${e0(st.dividend)}`),
      h('button', { class: 'linkknop', onclick: start }, '↻ Speel nog eens'));
    ctx.zeg(sleutel, true);
  };
  const el = h('div', { class: 'kaart visual sim' }, h('div', { class: 'klein', style: { textAlign: 'center' } }, '🍟 Jouw aandeel in De Gouden Friet'),
    h('div', { class: 'rij' }, vak('Waarde van je aandeel', waarde), vak('Dividend gekregen', div)), verhaal);
  start();
  return el;
}

// ---------- Level 4: een aankoop bij een broker, stap voor stap ----------
function broker(sim, ctx) {
  const scherm = h('div', { class: 'telefoon-scherm' });
  const stappen = h('div', { class: 'klein', style: { textAlign: 'center' } });
  let limiet = 10.95;
  const zet = (nr, ...inhoud) => { stappen.textContent = `Stap ${nr} van 6`; scherm.replaceChildren(...inhoud); };
  const wijs = (knop) => { knop.classList.add('wenkt'); return knop; };
  const stap1 = () => zet(1, h('div', { class: 'zoekveld' }, '🔍 IMIE'),
    wijs(h('button', { class: 'knop klein-knop', onclick: stap2 }, 'IMIE · wereldaandelen-ETF')),
    h('p', { class: 'klein', style: { margin: 0, textAlign: 'center' } }, 'Korte beursnaam (ticker) van een wereldaandelen-ETF met duizenden bedrijven.'));
  const stap2 = () => zet(2, h('b', {}, 'Op welke beurs koop je?'),
    wijs(h('button', { class: 'knop tweede klein-knop', onclick: () => { ctx.zeg('beurs'); stap3(); } }, 'Tradegate · € 1 per aankoop')),
    h('button', { class: 'knop tweede klein-knop', onclick: () => { ctx.zeg('beurs'); stap3(); } }, 'Euronext Parijs · € 4 per aankoop'));
  const stap3 = () => { zet(3, h('div', { class: 'rij' }, vak('Bied', h('b', {}, '€ 10,98')), vak('Laat', h('b', {}, '€ 11,02'))),
    wijs(h('button', { class: 'knop klein-knop', onclick: stap4 }, 'Verder naar de order'))); ctx.zeg('biedLaat'); };
  // Stap 4: een marktorder gaat meteen door, aan de laagste prijs van een verkoper.
  const stap4 = () => {
    const verkopers = [['€ 11,02', '120 stuks', true], ['€ 11,03', '300 stuks'], ['€ 11,05', '500 stuks']].map(([p, n, laagste]) =>
      h('div', { class: `bonregel${laagste ? ' accent' : ''}` }, h('span', {}, laagste ? `${p} · laagste` : p), h('b', {}, n)));
    const status = h('div', { class: 'melding', style: { background: 'var(--spoor)' } }, 'Marktorder · 45 stuks');
    const knopMarkt = wijs(h('button', { class: 'knop klein-knop', onclick: () => {
      status.className = 'melding goed'; status.textContent = 'Meteen uitgevoerd aan € 11,02: de laagste prijs van een verkoper.';
      knopMarkt.replaceWith(wijs(h('button', { class: 'knop klein-knop', onclick: stap5 }, 'Nu met een limietorder')));
      ctx.zeg('markt');
    } }, 'Plaats een marktorder'));
    zet(4, h('b', {}, 'Verkopers nu'), h('div', { class: 'bon' }, verkopers), knopMarkt, status);
  };
  // Stap 5: dezelfde aankoop met een limietorder.
  const stap5 = () => {
    const lim = h('b', {}, euro(limiet));
    const status = h('div', { class: 'melding', style: { background: 'var(--spoor)' } }, 'Limietorder · 45 stuks');
    const pas = (d) => { limiet = Math.round((limiet + d) * 100) / 100; lim.textContent = euro(limiet); };
    const bij = h('div', { class: 'wiel-knoppen', style: { justifyContent: 'center' } },
        h('button', { class: 'rond', 'aria-label': 'Limiet lager', onclick: () => pas(-0.01) }, '−'), lim,
        h('button', { class: 'rond', 'aria-label': 'Limiet hoger', onclick: () => pas(0.01) }, '+'));
    const plaats = wijs(h('button', { class: 'knop klein-knop', onclick: () => {
        if (limiet < 11.02) { status.textContent = `Order wacht: niemand wil verkopen voor ${euro(limiet)}. Probeer een limiet van € 11,05.`; ctx.zeg('limietLaag'); return; }
        status.className = 'melding goed'; status.textContent = `Uitgevoerd aan € 11,02, ook al wilde je tot ${euro(limiet)} betalen.`;
        ctx.zeg('limietHoog'); bij.querySelectorAll('button').forEach((b) => { b.disabled = true; }); plaats.replaceWith(wijs(h('button', { class: 'knop klein-knop', onclick: stap6 }, 'Bekijk het overzicht')));
      } }, 'Plaats de order'));
    zet(5, h('div', { class: 'rij' }, vak('Soort order', h('b', {}, 'Limiet')), vak('Aantal', h('b', {}, '45'))), bij, plaats, status);
  };
  const stap6 = () => { zet(6, h('div', { class: 'bon' },
    ...[['45 × € 11,02', '€ 495,90'], ['Kost broker', '€ 1,00'], ['Beurstaks (0,12%)', '€ 0,60']].map(([a, b]) => h('div', { class: 'bonregel' }, h('span', {}, a), h('b', {}, b))),
    h('div', { class: 'bonregel totaal' }, h('span', {}, 'Samen'), h('b', {}, '± € 497,50'))),
  wijs(h('button', { class: 'knop klein-knop', onclick: () => { zet(6, h('div', { class: 'melding goed' }, '✓ Order uitgevoerd'), h('button', { class: 'linkknop', onclick: () => { limiet = 10.95; stap1(); } }, '↻ Nog eens')); ctx.zeg('na'); } }, 'Bevestigen'))); ctx.zeg('overzicht'); };
  const el = h('div', { class: 'kaart visual sim' }, h('div', { class: 'klein', style: { textAlign: 'center' } }, '📱 Muntwijs'), stappen, scherm);
  stap1();
  return el;
}

// Hulp: wereldaandelen per maand (echte eindstanden MSCI World in euro, netto), met index van een datum.
const W = KOERSEN.wereldMaand.waarden;
const [J0, M0] = KOERSEN.wereldMaand.start.split('-').map(Number);
const mi = (j, m) => (j - J0) * 12 + (m - M0);

// Een filmpje dat vanzelf loopt, begint pas als de begeleider uitgesproken is. Wie niet wil wachten, tikt op Start.
function startZodraStil(ctx, plek, start) {
  let begonnen = false;
  const begin = () => { if (begonnen) return; begonnen = true; start(); };
  plek.replaceChildren(h('button', { class: 'knop tweede klein-knop', onclick: begin }, '▶ Start'));
  ctx.zodraStil(begin);
}

// ---------- Level 5: blijven of verkopen? ----------
function blijven(sim, ctx) {
  const van = mi(2006, 1), tot = mi(2025, 12);
  const pauzes = [mi(2009, 2), mi(2020, 3), mi(2022, 9)];
  const graf = miniGrafiek({ hoogte: 130 });
  const jaarVan = (i) => J0 + Math.floor((i + M0 - 1) / 12);
  const jaren = [2006, 2010, 2014, 2018, 2022].map((jr) => ({ i: mi(jr, 1) - van, tekst: String(jr) }));
  const jij = h('b', {}); const verschil = h('div', { class: 'klein', style: { fontWeight: 700 } });
  const daling = h('div', { class: 'melding verborgen', style: { textAlign: 'center' } });
  const keuzes = h('div', { class: 'keuzeknoppen' });
  let st, timer;
  const startBedrag = 1000;
  const start = () => {
    clearInterval(timer);
    st = { i: van, belegd: true, cash: 0, stuks: startBedrag / W[van], terugOp: null, pi: 0, mijn: [], ref: [] };
    keuzes.replaceChildren(); daling.classList.add('verborgen'); speel();
  };
  const waardeNu = () => (st.belegd ? st.stuks * W[st.i] : st.cash);
  // Jouw waarde, met winst of verlies tegenover je startbedrag
  const toonJij = () => {
    const v = waardeNu(), d = v - startBedrag;
    jij.textContent = e0(v);
    verschil.textContent = `${d >= 0 ? '+' : '−'}${e0(Math.abs(d))} tegenover je start${st.belegd ? '' : ' · nu in cash'}`;
    verschil.style.color = d >= 0 ? 'var(--juist)' : 'var(--fout)';
  };
  const speel = () => {
    clearInterval(timer);
    timer = setInterval(() => {
      if (!graf.isConnected) { clearInterval(timer); return; }
      if (st.terugOp !== null && st.i >= st.terugOp) { st.stuks = st.cash / W[st.i]; st.cash = 0; st.belegd = true; st.terugOp = null; }
      st.mijn.push(waardeNu()); st.ref.push(startBedrag / W[van] * W[st.i]);
      toonJij();
      graf.teken([{ p: st.ref, kleur: 'var(--zachter)', dik: 2 }, { p: st.mijn, stip: true }],
        { max: 1000 / W[van] * Math.max(...W.slice(van, tot + 1)) * 1.05, totaal: tot - van + 1, jaren, nu: String(jaarVan(st.i)) });
      if (st.i === pauzes[st.pi] && st.belegd && st.terugOp === null) { clearInterval(timer); st.pi++; return pauze(); }
      if (st.i === pauzes[st.pi]) st.pi++;
      if (++st.i > tot) { clearInterval(timer); return einde(); }
    }, 45);
  };
  const pauze = () => {
    // Het gevoel (de daling sinds de top) naast de werkelijkheid (tegenover je start)
    const top = Math.max(...W.slice(van, st.i + 1));
    daling.textContent = `De beurs sinds haar top: −${Math.round((1 - W[st.i] / top) * 100)}%`;
    daling.className = 'melding tekort'; daling.style.textAlign = 'center';
    ctx.zegStraks('pauze', true);
    const verder = () => { daling.classList.add('verborgen'); keuzes.replaceChildren(); st.i++; speel(); };
    keuzes.replaceChildren(
      h('button', { class: 'knop klein-knop', onclick: () => { ctx.zeg('blijft', true); verder(); } }, 'Blijven'),
      h('button', { class: 'knop tweede klein-knop', onclick: () => {
        st.cash = waardeNu(); st.belegd = false; st.stuks = 0; ctx.zeg('verkoopt', true); toonJij();
        keuzes.replaceChildren(h('span', { class: 'klein' }, 'Wanneer stap je terug in?'),
          ...[['Na 3 maanden', 3], ['Na 1 jaar', 12], ['Na 2 jaar', 24]].map(([t, n]) => h('button', { class: 'knop tweede klein-knop', onclick: () => {
            st.terugOp = Math.min(tot, st.i + n); verder(); } }, t)));
      } }, 'Verkopen'));
  };
  // Pas op het einde: wie altijd bleef, en het verschil
  const einde = () => {
    const mijn = st.mijn.at(-1), ref = st.ref.at(-1), d = mijn - ref;
    keuzes.replaceChildren(h('div', { class: 'rij', style: { width: '100%' } }, vak('Jij', h('b', {}, e0(mijn))), vak('Altijd gebleven', h('b', {}, e0(ref)))),
      h('div', { class: `melding ${Math.abs(d) < 5 ? 'goed' : d < 0 ? 'tekort' : 'goed'}`, style: { width: '100%', textAlign: 'center' } },
        Math.abs(d) < 5 ? 'Je bleef altijd belegd: evenveel als de grijze lijn.' : d < 0 ? `Door te verkopen had je ${e0(-d)} minder.` : `Deze keer had je ${e0(d)} meer. Dat was geluk: op voorhand wist niemand het.`),
      h('button', { class: 'linkknop', onclick: start }, '↻ Speel opnieuw'));
    ctx.zegStraks('einde', true);
  };
  const el = h('div', { class: 'kaart visual sim' }, h('div', { class: 'klein', style: { textAlign: 'center' } }, 'Wereldaandelen 2006–2025 in euro, met dividenden · start € 1.000'),
    graf, h('div', { class: 'vakje', style: { textAlign: 'center' } }, h('span', { class: 'klein' }, 'Jij'), jij, verschil), daling, keuzes,
    h('p', { class: 'klein', style: { margin: 0 } }, 'Grijze lijn: wie altijd bleef. Het verleden is geen garantie voor de toekomst.'));
  startZodraStil(ctx, keuzes, start);
  return el;
}

// ---------- Level 6: 5 aandelen of ze allemaal? ----------
const BEDRIJVEN = [['🚲', 'Fietsfabriek'], ['🍫', 'Chocoladehuis'], ['☀️', 'Zonnepark'], ['🎮', 'Spellenmaker'], ['🍕', 'Pizzaketen'], ['🚚', 'Pakjesdienst'],
  ['💊', 'Apotheek+'], ['👟', 'Sportschoen'], ['🏗️', 'Bouwbedrijf'], ['📱', 'Appmaker'], ['🧃', 'Sapfabriek'], ['✈️', 'Vliegtuigen'], ['🏦', 'Spaarbank'],
  ['🐶', 'Dierenvoer'], ['⚡', 'Batterijfabriek'], ['🎬', 'Filmstudio'], ['🧸', 'Speelgoed'], ['🛢️', 'Oliebedrijf'], ['🤖', 'Robotbouwer'], ['☕', 'Koffiebrander']];
function spreiding(sim, ctx) {
  let gekozen = new Set(); let speelbeurten = 0;
  const raster = h('div', { class: 'bedrijven' });
  const knoppen = BEDRIJVEN.map(([ic, naam], i) => h('button', { class: 'bedrijf', onclick: () => {
    if (gespeeld) return;
    if (gekozen.has(i)) gekozen.delete(i); else if (gekozen.size < 5) gekozen.add(i);
    knoppen.forEach((k, j) => k.classList.toggle('gekozen', gekozen.has(j))); speelKnop.disabled = gekozen.size !== 5;
    speelKnop.textContent = gekozen.size === 5 ? 'Speel 1 jaar' : `Kies er nog ${5 - gekozen.size}`;
  } }, h('span', { 'aria-hidden': 'true' }, ic), h('small', {}, naam), h('em', {})));
  raster.append(...knoppen);
  const uitslag = h('div', { class: 'rij verborgen' });
  const verschil = h('div', { class: 'melding verborgen' });
  let gespeeld = false;
  const speelKnop = h('button', { class: 'knop klein-knop', disabled: true, onclick: () => {
    if (gespeeld) { // nog eens: nieuwe uitkomsten, zelfde of nieuwe keuze
      gespeeld = false; knoppen.forEach((k) => { k.classList.remove('stijgt', 'daalt'); k.querySelector('em').textContent = ''; });
      uitslag.classList.add('verborgen'); verschil.classList.add('verborgen'); knoppen.forEach((k) => k.querySelector('.ster')?.remove()); speelKnop.textContent = 'Speel 1 jaar'; speelKnop.disabled = gekozen.size !== 5; return;
    }
    // Eén jaar, zoals de beurs meestal is: één uitschieter die ongeveer verdubbelt, de rest tussen −50% en +20%,
    // met meer verliezers dan je denkt. Alle 20 samen halen gemiddeld ongeveer +7%, het langjarige gemiddelde van aandelen.
    const ster = Math.floor(Math.random() * BEDRIJVEN.length);
    const uit = BEDRIJVEN.map((_, i) => {
      if (i === ster) return 1.8 + Math.random() * 0.4;
      const r = Math.random();
      if (r < 0.08) return 0.5 + Math.random() * 0.2;            // zware daler: −50% tot −30%
      if (r < 0.6) return 0.86 + Math.random() * 0.12;           // kleine daler: −14% tot −2%
      return 1.1 + Math.random() * 0.1;                           // stijger: +10% tot +20%
    });
    // Bijsturen tot het gemiddelde van alle 20 ongeveer +7% is, zonder de grenzen te overschrijden
    const doel = 1.05 + Math.random() * 0.04; // ongeveer +7%, telkens een beetje anders
    for (let k = 0; k < 6; k++) {
      const gem = uit.reduce((a, v) => a + v, 0) / uit.length;
      const d = doel - gem;
      uit.forEach((v, i) => { if (i !== ster) uit[i] = Math.min(1.2, Math.max(0.5, v + d)); });
    }
    const pct = (v) => `${v >= 1 ? '+' : '−'}${Math.round(Math.abs(v - 1) * 100)}%`;
    knoppen.forEach((k, i) => {
      k.classList.add(uit[i] >= 1 ? 'stijgt' : 'daalt'); k.querySelector('em').textContent = pct(uit[i]);
      if (i === ster) k.append(h('b', { class: 'ster', 'aria-label': 'uitschieter' }, '⭐'));
    });
    const mijn = [...gekozen].reduce((a, i) => a + 200 * uit[i], 0);
    const alles = uit.reduce((a, v) => a + 50 * v, 0);
    const tov = (v) => { const d = v - 1000; return h('div', { class: 'klein', style: { fontWeight: 800, color: d >= 0 ? 'var(--juist)' : 'var(--fout)' } }, `${d >= 0 ? '+' : '−'}${e0(Math.abs(d))}`); };
    uitslag.replaceChildren(vak('Jouw 5 bedrijven', h('b', {}, e0(mijn)), tov(mijn)), vak('Alle 20 samen', h('b', {}, e0(alles)), tov(alles)));
    uitslag.classList.remove('verborgen');
    const vs = mijn - alles;
    verschil.className = `melding ${vs >= 0 ? 'goed' : 'tekort'}`; verschil.style.textAlign = 'center';
    verschil.textContent = Math.abs(vs) < 1 ? 'Even veel als alle 20 samen.' : `Jouw 5 deden ${e0(Math.abs(vs))} ${vs > 0 ? 'beter' : 'slechter'} dan alle 20 samen${gekozen.has(ster) ? ', met de uitschieter erbij' : ''}.`;
    gespeeld = true; speelbeurten++; speelKnop.textContent = '↻ Nog eens';
    ctx.zeg(speelbeurten >= 3 ? 'naPaarKeer' : 'einde', speelbeurten < 3);
  } }, 'Kies er nog 5');
  return h('div', { class: 'kaart visual sim' }, h('div', { class: 'klein', style: { textAlign: 'center' } }, '€ 200 per gekozen bedrijf, of € 1.000 over alle 20'),
    raster, uitslag, verschil, speelKnop);
}

// ---------- Level 7: de wereldkaart van de beleggingen ----------
const ONTWIKKELD = ['Australia', 'Austria', 'Belgium', 'Canada', 'Denmark', 'Finland', 'France', 'Germany', 'Hong Kong', 'Ireland', 'Israel', 'Italy', 'Japan',
  'Netherlands', 'New Zealand', 'Norway', 'Portugal', 'Singapore', 'Spain', 'Sweden', 'Switzerland', 'United Kingdom', 'United States of America'];
const GROEILANDEN = ['Brazil', 'Chile', 'China', 'Colombia', 'Czechia', 'Egypt', 'Greece', 'Hungary', 'India', 'Indonesia', 'South Korea', 'Kuwait', 'Malaysia',
  'Mexico', 'Peru', 'Philippines', 'Poland', 'Qatar', 'Saudi Arabia', 'South Africa', 'Taiwan', 'Thailand', 'Turkey', 'United Arab Emirates'];
const KAARTNAAM = { VS: 'United States of America', VK: 'United Kingdom', Frankrijk: 'France', Duitsland: 'Germany', Zwitserland: 'Switzerland', Australië: 'Australia',
  België: 'Belgium', Italië: 'Italy', Spanje: 'Spain', Nederland: 'Netherlands' };
const GEWICHTEN = {
  'Wereldaandelen': { landen: [['VS', 63], ['Japan', 6], ['VK', 3], ['Canada', 3], ['Taiwan', 3], ['China', 2], ['Frankrijk', 2], ['India', 2], ['Duitsland', 2], ['Zwitserland', 2], ['Australië', 2], ['België', 0.3]],
    rest: [...ONTWIKKELD, ...GROEILANDEN], restTekst: 'en 35 andere landen samen ± 11%' },
  'Wereldobligaties': { landen: [['VS', 41], ['China', 11], ['Japan', 8], ['Frankrijk', 5], ['Duitsland', 5], ['VK', 5], ['Canada', 4], ['Italië', 3]],
    rest: [...ONTWIKKELD, ...GROEILANDEN], restTekst: 'en veel andere landen samen ± 19%' },
  'Nasdaq-100': { landen: [['VS', 98], ['Canada', 0.9], ['Nederland', 0.7], ['VK', 0.6], ['China', 0.3]] },
  'Goud': { landen: [] }, 'Bitcoin': { landen: [] },
};
const OPDRACHTEN = [
  ['Welk land weegt het zwaarst in de wereldaandelen-ETF?', ['VS', 'Japan', 'China'], 0],
  ['Zit India in de wereldaandelen-ETF?', ['Ja', 'Nee'], 0],
  ['Zit België in de Nasdaq-100?', ['Ja', 'Nee'], 1],
  ['Welke belegging kleurt geen enkel land?', ['Wereldobligaties', 'Goud en bitcoin', 'Nasdaq-100'], 1],
  ['Welke belegging kleurt bijna alleen de VS?', ['Wereldaandelen', 'Nasdaq-100', 'Wereldobligaties'], 1],
];
function wereldkaart(sim, ctx) {
  // Een echte wereldkaart: hoe donkerder een land, hoe zwaarder het weegt in de gekozen belegging.
  const svg = s('svg', { viewBox: `0 0 ${KAART_W} ${KAART_H}`, class: 'grafiek kaart-wereld', role: 'img', 'aria-label': 'Wereldkaart' });
  const vakken = {};
  for (const [naam, d] of Object.entries(KAART)) { const p = s('path', { d, fill: 'var(--paneel-rand)', stroke: 'var(--card)', 'stroke-width': 0.4, style: 'transition: fill .35s, fill-opacity .35s' }); vakken[naam] = p; svg.append(p); }
  for (const [naam, [x, y]] of Object.entries(KAART_PUNTEN)) if (!vakken[naam]) { const c = s('circle', { cx: x, cy: y, r: 2.2, fill: 'var(--paneel-rand)', stroke: 'var(--card)', 'stroke-width': 0.6 }); vakken[naam] = c; svg.append(c); }
  const lijst = h('div', { class: 'klein kaart-gewichten' });
  const tabs = Object.keys(GEWICHTEN).map((naam) => h('button', { class: 'chip', onclick: (e) => kies(naam, e.currentTarget) }, naam));
  const kies = (naam, knop) => {
    tabs.forEach((t) => t.classList.toggle('gekozen', t === knop));
    const gew = GEWICHTEN[naam];
    Object.values(vakken).forEach((p) => { p.setAttribute('fill', 'var(--paneel-rand)'); p.setAttribute('fill-opacity', 1); });
    if (!gew.landen.length) { lijst.replaceChildren(h('div', { class: 'melding', style: { background: 'var(--spoor)' } }, `${naam} kleurt geen enkel land: het volgt een prijs, geen bedrijven.`)); return; }
    const genoemd = new Set(gew.landen.map(([l]) => l));
    (gew.rest || []).filter((l) => !genoemd.has(l)).forEach((l) => { const p = vakken[l]; if (p) { p.setAttribute('fill', 'var(--accent)'); p.setAttribute('fill-opacity', 0.22); } });
    gew.landen.forEach(([l, g]) => { const p = vakken[KAARTNAAM[l] || l]; if (p) { p.setAttribute('fill', 'var(--accent)'); p.setAttribute('fill-opacity', Math.min(1, 0.3 + Math.sqrt(g / 63) * 0.7)); } });
    lijst.replaceChildren(...gew.landen.slice(0, 6).map(([l, g]) => h('span', { class: 'land-gewicht' }, `${l} ${getal(g, g < 1 ? 1 : 0)}%`)),
      gew.restTekst ? h('span', { class: 'land-gewicht zacht' }, gew.restTekst) : null);
  };
  const opdracht = h('div', { class: 'verhaal' }); let k = 0;
  const volgende = () => {
    if (k >= OPDRACHTEN.length) { opdracht.replaceChildren(h('div', { class: 'melding goed' }, 'Alle opdrachten gedaan!')); ctx.zeg('na'); return; }
    const [vraag, opties, juist] = OPDRACHTEN[k];
    const fb = h('div', { class: 'klein' });
    opdracht.replaceChildren(h('b', {}, `Opdracht ${k + 1}: ${vraag}`), h('div', { class: 'keuzeknoppen' }, opties.map((o, i) => h('button', { class: 'knop tweede klein-knop', onclick: () => {
      if (i === juist) { k++; volgende(); } else fb.textContent = 'Nog niet: tik een belegging aan en kijk welke landen kleuren.';
    } }, o))), fb);
  };
  const el = h('div', { class: 'kaart visual sim' }, h('div', { class: 'chips' }, tabs), svg, lijst, opdracht,
    h('p', { class: 'klein', style: { margin: 0 } }, 'Gewichten afgerond. Hoe donkerder, hoe zwaarder het land weegt.'));
  kies('Wereldaandelen', tabs[0]); volgende();
  return el;
}

// ---------- Level 8: de kostenschuif ----------
function kostenschuif(sim, ctx) {
  let kost = 0.2;
  const graf = miniGrafiek({ hoogte: 120 });
  const eind = h('b', {}); const zonder = h('b', {});
  const tussen = h('b', { class: 'verschil-getal' });
  const opdracht = h('div', { class: 'melding', style: { background: 'var(--spoor)' } });
  const reeks = (k) => Array.from({ length: 21 }, (_, j) => 1000 * (1 + (7 - k) / 100) ** j);
  let gelukt = false;
  const reken = () => {
    const met = reeks(kost), nul = reeks(0);
    eind.textContent = e0(met[20]); zonder.textContent = e0(nul[20]);
    const v = nul[20] - met[20];
    tussen.textContent = v < 0.5 ? '€ 0' : `−${e0(v)}`;
    // Met stappen van 0,1% kom je niet precies op € 500: tussen 0,7% (± € 473) en 0,8% (± € 537) is goed.
    if (!gelukt && v >= 450 && v <= 560) {
      gelukt = true; opdracht.className = 'melding goed';
      opdracht.textContent = `Gelukt: ${e0(v)} minder, bij ${pct(kost)} kost per jaar. Precies € 500 ligt tussen 0,7% en 0,8%.`; ctx.zeg('na');
    } else if (!gelukt) opdracht.textContent = `Opdracht: zet de schuif zo dat je ongeveer € 500 minder hebt dan zonder kosten. Nu: ${e0(v)} minder.`;
    graf.teken([{ p: nul, kleur: 'var(--zachter)', stippel: true, dik: 2 }, { p: met, stip: true }]);
  };
  const el = h('div', { class: 'kaart visual sim' }, h('div', { class: 'klein', style: { textAlign: 'center' } }, 'Rekenvoorbeeld, geen voorspelling · € 1.000, 20 jaar, 7% per jaar vóór kosten'),
    graf, h('div', { class: 'rij-verschil' }, vak('Met deze kost', eind), h('div', { class: 'verschil' }, h('span', { class: 'klein' }, 'verschil'), tussen), vak('Zonder kosten', zonder)),
    schuif({ label: 'Jaarlijkse kost', min: 0, max: 2, stap: 0.1, waarde: kost, toon: (v) => pct(v), opWijzig: (v) => { kost = v; reken(); } }),
    h('div', { class: 'klein' }, 'Ter vergelijking: 0,2% (brede ETF) geeft ± € 3.730, 1,8% (veel bankfondsen) ± € 2.760.'), opdracht);
  reken();
  return el;
}

// ---------- Level 9: tien beheerders tegen de index ----------
const BEHEERDERS = ['🦊 Vos', '🦉 Uil', '🐻 Beer', '🐝 Bij', '🐢 Schildpad', '🦅 Arend', '🐬 Dolfijn', '🐺 Wolf', '🐿️ Eekhoorn', '🦁 Leeuw'];
function beheerders(sim, ctx) {
  const tabel = h('div', { class: 'beheerders' }); const melding = h('div', { class: 'klein', style: { textAlign: 'center' } });
  const keuzes = h('div', { class: 'keuzeknoppen' }); let st, timer, beurten = 0;
  const randn = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.22;
  const start = () => {
    clearInterval(timer); keuzes.replaceChildren();
    const markt = Array.from({ length: 10 }, () => 0.07 + 0.15 * randn());
    st = { jaar: 0, markt, index: 1000, ben: BEHEERDERS.map(() => 1000), keuze: null };
    teken(); loop();
  };
  const teken = () => {
    const rij = (naam, v, cls = '') => h('div', { class: `beheerder ${cls}` }, h('span', {}, naam), h('b', {}, e0(v)));
    tabel.replaceChildren(rij('📈 Index (0,2% kost)', st.index, 'index'), ...BEHEERDERS.map((n, i) => rij(n, st.ben[i], `${st.jaar === 0 ? '' : st.ben[i] > st.index ? 'boven' : 'onder'} ${st.keuze === i ? 'jouw' : ''}`)));
    melding.textContent = `Jaar ${st.jaar} van 10`;
  };
  const loop = () => {
    clearInterval(timer);
    timer = setInterval(() => {
      if (!tabel.isConnected) { clearInterval(timer); return; }
      const r = st.markt[st.jaar]; st.jaar++;
      st.index *= 1 + r - 0.002;
      st.ben = st.ben.map((v) => v * (1 + r + 0.05 * randn() - 0.015));
      teken();
      if (st.jaar === 3 && st.keuze === null) { clearInterval(timer); ctx.zegStraks('pauze'); kiesBeheerder(); }
      else if (st.jaar >= 10) { clearInterval(timer); einde(); }
    }, 700);
  };
  const kiesBeheerder = () => keuzes.replaceChildren(h('span', { class: 'klein' }, 'Aan wie geef je je geld?'), ...BEHEERDERS.map((n, i) => h('button', { class: 'chip', onclick: () => { st.keuze = i; keuzes.replaceChildren(); teken(); loop(); } }, n)));
  const einde = () => {
    beurten++;
    const boven = st.ben.filter((v) => v > st.index).length;
    keuzes.replaceChildren(h('div', { class: 'melding', style: { background: 'var(--spoor)', width: '100%' } },
      `${boven} van de 10 beheerders ${boven === 1 ? 'eindigde' : 'eindigden'} boven de index. Jouw keuze (${BEHEERDERS[st.keuze]}) ${st.ben[st.keuze] > st.index ? 'deed beter' : 'deed minder goed'} dan de index.`),
    h('button', { class: 'linkknop', onclick: start }, '↻ Nog eens'));
    ctx.zegStraks('einde', beurten < 2);
  };
  const el = h('div', { class: 'kaart visual sim' }, melding, tabel, keuzes);
  startZodraStil(ctx, keuzes, start);
  return el;
}

// ---------- Level 10: de rentewip ----------
function rentewip(sim, ctx) {
  // Twee wegen naast elkaar: vandaag verkopen (de prijs) of houden tot het einde (je € 1.000 terug + de rente).
  // Onderaan de kern: wat je obligatie minder waard is, is ongeveer de rente die je mist tegenover een nieuwe.
  let rente = 2, gehouden = false; const bewogen = new Set();
  const pv = (r) => { let v = 0; for (let t = 1; t <= 5; t++) v += 20 / (1 + r / 100) ** t; return v + 1000 / (1 + r / 100) ** 5; };
  const prijs = h('div', { class: 'groot-getal', style: { fontSize: '28px' } }); const prijsSub = h('div', { class: 'klein' });
  const houd = h('div', { class: 'groot-getal', style: { fontSize: '28px' } }, '€ 1.100'); const houdSub = h('div', { class: 'klein' }, '5 × € 20 + je € 1.000 terug');
  const nieuwRij = h('div', { class: 'klein', style: { fontWeight: 700 } });
  const kern = h('div', { class: 'melding' });
  const houdVak = h('div', { class: 'vakje rw-vak verborgen-zacht' }, h('span', { class: 'label' }, 'Houden tot het einde'), houd, houdSub, nieuwRij);
  const knopHoud = h('button', { class: 'knop tweede klein-knop', onclick: () => { gehouden = true; houdVak.classList.remove('verborgen-zacht'); knopHoud.remove(); reken(); ctx.zeg('einde'); } }, 'Houden tot het einde');
  const reken = () => {
    const p = pv(rente), d = Math.round(p - 1000), nieuw = 10 * rente, mis = 5 * nieuw - 100;
    prijs.textContent = e0(p); prijs.style.color = d < 0 ? 'var(--fout)' : d > 0 ? 'var(--juist)' : '';
    prijsSub.textContent = d === 0 ? 'evenveel als je betaalde' : `${e0(Math.abs(d))} ${d < 0 ? 'minder' : 'meer'} dan je betaalde`;
    nieuwRij.textContent = `Een nieuwe aan ${pct(rente)}: 5 × ${e0(nieuw)} + € 1.000 = ${e0(1000 + 5 * nieuw)}`;
    kern.style.background = !gehouden ? 'var(--spoor)' : mis > 0 ? 'var(--fout-zacht)' : mis < 0 ? 'var(--juist-zacht)' : 'var(--spoor)';
    kern.textContent = !gehouden ? 'Schuif de rente en kijk wat je obligatie vandaag opbrengt als je ze verkoopt.'
      : mis > 0 ? `Houden of verkopen: je mist ${e0(mis)} rente tegenover een nieuwe obligatie. Daarom is de jouwe vandaag ongeveer ${e0(-d)} minder waard.`
        : mis < 0 ? `Jouw obligatie geeft ${e0(-mis)} meer rente dan een nieuwe. Daarom is ze vandaag ongeveer ${e0(d)} meer waard.`
          : 'Een nieuwe obligatie geeft evenveel rente als de jouwe. Daarom is ze vandaag nog € 1.000 waard.';
  };
  const el = h('div', { class: 'kaart visual sim' }, h('div', { class: 'klein', style: { textAlign: 'center' } }, 'Rekenvoorbeeld · jouw obligatie: € 1.000, 5 jaar, 2% rente (€ 20 per jaar)'),
    schuif({ label: 'Rente op nieuwe obligaties', min: 0, max: 6, stap: 0.5, waarde: rente, toon: (v) => pct(v), opWijzig: (v) => {
      bewogen.add(v > 2 ? 'op' : v < 2 ? 'neer' : 'gelijk'); rente = v; reken(); if (bewogen.has('op') && bewogen.has('neer')) ctx.zeg('naSchuiven');
    } }),
    h('div', { class: 'rw-wegen' }, h('div', { class: 'vakje rw-vak' }, h('span', { class: 'label' }, 'Vandaag verkopen'), prijs, prijsSub), houdVak),
    knopHoud, kern);
  reken();
  return el;
}

// ---------- Level 11: goud sinds je geboorte ----------
// € 1.000 belegd in je geboortejaar (ten vroegste 1980): helemaal in wereldaandelen, of met een deel goud.
// Twee uitkomsten naast elkaar, het verschil in het midden. Echte jaarcijfers in euro, elk jaar terug in dezelfde verhouding.
function goudcrisis(sim, ctx) {
  const J = KOERSEN.jaarEUR; const laatste = Math.max(...Object.keys(J.wereld).map(Number));
  const geb = Number(ctx.geboortejaar) || null;
  const eigen = geb ? Math.min(Math.max(geb, 1980), laatste - 1) : 2000;
  const keuzes = [eigen, ...[2000, 1980, 2010].filter((j) => j !== eigen)].slice(0, 3); // eerst je geboortejaar
  let goud = 5, start = eigen; const gezien = new Set();
  const groei = (van, g) => { let v = 1000; for (let j = van; j <= laatste; j++) v *= (1 - g / 100) * (1 + J.wereld[j] / 100) + (g / 100) * (1 + J.goud[j] / 100); return v; };
  const inleiding = h('div', { style: { textAlign: 'center', fontWeight: 700 } });
  const zonderW = h('b', { class: 'groot-getal', style: { fontSize: '24px' } }), metW = h('b', { class: 'groot-getal', style: { fontSize: '24px' } });
  const metSub = h('div', { class: 'klein' }), verschil = h('b', { class: 'verschil-getal' });
  const periode = h('div', { class: 'klein', style: { textAlign: 'center' } });
  const kleur = (d) => (d > 0 ? 'var(--juist)' : d < 0 ? 'var(--fout)' : '');
  const knoppen = keuzes.map((j) => h('button', { class: 'chip', onclick: () => { start = j; reken(); } }, j === eigen && geb ? `Sinds je geboorte (${geb < 1980 ? 1980 : j})` : `Sinds ${j}`));
  const reken = () => {
    knoppen.forEach((k, i) => k.classList.toggle('gekozen', keuzes[i] === start));
    inleiding.textContent = start === eigen && geb
      ? (geb < 1980 ? 'Je bent vóór 1980 geboren. Van daarvoor zijn er geen betrouwbare cijfers in euro, dus we starten in 1980 met € 1.000.' : `Stel: in ${geb}, je geboortejaar, werd er € 1.000 voor je belegd.`)
      : `Stel: in ${start} werd er € 1.000 belegd.`;
    const zonder = groei(start, 0), met = groei(start, goud), d = Math.round(met - zonder);
    zonderW.textContent = e0(zonder); metW.textContent = e0(met);
    [zonderW, metW].forEach((w) => { w.style.whiteSpace = 'nowrap'; w.style.fontSize = w.textContent.length > 8 ? '19px' : '24px'; });
    metSub.textContent = `${100 - goud}% aandelen · ${goud}% goud`;
    verschil.textContent = d === 0 ? '€ 0' : `${d > 0 ? '+' : '−'}${e0(Math.abs(d))}`; verschil.style.color = kleur(d);
    periode.textContent = `Van begin ${start} tot eind november ${laatste} · elk jaar terug in dezelfde verhouding · vóór kosten`;
    gezien.add(`${start}-${goud}`); if (gezien.size >= 3 && new Set([...gezien].map((x) => x.split('-')[0])).size >= 2) ctx.zeg('naPaarKeer');
  };
  const el = h('div', { class: 'kaart visual sim' },
    h('div', { class: 'klein', style: { textAlign: 'center' } }, 'Echte jaarcijfers in euro · het verleden is geen garantie voor de toekomst'),
    inleiding,
    schuif({ label: 'Deel in goud', min: 0, max: 15, stap: 1, waarde: goud, toon: (v) => `${v}%`, opWijzig: (v) => { goud = v; reken(); } }),
    h('div', { class: 'rij-verschil' },
      h('div', { class: 'vakje rw-vak' }, h('span', { class: 'label' }, 'Zonder goud'), zonderW, h('div', { class: 'klein' }, '100% aandelen')),
      h('div', { class: 'verschil' }, h('span', { class: 'klein' }, 'verschil'), verschil),
      h('div', { class: 'vakje rw-vak' }, h('span', { class: 'label' }, 'Met goud'), metW, metSub)),
    periode, h('div', { class: 'chips', style: { justifyContent: 'center' } }, knoppen),
    h('div', { class: 'klein', style: { textAlign: 'center' } }, 'Bron: Icaria Capital (MSCI World en LBMA-goudprijs, in euro).'));
  reken();
  return el;
}

// ---------- Level 12: wanneer stap je in? ----------
const MOMENTEN = [['Begin 2017', 2017.0, [2016, 12]], ['Eind 2017', 2018.0, [2017, 12]], ['Begin 2021', 2021.0, [2020, 12]], ['Eind 2021', 2022.0, [2021, 12]], ['Begin 2024', 2024.0, [2023, 12]], ['Oktober 2025', 2025.78, [2025, 10]]];
const btcOp = (t) => { const B = KOERSEN.bitcoin; for (let i = 1; i < B.length; i++) if (B[i][0] >= t) { const [t0, v0] = B[i - 1], [t1, v1] = B[i]; return v0 + (v1 - v0) * (t - t0) / (t1 - t0); } return null; };
function instap(sim, ctx) {
  const uit = h('div', { class: 'rij verborgen' }); let beurten = 0;
  const B = KOERSEN.bitcoin, laatst = B[B.length - 1][0]; // de laatste koers die we hebben (december 2026)
  const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
  const [, lm] = KOERSEN.wereldMaand.laatsteMaand.split('-').map(Number);
  // Wat er van € 300 werd, met meteen de winst of het verlies tegenover die € 300.
  const regel = (wat, waarde) => {
    const v = Math.round(300 * waarde), d = v - 300;
    return h('span', {}, `${wat}: ${e0(v)} `, h('span', { style: { color: d >= 0 ? 'var(--juist)' : 'var(--fout)', fontWeight: 800, whiteSpace: 'nowrap' } },
      d >= 0 ? `(+ ${e0(d)})` : `(− ${e0(-d)})`));
  };
  const knoppen = MOMENTEN.map(([naam, t, [j, m]]) => h('button', { class: 'chip', onclick: (e) => {
    knoppen.forEach((b) => b.classList.toggle('gekozen', b === e.currentTarget));
    const b0 = btcOp(t), b1 = t + 1 <= laatst ? btcOp(t + 1) : null, bN = btcOp(laatst);
    const w0 = W[mi(j, m)], w1 = mi(j, m) + 12 < W.length ? W[mi(j, m) + 12] : null, wN = W[W.length - 1];
    const kol = (titel, s0, s1, sN) => h('div', { class: 'vakje' }, h('b', {}, titel),
      h('span', {}, 'Ingelegd: € 300'),
      s1 ? regel('Na 1 jaar', s1 / s0) : h('span', {}, 'Na 1 jaar: nog geen jaar later'), regel('Nu', sN / s0));
    uit.replaceChildren(kol('₿ Bitcoin', b0, b1, bN), kol('🌍 Wereldaandelen', w0, w1, wN));
    uit.classList.remove('verborgen');
    if (++beurten >= 3) ctx.zeg('naPaarKeer');
  } }, naam));
  return h('div', { class: 'kaart visual sim' }, h('div', { class: 'klein', style: { textAlign: 'center' } },
    `€ 300 in bitcoin en € 300 in de wereldaandelen-ETF · in euro (bitcoin benaderd) · ‘nu’ = december 2026 (wereldaandelen: eind ${MAANDEN[lm - 1]}) · het verleden is geen garantie voor de toekomst`),
    h('div', { class: 'chips' }, knoppen), uit);
}

// ---------- Level 13: in orde of verdacht? ----------
const BERICHTEN = [
  { soort: 'Advertentie', tekst: 'Met deze app maakte ik van € 300 al € 5.000. Schrijf je vandaag nog in, nog maar 12 plaatsen!', van: '⭐ bekend gezicht', juist: 'verdacht', oplichting: true, signalen: ['winst', 'haast', 'gezicht'], kies: ['winst', 'haast', 'gezicht', 'gerucht'], na: 'na1' },
  { soort: 'Filmpje', tekst: 'Kijk: € 2.340 winst in één week! Volg mij en doe gewoon wat ik doe.', van: '🎬 iemand van 19', juist: 'verdacht', signalen: ['winst', 'verlies'], kies: ['winst', 'verlies', 'haast', 'storten'], na: 'na2' },
  { soort: 'Privébericht', tekst: 'Mijn neef zegt dat dit aandeel gaat ontploffen. Ik heb al € 100 ingezet. Doe je mee?', van: '💬 een vriend', juist: 'twijfel', signalen: ['gerucht'], kies: ['gerucht', 'winst', 'gezicht', 'storten'], na: 'na3' },
  { soort: 'Groepschat', tekst: 'Onze beleggingsclub geeft 2% per week, gegarandeerd. Stort naar dit rekeningnummer.', van: '👥 beleggingsclub', juist: 'verdacht', oplichting: true, signalen: ['winst', 'storten'], kies: ['winst', 'storten', 'verdient', 'gezicht'], na: 'na4' },
  { soort: 'Filmpje', tekst: 'Deze broker gebruik ik zelf. Met mijn code krijg je € 20 cadeau. Reclame.', van: '🎬 finfluencer', juist: 'twijfel', signalen: ['verdient'], kies: ['verdient', 'haast', 'gerucht', 'storten'], na: 'na5' },
  { soort: 'Filmpje', tekst: 'Vorig jaar verloor ik 12% met dit fonds. Ik toon hoe dat kwam en welke kosten ik betaalde. Dit is geen advies.', van: '🎬 andere finfluencer', juist: 'inorde', signalen: [], kies: ['winst', 'verlies', 'haast', 'verdient'], na: 'na6' },
];
const SIGNALEN = [['winst', 'Veel winst, geen risico'], ['haast', 'Haast'], ['gezicht', 'Een bekend gezicht'], ['storten', 'Geld storten naar een onbekende rekening'], ['verlies', 'Toont geen verliezen'], ['gerucht', 'Een gerucht'], ['verdient', 'Verdient er zelf aan']];
// Eerst of de keuze klopt, dan wat voor bericht het is.
function oordeelTekst(b, oordeel) {
  const wat = { verdacht: `Dit is verdacht${b.oplichting ? ': zo werken oplichters vaak' : ''}.`, inorde: 'Dit is gewone informatie.', twijfel: 'Dit is geen duidelijke oplichting, maar je weet nog te weinig.' }[b.juist];
  if (oordeel === b.juist) return `Juist! ${wat}`;
  return `${oordeel === 'twijfel' ? 'Twijfelen mag altijd.' : 'Mis.'} ${b.juist === 'twijfel' ? 'Hier past twijfel het best. ' : ''}${wat}`;
}
function fraude(sim, ctx) {
  const vak2 = h('div', { class: 'verhaal' }); let k = 0;
  const toon = () => {
    if (k >= BERICHTEN.length) { vak2.replaceChildren(h('div', { class: 'melding goed' }, 'Alle berichten bekeken.'), h('button', { class: 'linkknop', onclick: () => { k = 0; toon(); } }, '↻ Nog eens')); return; }
    const b = BERICHTEN[k]; let oordeel = null; const aan = new Set();
    const fb = h('div', { style: { fontWeight: 600 } });
    const oordelen = [['inorde', 'In orde'], ['twijfel', 'Twijfel'], ['verdacht', 'Verdacht']].map(([o, t]) => h('button', { class: 'knop tweede klein-knop', onclick: (e) => { oordeel = o; oordelen.forEach((x) => x.classList.toggle('gekozen', x === e.currentTarget)); } }, t));
    const vinkjes = SIGNALEN.filter(([id]) => b.kies.includes(id)).map(([id, t]) => h('button', { class: 'chip', onclick: (e) => { if (aan.has(id)) aan.delete(id); else aan.add(id); e.currentTarget.classList.toggle('gekozen', aan.has(id)); } }, t));
    vak2.replaceChildren(
      h('div', { class: 'bericht' }, h('small', {}, `${b.soort} · ${b.van}`), h('p', { style: { margin: '4px 0 0' } }, b.tekst)),
      h('div', { class: 'keuzeknoppen' }, oordelen),
      h('span', { class: 'klein' }, 'Welke alarmsignalen zie je?'), h('div', { class: 'chips' }, vinkjes), fb,
      h('button', { class: 'knop klein-knop', onclick: (e) => {
        if (!oordeel) { fb.textContent = 'Kies eerst: in orde, twijfel of verdacht.'; return; }
        const gemist = b.signalen.filter((x) => !aan.has(x)).map((x) => SIGNALEN.find((y) => y[0] === x)[1]);
        fb.textContent = `${oordeelTekst(b, oordeel)}${gemist.length ? ` Gemist: ${gemist.join(', ')}.` : b.signalen.length ? ' Je zag alle alarmsignalen.' : ''}`;
        ctx.zeg(b.na, true);
        [...oordelen, ...vinkjes].forEach((x) => { x.disabled = true; });
        e.currentTarget.replaceWith(h('button', { class: 'knop klein-knop wenkt', onclick: () => { k++; toon(); } }, k < BERICHTEN.length - 1 ? 'Volgend bericht' : 'Klaar'));
      } }, 'Controleer'));
  };
  toon();
  return h('div', { class: 'kaart visual sim' }, h('div', { class: 'klein', style: { textAlign: 'center' } }, '📱 Berichten'), vak2);
}

// ---------- Level 14: elke maand beleggen, eerst sparen, of wachten op een daling ----------
const PERIODES = [['2006–2010', 2006], ['2010–2014', 2010], ['2015–2019', 2015], ['2021–2025', 2021]];
// Spaarrente in België (% per jaar) in de maand met index i van KOERSEN.wereldMaand.
function spaarrente(i) {
  const S = KOERSEN.spaarrente, [sj, sm] = S.start.split('-').map(Number);
  const k = (J0 + Math.floor((i + M0 - 1) / 12) - sj) * 12 + ((i + M0 - 1) % 12) + 1 - sm;
  return S.waarden[Math.max(0, Math.min(S.waarden.length - 1, k))];
}

function strategieen(spec) {
  // Drie figuurtjes zetten elk 5 jaar lang € 50 per maand opzij, met de echte maandkoersen.
  // Bovenaan de koers met wanneer elk figuurtje kocht; onderaan wat elk had, tegenover wat het inlegde.
  const KLEUR = ['#4C8DF6', '#2FB67C', '#E8833A'];
  const NAAM = [['📅', 'Elke maand beleggen', 'koopt elke maand € 50'],
    ['🏦', 'Eerst sparen', 'koopt één keer per jaar € 600'],
    ['⏳', 'Wachten op een daling', 'na een daling van 20%: alles in één keer, daarna elke maand']];
  const Wb = 300, Hk = 66, banen = 3, Hb = 10, H = Hk + banen * Hb + 16;
  const svg = s('svg', { viewBox: `0 0 ${Wb} ${H}`, class: 'grafiek', 'aria-hidden': 'true' });
  const rij = NAAM.map(([ic, t, r], k) => {
    const waarde = h('b', { class: 'strat-waarde' }), balk = h('i', { style: { background: KLEUR[k] } }), bank = h('span', {});
    const el = h('div', { class: 'strat-rij' },
      h('div', { class: 'strat-kop' }, h('span', { class: 'strat-stip', style: { background: KLEUR[k] } }), h('b', {}, `${ic} ${t}`), waarde),
      h('div', { class: 'strat-balk' }, balk, h('u', {})), h('small', {}, `${r} · `, bank));
    return { el, waarde, balk, bank, inleg: el.querySelector('u') };
  });
  const reken = (j0) => {
    const a = mi(j0, 1), b = mi(j0 + 4, 12), n = b - a + 1;
    const st = [0, 1, 2].map(() => ({ stuk: 0, cash: 0, koop: [], waarde: [], bank: [] }));
    let top = W[a], gestart = false; // 'wachten op een daling': eens de daling er is, belegt het figuurtje elke maand
    for (let i = a; i <= b; i++) {
      // geld op de bank krijgt spaarrente (gemiddelde in België die maand, ECB), daarna komt er € 50 bij
      const k = i - a, f = 1 + spaarrente(i) / 1200; st.forEach((x) => { x.cash = x.cash * f + 50; });
      st[0].stuk += st[0].cash / W[i]; st[0].cash = 0; st[0].koop.push(k);
      if (k % 12 === 11) { st[1].stuk += st[1].cash / W[i]; st[1].cash = 0; st[1].koop.push(k); }
      top = Math.max(top, W[i]);
      if (!gestart && W[i] <= top * 0.8) gestart = true;
      if (gestart) { st[2].stuk += st[2].cash / W[i]; st[2].cash = 0; st[2].koop.push(k); }
      st.forEach((x) => { x.waarde.push(x.stuk * W[i] + x.cash); x.bank.push(x.cash); });
    }
    return { a, n, koers: W.slice(a, b + 1), st, j0 };
  };
  const teken = (R, tot) => {
    svg.replaceChildren();
    const lo = Math.min(...R.koers) * 0.95, hi = Math.max(...R.koers) * 1.03;
    const x = (i) => 6 + (i / (R.n - 1)) * (Wb - 12), y = (v) => 4 + (1 - (v - lo) / (hi - lo)) * (Hk - 8);
    const kop = s('text', { x: 6, y: 10, 'font-size': 10, fill: 'var(--zacht)' }); kop.textContent = 'koers wereldaandelen'; svg.append(kop);
    const ing = s('text', { x: Wb - 6, y: 10, 'font-size': 10, 'font-weight': 700, fill: 'var(--tekst)', 'text-anchor': 'end' }); ing.textContent = `ingelegd: ${e0((tot + 1) * 50)} (streepje)`; svg.append(ing);
    const yk = (v) => 14 + (1 - (v - lo) / (hi - lo)) * (Hk - 18);
    svg.append(s('path', { d: R.koers.slice(0, tot + 1).map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${yk(v).toFixed(1)}`).join(' '), fill: 'none', stroke: 'var(--tekst)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    R.st.forEach((x2, k) => { // per figuurtje een baan met een stip voor elke aankoop
      const yb = Hk + k * Hb + Hb / 2;
      svg.append(s('line', { x1: 6, x2: Wb - 6, y1: yb, y2: yb, stroke: 'var(--rand)', 'stroke-dasharray': '2 3' }));
      // grote stip = een grote aankoop in één keer (het gespaarde geld), kleine stip = € 50
      x2.koop.filter((m) => m <= tot).forEach((m, j) => svg.append(s('circle', { cx: x(m), cy: yb, r: k === 1 || (k === 2 && j === 0) ? 4.5 : 2, fill: KLEUR[k] })));
    });
    for (let j = 0; j < 5; j++) {
      const t = s('text', { x: x(j * 12 + 5.5), y: H - 3, 'font-size': 10, fill: 'var(--zacht)', 'text-anchor': 'middle' });
      t.textContent = String(R.j0 + j); svg.append(t);
    }
    const max = Math.max(...R.st.map((q) => Math.max(...q.waarde)));
    R.st.forEach((q, k) => {
      const v = q.waarde[tot], inleg = (tot + 1) * 50;
      rij[k].waarde.textContent = e0(v);
      rij[k].balk.style.width = `${(v / max) * 100}%`;
      rij[k].inleg.style.left = `${(inleg / max) * 100}%`;
      rij[k].bank.textContent = q.bank[tot] ? `${e0(q.bank[tot])} nog op de bank` : 'alles belegd';
    });
  };
  let beeld = 0;
  const speel = (j0) => {
    const R = reken(j0), mijn = ++beeld, t0 = performance.now(), D = 3500;
    const stap = (nu) => {
      if (mijn !== beeld) return;
      const f = Math.min(1, (nu - t0) / D);
      teken(R, Math.round(f * (R.n - 1)));
      if (f < 1) requestAnimationFrame(stap);
    };
    requestAnimationFrame(stap);
  };
  const knoppen = PERIODES.map(([t, j]) => h('button', { class: 'chip strat-chip', onclick: (e) => { knoppen.forEach((k) => k.classList.toggle('gekozen', k === e.currentTarget)); speel(j); } }, t));
  knoppen[3].classList.add('gekozen');
  teken(reken(2021), 59);
  const el = h('div', { class: 'kaart visual sim' }, h('h3', {}, '5 jaar lang € 50 per maand: drie manieren'), h('div', { class: 'strat-chips' }, knoppen),
    svg, h('div', { class: 'strat-rijen' }, rij.map((r) => r.el)),
    h('p', { class: 'klein', style: { margin: 0 } }, 'Grote stip: gespaard geld in één keer · kleine stip: € 50. Met dividenden en Belgische spaarrente, zonder aankoopkosten. Het verleden is geen garantie voor de toekomst.'));
  setTimeout(() => { if (el.isConnected) speel(2021); }, 400);
  return el;
}

// ---------- Level 15: Snelle Sam en Hangmat-Hanne ----------
function samHanne(spec) {
  // Allebei elk jaar +7% vóór kosten. Hanne koopt één keer een ETF en betaalt 0,2% per jaar. Sam betaalt bij elke
  // aankoop en elke verkoop € 2 aan de broker en 0,35% beurstaks op wat hij dan heeft (minstens 1 keer per jaar).
  let keer = 10;
  const sam = h('b', {}); const hanne = h('b', {});
  const perJaar = h('b', {}); const stapels = h('span', {});
  const kosten = h('p', { class: 'kosten-regel', style: { margin: 0 } }, perJaar, ' ', stapels);
  const reken = () => {
    let v = 1000, br = 0, ov = 0, hv = 1000, hk = 0;
    for (let j = 0; j < 10; j++) {
      v *= 1.07; for (let t = 0; t < 2 * keer; t++) { const tax = 0.0035 * v; v -= 2 + tax; br += 2; ov += tax; }
      hk += hv * 0.002; hv *= 1.068; // de jaarlijkse kost van Hannes ETF
    }
    perJaar.textContent = `Kosten per jaar, gemiddeld: Sam ${eRond((br + ov) / 10)}, Hanne ${eRond(hk / 10)}.`;
    sam.textContent = e0(v); hanne.textContent = e0(1000 * 1.068 ** 10);
    stapels.textContent = `Over 10 jaar ging bij Sam ${eRond(br)} naar de broker en ${eRond(ov)} naar de overheid.`;
  };
  const uitleg = (t) => h('small', { class: 'klein', style: { display: 'block', marginTop: '2px' } }, t);
  // Opdracht (de tweede keer dat het beeld komt, de vraag staat in de tekst): vrij schuiven. Zodra de schuif
  // één keer verzet is, mag de les verder; de speler kan blijven proberen.
  const doel = spec?.opdracht; let gelukt = false;
  const controleer = () => {
    if (!doel || gelukt || keer === 10) return;
    gelukt = true;
    el.dispatchEvent(new Event('gekozen'));
  };
  const el = h('div', { class: 'kaart visual' },
    h('div', { class: 'rij' }, vak('🏃 Snelle Sam', sam, uitleg('koopt en verkoopt aandelen')), vak('🌴 Hangmat-Hanne', hanne, uitleg('koopt één keer een wereld-ETF en laat die staan'))), kosten,
    schuif({ label: 'Sam koopt en verkoopt per jaar', min: 1, max: 10, stap: 1, waarde: keer, toon: (v) => `${v}×`, opWijzig: (v) => { keer = v; reken(); controleer(); } }),
    h('p', { class: 'klein', style: { margin: 0 } }, 'Rekenvoorbeeld: allebei € 1.000, 7% per jaar vóór kosten, 10 jaar. Elke aankoop en elke verkoop kost Sam € 2 aan de broker en 0,35% beurstaks. Hanne betaalt 0,2% kost per jaar voor haar ETF.'));
  reken();
  if (doel) el.wachtOpKeuze = true; // de les gaat pas verder als de schuif goed staat
  return el;
}

// ---------- Level 16: de risicoladder, de tabel en wat past bij jou ----------
function ladder(spec) {
  const treden = spec.treden.map((t) => h('div', { class: 'trede verborgen-zacht' }, h('span', { class: 'trede-icoon', 'aria-hidden': 'true' }, t.icoon),
    h('div', {}, h('b', {}, t.naam), t.uitleg ? h('small', {}, t.uitleg) : null),
    h('div', { class: 'streepjes', 'aria-label': t.score ? `risicoscore ${t.score} op 7` : 'geen score' }, t.score ? Array.from({ length: 7 }, (_, i) => h('i', { class: i < t.score ? 'aan' : '' })) : h('small', {}, 'geen score'))));
  const el = h('div', { class: 'kaart visual' }, h('h3', {}, spec.titel), h('div', { class: 'ladder' }, [...treden].reverse()),
    h('p', { class: 'klein', style: { margin: 0 } }, spec.voetnoot));
  el.classList.add('tikbaar');
  const knop = h('button', { class: 'linkknop speelknop' }, '▶ Start');
  let gestart = false;
  const start = () => { gestart = true; knop.textContent = '↻ Speel opnieuw'; treden.forEach((t) => t.classList.add('verborgen-zacht')); treden.forEach((t, i) => setTimeout(() => { if (t.isConnected) { t.classList.remove('verborgen-zacht'); t.classList.add('feest'); } }, 300 + i * 650)); };
  knop.addEventListener('click', (e) => { e.stopPropagation(); start(); });
  el.addEventListener('click', () => { if (!gestart) start(); });
  el.append(knop); el.start = () => { if (!gestart) start(); };
  return el;
}
function tabel(spec) {
  return h('div', { class: 'kaart visual' }, spec.titel ? h('h3', {}, spec.titel) : null,
    h('table', { class: 'tabel klein-tabel' }, h('thead', {}, h('tr', {}, spec.kolommen.map((k) => h('th', {}, k)))),
      h('tbody', {}, spec.rijen.map((r) => h('tr', {}, r.map((c) => h('td', {}, c)))))),
    spec.voetnoot ? h('p', { class: 'klein', style: { margin: 0 } }, spec.voetnoot) : null);
}
function watPast(spec) {
  let jaren = 10, rust = 3;
  const uit = h('div', { class: 'melding', style: { background: 'var(--spoor)' } });
  const reken = () => {
    uit.textContent = jaren < 3 ? 'Geld dat je binnen een paar jaar nodig hebt, hoort op een spaarrekening. Dan kan een daling je plan niet in de war sturen.'
      : rust <= 2 ? 'Dan past weinig schommeling beter. Je moet het kunnen volhouden als het daalt, anders verkoop je op het slechtste moment.'
        : jaren >= 8 ? 'Je hebt tijd om een daling uit te zitten. Een breed gespreide belegging die meer schommelt, kan dan passen, zolang je rustig blijft.'
          : 'Je hebt een paar jaar. Een mengeling met minder schommeling, zoals aandelen samen met obligaties, past dan meestal beter.';
  };
  const el = h('div', { class: 'kaart visual' }, h('h3', { style: { textAlign: 'center' } }, 'Als dit halveert, blijf ik dan rustig?'),
    schuif({ label: 'Hoe lang heb ik het geld niet nodig?', min: 1, max: 20, stap: 1, waarde: jaren, toon: (v) => `${v} jaar`, opWijzig: (v) => { jaren = v; reken(); } }),
    schuif({ label: 'Hoe rustig blijf ik bij een daling?', min: 1, max: 5, stap: 1, waarde: rust, toon: (v) => ['', 'ik schrik snel', 'eerder onrustig', 'gaat wel', 'vrij rustig', 'heel rustig'][v], opWijzig: (v) => { rust = v; reken(); } }),
    uit, h('p', { class: 'klein', style: { margin: 0 } }, 'Een oefening om over na te denken, geen advies.'));
  reken();
  return el;
}


// ---------- Level 16: als het daalt ----------
// Jaarcijfers 2016–2025 in euro (zie KOERSEN.mixJaren): wat werd € 1.000, en hoe zag het slechtste jaar eruit in euro?
export const BELEGGINGEN = [['Spaarrekening', 'spaar'], ['Obligaties', 'obligaties'], ['Wereldaandelen', 'aandelen'], ['Goud', 'goud'], ['Bitcoin', 'bitcoin']];
export function dalingReken(sleutel) {
  const J = KOERSEN.mixJaren; let v = 1000; const lijn = [v]; let slecht = { r: Infinity };
  J[sleutel].forEach((r, i) => { const voor = v; v *= 1 + r / 100; lijn.push(v); if (r < slecht.r) slecht = { r, jaar: J.jaren[i], voor, na: v }; });
  return { lijn, eind: v, slecht, perJaar: ((v / 1000) ** (1 / J.jaren.length) - 1) * 100 };
}
const mooiRond = (x) => { const m = 10 ** Math.floor(Math.log10(x)); return [1, 2, 2.5, 5, 10].map((f) => f * m).find((f) => f >= x); };
function daling(sim, ctx) {
  let beurten = 0;
  const Wb = 300, H = 120, ml = 46, mr = 8, mt = 8, mb = 18;
  const svg = s('svg', { viewBox: `0 0 ${Wb} ${H}`, class: 'grafiek', 'aria-hidden': 'true' });
  const uit = h('div', { class: 'rij' });
  const x = (i) => ml + (i / 10) * (Wb - ml - mr);
  const pc = (p) => Math.round(p) === 0 ? '± 0%' : `${p > 0 ? '+' : '−'}${Math.abs(Math.round(p))}%`;
  const teken = (sleutel) => {
    const r = dalingReken(sleutel), top = mooiRond(Math.max(...r.lijn) * 1.05);
    const y = (v) => mt + (1 - v / top) * (H - mt - mb);
    svg.replaceChildren();
    for (const v of [0, top / 2, top]) {
      svg.append(s('line', { x1: ml, x2: Wb - mr, y1: y(v), y2: y(v), stroke: 'var(--rand)', 'stroke-dasharray': '2 3' }));
      const t = s('text', { x: ml - 4, y: y(v) + 3.5, 'font-size': 9.5, fill: 'var(--zacht)', 'text-anchor': 'end' }); t.textContent = e0(v); svg.append(t);
    }
    for (const [i, j] of [[0, 'begin 2016'], [10, 'eind 2025']]) { const t = s('text', { x: x(i), y: H - 3, 'font-size': 9.5, fill: 'var(--zacht)', 'text-anchor': i ? 'end' : 'start' }); t.textContent = j; svg.append(t); }
    svg.append(s('path', { d: r.lijn.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' '), fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
    const i = KOERSEN.mixJaren.jaren.indexOf(r.slecht.jaar);
    svg.append(s('circle', { cx: x(i + 1), cy: y(r.slecht.na), r: 4, fill: 'var(--accent)' }));
    uit.replaceChildren(h('div', { class: 'vakje vergelijk-kolom gelijk' }, h('b', {}, 'Na 10 jaar'), h('span', {}, `${eRond(r.eind)} (${pc(r.perJaar)} per jaar)`)),
      r.slecht.r >= 0 ? h('div', { class: 'vakje vergelijk-kolom gelijk' }, h('b', {}, 'Slechtste jaar'), h('span', {}, 'geen daling, maar ook bijna geen rente'))
        : h('div', { class: 'vakje vergelijk-kolom gelijk' }, h('b', {}, `Slechtste jaar: ${r.slecht.jaar}`), h('span', {}, `${pc(r.slecht.r)}: ${eRond(r.slecht.voor - r.slecht.na)} minder waard`)));
  };
  const knoppen = BELEGGINGEN.map(([t, k], i) => h('button', { class: `chip${i === 2 ? ' gekozen' : ''}`, onclick: (e) => {
    knoppen.forEach((b) => b.classList.toggle('gekozen', b === e.currentTarget)); teken(k); if (++beurten === 3) ctx.zeg('naPaarKeer'); } }, t));
  teken('aandelen');
  return h('div', { class: 'kaart visual sim' }, h('h3', {}, '€ 1.000 van begin 2016 tot eind 2025'), h('div', { class: 'chips' }, knoppen), svg, uit,
    h('p', { class: 'klein', style: { margin: 0 } }, 'In euro, zonder kosten. De schaal past zich aan. Eén periode van 10 jaar: het verleden is geen garantie voor de toekomst.'));
}

// ---------- Bonus: de rentehendel van de centrale bank ----------
function rentehendel(sim, ctx) {
  const START = 2; let rente = START, bewogen = false;
  const leen = h('b', { class: 'groot-getal', style: { fontSize: '24px' } }); const leenSub = h('div', { class: 'klein' });
  const spaar = h('b', {}); const oblig = h('b', {});
  const pijl = (v) => (v > START ? '▲ hoger' : v < START ? '▼ lager' : '= gelijk');
  const reken = () => {
    const r = (rente + 3) / 100 / 12, n = 60;
    const maand = 10000 * r / (1 - (1 + r) ** -n);
    leen.textContent = euro(maand, 0); leenSub.textContent = `per maand, aan ${pct(rente + 3, 2)} (rekenvoorbeeld: ECB-rente + 3 procentpunt)`;
    spaar.textContent = rente === START ? 'vertrekpunt' : `${pijl(rente)}, meestal trager en minder`;
    oblig.textContent = rente === START ? 'vertrekpunt' : `${pijl(rente)} dan bij ${pct(START)}`;
  };
  const el = h('div', { class: 'kaart visual sim' },
    h('div', { class: 'klein', style: { textAlign: 'center' } }, 'Rekenvoorbeeld, geen voorspelling'),
    schuif({ label: 'Rente van de ECB', min: 0, max: 5, stap: 0.25, waarde: rente, toon: (v) => pct(v, 2), opWijzig: (v) => { rente = v; reken(); if (!bewogen && v !== START) { bewogen = true; setTimeout(() => ctx.zegStraks('na'), 900); } } }),
    vak('Lening van € 10.000 over 5 jaar', leen, leenSub),
    h('div', { class: 'rij' }, vak('Spaarrente bij de bank', spaar), vak('Rente op een nieuwe obligatie', oblig)),
    h('div', { class: 'melding', style: { background: 'var(--spoor)' } }, 'En de beurs? Die reageert vooral op wat beleggers niet verwachtten.'));
  reken();
  return el;
}

// ---------- Bonus: kies je eigen vijf ----------
const BEDRIJFJES = ['🍕 Pizzaplaneet', '🚲 Fietsfabriek', '🎮 Spelstudio', '🧃 Sapjesbar', '🛰️ Ruimtevaart', '🧸 Speelgoedhuis', '🌱 Groene stroom', '👟 Sneakerwerk', '📚 Boekenbus', '🧁 Taartjeszaak',
  '🚚 Pakjesdienst', '🎧 Muziekapp', '🤖 Zorgrobot', '🍫 Chocoladehuis', '🔋 Batterijfabriek', '🏕️ Kampeerwinkel', '🐶 Dierenvoer', '🧪 Medicijnlab', '☕ Koffiebar', '🛠️ Gereedschap'];
// Wat € 1 na 20 jaar waard is: een paar groeien heel sterk, veel weinig, sommige gaan failliet.
const UITKOMSTEN = [25, 4, 3, 2, 1.8, 1.6, 1.4, 1.2, 1.1, 1, 0.9, 0.8, 0.6, 0.5, 0.3, 0.2, 0, 0, 0, 0];
function kiesVijf(sim, ctx) {
  let gekozen = new Set(), rondes = 0;
  const raster = h('div', { class: 'kies-raster' }); const uitslag = h('div', {}); const telling = h('div', { class: 'klein', style: { textAlign: 'center' } });
  const knopSpeel = h('button', { class: 'knop klein-knop', disabled: true, onclick: () => speel() }, 'Speel 20 jaar af');
  const teken = () => {
    raster.replaceChildren(...BEDRIJFJES.map((b, i) => h('button', { class: `kies-knop${gekozen.has(i) ? ' gekozen' : ''}`, 'aria-pressed': String(gekozen.has(i)),
      onclick: () => { if (gekozen.has(i)) gekozen.delete(i); else if (gekozen.size < 5) gekozen.add(i); teken(); } }, b)));
    telling.textContent = `${gekozen.size} van 5 gekozen`; knopSpeel.disabled = gekozen.size !== 5;
  };
  const speel = () => {
    const mix = [...UITKOMSTEN].sort(() => Math.random() - 0.5);
    const jouw = [...gekozen].reduce((t, i) => t + 100 * mix[i], 0);
    const alle = mix.reduce((t, m) => t + 25 * m, 0);
    rondes++;
    raster.replaceChildren(...BEDRIJFJES.map((b, i) => h('div', { class: `kies-knop uitkomst${gekozen.has(i) ? ' gekozen' : ''}${mix[i] >= 10 ? ' ster' : ''}${mix[i] === 0 ? ' failliet' : ''}` },
      b, h('small', {}, mix[i] === 0 ? 'failliet' : `× ${String(mix[i]).replace('.', ',')}`))));
    const wint = jouw > alle;
    uitslag.replaceChildren(h('div', { class: 'rij' }, vak('Jouw vijf (5 × € 100)', h('b', { class: 'groot-getal', style: { fontSize: '22px' } }, e0(jouw))),
      vak('Alle twintig (20 × € 25)', h('b', { class: 'groot-getal', style: { fontSize: '22px' } }, e0(alle)))),
      h('div', { class: `melding ${wint ? 'goed' : ''}`, style: wint ? {} : { background: 'var(--spoor)' } }, wint ? 'Deze keer won jij: je had het steraandeel gekozen.' : 'Deze keer won "alle twintig samen".'),
      h('button', { class: 'knop tweede klein-knop', onclick: () => { gekozen = new Set(); uitslag.replaceChildren(); teken(); knopSpeel.hidden = false; } }, 'Opnieuw kiezen'));
    knopSpeel.hidden = true; telling.textContent = '';
    if (rondes >= 2) setTimeout(() => ctx.zegStraks('naPaarKeer'), 800);
  };
  teken();
  return h('div', { class: 'kaart visual sim' }, h('div', { class: 'klein', style: { textAlign: 'center' } }, 'Rekenvoorbeeld: je belegt € 500 voor 20 jaar. Een paar bedrijfjes groeien heel sterk, veel weinig, sommige gaan failliet.'),
    telling, raster, knopSpeel, uitslag);
}

// ---------- Bonus: wie zei het? ----------
const LESSEN = [['De beurs heeft een humeur. Jij hoeft het niet te volgen.', 'Graham'], ['Lage kosten winnen het vaak van slimme keuzes.', 'Buffett'],
  ['Koop gewoon de hele markt.', 'Bogle'], ['Beleg in wat je begrijpt.', 'Lynch'], ['Gelijk hebben vraagt geduld.', 'Burry']];
function wieZeiHet(sim, ctx) {
  let actief = null; const goed = new Set();
  const melding = h('div', { class: 'klein', style: { textAlign: 'center', minHeight: '1.4em' } }, 'Tik eerst op een les, dan op de belegger.');
  const kaarten = LESSEN.map(([les, wie], i) => h('button', { class: 'kies-les', onclick: () => { if (goed.has(i)) return; actief = i; kaarten.forEach((k, j) => k.classList.toggle('gekozen', j === i)); melding.textContent = 'Wie leert ons dit?'; } }, les));
  const namen = ['Graham', 'Buffett', 'Bogle', 'Lynch', 'Burry'].map((n) => h('button', { class: 'knop tweede klein-knop', onclick: () => {
    if (actief === null) { melding.textContent = 'Tik eerst op een les.'; return; }
    if (LESSEN[actief][1] === n) {
      goed.add(actief); kaarten[actief].classList.remove('gekozen'); kaarten[actief].classList.add('juist'); kaarten[actief].append(h('b', {}, ` · ${n}`));
      actief = null; melding.textContent = goed.size === LESSEN.length ? 'Alles juist!' : 'Juist! Volgende les.';
      if (goed.size === LESSEN.length) ctx.zeg('na');
    } else { melding.textContent = `Niet ${n}. Probeer een andere naam.`; kaarten[actief].classList.add('schud'); setTimeout(() => kaarten[actief]?.classList.remove('schud'), 400); }
  } }, n));
  return h('div', { class: 'kaart visual sim' }, h('div', { class: 'kies-lessen' }, kaarten), melding, h('div', { class: 'keuzeknoppen', style: { flexWrap: 'wrap' } }, namen));
}

export const SIMULATIES = { sneeuwbal, frituur, broker, blijven, spreiding, wereldkaart, kostenschuif, beheerders, rentewip, goudcrisis, instap, fraude, daling, rentehendel, kiesVijf, wieZeiHet };
export const EXTRA_BEELDEN = { strategieen, samHanne, ladder, tabel, watPast };
