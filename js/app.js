// Beurscode – de app: inloggen, kennismaking, leerpad, kluis, ik en beheer.
import { h, toon, veegTerug, stapKop, toast, kop, navBalk, begeleiderBlok, svg, sterren, avatarSrc, laadBeeldenVoor, toonIcoon } from './ui.js';
import { speler } from './audio.js';
import { maakWiel } from './wiel.js';
import { speelLevel } from './level.js';
import { speelEindtest } from './eindtest.js';
import { speelBonus } from './bonus.js';
import { uitnodigingScherm, uitnodigingenKaart, privacyVenster, overVenster } from './uitnodiging.js';
import { toonKaartje, kaartjeGezien, kaartjeBeheer, stopOpname, pauzeerOpname } from './kaartje.js';
import { meldingVak } from './melding.js';
import { moetInstalleren, installeerScherm, opBeginscherm, isIos, stappen, gezinscode, codeUit } from './installeren.js';
import * as data from './data.js';
import * as meting from './meting.js';
import * as feedback from './feedback.js';
import { vraag as vraagTevreden } from './tevreden.js';
import * as rondleiding from './rondleiding.js';
import { lees as leesBezig } from './bezig.js';
import { VERSIE, ENQUETE_URL, NAAM, BASELINE } from './config.js';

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
  // Een ouder die via de gezinslink meespeelt: alles werkt zoals bij een kind, enkel enkele teksten zijn anders.
  st.profiel.ouder = md.rol === 'ouder';
  zetThema(st.profiel.thema);
  speler.stem = st.profiel.begeleider === 'man' ? 'man' : 'vrouw';
  laadBeeldenVoor(st.profiel);
  [st.voortgang, st.code] = await Promise.all([data.laadVoortgang(st.gebruiker.id), data.laadCode(st.gebruiker.id)]);
  // Een afgewerkt level waarvan het getal nooit ingedraaid werd (app gesloten na de badge, of geen internet op dat moment):
  // het getal alsnog op zijn plaats zetten, anders blijft er een schijf open die je enkel met het hele level opnieuw krijgt.
  const afgewerkt = new Set(st.voortgang.filter((v) => v.afgewerkt && v.level <= 16).map((v) => v.level));
  for (const c of st.code) if (!c.gekraakt && afgewerkt.has(c.level)) { c.gekraakt = true; data.markeerGekraakt(st.gebruiker.id, c.level); }
  st.profiel.kaartje = await data.laadKaartje(st.gebruiker.id);
  const lijst = (await fetch('content/levels.json').then((r) => r.json())).levels;
  // Een level is speelbaar als het klaar is. Is het nog niet vrijgegeven, dan kan enkel de beheerder het al testen.
  const beheerder = st.profiel?.rol === 'beheerder';
  st.levels = lijst.map((l) => ({ ...l, beschikbaar: l.klaar && (l.vrijgegeven !== false || beheerder), test: l.klaar && l.vrijgegeven === false,
    ...(st.voortgang.find((v) => v.level === l.level) || {}) }));
  // Staat er een daggrens (config.js), dan gaat het volgende level pas morgen open (niet voor de beheerder).
  const volgende = st.levels.find((l) => !l.afgewerkt);
  if (volgende && !beheerder && data.dagVol(data.vandaagAf(st.voortgang))) Object.assign(volgende, { beschikbaar: false, morgen: true });
  st.bonuslevels = await fetch('content/bonuslevels.json').then((r) => r.json()).catch(() => []);
}

const gekraakt = () => st.code.filter((c) => c.gekraakt).length;

// ---------------------------------------------------------------------------
// Inloggen
// ---------------------------------------------------------------------------
// Kent dit toestel de gezinslink al, dan meteen de namen: een kind heeft een eigen login en kan niet met zijn gewone e-mailadres inloggen.
const inlogStart = () => (gezinscode() ? openGezinslink(gezinscode(), true) : loginScherm());
function geenVerbindingScherm() { meting.scherm('geen_verbinding');
  const opnieuw = () => location.reload();
  window.addEventListener('online', opnieuw, { once: true }); data.bijAangemeld(opnieuw);
  toon(h('main', { class: 'scherm' },
    h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', paddingTop: '24px' } },
      h('img', { src: 'img/logo.webp', alt: '', style: { width: '96px', height: '96px', borderRadius: '24px' } }), h('h1', {}, 'Geen verbinding')),
    h('p', { style: { textAlign: 'center' } }, 'Je bent nog ingelogd, maar Beurscode krijgt geen verbinding. Kijk of je internet hebt en probeer opnieuw.'),
    h('div', { class: 'duw-onder' }, h('button', { class: 'knop', onclick: opnieuw }, 'Opnieuw proberen'),
      h('button', { class: 'linkknop', type: 'button', onclick: inlogStart }, 'Toch opnieuw inloggen'))));
}
function loginScherm(fout = '') { meting.scherm('login');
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
      melding.textContent = err.message + (/klopt niet/.test(err.message) ? ` Speel je met een gezinslink? Tik dan op ‘${gezinscode() ? 'Kies je naam' : 'Ik heb een gezinslink'}’.` : '');
      knop.disabled = false; knop.textContent = 'Inloggen';
    }
  } },
  h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', paddingTop: '24px' } },
    h('img', { src: 'img/logo.webp', alt: '', style: { width: '96px', height: '96px', borderRadius: '24px' } }),
    h('h1', {}, NAAM), h('p', { class: 'zacht', style: { margin: 0, textAlign: 'center' } }, BASELINE)),
  h('div', { class: 'kaart', style: { display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '12px' } },
    h('div', { class: 'veld' }, h('label', { for: 'email' }, 'E-mailadres'), email),
    h('div', { class: 'veld' }, h('label', { for: 'ww' }, 'Wachtwoord'), ww), melding),
  h('div', { class: 'duw-onder' }, knop,
    h('button', { class: 'linkknop', type: 'button', onclick: () => gezinscode() ? openGezinslink(gezinscode()) : vraagGezinslink() }, gezinscode() ? 'Kies je naam' : 'Ik heb een gezinslink'),
    h('p', { class: 'klein', style: { textAlign: 'center', margin: 0 } }, 'Je logt maar één keer in op dit toestel.'),
    h('button', { class: 'linkknop', type: 'button', onclick: privacyVenster }, 'Privacy')));
  toon(form);
}

