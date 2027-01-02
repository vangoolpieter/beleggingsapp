// De beelden bij de uitleg van level 1. Een bewegend beeld start pas als de begeleider uitgesproken is
// (de motor roept dan start() op), of als je zelf op het beeld of op de knop tikt.
import { h, euro } from './ui.js';

const MANDJE = [['🍞', 'brood'], ['🥛', 'melk'], ['🎬', 'cinema'], ['🥤', 'frisdrank']];
const INFLATIE_BE = [[2021, 2.4], [2022, 9.6], [2023, 4.1], [2024, 3.1], [2025, 2.5]];

const mandjeRij = () => h('div', { class: 'mandje', 'aria-hidden': 'true' },
  MANDJE.map(([e, n]) => h('div', {}, e, h('small', {}, n))));

// Maakt van een kaart een bewegend beeld: één keer starten, daarna kan je het opnieuw afspelen.
function bewegend(kaart, speel) {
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
  kaart.addEventListener('click', () => start());
  kaart.start = () => start();
  return kaart;
}

function titelMandje() {
  return h('div', { class: 'kaart visual' }, mandjeRij(),
    h('div', { class: 'groot-getal' }, '€ 30'),
    h('p', { class: 'klein', style: { textAlign: 'center', margin: 0 } }, 'Een mandje met vier gewone producten'));
}

function mandjeTeller() {
  const jaar = h('b', {}, 'begin 2021');
  const prijs = h('div', { class: 'groot-getal' }, euro(30));
  let timer;
  const speel = () => {
    clearInterval(timer);
    let i = 0; let p = 30;
    jaar.textContent = 'begin 2021'; prijs.textContent = euro(30);
    timer = setInterval(() => {
      if (!prijs.isConnected || i >= INFLATIE_BE.length) { clearInterval(timer); return; }
      p *= 1 + INFLATIE_BE[i][1] / 100;
      jaar.textContent = `eind ${INFLATIE_BE[i][0]}`;
      prijs.textContent = euro(p);
      prijs.classList.remove('feest'); void prijs.offsetWidth; prijs.classList.add('feest');
      i++;
    }, 1100);
  };
  return bewegend(h('div', { class: 'kaart visual' }, h('h3', {}, 'Hetzelfde mandje met producten'), mandjeRij(),
    h('div', { style: { textAlign: 'center' } }, jaar), prijs,
    h('p', { class: 'klein', style: { margin: 0, textAlign: 'center' } }, 'Echte prijsstijging in België, jaar per jaar.')), speel);
}

function inflatieStaven() {
  const max = 10;
  const staven = INFLATIE_BE.map(([j, pct]) => h('div', { class: 'staaf' },
    h('div', { class: 'staaf-top' }, h('b', {}, `± ${String(pct).replace('.', ',')}%`),
      h('i', { class: pct > 5 ? 'accent' : '', style: { height: `${Math.max(8, (pct / max) * 96)}px` } })),
    h('span', {}, String(j))));
  return h('div', { class: 'kaart visual' }, h('h3', {}, 'Inflatie in België'),
    h('div', { class: 'staven compact', style: { height: '150px' } }, staven),
    h('div', { class: 'rij' },
      h('div', { class: 'vakje' }, h('span', {}, 'begin 2021'), h('b', {}, '€ 30')),
      h('div', { class: 'vakje' }, h('span', {}, 'eind 2025'), h('b', {}, '± € 37'))),
    h('p', { class: 'klein', style: { margin: 0 } }, 'Samen bijna een kwart duurder in vijf jaar.'));
}

function renteVsInflatie() {
  const jaren = 10, r = 0.01, inf = 0.03;
  const pot = h('i', { style: { height: '60px' } });
  const mand = h('i', { style: { height: '60px' } });
  const potB = h('b', {}, '€ 30'); const mandB = h('b', {}, '€ 30');
  const teller = h('span', { class: 'klein' }, 'Start: allebei € 30');
  const staafPot = h('div', { class: 'staaf' }, h('div', { class: 'staaf-top' }, potB, pot), h('span', {}, 'je spaarrekening (1% rente)'));
  const staafMand = h('div', { class: 'staaf' }, h('div', { class: 'staaf-top' }, mandB, mand), h('span', {}, 'het mandje (3% inflatie)'));
  let timer;
  const speel = () => {
    clearInterval(timer);
    let n = 0;
    mand.classList.remove('accent');
    pot.style.height = '60px'; mand.style.height = '60px'; potB.textContent = '€ 30'; mandB.textContent = '€ 30';
    timer = setInterval(() => {
      if (!pot.isConnected) { clearInterval(timer); return; }
      n++;
      const p = 30 * (1 + r) ** n, m = 30 * (1 + inf) ** n;
      pot.style.height = `${(p / 42) * 120}px`; mand.style.height = `${(m / 42) * 120}px`;
      potB.textContent = euro(p, 0); mandB.textContent = euro(m, 0);
      teller.textContent = `na ${n} jaar`;
      if (n >= jaren) { clearInterval(timer); mand.classList.add('accent'); teller.textContent = `na ${jaren} jaar: het mandje wint`; }
    }, 450);
  };
  return bewegend(h('div', { class: 'kaart visual' }, h('h3', {}, 'Wat groeit sneller?'),
    h('div', { class: 'staven', style: { height: '160px' } }, staafPot, staafMand), teller), speel);
}

