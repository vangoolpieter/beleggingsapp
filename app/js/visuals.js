// De beelden bij de uitleg van level 1. Elk beeld is een kleine animatie die het idee toont.
import { h, euro } from './ui.js';

const MANDJE = [['🍞', 'brood'], ['🥛', 'melk'], ['🎬', 'cinema'], ['🥤', 'frisdrank']];
const INFLATIE_BE = [[2021, 2.4], [2022, 9.6], [2023, 4.1], [2024, 3.1], [2025, 2.5]];

const mandjeRij = () => h('div', { class: 'mandje', 'aria-hidden': 'true' },
  MANDJE.map(([e, n]) => h('div', {}, e, h('small', {}, n))));

function titelMandje() {
  return h('div', { class: 'kaart visual' }, mandjeRij(),
    h('div', { class: 'groot-getal' }, '€ 30'),
    h('p', { class: 'klein', style: { textAlign: 'center', margin: 0 } }, 'Een mandje met vier gewone dingen'));
}

function mandjeTeller() {
  const jaar = h('b', {}, 'begin 2021');
  const prijs = h('div', { class: 'groot-getal' }, euro(30));
  const opnieuw = h('button', { class: 'linkknop', onclick: () => speel() }, 'Speel opnieuw');
  let timer;
  const speel = () => {
    clearInterval(timer);
    let i = 0; let p = 30;
    jaar.textContent = 'begin 2021'; prijs.textContent = euro(30);
    timer = setInterval(() => {
      if (!prijs.isConnected) { clearInterval(timer); return; }
      if (i >= INFLATIE_BE.length) { clearInterval(timer); return; }
      p *= 1 + INFLATIE_BE[i][1] / 100;
      jaar.textContent = `eind ${INFLATIE_BE[i][0]}`;
      prijs.textContent = euro(p);
      prijs.classList.remove('feest'); void prijs.offsetWidth; prijs.classList.add('feest');
      i++;
    }, 1100);
  };
  setTimeout(speel, 400);
  return h('div', { class: 'kaart visual' }, h('h3', {}, 'Hetzelfde mandje'), mandjeRij(),
    h('div', { style: { textAlign: 'center' } }, jaar), prijs,
    h('p', { class: 'klein', style: { margin: 0, textAlign: 'center' } }, 'Echte prijsstijging in België, jaar per jaar.'), opnieuw);
}