// Inloggen met de gezinslink: naam kiezen en wachtwoord invullen.
function openGezinslink(code, vanzelf = false) { meting.scherm('uitnodiging');
  return uitnodigingScherm(code, {
    huidige: !!st.gebruiker, vanzelf,
    naarLogin: () => { history.replaceState(null, '', location.pathname); st.gebruiker ? start() : loginScherm(); },
    naAccount: (u) => { st.gebruiker = u; start(); },
  });
}
// Bv. in de app op het beginscherm van een iPhone, als het icoon de link niet meekreeg.
function vraagGezinslink() { meting.scherm('gezinslink');
  const veld = h('input', { id: 'gezinslink', type: 'text', autocomplete: 'off', autocapitalize: 'none' });
  const fout = h('p', { class: 'fout-tekst', role: 'alert' });
  toon(h('form', { class: 'scherm', onsubmit: (e) => { e.preventDefault(); const c = codeUit(veld.value); if (!c) { fout.textContent = 'Dat is geen gezinslink. Kopieer de hele link uit het bericht.'; return; } openGezinslink(c); } },
    h('h1', {}, 'Je gezinslink'), h('p', { class: 'zacht', style: { margin: 0 } }, 'Kopieer de link uit het bericht van je ouder en plak ze hier.'),
    h('div', { class: 'veld' }, h('label', { for: 'gezinslink' }, 'Gezinslink'), veld), fout,
    h('div', { class: 'duw-onder' }, h('button', { class: 'knop', type: 'submit' }, 'Verder'), h('button', { class: 'linkknop', type: 'button', onclick: () => loginScherm() }, 'Terug'))));
}

// ---------------------------------------------------------------------------
// Kennismaking (eerste keer)
// ---------------------------------------------------------------------------
function stipjes(n) { return h('div', { class: 'stipjes', 'aria-hidden': 'true' }, (vraagOverJou ? [0, 1, 2, 3, 4] : [0, 2, 3, 4]).map((i) => h('i', { class: i === n ? 'aan' : '' }))); }

// Een stap van de kennismaking: bovenaan het pijltje terug zoals in een level; naar rechts vegen gaat ook terug.
function toonStap(tekst, terug, ...inhoud) {
  const naarVorige = () => { speler.stop(); meting.knop('kennis_terug'); terug(); };
  const main = h('main', { class: 'scherm' }, terug ? stapKop(tekst, naarVorige)
    : tekst ? h('span', { class: 'label' }, tekst) : null, ...inhoud);
  if (terug) veegTerug(main, naarVorige);
  toon(main);
}
// Stap 1, met de weg terug naar het welkomstscherm.
// Zijn voornaam en geboortejaar al bekend van de gezinslink, dan valt die stap weg en zijn er 3 stappen in plaats van 4.
let vraagOverJou = true;
let vanIk = null; // via de tab Ik geopend: het thema van voor de wijziging, om bij 'terug' te herstellen
const stapNr = (n) => (vraagOverJou ? n : n - 1);
const stapTekst = (n) => `Stap ${stapNr(n)} van ${vraagOverJou ? 4 : 3}`;
const stapOverJou = () => overJou({ stap: stapTekst(1), stip: 1, verder: kiesThema, terug: welkom });
const beginKennismaking = () => (vraagOverJou ? stapOverJou() : kiesThema());

function welkom() { meting.scherm('onboarding-welkom');
  vanIk = null;
  vraagOverJou = !(st.profiel.voornaam && st.profiel.geboortejaar);
  const video = h('video', { src: 'img/welkom.mp4', poster: 'img/welkom.webp', autoplay: true, muted: true, playsinline: true, loop: true, 'aria-hidden': 'true' });
  toon(h('main', { class: 'scherm' },
    h('div', { class: 'welkom' }, video),
    h('div', { style: { textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '6px' } },
      h('h1', {}, NAAM), h('b', { style: { color: 'var(--accent-donker)' } }, BASELINE),
      h('p', { class: 'zacht', style: { margin: 0 } }, st.profiel.ouder
        ? 'Ontdek spelend hoe beleggen werkt en ontcijfer getal per getal de code van de kluis. Daarin ligt jouw virtuele startkapitaal. Daarna beleg je het en volg je het een jaar op, samen met je kinderen.'
        : 'Ontdek spelend hoe beleggen werkt en ontcijfer getal per getal de code van de kluis. Daarin ligt jouw virtuele startkapitaal. Hoeveel dat is, zie je pas als ze opengaat. Daarna beleg je het en volg je het een jaar op, samen met je ouders.')),
    h('div', { class: 'duw-onder' }, stipjes(0), h('button', { class: 'knop', onclick: beginKennismaking }, 'Aan de slag'))));
}

// Over jou: voornaam en geboortejaar. De naam komt hier en daar terug in geschreven tekst (nooit in wat de stem zegt),
// het geboortejaar gebruiken we voor rekenvoorbeelden 'sinds je geboorte'.
function overJou({ stap = null, stip = null, verder, terug = null }) { meting.scherm('over-jou');
  const p = st.profiel;
  const nu = new Date().getFullYear();
  const naam = h('input', { id: 'voornaam', type: 'text', maxlength: 20, autocomplete: 'given-name', value: p.voornaam || '' });
  const jaar = h('select', { id: 'geboortejaar', style: { minHeight: '48px', borderRadius: '12px', border: '1.5px solid var(--rand)', background: 'var(--card)', padding: '0 10px', fontSize: '17px' } },
    h('option', { value: '' }, 'Kies je geboortejaar'),
    Array.from({ length: nu - 6 - 1930 + 1 }, (_, k) => nu - 6 - k).map((j) => h('option', { value: j, selected: p.geboortejaar === j || undefined }, String(j))));
  const fout = h('p', { class: 'fout-tekst', role: 'alert' });
  toonStap(stap, terug, h('h1', {}, 'Even kennismaken'),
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
    } }, 'Volgende')));
}

function kiesThema() { meting.scherm('onboarding-kleur');
  let keuze = st.profiel.thema || 'goud';
  const knoppen = THEMAS.map(([id, naam, kleur]) => h('button', { class: `kleur${id === keuze ? ' gekozen' : ''}`, 'aria-pressed': String(id === keuze),
    onclick: () => { keuze = id; zetThema(id); knoppen.forEach((k, i) => { k.classList.toggle('gekozen', THEMAS[i][0] === id); k.setAttribute('aria-pressed', String(THEMAS[i][0] === id)); }); } },
  h('span', { class: 'stip', style: { background: kleur } }), naam));
  toonStap(stapTekst(2), () => {
    if (vanIk) { st.profiel.thema = vanIk; zetThema(vanIk); vanIk = null; ik(); return; }
    st.profiel.thema = keuze; if (vraagOverJou) stapOverJou(); else welkom();
  }, h('h1', {}, 'Kies je kleur'),
    h('p', { class: 'zacht', style: { margin: 0 } }, 'Overdag licht, ’s avonds donker. Dat volgt je telefoon vanzelf.'),
    h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } }, knoppen),
    h('div', { class: 'duw-onder' }, stipjes(2), h('button', { class: 'knop', onclick: () => { st.profiel.thema = keuze; kiesFiguur(); } }, 'Volgende')));
}