function spaarpotTerug(ctx) {
  const keuze = ctx.opwarmer;
  const juist = keuze === 'Minder dan nu';
  return h('div', { class: 'kaart visual' },
    keuze ? h('div', { class: `melding ${juist ? 'goed' : ''}`, style: juist ? {} : { background: 'var(--spoor)' } },
      `Jij koos: ${keuze.toLowerCase()}`) : null,
    h('div', { class: 'staven', style: { height: '150px' } },
      h('div', { class: 'staaf' }, h('div', { class: 'staaf-top' }, h('b', {}, '€ 100'), h('i', { style: { height: '70px' } })), h('span', {}, 'in je spaarpot')),
      h('div', { class: 'staaf' }, h('div', { class: 'staaf-top' }, h('b', {}, '± € 74'), h('i', { class: 'accent', style: { height: '52px' } })), h('span', {}, 'wat je er na 10 jaar mee koopt'))),
    h('p', { class: 'klein', style: { margin: 0 } }, 'Voorbeeld met 3% inflatie per jaar en geen rente.'));
}

function buffer() {
  const vak = (icoon, titel, tekst) => h('div', { class: 'vakje', style: { gap: '6px' } },
    h('div', { style: { fontSize: '30px' }, 'aria-hidden': 'true' }, icoon), h('b', { style: { fontSize: '16px' } }, titel), h('span', {}, tekst));
  return h('div', { class: 'kaart visual' }, h('h3', {}, 'Wanneer heb je het geld nodig?'),
    h('div', { class: 'rij' },
      vak('🏦', 'Binnenkort', 'Op een spaarrekening: het bedrag daalt niet.'),
      vak('⏳', 'Over vele jaren', 'Daar kan beleggen interessant worden.')));
}

function spaardoel() {
  const maanden = ['Januari', 'Februari', 'Maart', 'April', 'Mei', 'Juni'];
  const balk = h('i', { style: { width: '0%' } });
  const stand = h('b', {}, '€ 0 van € 300');
  let timer;
  const speel = () => {
    clearInterval(timer); let m = 0; balk.style.width = '0%'; stand.textContent = '€ 0 van € 300';
    timer = setInterval(() => {
      if (!balk.isConnected) { clearInterval(timer); return; }
      m++; balk.style.width = `${(m / 6) * 100}%`;
      stand.textContent = `${maanden[m - 1]}: € ${m * 50} van € 300`;
      if (m >= 6) clearInterval(timer);
    }, 700);
  };
  const vak = (t, w) => h('div', { class: 'vakje' }, h('span', {}, t), h('b', { style: { fontSize: '16px' } }, w));
  return bewegend(h('div', { class: 'kaart visual' }, h('h3', {}, 'Een goed spaardoel'),
    h('div', { class: 'rij' }, vak('bedrag', '€ 300'), vak('datum', 'juni'), vak('plan', '€ 50 per maand')),
    h('div', {}, '🚲 Een fiets'), h('div', { class: 'voortgang' }, balk), stand), speel);
}

// De simulatie: een nieuwe gsm van € 750 tegenover € 750 op de spaarrekening.
// Spaarrente en inflatie hebben dezelfde schaal (0 tot 10%), zodat dezelfde stand ook hetzelfde percentage is.
export const GSM_PRIJS = 750;
export function simulatieGsm(onWijzig) {
  const st = { rente: 1, inflatie: 3, jaren: 1 }; // eerst volgend jaar, daarna tot 5 jaar ver
  const melding = h('div', { class: 'melding' });
  const gsm = h('b', {}); const rek = h('b', {});
  const jaarTekst = h('span', {});
  const schuif = (sleutel, label, min, max, stap, eenheid) => {
    const toonWaarde = () => `${String(st[sleutel]).replace('.', ',')}${eenheid}`;
    const waarde = h('b', {}, toonWaarde());
    const inp = h('input', { type: 'range', min, max, step: stap, value: st[sleutel], 'aria-label': label,
      oninput: (e) => { st[sleutel] = Number(e.target.value); waarde.textContent = toonWaarde(); reken(); } });
    return h('div', { class: 'schuif' }, h('div', { class: 'boven' }, h('span', { style: { fontWeight: 800 } }, label,
      h('span', { class: 'klein', style: { fontWeight: 600 } }, ` (${min} tot ${max}${eenheid})`)), waarde), inp);
  };
  const reken = () => {
    const g = GSM_PRIJS * (1 + st.inflatie / 100) ** st.jaren;
    const r = GSM_PRIJS * (1 + st.rente / 100) ** st.jaren;
    gsm.textContent = euro(g); rek.textContent = euro(r);
    jaarTekst.textContent = `over ${st.jaren} jaar`;
    const verschil = r - g;
    if (verschil >= -0.005) { melding.className = 'melding goed'; melding.textContent = 'Je kan de gsm nog kopen'; }
    else { melding.className = 'melding tekort'; melding.textContent = `Je komt ${euro(-verschil)} tekort`; }
    onWijzig?.({ ...st });
  };
  const el = h('div', { class: 'kaart visual sim' },
    melding,
    h('div', { class: 'rij' },
      h('div', { class: 'vakje' }, h('span', {}, '📱 De gsm ', jaarTekst), gsm),
      h('div', { class: 'vakje' }, h('span', {}, 'Je spaarrekening'), rek)),
    schuif('rente', 'Spaarrente', 0, 10, 0.5, '%'),
    schuif('inflatie', 'Inflatie', 0, 10, 0.5, '%'),
    schuif('jaren', 'Jaren', 1, 5, 1, ''));
  setTimeout(reken, 0);
  return el;
}

const BEELDEN = {
  'titel-mandje': titelMandje,
  'mandje-teller': mandjeTeller,
  'inflatie-staven': inflatieStaven,
  'rente-vs-inflatie': renteVsInflatie,
  'spaarpot-terug': spaarpotTerug,
  buffer,
  spaardoel,
};

export function beeld(naam, ctx = {}) {
  const maak = BEELDEN[naam];
  return maak ? maak(ctx) : h('div');
}