function inflatieStaven() {
  const max = 10;
  const staven = INFLATIE_BE.map(([j, pct]) => h('div', { class: 'staaf' },
    h('b', {}, `± ${String(pct).replace('.', ',')}%`),
    h('i', { class: pct > 5 ? 'accent' : '', style: { height: `${Math.max(8, (pct / max) * 120)}px` } }),
    h('span', {}, String(j))));
  return h('div', { class: 'kaart visual' }, h('h3', {}, 'Inflatie in België'),
    h('div', { class: 'staven', style: { height: '160px' } }, staven),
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
  const teller = h('span', { class: 'klein' }, 'Start');
  const staafPot = h('div', { class: 'staaf' }, potB, pot, h('span', {}, 'je spaarpot (1% rente)'));
  const staafMand = h('div', { class: 'staaf' }, mandB, mand, h('span', {}, 'het mandje (3% inflatie)'));
  let timer;
  const speel = () => {
    clearInterval(timer);
    let n = 0;
    staafMand.querySelector('i').classList.remove('accent');
    timer = setInterval(() => {
      if (!pot.isConnected) { clearInterval(timer); return; }
      n++;
      const p = 30 * (1 + r) ** n, m = 30 * (1 + inf) ** n;
      pot.style.height = `${(p / 42) * 130}px`; mand.style.height = `${(m / 42) * 130}px`;
      potB.textContent = euro(p, 0); mandB.textContent = euro(m, 0);
      teller.textContent = `na ${n} jaar`;
      if (n >= jaren) { clearInterval(timer); mand.classList.add('accent'); teller.textContent = `na ${jaren} jaar: het mandje wint`; }
    }, 450);
  };
  setTimeout(speel, 400);
  return h('div', { class: 'kaart visual' }, h('h3', {}, 'Wat groeit sneller?'),
    h('div', { class: 'staven' }, staafPot, staafMand), teller,
    h('button', { class: 'linkknop', onclick: speel }, 'Speel opnieuw'));
}

function spaarpotTerug(ctx) {
  const keuze = ctx.opwarmer;
  const juist = keuze === 'Minder';
  return h('div', { class: 'kaart visual' },
    keuze ? h('div', { class: `melding ${juist ? 'goed' : ''}`, style: juist ? {} : { background: 'var(--spoor)' } },
      `Jij koos: ${keuze.toLowerCase()}`) : null,
    h('div', { class: 'staven' },
      h('div', { class: 'staaf' }, h('b', {}, '€ 100'), h('i', { style: { height: '120px' } }), h('span', {}, 'in je spaarpot')),
      h('div', { class: 'staaf' }, h('b', {}, '± € 82'), h('i', { class: 'accent', style: { height: '98px' } }), h('span', {}, 'wat je er na 10 jaar mee koopt'))),
    h('p', { class: 'klein', style: { margin: 0 } }, 'Voorbeeld met 2% prijsstijging per jaar en geen rente.'));
}

function spaardoel() {
  const maanden = ['jan', 'feb', 'maa', 'apr', 'mei', 'jun'];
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
  setTimeout(speel, 500);
  const vak = (t, w) => h('div', { class: 'vakje' }, h('span', {}, t), h('b', { style: { fontSize: '16px' } }, w));
  return h('div', { class: 'kaart visual' }, h('h3', {}, 'Een goed spaardoel'),
    h('div', { class: 'rij' }, vak('bedrag', '€ 300'), vak('datum', 'juni'), vak('plan', '€ 50 per maand')),
    h('div', {}, '🚲 Een fiets'), h('div', { class: 'voortgang' }, balk), stand,
    h('button', { class: 'linkknop', onclick: speel }, 'Speel opnieuw'));
}

// De simulatie: drie schuifbalken. onWijzig krijgt de toestand mee, zodat de begeleider kan reageren.
export function simulatieMandje(onWijzig) {
  const st = { rente: 1, inflatie: 3, jaren: 10 };
  const melding = h('div', { class: 'melding' });
  const mand = h('b', {}); const pot = h('b', {});
  const schuif = (sleutel, label, min, max, stap, eenheid) => {
    const waarde = h('b', {}, `${st[sleutel]}${eenheid}`);
    const inp = h('input', { type: 'range', min, max, step: stap, value: st[sleutel], 'aria-label': label,
      oninput: (e) => { st[sleutel] = Number(e.target.value); waarde.textContent = `${String(st[sleutel]).replace('.', ',')}${eenheid}`; reken(); } });
    return h('div', { class: 'schuif' }, h('div', { class: 'boven' }, h('span', { style: { fontWeight: 800 } }, label), waarde), inp,
      h('div', { class: 'klein', style: { display: 'flex', justifyContent: 'space-between' } }, h('span', {}, `${min}${eenheid}`), h('span', {}, `${max}${eenheid}`)));
  };
  const reken = () => {
    const m = 30 * (1 + st.inflatie / 100) ** st.jaren;
    const p = 30 * (1 + st.rente / 100) ** st.jaren;
    mand.textContent = euro(m); pot.textContent = euro(p);
    const verschil = p - m;
    if (verschil >= -0.005) { melding.className = 'melding goed'; melding.textContent = 'Je kan het mandje nog kopen'; }
    else { melding.className = 'melding tekort'; melding.textContent = `Je komt ${euro(-verschil)} tekort`; }
    onWijzig?.({ ...st });
  };
  const el = h('div', { class: 'kaart visual' }, melding,
    h('div', { class: 'rij' },
      h('div', { class: 'vakje' }, h('span', {}, 'Het mandje'), mand),
      h('div', { class: 'vakje' }, h('span', {}, 'Je spaarpot'), pot)),
    schuif('rente', 'Spaarrente', 0, 5, 0.5, '%'),
    schuif('inflatie', 'Inflatie', 0, 10, 0.5, '%'),
    schuif('jaren', 'Jaren', 1, 20, 1, ''),
    h('p', { class: 'klein', style: { margin: 0 } }, 'Start: het mandje en je spaarpot zijn allebei € 30 waard.'));
  setTimeout(reken, 0);
  return el;
}

const BEELDEN = {
  'titel-mandje': titelMandje,
  'mandje-teller': mandjeTeller,
  'inflatie-staven': inflatieStaven,
  'rente-vs-inflatie': renteVsInflatie,
  'spaarpot-terug': spaarpotTerug,
  spaardoel,
};

export function beeld(naam, ctx = {}) {
  const maak = BEELDEN[naam];
  return maak ? maak(ctx) : h('div');
}