function kiesFiguur() { meting.scherm('onboarding-begeleider');
  let keuze = st.profiel.begeleider || 'vrouw';
  // Andere begeleider dan daarnet: de naam die erbij hoorde, vervalt.
  const kies = () => { if (st.profiel.begeleider !== keuze) st.profiel.begeleider_naam = null; st.profiel.begeleider = keuze; speler.stem = keuze; };
  const kaart = (id, alt) => h('button', { class: `figuur${id === keuze ? ' gekozen' : ''}`, 'aria-pressed': String(id === keuze), 'aria-label': alt,
    onclick: () => { keuze = id; speler.stem = id; kaarten.forEach((k) => k.classList.toggle('gekozen', k.dataset.id === id)); luister.textContent = id === 'man' ? 'Luister naar zijn stem' : 'Luister naar haar stem'; } },
  h('img', { src: avatarSrc({ begeleider: id }), alt: '' }));
  const kaarten = [kaart('vrouw', 'Vrouw'), kaart('man', 'Man')];
  kaarten[0].dataset.id = 'vrouw'; kaarten[1].dataset.id = 'man';
  const luister = h('span', {}, keuze === 'man' ? 'Luister naar zijn stem' : 'Luister naar haar stem');
  toonStap(stapTekst(3), () => { kies(); kiesThema(); }, h('h1', {}, 'Kies wie je helpt'),
    h('p', { class: 'zacht', style: { margin: 0 } }, 'Zij of hij legt alles uit, stelt de vragen en juicht als het lukt.'),
    h('div', { class: 'figuren' }, kaarten),
    h('button', { class: 'linkknop', style: { display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center' }, onclick: () => { speler.stem = keuze; speler.speel(['alg-stem-1']); } },
      svg('luister', 18), luister),
    h('p', { class: 'klein', style: { margin: 0, textAlign: 'center' } }, 'De beelden en de stem van je begeleider zijn met AI gemaakt.'),
    h('div', { class: 'duw-onder' }, stipjes(3), h('button', { class: 'knop', onclick: () => { kies(); kiesNaam(); } }, 'Volgende')));
}

function kiesNaam() { meting.scherm('onboarding-naam');
  const p = st.profiel;
  const inp = h('input', { id: 'naam', type: 'text', maxlength: 20, autocomplete: 'off', value: p.begeleider_naam || '' });
  const fout = h('p', { class: 'fout-tekst', role: 'alert' });
  const ballon = begeleiderBlok(p, 'Geef me een naam. Je mag hem later nog veranderen.', { klein: true, metKnop: false });
  toonStap(stapTekst(4), () => { p.begeleider_naam = inp.value.trim() || null; kiesFiguur(); }, h('h1', {}, 'Hoe wil je me noemen?'), ballon,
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
    } }, 'Klaar')));
}

function kennismaking() { meting.scherm('kennismaking');
  const metRondleiding = rondleiding.nodig('thuis', st.levels);
  const p = st.profiel;
  const tekst = `**Hoi, ik ben ${p.begeleider_naam}!** Ik help je stap voor stap om te leren beleggen. Elk level dat je afwerkt, geeft je een getal van de code.`;
  const ballon = begeleiderBlok(p, tekst, { audioIds: ['alg-kennis-1', 'alg-kennis-2'], groot: true });
  toon(h('main', { class: 'scherm' }, ballon,
    h('div', { class: 'kaart', style: { background: 'var(--accent-zacht)', border: 0, display: 'flex', flexDirection: 'column', gap: '8px' } },
      h('ul', { class: 'spelregels' },
        h('li', {}, 'Een level duurt 10 à 20 minuten. Je kiest zelf wanneer je speelt.'),
        h('li', {}, 'Een fout antwoord is niet erg: je krijgt uitleg en de vraag komt later terug.'),
        h('li', {}, 'Met minstens 80% juist krijg je het getal.'),
        h('li', {}, 'Heb je alle 16 getallen en slaag je voor de eindtest? Dan gaat de kluis open.'))),
    h('div', { class: 'duw-onder' }, metRondleiding ? h('p', { class: 'zacht', style: { margin: 0, textAlign: 'center' } }, 'Eerst toon ik je kort waar alles staat.') : null,
      h('button', { class: 'knop', onclick: () => leerpad() }, metRondleiding ? 'Toon me de knoppen' : 'Naar het leerpad'))));
  ballon.spreek();
}

// ---------------------------------------------------------------------------
// Tabbladen
speler.opWissel((uit) => meting.knop(uit ? 'stem_uit' : 'stem_aan'));
// ---------------------------------------------------------------------------
// Rondleiding op het leerpad: pijlen naar de knoppen onderaan en de meldknop (één keer; opnieuw via Ik).
function rondleidingThuis() {
  if (!st.profiel?.onboarding_klaar || !rondleiding.nodig('thuis', st.levels)) return;
  setTimeout(() => {
    if (!document.querySelector('nav.nav') || document.querySelector('.levelkop')) return;
    const nav = (n) => () => [...document.querySelectorAll('nav.nav button')].find((b) => b.textContent.trim() === n);
    rondleiding.start('thuis', [
      { doel: nav('Leerpad'), titel: 'Leerpad', tekst: 'Hier vind je alle levels en start je het volgende level.' },
      { doel: nav('Kluis'), titel: 'Kluis', tekst: 'Jouw code en je badges.' },
      { doel: nav('Ik'), titel: 'Ik', tekst: 'Instellingen van de app.' },
      { doel: () => document.querySelector('.feedback-vast:not([hidden])'), titel: 'Iets melden', tekst: 'Iets mis of een idee? Laat het weten.' },
    ], { intro: { profiel: st.profiel, titel: 'Dit is je leerpad', tekst: (n) => `Ik wijs je even de ${n} knoppen aan.` } });
  }, 500);
}

function ga(tab) {
  speler.stop(); stopOpname();
  ({ leerpad, kluis, ik })[tab]?.();
}

function volgendLevel() {
  return st.levels.find((l) => !l.afgewerkt) || null;
}

