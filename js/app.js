// Kraak de kluis – de app: inloggen, kennismaking, leerpad, kluis, ik en beheer.
import { h, toon, toast, kop, navBalk, begeleiderBlok, svg, sterren, avatarSrc, laadBeeldenVoor, toonIcoon } from './ui.js';
import { speler } from './audio.js';
import { maakWiel } from './wiel.js';
import { speelLevel } from './level.js';
import { speelEindtest } from './eindtest.js';
import * as data from './data.js';
import { VERSIE } from './config.js';

const THEMAS = [
  ['goud', 'Goud', '#F2B632'], ['koraal', 'Koraal', '#FF8A5B'], ['violet', 'Violet', '#6C3CF0'],
  ['oceaan', 'Oceaan', '#5AB0FF'], ['turkoois', 'Turkoois', '#19C3B4'],
];
const NAMEN = { vrouw: ['Charlotte', 'Lisa', 'Noor', 'Mila', 'Fien', 'Juna'], man: ['Arnaud', 'Lucas', 'Noah', 'Vic', 'Jules', 'Mats'] };

const st = { gebruiker: null, profiel: null, voortgang: [], code: [], levels: [] };

function zetThema(thema) {
  document.documentElement.dataset.thema = thema || 'goud';
}

async function laadAlles() {
  st.profiel = await data.laadProfiel(st.gebruiker.id);
  const md = st.gebruiker.user_metadata || {};
  st.profiel.voornaam = md.voornaam || ''; st.profiel.geboortejaar = Number(md.geboortejaar) || null;
  zetThema(st.profiel.thema);
  speler.stem = st.profiel.begeleider === 'man' ? 'man' : 'vrouw';
  laadBeeldenVoor(st.profiel);
  [st.voortgang, st.code] = await Promise.all([data.laadVoortgang(st.gebruiker.id), data.laadCode(st.gebruiker.id)]);
  const lijst = (await fetch('content/levels.json').then((r) => r.json())).levels;
  // Een level is speelbaar als het klaar is. Is het nog niet vrijgegeven, dan kan enkel de beheerder het al testen.
  const beheerder = st.profiel?.rol === 'beheerder';
  st.levels = lijst.map((l) => ({ ...l, beschikbaar: l.klaar && (l.vrijgegeven !== false || beheerder), test: l.klaar && l.vrijgegeven === false,
    ...(st.voortgang.find((v) => v.level === l.level) || {}) }));
}

const gekraakt = () => st.code.filter((c) => c.gekraakt).length;

// ---------------------------------------------------------------------------
// Inloggen
// ---------------------------------------------------------------------------
function loginScherm(fout = '') {
  const email = h('input', { id: 'email', type: 'email', autocomplete: 'username', inputmode: 'email', required: true });
  const ww = h('input', { id: 'ww', type: 'password', autocomplete: 'current-password', required: true });
  const melding = h('p', { class: 'fout-tekst', role: 'alert' }, fout);
  const knop = h('button', { class: 'knop', type: 'submit' }, 'Inloggen');
  const form = h('form', { class: 'scherm', onsubmit: async (e) => {
    e.preventDefault();
    knop.disabled = true; knop.textContent = 'Even geduld…'; melding.textContent = '';
    try {
      st.gebruiker = await data.inloggen(email.value, ww.value);
      await start();
    } catch (err) {
      melding.textContent = err.message; knop.disabled = false; knop.textContent = 'Inloggen';
    }
  } },
  h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', paddingTop: '24px' } },
    h('img', { src: 'img/logo.webp', alt: '', style: { width: '96px', height: '96px', borderRadius: '24px' } }),
    h('h1', {}, 'Kraak de kluis'), h('p', { class: 'zacht', style: { margin: 0 } }, 'leren beleggen is de sleutel')),
  h('div', { class: 'kaart', style: { display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '12px' } },
    h('div', { class: 'veld' }, h('label', { for: 'email' }, 'E-mailadres'), email),
    h('div', { class: 'veld' }, h('label', { for: 'ww' }, 'Wachtwoord'), ww), melding),
  h('div', { class: 'duw-onder' }, knop,
    h('p', { class: 'klein', style: { textAlign: 'center', margin: 0 } }, 'Je krijgt je account van de beheerder. Je logt maar één keer in op dit toestel.')));
  toon(form);
}