function leerpad() { meting.scherm('leerpad'); meting.zetLevel(null);
  const isBezig = (n) => !!leesBezig(st.gebruiker.id, n); // halverwege gestopt
  const nu = volgendLevel();
  const p = st.profiel;
  const etV = st.voortgang.find((x) => x.level === 17);
  const ouder = !!p.ouder;
  const tekst = !nu ? (etV?.afgewerkt ? 'Je startkapitaal is vrij! Je hebt de code ontcijferd en de sleutel verdiend.'
    : 'Alle levels zijn afgewerkt. Nu wacht de eindtest: de sleutel naar je startkapitaal.')
    : nu.beschikbaar && isBezig(nu.level) ? `${p.voornaam ? `Hoi ${p.voornaam}! ` : ''}Je was al bezig aan level ${nu.level}. Zullen we verdergaan?`
    : nu.beschikbaar ? (st.voortgang.length ? `${p.voornaam ? `Hoi ${p.voornaam}! ` : ''}Klaar voor level ${nu.level}? Vandaag: ${nu.titel.toLowerCase()}` : `${p.voornaam ? `Hoi ${p.voornaam}! ` : ''}Klaar voor je eerste level? We beginnen bij prijzen en je spaargeld.`)
      : nu.morgen ? `Genoeg levels voor vandaag. Morgen gaat level ${nu.level} open.`
      : `Level ${nu.level} is nog in de maak. Je hoort het als het klaar is.`;
  const coach = h('div', { class: 'paneel', style: { display: 'flex', gap: '12px', alignItems: 'flex-end' } },
    h('img', { class: 'avatar', src: avatarSrc(p), alt: p.begeleider_naam || '' }),
    h('div', { style: { flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' } },
      h('div', { class: 'ballon' }, tekst),
      nu?.beschikbaar ? h('button', { class: 'knop klein-knop', style: { alignSelf: 'flex-start' }, onclick: () => openLevel(nu.level) }, isBezig(nu.level) ? `Verder met level ${nu.level}` : `Start level ${nu.level} · 10 à 20 min`)
        : !nu && !etV?.afgewerkt ? h('button', { class: 'knop klein-knop', style: { alignSelf: 'flex-start' }, onclick: () => openEindtest() }, 'Start de eindtest') : null));
  const aantal = gekraakt();
  const kluisKaart = h('button', { class: 'kaart', style: { display: 'flex', flexDirection: 'column', gap: '10px', textAlign: 'left', width: '100%' }, onclick: kluis },
    h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', width: '100%' } }, h('b', {}, 'Jouw code'), h('span', { class: 'klein' }, `${aantal} van 16 getallen ontcijferd`)),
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
    const sub = (l.afgewerkt ? (l.badge ? `Badge behaald: ${l.badge}` : 'Afgewerkt') : isNu ? (l.beschikbaar ? (isBezig(l.level) ? 'Bezig' : 'Nu aan de beurt') : l.morgen ? 'Morgen weer open' : 'Binnenkort') : open ? 'Open om te testen' : 'Nog op slot')
      + (open && !(isNu && l.beschikbaar) && isBezig(l.level) ? ' · bezig' : '')
      + (beheerder && l.test ? ' · nog niet vrijgegeven, zonder stem' : '');
    return h('button', { class: `levelrij${isNu ? ' nu' : ''}${l.afgewerkt && !isNu ? ' af' : ''}${!open ? ' dicht' : ''}`, disabled: !open || undefined, onclick: () => openLevel(l.level) },
      h('span', { class: 'nr' }, open ? l.level : svg('slot', 16)),
      h('span', { style: { display: 'flex', flexDirection: 'column' } }, h('span', { class: 'naam' }, l.titel), h('span', { class: 'sub' }, sub)),
      l.afgewerkt ? h('span', { class: 'rechts' }, h('span', { class: 'rij-badge', title: l.badge || '', 'aria-hidden': 'true' }, toonIcoon(l.badgeIcoon || '🏅'))) : null);
  });
  // De eindtest: open als alle 16 levels afgewerkt zijn (de beheerder kan hem altijd testen).
  const et = eindtestStand();
  // Pas 'aan de beurt' (gele rand) na level 16; daarvoor ziet de beheerder hem als 'open om te testen'.
  const eindtestRij = h('button', { class: `levelrij${et.open && et.alleLevels && !et.geslaagd ? ' nu' : ''}${!et.open ? ' dicht' : ''}`, disabled: !et.open || undefined, onclick: openEindtest },
    h('span', { class: 'nr' }, et.open ? '🔑' : svg('slot', 16)),
    h('span', { style: { display: 'flex', flexDirection: 'column' } }, h('span', { class: 'naam' }, 'Eindtest: de sleutel naar je startkapitaal'),
      h('span', { class: 'sub' }, et.geslaagd ? `Geslaagd · beste score ${et.beste} van 20` : et.pogingen ? `${et.pogingen} ${et.pogingen === 1 ? 'poging' : 'pogingen'} · beste score ${et.beste} van 20`
        : et.open ? (et.alleLevels ? 'Klaar om te starten' : 'Open om te testen · zonder stem') : 'Na level 16')));
  // Beleg je startkapitaal: na de eindtest de € 1.000 zelf beleggen en een jaar opvolgen (de beheerder kan het altijd testen).
  const bonusOpen = et.geslaagd || st.profiel?.rol === 'beheerder';
  const bonusRij = h('button', { class: `levelrij${et.geslaagd ? ' nu' : ''}${!bonusOpen ? ' dicht' : ''}`, disabled: !bonusOpen || undefined, onclick: openBonus },
    h('span', { class: 'nr' }, bonusOpen ? '💶' : svg('slot', 16)),
    h('span', { style: { display: 'flex', flexDirection: 'column' } }, h('span', { class: 'naam' }, 'Beleg je startkapitaal'),
      h('span', { class: 'sub' }, et.geslaagd ? 'Verdeel je geld en volg het een jaar' : bonusOpen ? 'Open om te testen' : 'Na de eindtest')));
  // De andere bonuslevels: wie de basis kent, krijgt er extra achtergrond bij (na de eindtest, de beheerder altijd).
  const bonusAf = data.bonusAf(st.gebruiker.id, st.voortgang);
  const bonusLevels = (st.bonuslevels || []).map((b) => {
    const af = bonusAf.has(b.level);
    return h('button', { class: `levelrij${af ? ' af' : ''}${!bonusOpen ? ' dicht' : ''}`, disabled: !bonusOpen || undefined, onclick: () => openLevel(b.level) },
      h('span', { class: 'nr' }, bonusOpen ? toonIcoon(b.badgeIcoon) : svg('slot', 16)),
      h('span', { style: { display: 'flex', flexDirection: 'column' } }, h('span', { class: 'naam' }, `Bonus ${b.level - 100}: ${b.titel}`),
        h('span', { class: 'sub' }, bonusOpen && isBezig(b.level) ? 'Bezig' : af ? `Badge behaald: ${b.badge}` : et.geslaagd ? `Extra achtergrond · ± ${b.duur} min` : bonusOpen ? 'Open om te testen' : 'Na de eindtest')));
  });
  // Na het eerste level: vragen of de speler een seintje wil (na 3 dagen zonder level, en later bij elk maandrapport).
  const seintje = st.voortgang.some((v) => v.level >= 1 && v.level <= 16 && v.afgewerkt) && !et.geslaagd ? meldingVak(st.gebruiker.id, { vragen: true }) : null;
  toon(h('main', { class: 'scherm met-nav' }, kop(), coach, kluisKaart, seintje, h('h3', {}, 'Leerpad'),
    h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } }, rijen, eindtestRij, bonusRij, bonusLevels),
    ENQUETE_URL && et.geslaagd ? h('a', { class: 'kaart', href: ENQUETE_URL, target: '_blank', rel: 'noopener', style: { display: 'flex', flexDirection: 'column', gap: '4px', textDecoration: 'none', color: 'inherit' } },
      h('b', {}, 'Help de app beter maken'), h('span', { class: 'zacht' }, ouder ? 'Vul de korte enquête in.' : 'Vul samen met je ouder de korte enquête in.')) : null), navBalk('leerpad', ga));
  rondleidingThuis();
  if (etV?.afgewerkt) setTimeout(() => { if (document.querySelector('nav.nav') && !document.querySelector('.venster-achter')) vraagTevreden(st.gebruiker.id, 17); }, 900);
}

let bezigMetOpenen = false;
async function openLevel(nr) {
  if (bezigMetOpenen) return; // een tweede tik terwijl het level laadt, doet niets
  bezigMetOpenen = true;
  const rij = document.querySelectorAll('.levelrij')[nr - 1];
  rij?.classList.add('laadt');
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
    rij?.classList.remove('laadt');
  } finally {
    bezigMetOpenen = false;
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

async function openBonus() {
  try {
    await speelBonus({ profiel: st.profiel, gebruiker: st.gebruiker, naarHuis: async () => { await herlaad(); leerpad(); } });
  } catch (e) {
    console.error('bonus', e);
    toast('Het bonuslevel kon niet geladen worden.');
  }
}

async function herlaad() {
  try { await data.wachtrijLegen(); await laadAlles(); } catch { /* offline: bewaarde gegevens blijven */ }
}

function kluis() { meting.scherm('kluis');
  const aantal = gekraakt();
  const wiel = maakWiel({ start: st.code.find((c) => c.gekraakt)?.getal ?? 0, aan: aantal, alleenTonen: true });
  const vakjes = Array.from({ length: 16 }, (_, i) => {
    const c = st.code.find((x) => x.level === i + 1 && x.gekraakt);
    return h('span', { class: c ? 'aan' : '' }, c ? c.getal : '?');
  });
  toon(h('main', { class: 'scherm met-nav' },
    h('div', {}, h('h2', {}, 'Jouw kluis'), h('span', { class: 'klein' }, `${aantal} van de 16 schijven op hun plaats`)),
    h('div', { class: 'kaart', style: { background: 'var(--vlak)', border: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '20px' } },
      wiel, h('b', { style: { color: 'var(--op-vlak)' } }, aantal >= 16 ? (eindtestStand().geslaagd ? 'De kluis is open!' : 'Alle schijven staan goed. Nu nog de sleutel.') : `Nog ${16 - aantal} schijven tot de sleutel`)),
    h('h3', {}, 'Jouw code'), h('div', { class: 'code-raster' }, vakjes),
    h('h3', {}, `Jouw badges · ${st.levels.filter((l) => l.afgewerkt).length} van 16`),
    h('div', { class: 'badges groot' }, st.levels.map((l) => h('div', { class: `badge-tegel${l.afgewerkt ? ' heb' : ''}` },
      h('span', { class: 'badge-icoon', 'aria-hidden': 'true' }, l.afgewerkt ? toonIcoon(l.badgeIcoon || '🏅') : '🔒'),
      h('small', {}, l.afgewerkt ? l.badge : `Level ${l.level}`)))),
    (() => {
      const et = eindtestStand();
      return h('button', { class: 'kaart', disabled: !et.open || undefined, onclick: openEindtest, style: { display: 'flex', gap: '12px', alignItems: 'center', textAlign: 'left', width: '100%' } },
        et.open ? h('span', { style: { fontSize: '24px' } }, '🔑') : svg('slot', 22),
        h('div', {}, h('b', {}, et.geslaagd ? 'Je startkapitaal is vrij' : 'Eindtest: de sleutel'),
          h('div', { class: 'klein' }, et.geslaagd ? `Geslaagd met ${et.beste} van 20` : et.open ? 'Tik om de eindtest te starten' : 'Gaat open als alle 16 schijven goed staan')));
    })()), navBalk('kluis', ga));
}

function ik() { meting.scherm('ik');
  const p = st.profiel;
  const stil = h('input', { type: 'checkbox', checked: speler.uit || undefined, onchange: (e) => { speler.uit = e.target.checked; } });
  toon(h('main', { class: 'scherm met-nav' }, h('h2', {}, 'Ik'),
    h('div', { class: 'kaart', style: { display: 'flex', gap: '12px', alignItems: 'center' } },
      h('img', { class: 'avatar klein', src: avatarSrc(p), alt: '' }),
      h('div', {}, h('b', {}, p.begeleider_naam || 'Je begeleider'), h('div', { class: 'klein' }, 'Je begeleider'))),
    h('div', { class: 'kaart', style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
      p.voornaam ? h('div', {}, h('b', {}, p.voornaam), h('div', { class: 'klein' }, p.geboortejaar ? `geboren in ${p.geboortejaar}` : '')) : null,
      h('button', { class: 'knop tweede', onclick: () => { meting.knop('ik_naam'); overJou({ verder: ik, terug: ik }); } }, 'Je naam of geboortejaar wijzigen'),
      h('button', { class: 'knop tweede', onclick: () => { meting.knop('ik_uiterlijk'); kiesThemaOpnieuw(); } }, 'Kleur, begeleider of naam wijzigen'),
      h('label', { style: { display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 700 } }, stil, 'Stem uitzetten')),
    h('button', { class: 'knop tweede', onclick: () => { meting.knop('ik_uitleg'); rondleiding.opnieuw(); ga('leerpad'); } }, 'Uitleg van de knoppen'),
    !opBeginscherm() ? h('div', { class: 'kaart', style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
      h('b', {}, 'Zet de app op je beginscherm'),
      h('ol', { class: 'zacht', style: { margin: 0, paddingLeft: '22px' } }, stappen().map((t) => h('li', {}, t)))) : null,
    meldingVak(st.gebruiker.id),
    p.kaartje?.kaart ? h('button', { class: 'knop tweede', onclick: () => { meting.knop('ik_kaartje'); toonKaartje(p.kaartje, st.gebruiker.id, ik, 'Terug'); } }, 'Je kaartje opnieuw lezen') : null,
    p.rol === 'beheerder' ? h('button', { class: 'knop tweede', onclick: beheer }, 'Beheer') : null,
    h('button', { class: 'knop tweede', onclick: () => bevestig('Uitloggen?', 'Om weer verder te spelen, heb je je wachtwoord nodig. Je voortgang blijft bewaard.', 'Uitloggen',
      async () => { meting.knop('uitloggen'); await data.uitloggen(); st.gebruiker = null; inlogStart(); }) }, 'Uitloggen'),
    h('div', { style: { display: 'flex', justifyContent: 'center', gap: '18px' } },
      h('button', { class: 'linkknop', onclick: () => { meting.knop('over'); overVenster(); } }, 'Over Beurscode'),
      h('button', { class: 'linkknop', onclick: () => { meting.knop('privacy'); privacyVenster(); } }, 'Privacy')),
    h('p', { class: 'klein', style: { textAlign: 'center' } }, 'De beelden en de stem van je begeleider zijn met AI gemaakt.', h('br'), `Versie ${VERSIE}`)), navBalk('ik', ga));
}

function kiesThemaOpnieuw() { vraagOverJou = false; vanIk = st.profiel.thema || 'goud'; kiesThema(); }

// ---------------------------------------------------------------------------
// Beheer (enkel voor de beheerder)
// ---------------------------------------------------------------------------
async function beheer() { meting.scherm('beheer');
  let spelers = [];
  try { spelers = await data.laadSpelers(); } catch (e) { toast('Beheer kon niet geladen worden.'); return; }
  // Gezinnen: om bestaande accounts aan een gezinslink te koppelen (voor het vergelijken bij de buit).
  const [gezinnen, leden] = await Promise.all([data.laadUitnodigingen().catch(() => []), data.laadGezinsleden().catch(() => [])]);
  const kaartjes = await data.laadKaartjes().catch(() => null); // null: de tabel bestaat nog niet
  const gezinKeuze = (s) => {
    const lid = leden.find((l) => l.speler === s.id);
    const ouderVak = h('input', { type: 'checkbox', checked: lid?.ouder || undefined });
    const keuze = h('select', { style: { minHeight: '40px', borderRadius: '10px', border: '1.5px solid var(--rand)', background: 'var(--card)', padding: '0 8px', flex: 1, minWidth: 0 } },
      h('option', { value: '' }, 'Geen gezin'),
      gezinnen.map((g) => h('option', { value: g.code, selected: lid?.code === g.code || undefined }, `${g.voornaam_ouder || 'Gezin'} · ${g.email}`)));
    const bewaar = async () => { try { await data.koppelAanGezin(s.id, keuze.value, ouderVak.checked); toast(keuze.value ? 'Gekoppeld aan het gezin' : 'Ontkoppeld'); } catch (err) { toast(err.message); } };
    keuze.onchange = bewaar; ouderVak.onchange = () => { if (keuze.value) bewaar(); };
    return gezinnen.length ? h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, keuze,
      h('label', { class: 'klein', style: { display: 'flex', gap: '6px', alignItems: 'center' } }, ouderVak, 'ouder')) : null;
  };
  const rijen = spelers.map((s) => {
    const af = s.voortgang.filter((v) => v.afgewerkt).sort((a, b) => b.level - a.level);
    const laatste = af[0];
    const naamInp = h('input', { value: s.weergavenaam || '', placeholder: 'bv. Dochter', style: { minHeight: '40px', borderRadius: '10px', border: '1.5px solid var(--rand)', padding: '0 10px', background: 'var(--card)', width: '100%' },
      onchange: async (e) => { try { await data.zetWeergavenaam(s.id, e.target.value.trim()); toast('Naam bewaard'); } catch { toast('Bewaren lukte niet'); } } });
    const detail = s.voortgang.sort((a, b) => a.level - b.level).map((v) => h('tr', {},
      h('td', {}, `Level ${v.level}`), h('td', {}, sterren(v.sterren)),
      h('td', {}, `${v.basis_juist}/${v.basis_totaal}`), h('td', {}, String(v.herhalingen))));
    const naamVan = s.weergavenaam || s.voornaam || 'deze speler';
    const verwijder = s.rol === 'beheerder' || s.id === st.gebruiker?.id ? null
      : h('button', { class: 'linkknop klein', type: 'button', style: { color: 'var(--fout)', alignSelf: 'flex-start' },
        onclick: () => bevestig(`Account van ${naamVan} verwijderen?`,
          'Alles verdwijnt: voortgang, code, kaartje, portefeuille en gezinskoppeling. Dit kan je niet ongedaan maken.', 'Verwijderen',
          async () => { try { await data.verwijderGebruiker(s.id); toast('Account verwijderd'); beheer(); } catch (err) { toast(err.message); } }) },
        'Account verwijderen');
    // Testaccount: telt niet mee in de overzichten van de gebruiksmeting
    const testVak = meting.aan && s.rol !== 'beheerder' ? h('label', { class: 'klein', style: { display: 'flex', gap: '6px', alignItems: 'center' } },
      h('input', { type: 'checkbox', checked: s.test || undefined, onchange: async (e) => { try { await data.zetTest(s.id, e.target.checked); toast(e.target.checked ? 'Telt niet mee in de cijfers' : 'Telt weer mee in de cijfers'); } catch (err) { toast(err.message); e.target.checked = !e.target.checked; } } }),
      'testaccount (telt niet mee in de cijfers)') : null;
    return h('div', { class: 'kaart', style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
      h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, naamInp),
      testVak,
      gezinKeuze(s),
      kaartjes ? kaartjeBeheer(s, kaartjes.find((k) => k.speler === s.id)) : null,
      h('span', { class: 'klein' }, `${s.rol === 'beheerder' ? 'Beheerder · ' : ''}${laatste ? `laatst afgewerkt: level ${laatste.level}` : 'nog geen level afgewerkt'}${s.begeleider_naam ? ` · begeleider ${s.begeleider_naam}` : ''}`),
      detail.length ? h('table', { class: 'tabel' }, h('tr', {}, h('th', {}, ''), h('th', {}, 'Sterren'), h('th', {}, 'Juist'), h('th', {}, 'Herh.')), detail) : null,
      verwijder);
  });
  toon(h('main', { class: 'scherm met-nav' },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' } },
      h('button', { class: 'sluit', 'aria-label': 'Terug', onclick: ik }, svg('terug', 18)),
      h('div', {}, h('h2', {}, 'Beheer'), h('span', { class: 'klein' }, 'Alleen voor de beheerder'))),
    await feedbackKaart(spelers),
    h('a', { class: 'kaart', href: 'cijfers/', target: '_blank', rel: 'noopener', style: { display: 'block', color: 'inherit', textDecoration: 'none' } },
      h('strong', {}, 'Cijfers'), h('div', { class: 'klein' }, 'Wie waar zit, speeltijd, moeilijke vragen en fouten')),
    await uitnodigingenKaart(beheer, st.profiel.voornaam),
    h('h3', { style: { margin: '6px 0 0' } }, 'Spelers'),
    h('p', { class: 'klein', style: { margin: 0 } }, 'Geef elke speler een naam die jij herkent. Koppel bestaande accounts aan een gezin, zodat ze hun startkapitaal kunnen vergelijken. Wie je als ouder koppelt, krijgt ook de rapporten van de kinderen per e-mail. ‘Juist’ toont de score bij de eerste poging.'),
    rijen), navBalk('ik', ga));
}

// Beheer › Feedback: de meldingen van de feedbackknop, nieuwste eerst.
async function feedbackKaart(spelers) {
  let n = null;
  try { n = (await data.laadFeedback()).filter((f) => !f.opgelost).length; } catch (e) { n = null; }
  return h('button', { class: 'kaart', type: 'button', onclick: () => feedbackLijst(spelers), style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', textAlign: 'left', font: 'inherit', color: 'inherit', cursor: 'pointer' } },
    h('div', {}, h('strong', {}, 'Feedback'), h('div', { class: 'klein' }, n === null ? 'Nog niet beschikbaar' : n ? `${n} open melding${n === 1 ? '' : 'en'}` : 'Geen open meldingen')),
    h('span', { 'aria-hidden': 'true', style: { transform: 'rotate(180deg)', display: 'inline-flex' } }, svg('terug', 18)));
}
async function feedbackLijst(spelers) { meting.scherm('beheer-feedback');
  let lijst = [];
  try { lijst = await data.laadFeedback(); } catch (e) { toast(e.message); return; }
  let toonOpgelost = false;
  const lijstVak = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } });
  const wie = (id) => {
    const s = spelers.find((x) => x.id === id);
    if (!s) return 'verwijderd account';
    const leeftijd = s.geboortejaar ? `${new Date().getFullYear() - s.geboortejaar} j` : null;
    return [s.weergavenaam || s.voornaam || 'speler', s.rol === 'kind' ? null : s.rol, leeftijd].filter(Boolean).join(' · ');
  };
  const wanneer = (t) => new Date(t).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const teken = () => {
    const zicht = lijst.filter((f) => toonOpgelost || !f.opgelost);
    lijstVak.replaceChildren(...(zicht.length ? zicht.map((f) => {
      const knopOpgelost = h('button', { class: 'knop tweede', type: 'button', style: { minHeight: '40px', flex: 1 }, onclick: async () => {
        try { await data.zetOpgelost(f.id, !f.opgelost); f.opgelost = !f.opgelost; toast(f.opgelost ? 'Opgelost' : 'Terug open'); teken(); } catch (e) { toast(e.message); }
      } }, f.opgelost ? 'Terug openzetten' : 'Opgelost');
      const kopieer = h('button', { class: 'knop tweede', type: 'button', style: { minHeight: '40px', flex: 1 }, onclick: async () => {
        try { await navigator.clipboard.writeText(f.plaats || ''); toast('Plaats gekopieerd'); } catch { toast(f.plaats || ''); }
      } }, 'Kopieer plaats');
      return h('div', { class: 'kaart', style: { display: 'flex', flexDirection: 'column', gap: '6px', opacity: f.opgelost ? 0.6 : 1 } },
        h('div', { style: { display: 'flex', justifyContent: 'space-between', gap: '8px' } }, h('strong', {}, feedback.soortNaam(f.soort)), h('span', { class: 'klein' }, wanneer(f.tijd))),
        f.tekst ? h('p', { style: { margin: 0 } }, f.tekst) : null,
        h('span', { class: 'fb-plaats', style: { alignSelf: 'flex-start' } }, f.plaats || f.scherm || 'app'),
        h('span', { class: 'klein' }, wie(f.speler)),
        h('span', { class: 'klein' }, [f.toestel, f.os, f.browser, f.kleur, f.versie].filter(Boolean).join(' · ')),
        h('div', { style: { display: 'flex', gap: '8px' } }, knopOpgelost, kopieer));
    }) : [h('p', { class: 'klein' }, toonOpgelost ? 'Nog geen meldingen.' : 'Geen open meldingen.')]));
  };
  const schakel = h('label', { class: 'klein', style: { display: 'flex', gap: '8px', alignItems: 'center' } },
    h('input', { type: 'checkbox', onchange: (e) => { toonOpgelost = e.target.checked; teken(); } }), 'Ook opgeloste tonen');
  teken();
  toon(h('main', { class: 'scherm met-nav' },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' } },
      h('button', { class: 'sluit', 'aria-label': 'Terug', onclick: beheer }, svg('terug', 18)),
      h('div', {}, h('h2', {}, 'Feedback'), h('span', { class: 'klein' }, 'Nieuwste eerst'))),
    schakel, lijstVak), navBalk('ik', ga));
}