// ---------------------------------------------------------------------------
// Kennismaking (eerste keer)
// ---------------------------------------------------------------------------
function stipjes(n) { return h('div', { class: 'stipjes', 'aria-hidden': 'true' }, [0, 1, 2, 3, 4].map((i) => h('i', { class: i === n ? 'aan' : '' }))); }

function welkom() {
  const video = h('video', { src: 'img/welkom.mp4', poster: 'img/welkom.webp', autoplay: true, muted: true, playsinline: true, loop: true, 'aria-hidden': 'true' });
  toon(h('main', { class: 'scherm' },
    h('div', { class: 'welkom' }, video),
    h('div', { style: { textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '6px' } },
      h('h1', {}, 'Kraak de kluis'), h('b', { style: { color: 'var(--accent-donker)' } }, 'leren beleggen is de sleutel'),
      h('p', { class: 'zacht', style: { margin: 0 } }, 'Achter de kluis zit een echte belegging, speciaal voor jou. Leer stap voor stap hoe beleggen werkt, en kraak getal per getal de code.')),
    h('div', { class: 'duw-onder' }, stipjes(0), h('button', { class: 'knop', onclick: () => overJou({ stap: 'Stap 1 van 4', stip: 1, verder: kiesThema }) }, 'Aan de slag'))));
}

// Over jou: voornaam en geboortejaar. De naam komt hier en daar terug in geschreven tekst (nooit in wat de stem zegt),
// het geboortejaar gebruiken we voor rekenvoorbeelden 'sinds je geboorte'.
function overJou({ stap = null, stip = null, verder }) {
  const p = st.profiel;
  const nu = new Date().getFullYear();
  const naam = h('input', { id: 'voornaam', type: 'text', maxlength: 20, autocomplete: 'given-name', value: p.voornaam || '' });
  const jaar = h('select', { id: 'geboortejaar', style: { minHeight: '48px', borderRadius: '12px', border: '1.5px solid var(--rand)', background: 'var(--card)', padding: '0 10px', fontSize: '17px' } },
    h('option', { value: '' }, 'Kies je geboortejaar'),
    Array.from({ length: nu - 6 - 1930 + 1 }, (_, k) => nu - 6 - k).map((j) => h('option', { value: j, selected: p.geboortejaar === j || undefined }, String(j))));
  const fout = h('p', { class: 'fout-tekst', role: 'alert' });
  toon(h('main', { class: 'scherm' }, stap ? h('span', { class: 'label' }, stap) : null, h('h1', {}, 'Even kennismaken'),
    h('p', { class: 'zacht', style: { margin: 0 } }, 'Zo kan de app je bij je naam noemen, en rekenen we sommige voorbeelden uit vanaf je geboortejaar.'),
    h('div', { class: 'veld' }, h('label', { for: 'voornaam' }, 'Je voornaam'), naam),
    h('div', { class: 'veld' }, h('label', { for: 'geboortejaar' }, 'Je geboortejaar'), jaar),
    fout,
    h('div', { class: 'duw-onder' }, stip !== null ? stipjes(stip) : null, h('button', { class: 'knop', onclick: async (e) => {
      const v = naam.value.trim().replace(/\s+/g, ' '), j = Number(jaar.value);
      if (!v) { fout.textContent = 'Vul je voornaam in.'; return; }
      if (!j) { fout.textContent = 'Kies je geboortejaar.'; return; }
      e.target.disabled = true;
      try {
        const u = await data.bewaarOverJou({ voornaam: v, geboortejaar: j });
        if (u) st.gebruiker = u;
        Object.assign(p, { voornaam: v, geboortejaar: j });
        verder();
      } catch (err) { fout.textContent = err.message; e.target.disabled = false; }
    } }, 'Volgende'))));
}