// ---------------------------------------------------------------------------
// Opstarten
// ---------------------------------------------------------------------------
async function start() {
  try {
    await laadAlles();
  } catch (err) {
    meting.scherm('fout-profiel'); meting.fout('db', { bericht: `profiel laden: ${String(err?.message || err).slice(0, 160)}` });
    toon(h('main', { class: 'scherm' }, h('h2', {}, 'Er liep iets mis'), h('p', {}, err.message),
      h('div', { class: 'duw-onder' }, h('button', { class: 'knop', onclick: () => location.reload() }, 'Opnieuw proberen'),
        h('button', { class: 'knop tweede', onclick: async () => { await data.uitloggen(); st.gebruiker = null; inlogStart(); } }, 'Uitloggen'))));
    return;
  }
  data.wachtrijLegen();
  meting.wisselSpeler();
  data.zetMeldSpeler(st.gebruiker?.id);
  data.meld('app_geopend', { waarde: meting.aan ? { laadtijd_ms: Math.round(performance.now()), beginscherm: opBeginscherm(),
    stem_aan: !speler.uit, kleurmodus: matchMedia('(prefers-color-scheme: dark)').matches ? 'donker' : 'licht' } : null });
  const verder = () => {
    if (!st.profiel.onboarding_klaar) welkom();
    else if (!st.profiel.voornaam || !st.profiel.geboortejaar) overJou({ verder: leerpad });
    else leerpad();
  };
  // Wie nog niet begonnen is, zet de app eerst op het beginscherm. Zo opent het kaartje meteen op de juiste plaats.
  if (!st.profiel.onboarding_klaar && moetInstalleren()) return installeerScherm({ naam: st.profiel.voornaam, verder: () => kaartjeOf(verder) });
  kaartjeOf(verder);
  if (meldingBijStart) { const t = meldingBijStart; meldingBijStart = null; data.meld('melding_aangetikt'); setTimeout(() => toonMelding(t), 400); }
}

// Een persoonlijk kaartje van de ouders komt één keer, voor al de rest. Daarna staat het bij 'Ik'.
function kaartjeOf(verder) {
  if (st.profiel.kaartje?.kaart && !kaartjeGezien(st.gebruiker.id)) toonKaartje(st.profiel.kaartje, st.gebruiker.id, verder);
  else verder();
}

// Een vraag die bevestigd moet worden (bv. een account verwijderen). Annuleren is de veilige keuze.
function bevestig(titel, tekst, knopTekst, ja) {
  const achter = h('div', { class: 'dialoog-achter', onclick: (e) => { if (e.target === achter) achter.remove(); } },
    h('div', { class: 'dialoog', role: 'alertdialog', 'aria-modal': 'true' },
      h('b', {}, titel), h('p', {}, tekst),
      h('div', { class: 'dialoog-knoppen' },
        h('button', { class: 'knop tweede', onclick: () => achter.remove() }, 'Annuleren'),
        h('button', { class: 'knop', style: { background: 'var(--fout)', color: 'var(--card)' }, onclick: () => { achter.remove(); ja(); } }, knopTekst))));
  document.body.append(achter);
}

// Een pushmelding waarop getikt werd: de tekst nog eens tonen in de app.
let meldingBijStart = null;
function toonMelding(tekst) {
  if (!tekst) return;
  document.querySelector('.dialoog-achter.melding-venster')?.remove();
  const achter = h('div', { class: 'dialoog-achter melding-venster', onclick: (e) => { if (e.target === achter) achter.remove(); } },
    h('div', { class: 'dialoog', role: 'alertdialog', 'aria-modal': 'true' },
      h('b', {}, '🔔 Bericht van Beurscode'), h('p', {}, String(tekst).slice(0, 300)),
      h('div', { class: 'dialoog-knoppen' }, h('button', { class: 'knop', onclick: () => achter.remove() }, 'Oké'))));
  document.body.append(achter);
}