function kiesThema() {
  let keuze = st.profiel.thema || 'goud';
  const knoppen = THEMAS.map(([id, naam, kleur]) => h('button', { class: `kleur${id === keuze ? ' gekozen' : ''}`, 'aria-pressed': String(id === keuze),
    onclick: () => { keuze = id; zetThema(id); knoppen.forEach((k, i) => { k.classList.toggle('gekozen', THEMAS[i][0] === id); k.setAttribute('aria-pressed', String(THEMAS[i][0] === id)); }); } },
  h('span', { class: 'stip', style: { background: kleur } }), naam));
  toon(h('main', { class: 'scherm' }, h('span', { class: 'label' }, 'Stap 2 van 4'), h('h1', {}, 'Kies je kleur'),
    h('p', { class: 'zacht', style: { margin: 0 } }, 'Overdag licht, ’s avonds donker. Dat volgt je telefoon vanzelf.'),
    h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } }, knoppen),
    h('div', { class: 'duw-onder' }, stipjes(2), h('button', { class: 'knop', onclick: () => { st.profiel.thema = keuze; kiesFiguur(); } }, 'Volgende'))));
}

function kiesFiguur() {
  let keuze = st.profiel.begeleider || 'vrouw';
  const kaart = (id, alt) => h('button', { class: `figuur${id === keuze ? ' gekozen' : ''}`, 'aria-pressed': String(id === keuze), 'aria-label': alt,
    onclick: () => { keuze = id; speler.stem = id; kaarten.forEach((k) => k.classList.toggle('gekozen', k.dataset.id === id)); luister.textContent = id === 'man' ? 'Luister naar zijn stem' : 'Luister naar haar stem'; } },
  h('img', { src: avatarSrc({ begeleider: id }), alt: '' }));
  const kaarten = [kaart('vrouw', 'Vrouw'), kaart('man', 'Man')];
  kaarten[0].dataset.id = 'vrouw'; kaarten[1].dataset.id = 'man';
  const luister = h('span', {}, keuze === 'man' ? 'Luister naar zijn stem' : 'Luister naar haar stem');
  toon(h('main', { class: 'scherm' }, h('span', { class: 'label' }, 'Stap 3 van 4'), h('h1', {}, 'Kies wie je helpt'),
    h('p', { class: 'zacht', style: { margin: 0 } }, 'Zij of hij legt alles uit, stelt de vragen en juicht als het lukt.'),
    h('div', { class: 'figuren' }, kaarten),
    h('button', { class: 'linkknop', style: { display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center' }, onclick: () => { speler.stem = keuze; speler.speel(['alg-stem-1']); } },
      svg('luister', 18), luister),
    h('div', { class: 'duw-onder' }, stipjes(3), h('button', { class: 'knop', onclick: () => { st.profiel.begeleider = keuze; speler.stem = keuze; kiesNaam(); } }, 'Volgende'))));
}

function kiesNaam() {
  const p = st.profiel;
  const inp = h('input', { id: 'naam', type: 'text', maxlength: 20, autocomplete: 'off', value: p.begeleider_naam || '' });
  const fout = h('p', { class: 'fout-tekst', role: 'alert' });
  const ballon = begeleiderBlok(p, 'Geef me een naam. Je mag hem later nog veranderen.', { klein: true, metKnop: false });
  toon(h('main', { class: 'scherm' }, h('span', { class: 'label' }, 'Stap 4 van 4'), h('h1', {}, 'Hoe wil je me noemen?'), ballon,
    h('div', { class: 'veld' }, h('label', { for: 'naam' }, 'Naam'), inp),
    h('span', { class: 'klein' }, 'Of kies een voorstel'),
    h('div', { class: 'chips' }, NAMEN[p.begeleider === 'man' ? 'man' : 'vrouw'].map((n) => h('button', { class: 'chip', onclick: () => { inp.value = n; } }, n))),
    fout,
    h('div', { class: 'duw-onder' }, stipjes(4), h('button', { class: 'knop', onclick: async (e) => {
      const naam = inp.value.trim();
      if (!naam) { fout.textContent = 'Kies eerst een naam.'; return; }
      e.target.disabled = true;
      try {
        await data.bewaarProfiel(st.gebruiker.id, { thema: p.thema, begeleider: p.begeleider, begeleider_naam: naam, onboarding_klaar: true });
        Object.assign(p, { begeleider_naam: naam, onboarding_klaar: true });
        localStorage.setItem('kdk-profiel', JSON.stringify(p));
        kennismaking();
      } catch (err) { fout.textContent = err.message; e.target.disabled = false; }
    } }, 'Klaar'))));
}

function kennismaking() {
  const p = st.profiel;
  const tekst = `**Hoi, ik ben ${p.begeleider_naam}!** Ik ga je helpen om de kluis te kraken door je stap voor stap dingen bij te leren over beleggen. Elk level dat je afwerkt, kraakt een getal van de code.`;
  const ballon = begeleiderBlok(p, tekst, { audioIds: ['alg-kennis-1'], groot: true });
  toon(h('main', { class: 'scherm' }, ballon,
    h('div', { class: 'kaart', style: { background: 'var(--accent-zacht)', border: 0 } }, h('b', {}, '16 getallen'), ' om te kraken: elk level dat je afwerkt, geeft je er één.'),
    h('div', { class: 'duw-onder' }, h('button', { class: 'knop', onclick: () => leerpad() }, 'Naar het leerpad'))));
  ballon.spreek();
}

// ---------------------------------------------------------------------------
// Tabbladen
// ---------------------------------------------------------------------------
function ga(tab) {
  speler.stop();
  ({ leerpad, kluis, spelletjes, ik })[tab]?.();
}

function volgendLevel() {
  return st.levels.find((l) => !l.afgewerkt) || null;
}

function leerpad() {
  const nu = volgendLevel();
  const p = st.profiel;
  const etV = st.voortgang.find((x) => x.level === 17);
  const tekst = !nu ? (etV?.afgewerkt ? 'De kluis is open! Je hebt de code gekraakt en de sleutel verdiend.' : 'Alle levels zijn afgewerkt. Nu wacht de eindtest: de sleutel van de kluis.')
    : nu.beschikbaar ? (st.voortgang.length ? `${p.voornaam ? `Hoi ${p.voornaam}! ` : ''}Klaar voor level ${nu.level}? Vandaag: ${nu.titel.toLowerCase()}` : `${p.voornaam ? `Hoi ${p.voornaam}! ` : ''}Klaar voor je eerste level? We beginnen bij prijzen en je spaargeld.`)
      : `Level ${nu.level} is nog in de maak. Je hoort het als het klaar is.`;
  const coach = h('div', { class: 'paneel', style: { display: 'flex', gap: '12px', alignItems: 'flex-end' } },
    h('img', { class: 'avatar', src: avatarSrc(p), alt: p.begeleider_naam || '' }),
    h('div', { style: { flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' } },
      h('div', { class: 'ballon' }, tekst),
      nu?.beschikbaar ? h('button', { class: 'knop klein-knop', style: { alignSelf: 'flex-start' }, onclick: () => openLevel(nu.level) }, `Start level ${nu.level} · 10 à 20 min`)
        : !nu && !etV?.afgewerkt ? h('button', { class: 'knop klein-knop', style: { alignSelf: 'flex-start' }, onclick: () => openEindtest() }, 'Start de eindtest') : null));
  const aantal = gekraakt();
  const kluisKaart = h('button', { class: 'kaart', style: { display: 'flex', flexDirection: 'column', gap: '10px', textAlign: 'left', width: '100%' }, onclick: kluis },
    h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', width: '100%' } }, h('b', {}, 'Jouw kluis'), h('span', { class: 'klein' }, `${aantal} van 16 getallen gekraakt`)),
    // De code: elk gekraakt getal in kleur, de rest nog een vraagteken
    h('div', { class: 'code-strip', style: { width: '100%' } }, Array.from({ length: 16 }, (_, i) => {
      const c = st.code.find((x) => x.level === i + 1 && x.gekraakt);
      return h('span', { class: c ? 'aan' : '' }, c ? String(c.getal) : '?');
    })));
  const rijen = st.levels.map((l) => {
    const isNu = nu && l.level === nu.level;
    const beheerder = st.profiel?.rol === 'beheerder';
    // De beheerder kan elk level dat klaar is openen, om te testen; spelers volgen de volgorde.
    const open = l.afgewerkt || (isNu && l.beschikbaar) || (beheerder && l.klaar);
    const sub = (l.afgewerkt ? (l.badge ? `Badge behaald: ${l.badge}` : 'Afgewerkt') : isNu ? (l.beschikbaar ? 'Nu aan de beurt' : 'Binnenkort') : open ? 'Open om te testen' : 'Nog op slot')
      + (beheerder && l.test ? ' · nog niet vrijgegeven, zonder stem' : '');
    return h('button', { class: `levelrij${isNu ? ' nu' : ''}${l.afgewerkt && !isNu ? ' af' : ''}${!open ? ' dicht' : ''}`, disabled: !open || undefined, onclick: () => openLevel(l.level) },
      h('span', { class: 'nr' }, open ? l.level : svg('slot', 16)),
      h('span', { style: { display: 'flex', flexDirection: 'column' } }, h('span', { class: 'naam' }, l.titel), h('span', { class: 'sub' }, sub)),
      l.afgewerkt ? h('span', { class: 'rechts' }, h('span', { class: 'rij-badge', title: l.badge || '', 'aria-hidden': 'true' }, toonIcoon(l.badgeIcoon || '🏅'))) : null);
  });
  // De eindtest: open als alle 16 levels afgewerkt zijn (de beheerder kan hem altijd testen).
  const et = eindtestStand();
  const eindtestRij = h('button', { class: `levelrij${et.open && !et.geslaagd ? ' nu' : ''}${!et.open ? ' dicht' : ''}`, disabled: !et.open || undefined, onclick: openEindtest },
    h('span', { class: 'nr' }, et.open ? '🔑' : svg('slot', 16)),
    h('span', { style: { display: 'flex', flexDirection: 'column' } }, h('span', { class: 'naam' }, 'Eindtest: de sleutel van de kluis'),
      h('span', { class: 'sub' }, et.geslaagd ? `Geslaagd · beste score ${et.beste} van 20` : et.pogingen ? `${et.pogingen} ${et.pogingen === 1 ? 'poging' : 'pogingen'} · beste score ${et.beste} van 20`
        : et.open ? (et.alleLevels ? 'Klaar om te starten' : 'Open om te testen · zonder stem') : 'Na level 16')));
  toon(h('main', { class: 'scherm met-nav' }, kop(), coach, kluisKaart, h('h3', {}, 'Leerpad'),
    h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } }, rijen, eindtestRij)), navBalk('leerpad', ga));
}

async function openLevel(nr) {
  try {
    const inhoud = await fetch(`content/level${nr}.json`).then((r) => { if (!r.ok) throw new Error(); return r.json(); });
    speelLevel({
      inhoud, profiel: st.profiel, gebruiker: st.gebruiker, levels: st.levels,
      naarHuis: async () => { await herlaad(); leerpad(); },
      naarLevel: async (n) => { await herlaad(); openLevel(n); },
      naarEindtest: async () => { await herlaad(); openEindtest(); },
    });
  } catch {
    toast('Dit level kon niet geladen worden.');
  }
}

function eindtestStand() {
  const v = st.voortgang.find((x) => x.level === 17);
  const alleLevels = st.levels.filter((l) => l.level <= 16).every((l) => l.afgewerkt);
  return { alleLevels, open: alleLevels || st.profiel?.rol === 'beheerder', geslaagd: !!v?.afgewerkt, beste: v?.basis_juist || 0, pogingen: v?.herhalingen || 0 };
}

async function openEindtest() {
  try {
    await speelEindtest({
      profiel: st.profiel, gebruiker: st.gebruiker, levels: st.levels,
      naarHuis: async () => { await herlaad(); leerpad(); },
      naarLevel: async (n) => { await herlaad(); openLevel(n); },
    });
  } catch {
    toast('De eindtest kon niet geladen worden.');
  }
}

async function herlaad() {
  try { await data.wachtrijLegen(); await laadAlles(); } catch { /* offline: bewaarde gegevens blijven */ }
}

function kluis() {
  const aantal = gekraakt();
  const wiel = maakWiel({ start: st.code.find((c) => c.gekraakt)?.getal ?? 0, aan: aantal, alleenTonen: true });
  const vakjes = Array.from({ length: 16 }, (_, i) => {
    const c = st.code.find((x) => x.level === i + 1 && x.gekraakt);
    return h('span', { class: c ? 'aan' : '' }, c ? c.getal : '?');
  });
  toon(h('main', { class: 'scherm met-nav' },
    h('div', {}, h('h2', {}, 'Jouw kluis'), h('span', { class: 'klein' }, `${aantal} van de 16 schijven op hun plaats`)),
    h('div', { class: 'kaart', style: { background: 'var(--vlak)', border: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '20px' } },
      wiel, h('b', { style: { color: 'var(--op-vlak)' } }, aantal >= 16 ? 'Alle schijven staan goed!' : `Nog ${16 - aantal} schijven tot de sleutel`)),
    h('h3', {}, 'Jouw code'), h('div', { class: 'code-raster' }, vakjes),
    h('h3', {}, `Jouw badges · ${st.levels.filter((l) => l.afgewerkt).length} van 16`),
    h('div', { class: 'badges groot' }, st.levels.map((l) => h('div', { class: `badge-tegel${l.afgewerkt ? ' heb' : ''}` },
      h('span', { class: 'badge-icoon', 'aria-hidden': 'true' }, l.afgewerkt ? toonIcoon(l.badgeIcoon || '🏅') : '🔒'),
      h('small', {}, l.afgewerkt ? l.badge : `Level ${l.level}`)))),
    (() => {
      const et = eindtestStand();
      return h('button', { class: 'kaart', disabled: !et.open || undefined, onclick: openEindtest, style: { display: 'flex', gap: '12px', alignItems: 'center', textAlign: 'left', width: '100%' } },
        et.open ? h('span', { style: { fontSize: '24px' } }, '🔑') : svg('slot', 22),
        h('div', {}, h('b', {}, et.geslaagd ? 'De kluis is open' : 'Eindtest: de sleutel'),
          h('div', { class: 'klein' }, et.geslaagd ? `Geslaagd met ${et.beste} van 20` : et.open ? 'Tik om de eindtest te starten' : 'Gaat open als alle 16 schijven goed staan')));
    })()), navBalk('kluis', ga));
}

function spelletjes() {
  toon(h('main', { class: 'scherm met-nav' }, h('h2', {}, 'Spelletjes'),
    h('div', { class: 'kaart' }, h('p', { style: { margin: 0 } }, 'Hier komen later kleine spelletjes om te herhalen wat je leerde. Ze worden nog uitgewerkt.'))), navBalk('spelletjes', ga));
}

function ik() {
  const p = st.profiel;
  const stil = h('input', { type: 'checkbox', checked: speler.uit || undefined, onchange: (e) => { speler.uit = e.target.checked; } });
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const geinstalleerd = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  toon(h('main', { class: 'scherm met-nav' }, h('h2', {}, 'Ik'),
    h('div', { class: 'kaart', style: { display: 'flex', gap: '12px', alignItems: 'center' } },
      h('img', { class: 'avatar klein', src: avatarSrc(p), alt: '' }),
      h('div', {}, h('b', {}, p.begeleider_naam || 'Je begeleider'), h('div', { class: 'klein' }, p.niveau === 'verdieping' ? 'Versie: verdieping' : 'Versie: basis'))),
    h('div', { class: 'kaart', style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
      p.voornaam ? h('div', {}, h('b', {}, p.voornaam), h('div', { class: 'klein' }, p.geboortejaar ? `geboren in ${p.geboortejaar}` : '')) : null,
      h('button', { class: 'knop tweede', onclick: () => overJou({ verder: ik }) }, 'Je naam of geboortejaar wijzigen'),
      h('button', { class: 'knop tweede', onclick: () => { kiesThemaOpnieuw(); } }, 'Kleur, begeleider of naam wijzigen'),
      h('label', { style: { display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 700 } }, stil, 'Stem uitzetten')),
    !geinstalleerd ? h('div', { class: 'kaart', style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
      h('b', {}, 'Zet de app op je beginscherm'),
      h('span', { class: 'zacht' }, isIos ? 'Tik in Safari onderaan op Deel (vierkantje met pijl) en kies ‘Zet op beginscherm’.'
        : 'Tik in Chrome rechtsboven op de drie puntjes en kies ‘App installeren’ of ‘Toevoegen aan startscherm’.')) : null,
    p.rol === 'beheerder' ? h('button', { class: 'knop tweede', onclick: beheer }, 'Beheer') : null,
    h('button', { class: 'knop tweede', onclick: async () => { await data.uitloggen(); st.gebruiker = null; loginScherm(); } }, 'Uitloggen'),
    h('p', { class: 'klein', style: { textAlign: 'center' } }, `Versie ${VERSIE}`)), navBalk('ik', ga));
}

function kiesThemaOpnieuw() { kiesThema(); }

// ---------------------------------------------------------------------------
// Beheer (enkel voor de beheerder)
// ---------------------------------------------------------------------------
async function beheer() {
  let spelers = [];
  try { spelers = await data.laadSpelers(); } catch (e) { toast('Beheer kon niet geladen worden.'); return; }
  const rijen = spelers.map((s) => {
    const af = s.voortgang.filter((v) => v.afgewerkt).sort((a, b) => b.level - a.level);
    const laatste = af[0];
    const naamInp = h('input', { value: s.weergavenaam || '', placeholder: 'bv. Dochter', style: { minHeight: '40px', borderRadius: '10px', border: '1.5px solid var(--rand)', padding: '0 10px', background: 'var(--card)', width: '100%' },
      onchange: async (e) => { try { await data.zetWeergavenaam(s.id, e.target.value.trim()); toast('Naam bewaard'); } catch { toast('Bewaren lukte niet'); } } });
    const niveau = h('select', { style: { minHeight: '40px', borderRadius: '10px', border: '1.5px solid var(--rand)', background: 'var(--card)', padding: '0 8px' },
      onchange: async (e) => { try { await data.zetNiveau(s.id, e.target.value); toast('Niveau bewaard'); } catch { toast('Bewaren lukte niet'); } } },
    h('option', { value: 'basis', selected: s.niveau === 'basis' || undefined }, 'Basis'),
    h('option', { value: 'verdieping', selected: s.niveau === 'verdieping' || undefined }, 'Verdieping'));
    const detail = s.voortgang.sort((a, b) => a.level - b.level).map((v) => h('tr', {},
      h('td', {}, `Level ${v.level}`), h('td', {}, sterren(v.sterren)),
      h('td', {}, `${v.basis_juist}/${v.basis_totaal}`), h('td', {}, v.extra_totaal ? `${v.extra_juist}/${v.extra_totaal}` : '–'), h('td', {}, String(v.herhalingen))));
    return h('div', { class: 'kaart', style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
      h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, naamInp, niveau),
      h('span', { class: 'klein' }, `${s.rol === 'beheerder' ? 'Beheerder · ' : ''}${laatste ? `laatst afgewerkt: level ${laatste.level}` : 'nog geen level afgewerkt'}${s.begeleider_naam ? ` · begeleider ${s.begeleider_naam}` : ''}`),
      detail.length ? h('table', { class: 'tabel' }, h('tr', {}, h('th', {}, ''), h('th', {}, 'Sterren'), h('th', {}, 'Basis'), h('th', {}, 'Extra'), h('th', {}, 'Herh.')), detail) : null);
  });
  toon(h('main', { class: 'scherm met-nav' },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' } },
      h('button', { class: 'sluit', 'aria-label': 'Terug', onclick: ik }, svg('terug', 18)),
      h('div', {}, h('h2', {}, 'Beheer'), h('span', { class: 'klein' }, 'Alleen voor de beheerder'))),
    h('p', { class: 'klein', style: { margin: 0 } }, 'Geef elke speler een naam die jij herkent, en kies basis of verdieping. Basis en extra tonen de score bij de eerste poging.'),
    rijen), navBalk('ik', ga));
}

// ---------------------------------------------------------------------------
// Opstarten
// ---------------------------------------------------------------------------
async function start() {
  try {
    await laadAlles();
  } catch (err) {
    toon(h('main', { class: 'scherm' }, h('h2', {}, 'Er liep iets mis'), h('p', {}, err.message),
      h('div', { class: 'duw-onder' }, h('button', { class: 'knop', onclick: () => location.reload() }, 'Opnieuw proberen'),
        h('button', { class: 'knop tweede', onclick: async () => { await data.uitloggen(); loginScherm(); } }, 'Uitloggen'))));
    return;
  }
  data.wachtrijLegen();
  if (!st.profiel.onboarding_klaar) welkom();
  else if (!st.profiel.voornaam || !st.profiel.geboortejaar) overJou({ verder: leerpad });
  else leerpad();
}

async function opstart() {
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    // Een nieuwe versie: één keer herladen, zodat alles (code, opmaak, stemmen) meteen nieuw is.
    const hadAl = !!navigator.serviceWorker.controller;
    let herladen = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadAl || herladen) return;
      herladen = true;
      if (!document.querySelector('.scherm.les')) location.reload(); // nooit midden in een level
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      // Ook kijken naar een nieuwe versie als de app terug geopend wordt.
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => {});
  }
  st.gebruiker = await data.huidigeGebruiker();
  if (!st.gebruiker) loginScherm(); else start();
}

window.addEventListener('online', () => data.wachtrijLegen());
opstart();