async function opstart() {
  // Weg uit de app (ander scherm, gsm vergrendeld): de stem, de opname van het kaartje en video's pauzeren.
  // De iPhone toont anders een mediaspeler op het vergrendelscherm: daarom ook de geluidsrol van de app even op 'ambient' zetten,
  // en terug op 'auto' als de app weer in beeld komt.
  const zetGeluidsrol = (type) => { try { if (navigator.audioSession && navigator.audioSession.type !== type) navigator.audioSession.type = type; } catch { /* niets */ } };
  const weg = () => {
    speler.loslaten(); pauzeerOpname();
    document.querySelectorAll('video').forEach((v) => { try { v.pause(); } catch { /* niets */ } });
    zetGeluidsrol('ambient');
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') weg(); else zetGeluidsrol('auto'); });
  window.addEventListener('pagehide', weg);
  meldingBijStart = new URLSearchParams(location.search).get('melding');
  if (meldingBijStart) history.replaceState(null, '', location.pathname);
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    // Een nieuwe versie terwijl de app al even openstaat: één keer herladen, zodat alles (code, opmaak, stemmen) nieuw is.
    const hadAl = !!navigator.serviceWorker.controller;
    let herladen = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Net geopend? Dan is alles al vers van de server gehaald, en is herladen niet nodig.
      if (!hadAl || herladen || performance.now() < 30000) return;
      herladen = true;
      // Nooit midden in een level, de eindtest, een kaartje of een formulier: dan wachten tot de speler daar klaar is.
      const bezig = () => !!document.querySelector('.scherm.les, form, .persoonlijk-kaartje');
      if (!bezig()) { location.reload(); return; }
      const wacht = new MutationObserver(() => { if (!bezig()) { wacht.disconnect(); location.reload(); } });
      wacht.observe(document.getElementById('app'), { childList: true });
    });
    navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.soort === 'melding') { data.meld('melding_aangetikt'); toonMelding(e.data.tekst); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      // Ook kijken naar een nieuwe versie als de app terug geopend wordt.
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => {});
  }
  // Fouten in de app melden (hoogstens 5 per sessie), zodat de beheerder ze ziet voor iemand ze meldt.
  let fouten = 0;
  const meldFout = (bericht, bron) => { if (fouten++ < 5) data.meld('fout', { waarde: { bericht: String(bericht || '').slice(0, 300), bron: String(bron || '').slice(0, 120), pagina: location.pathname } }); };
  window.addEventListener('error', (e) => meldFout(e.message, `${(e.filename || '').split('/').pop()}:${e.lineno}`));
  window.addEventListener('unhandledrejection', (e) => meldFout(e.reason?.message || e.reason, 'promise'));
  let verbroken = false;
  try { st.gebruiker = await data.huidigeGebruiker(); } catch (e) { if (!(e instanceof data.GeenVerbinding)) throw e; verbroken = true; }
  meting.start({ laadtijdMs: performance.now() });
  feedback.vasteKnop();
  if (verbroken) return geenVerbindingScherm();
  const uitnodiging = new URLSearchParams(location.search).get('uitnodiging');
  if (uitnodiging) {
    data.zetMeldSpeler(st.gebruiker?.id); data.meld('link_geopend', { waarde: { code: uitnodiging.slice(0, 40) } });
    // Op een iPhone zit de gezinslink achter het icoon op het beginscherm: wie al ingelogd is, gaat meteen verder.
    if (st.gebruiker && isIos && opBeginscherm()) return start();
    return openGezinslink(uitnodiging);
  }
  if (!st.gebruiker) inlogStart(); else start();
}

window.addEventListener('online', () => data.wachtrijLegen());
opstart();
