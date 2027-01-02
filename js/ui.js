// Kleine hulpmiddelen om schermen op te bouwen.
import { NAAM, BASELINE } from './config.js';
import { speler } from './audio.js';

export function h(tag, attrs = {}, ...kinderen) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) { if (sv === undefined) continue; if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; }
    }
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kind of kinderen.flat(Infinity)) {
    if (kind === null || kind === undefined || kind === false) continue;
    el.append(kind instanceof Node ? kind : document.createTextNode(String(kind).replace(/€ (?=[\d.])/g, '€\u00a0'))); // een bedrag nooit over twee regels
  }
  return el;
}

export const app = () => document.getElementById('app');

export function toon(...kinderen) {
  const root = app();
  document.querySelector('.toast')?.remove();
  root.replaceChildren(...kinderen.flat());
  window.scrollTo(0, 0);
}

let toastTimer;
export function toast(tekst) {
  document.querySelector('.toast')?.remove();
  const t = h('div', { class: 'toast', role: 'status' }, tekst);
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 3200);
}

// Een vraag in de stijl van de app, in plaats van het grijze venster van de browser.
// Geeft true (ja) of false (nee, tik naast het venster of Escape).
let sluitVorigeVraag = null;
export function vraag(tekst, { ja = 'OK', nee = 'Annuleren', lang = false } = {}) {
  return new Promise((klaar) => {
    sluitVorigeVraag?.(false); // een vraag die nog openstaat, krijgt eerst 'nee' als antwoord
    document.querySelector('.dialoog-achter:not(.melding-venster)')?.remove();
    const vorige = document.activeElement;
    let dicht = false;
    const sluit = (antwoord) => { if (dicht) return; dicht = true; if (sluitVorigeVraag === sluit) sluitVorigeVraag = null; document.removeEventListener('keydown', toets); achter.remove(); vorige?.focus?.(); klaar(antwoord); };
    sluitVorigeVraag = sluit;
    const toets = (e) => { if (e.key === 'Escape') sluit(false); };
    const jaKnop = h('button', { class: 'knop', onclick: () => sluit(true) }, ja);
    const alineas = String(tekst).replace(/€ /g, '€\u00a0').split('\n\n').map((d) => h('p', {}, d));
    const venster = h('div', { class: 'dialoog', role: 'alertdialog', 'aria-modal': 'true' },
      // lang: een lange tekst (zoals een mail) scrolt, de knoppen blijven in beeld.
      ...(lang ? [h('div', { class: 'dialoog-lang', tabindex: '0' }, ...alineas)] : alineas),
      h('div', { class: 'dialoog-knoppen' }, h('button', { class: 'knop tweede', onclick: () => sluit(false) }, nee), jaKnop));
    const achter = h('div', { class: 'dialoog-achter', onclick: (e) => { if (e.target === achter) sluit(false); } }, venster);
    document.body.append(achter);
    document.addEventListener('keydown', toets);
    jaKnop.focus();
  });
}

// Tekst met **vet** omzetten naar elementen (geen HTML uit de inhoud)
export function rijkeTekst(tekst) {
  const delen = String(tekst).split(/(\*\*[^*]+\*\*)/g);
  return delen.map((d) => (d.startsWith('**') ? h('strong', {}, d.slice(2, -2)) : d));
}

const BEELDEN = {
  vrouw: { neutraal: 'neutraal', praat: 'praat', denkt: 'denkt', blij: 'blij', bezorgd: 'bezorgd' },
  man: { neutraal: 'neutraal', praat: 'praat', denkt: 'denkt', blij: 'blij', bezorgd: 'bezorgd', glimlach: 'glimlach', praat2: 'praat2', praat3: 'praat3' },
};

const wieVan = (profiel) => (profiel?.begeleider === 'man' ? 'man' : 'vrouw');
export function avatarSrc(profiel, stemming = 'neutraal') {
  const wie = wieVan(profiel);
  if (/^mond[1-9]$/.test(stemming)) return `img/${wie}-${stemming}.webp`;
  return `img/${wie}-${BEELDEN[wie][stemming] || 'neutraal'}.webp`;
}
// Alle beelden van de begeleider alvast laden, zodat er niets knippert.
// Geeft een belofte die klaar is als alle mondbeelden geladen zijn (één keer per begeleider; de beelden blijven bewaard).
const geladen = {};
export function laadBeeldenVoor(profiel) {
  const wie = wieVan(profiel);
  if (geladen[wie]) return geladen[wie];
  const lijst = [...Object.keys(BEELDEN[wie]).filter((s) => !s.startsWith('praat')), ...(MOND_BEWEEGT ? Array.from({ length: MONDBEELDEN[wie] }, (_, i) => `mond${i}`).slice(1) : [])];
  const beelden = lijst.map((s) => { const i = new Image(); i.src = avatarSrc(profiel, s); return i; });
  geladen[wie] = Promise.all(beelden.map((i) => (i.decode ? i.decode() : Promise.resolve()).catch(() => {}))).then(() => beelden);
  return geladen[wie];
}

// De mond beweegt mee met de stem, via een reeks beelden waarin enkel de mond verandert (ogen en hoofd staan stil).
// Tussen dicht en open liggen tussenbeelden, en de mond schuift telkens maar één beeld per stap op: zo gaat hij
// vloeiend open en dicht in plaats van te springen. Op false: de foto blijft stil en er gloeit een rand mee.
const MOND_BEWEEGT = true;
const MONDBEELDEN = { man: 7, vrouw: 6 }; // img/<wie>-mond0.webp (dicht) tot de laatste (wijd open)
// Welk mondbeeld past bij hoe luid de stem nu klinkt (0 = stil, 1 = luid).
function mondVoor(wie, niveau) {
  if (wie === 'man') return niveau > 0.75 ? 'praat3' : niveau > 0.45 ? 'praat2' : niveau > 0.2 ? 'praat' : 'neutraal';
  return niveau > 0.3 ? 'praat' : 'neutraal';
}

function paragraaf(tekst, { verdieping = false, label = null } = {}) {
  const p = h('p', { class: 'zin' });
  const lab = label || (verdieping ? 'Verdieping' : null);
  if (lab) p.append(h('span', { class: 'extra-label' }, lab), ' ');
  p.append(...rijkeTekst(tekst));
  return p;
}

// De begeleider met tekstballon. Het fotootje staat links bovenaan, met eronder een knop om opnieuw te luisteren.
// vast: de ballon heeft een vaste hoogte; nieuwe zinnen komen eronder en lange tekst schuift in rustige stappen mee met de stem.
export function begeleiderBlok(profiel, tekst, { audioIds = [], stemming = 'neutraal', klein = false, groot = false, metKnop = true, vast = false } = {}) {
  const wie = wieVan(profiel);
  let stem = stemming;
  const img = h('img', { class: `avatar${klein ? ' klein' : ''}${MOND_BEWEEGT ? '' : ' rand'}`, src: avatarSrc(profiel, stem), alt: profiel?.begeleider_naam || 'Begeleider' });
  // Het luidsprekertje: tijdens het praten pauzeert het, daarna gaat het verder waar het stopte; anders herhaalt het de zin.
  let actief = false;
  const herhaal = h('button', { class: 'spreekknop', onclick: () => {
    if (speler.uit) { speler.uit = false; return; } // de stem stond uit: weer aanzetten (het scherm gaat dan verder)
    if (actief && speler.speelt) speler.pauzeer();
    else if (actief && speler.gepauzeerd) speler.hervat();
    else spreek();
  } });
  const knopStand = (stand) => {
    herhaal.replaceChildren(svgVan(stand === 'praat' ? '<rect x="6" y="5" width="4" height="14" rx="1.2" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1.2" fill="currentColor"/>'
      : stand === 'pauze' ? '<path d="M7 5l12 7-12 7z" fill="currentColor"/>' : icoon.luister, 18));
    herhaal.setAttribute('aria-label', stand === 'praat' ? 'Pauzeren' : stand === 'pauze' ? 'Verder luisteren' : 'Opnieuw beluisteren');
  };
  knopStand('rust');
  const ballon = h('div', { class: `ballon${vast ? ' vast' : ''}`, 'aria-live': 'polite' });
  if (tekst) ballon.append(paragraaf(tekst));
  const blok = h('div', { class: `begeleider${groot ? ' groot' : ''}` },
    h('div', { class: 'avatar-kolom' }, img, metKnop ? herhaal : null), ballon);

  let ids = audioIds; let na = null; let huidigePara = null; let handmatig = false;
  herhaal.hidden = !ids.length;
  const zelfGescrold = () => { handmatig = true; };
  ballon.addEventListener('touchstart', zelfGescrold, { passive: true });
  ballon.addEventListener('wheel', zelfGescrold, { passive: true });

  // De mond volgt het geluid, en de ballon schuift mee met wat er voorgelezen wordt.
  let raf = null; let beeldNu = stem; let wisselNa = 0; let luid = 0; let mondNu = 0; let mondPos = 0; let mondDoel = 0; let vorige = 0;
  const zetBeeld = (b) => { if (b !== beeldNu) { img.src = avatarSrc(profiel, b); beeldNu = b; } };
  // Past de zin niet in de ballon, dan staat de tekst stil tot de stem bijna onderaan is. Dan schuift ze in één rustige beweging
  // enkele hele regels door. Zo beweegt er niets terwijl je leest.
  let schuifDoel = null;
  const schuifMee = (v) => {
    const begin = Math.max(0, huidigePara.offsetTop - 10), hoogte = ballon.clientHeight;
    const einde = begin + Math.max(0, huidigePara.offsetHeight - hoogte + 24);
    const naar = (y) => { schuifDoel = y; ballon.scrollTo({ top: y, behavior: 'smooth' }); };
    if (schuifDoel === null) return naar(begin);
    if (schuifDoel >= einde) return;
    const regel = parseFloat(getComputedStyle(huidigePara).lineHeight) || 24;
    const bijStem = huidigePara.offsetTop + v * huidigePara.offsetHeight; // ongeveer de regel die nu voorgelezen wordt
    if (bijStem + 1.5 * regel <= schuifDoel + hoogte) return;
    const regels = Math.max(2, Math.min(4, Math.floor(hoogte / regel / 2)));
    naar(Math.min(einde, schuifDoel + regels * regel));
  };
  const lus = () => {
    if (!blok.isConnected || !speler.speelt) { raf = null; return; }
    const nu = performance.now();
    if (MOND_BEWEEGT && stem === 'neutraal' && !groot && nu >= wisselNa) {
      // Klein fotootje: de mond volgt het volume vlot, beeld per beeld.
      const ruw = Math.min(1, speler.niveau() || 0);
      luid += (ruw - luid) * (ruw > luid ? 0.6 : 0.3);
      const max = MONDBEELDEN[wie] - 1;
      const doel = luid < 0.12 ? 0 : Math.min(max, Math.round(luid * max * 1.15));
      if (doel !== mondNu) { mondNu += Math.sign(doel - mondNu); zetBeeld(mondNu ? `mond${mondNu}` : 'neutraal'); wisselNa = nu + 40; }
    }
    if (MOND_BEWEEGT && stem === 'neutraal' && groot) {
      // Grote foto (beginscherm): kleine schommelingen in het volume negeren (anders trillen de lippen): de mond verandert pas van stand als
      // het verschil groot genoeg is, en gaat dan vlot maar beeld per beeld open of dicht. Zo volgt hij de lettergrepen.
      const dt = Math.min(0.05, (nu - (vorige || nu)) / 1000); vorige = nu;
      const ruw = Math.min(1, speler.niveau() || 0);
      luid += (ruw - luid) * (1 - Math.exp(-dt / (ruw > luid ? 0.02 : 0.05)));
      const max = MONDBEELDEN[wie] - 1;
      const doel = luid < 0.15 ? 0 : Math.min(max, (luid - 0.15) / 0.75 * max);
      mondPos += Math.max(-60 * dt, Math.min(60 * dt, doel - mondPos));
      if (Math.abs(mondPos - mondDoel) >= 1.5 || mondPos < 0.3) mondDoel = Math.round(mondPos);
      if (mondNu !== mondDoel) { mondNu += Math.sign(mondDoel - mondNu); zetBeeld(mondNu ? `mond${mondNu}` : 'neutraal'); }
    }
    if (!MOND_BEWEEGT) { luid += (Math.min(1, speler.niveau() || 0) - luid) * 0.25; img.style.setProperty('--luid', luid.toFixed(2)); }
    const v = speler.voortgang();
    if (vast && huidigePara && !handmatig && v !== null) schuifMee(v);
    raf = requestAnimationFrame(lus);
  };
  const stopMond = () => { if (raf) cancelAnimationFrame(raf); raf = null; zetBeeld(stem); luid = 0; mondNu = 0; mondPos = 0; mondDoel = 0; vorige = 0; img.style.removeProperty('--luid'); };

  // De stem start pas als de mondbeelden er zijn (hooguit 1,5 seconde wachten), anders praat de coach eerst met een stille mond.
  const beeldenKlaar = Promise.race([laadBeeldenVoor(profiel), new Promise((ok) => setTimeout(ok, 1500))]);
  let beeldenZijnKlaar = false; beeldenKlaar.then(() => { beeldenZijnKlaar = true; });
  function spreek(nieuweIds = ids, nieuwNa = na) {
    if (!beeldenZijnKlaar) { actief = true; beeldenKlaar.then(() => { if (blok.isConnected) spreek(nieuweIds, nieuwNa); }); return; }
    ids = nieuweIds; na = nieuwNa;
    herhaal.hidden = !ids.length;
    speler.stop(); // eerst de vorige zin afsluiten: anders zet die 'actief' straks weer uit, en begint de zin opnieuw in plaats van te pauzeren
    actief = true; schuifDoel = null;
    speler.speel(ids, {
      start: () => { blok.classList.add('praat'); knopStand('praat'); if (!raf) raf = requestAnimationFrame(lus); },
      pauze: () => { blok.classList.remove('praat'); knopStand('pauze'); stopMond(); },
      einde: (reden) => { actief = false; blok.classList.remove('praat'); knopStand('rust'); stopMond(); na?.(reden); },
    });
  }

  blok.spreek = () => spreek();
  blok.ballon = ballon;
  // Een nieuwe zin onder de vorige zetten en voorlezen. na(reden) volgt als de zin uit is.
  blok.zeg = (z, naZin) => {
    ballon.querySelectorAll('.zin').forEach((p) => p.classList.add('vorig'));
    const p = paragraaf(z.tekst, { verdieping: z.verdieping, label: z.label });
    ballon.append(p);
    huidigePara = p; handmatig = false; schuifDoel = null;
    if (vast) ballon.scrollTo({ top: Math.max(0, p.offsetTop - 10), behavior: 'smooth' });
    // Zonder naZin uitdrukkelijk null: anders blijft het vervolg van de vorige zin gelden, en dat zegt deze zin telkens opnieuw.
    spreek(z.ids || (z.id ? [z.id] : []), naZin || null);
  };
  // De hele ballon vervangen (bv. een vraag, of de reactie op een antwoord).
  blok.vervang = (t, { stemming: s = stem, label = null, audio = [] } = {}) => {
    speler.stop();
    stem = s; zetBeeld(stem);
    ballon.replaceChildren(paragraaf(t, { label }));
    ballon.scrollTop = 0; huidigePara = null;
    ids = audio; na = null; herhaal.hidden = !ids.length;
  };
  blok.zetStemming = (s) => { stem = s; zetBeeld(stem); };
  return blok;
}

// Hoe lang iemand ongeveer nodig heeft om een zin te lezen als de stem uit staat.
export const leesTijd = (tekst) => Math.max(2500, (String(tekst).split(/\s+/).length / 2.6) * 1000);

// 'Jouw beurt': de knop licht op als de stem klaar is, of na de leestijd als er geen stem is.
// Geeft de functie terug om als naZin aan blok.zeg te geven.
export function lichtOpNa(knop, tekst) {
  let wacht = null;
  const aan = () => { if (knop.isConnected && !knop.disabled && !speler.speelt && !speler.gepauzeerd) knop.classList.add('wenkt'); };
  const naLezen = () => { clearTimeout(wacht); wacht = setTimeout(aan, leesTijd(tekst)); };
  // Stem uitgezet terwijl ze sprak: dan geldt de leestijd (de speler is dan gepauzeerd).
  const weg = speler.opWissel((uit) => { if (!knop.isConnected) { weg(); return; } if (uit) { clearTimeout(wacht); wacht = setTimeout(() => { if (speler.uit && knop.isConnected && !knop.disabled) knop.classList.add('wenkt'); }, leesTijd(tekst)); } });
  return (reden) => { if (reden === 'klaar') aan(); else if (reden !== 'gestopt') naLezen(); };
}

// Knop om de stem aan of uit te zetten. Die keuze blijft bewaard voor alle volgende schermen.
export function stemKnop() {
  const knop = h('button', { class: 'sluit stemknop' });
  const teken = () => {
    const uit = speler.uit;
    knop.replaceChildren(svg(uit ? 'stil' : 'luister', 20));
    knop.setAttribute('aria-label', uit ? 'Stem aanzetten' : 'Stem uitzetten');
    knop.setAttribute('aria-pressed', String(uit));
  };
  knop.addEventListener('click', () => { speler.uit = !speler.uit; });
  const weg = speler.opWissel(() => { if (!knop.isConnected) weg(); else teken(); });
  teken();
  return knop;
}

export const icoon = {
  sluit: '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  leerpad: '<path d="M4 18c3-1 4-6 8-6s5 3 8-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="4" cy="18" r="1.8" fill="currentColor"/><circle cx="20" cy="9" r="1.8" fill="currentColor"/>',
  kluis: '<rect x="3" y="4" width="18" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 9.5v2.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  spel: '<rect x="2.5" y="7" width="19" height="11" rx="5.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 12.5h4M9 10.5v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="16" cy="11.5" r="1.2" fill="currentColor"/><circle cx="17.5" cy="14" r="1.2" fill="currentColor"/>',
  ik: '<circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 21c1.5-4.5 4.5-6 8-6s6.5 1.5 8 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  terug: '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  slot: '<rect x="5" y="10" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/>',
  luister: '<path d="M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>',
  stil: '<path d="M4 9v6h4l5 4V5L8 9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  ster: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" fill="currentColor"/>',
  vink: '<circle cx="12" cy="12" r="11" fill="currentColor"/><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#FFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  kruis: '<circle cx="12" cy="12" r="11" fill="currentColor"/><path d="M8 8l8 8M16 8l-8 8" stroke="#FFF" stroke-width="2.4" stroke-linecap="round"/>',
};

// SVG moet in de juiste naamruimte gemaakt worden, anders tekent de browser niets.
export function svgVan(binnen, maat = 24, viewBox = '0 0 24 24') {
  const t = document.createElement('template');
  t.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${maat}" height="${maat}" aria-hidden="true">${binnen}</svg>`;
  return t.content.firstChild;
}
export const svg = (naam, maat = 24) => svgVan(icoon[naam], maat);

export function sterren(n, van = 3) {
  return h('span', { class: 'ster', 'aria-label': `${n} van ${van} sterren` }, '★'.repeat(n) + '☆'.repeat(Math.max(0, van - n)));
}

export function navBalk(actief, ga) {
  const knop = (id, label, ic) => h('button', { class: actief === id ? 'actief' : '', onclick: () => ga(id), 'aria-current': actief === id ? 'page' : null }, svg(ic), label);
  return h('nav', { class: 'nav' }, h('div', { class: 'binnen' },
    knop('leerpad', 'Leerpad', 'leerpad'), knop('kluis', 'Kluis', 'kluis'), knop('ik', 'Ik', 'ik')));
}

export function kop() {
  return h('header', { class: 'kop' },
    h('img', { class: 'logo', src: 'img/logo.webp', alt: '' }),
    h('div', {}, h('div', { class: 'titel' }, NAAM), h('div', { class: 'ondertitel' }, BASELINE)));
}

export function schud(lijst) {
  const a = [...lijst];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export const euro = (x, dec = 2) => '€ ' + Number(x).toLocaleString('nl-BE', { minimumFractionDigits: dec, maximumFractionDigits: dec });

// Een icoon: meestal een emoji, soms een eigen tekening (bv. 'img/goudstaven.svg').
export function toonIcoon(waarde) {
  return typeof waarde === 'string' && waarde.startsWith('img/') ? h('img', { class: 'icoon-img', src: waarde, alt: '' }) : waarde;
}

// Afkortingen kort herhalen in de uitleg bij een antwoord, tenzij de uitleg ze zelf al uitlegt.
const BEGRIPPEN = [
  ['ETF', /\bETF/, /mandje|op de beurs koopt|via de beurs te koop/, 'een ETF is een fonds dat je op de beurs koopt en dat meestal een index volgt'],
  ['ETC', /\bETC/, /grondstof|op de beurs koopt/, 'een ETC is een belegging in een grondstof, zoals goud, die je op de beurs koopt'],
  ['TER', /\bTER\b/, /jaarlijkse kost/, 'de TER is de jaarlijkse kost van een fonds'],
  ['FOMO', /\bFOMO\b/, /angst om iets te missen/, 'FOMO is de angst om iets te missen'],
  ['S&P 500', /S&P 500/, /bedrijven uit de VS|Amerikaanse bedrijven/, 'de S&P 500 is een lijst van 500 grote bedrijven uit de VS'],
  ['MSCI', /\bMSCI\b/, /MSCI stelt|indexbedrijf/, 'MSCI is het bedrijf dat indexen zoals de MSCI World samenstelt'],
  ['EID', /\bEID\b/, /essentiële-informatiedocument/, 'het EID is het essentiële-informatiedocument met de kosten en risico’s'],
];
export function metBegrippen(tekst) {
  if (!tekst) return tekst;
  const extra = BEGRIPPEN.filter(([, komtVoor, uitgelegd]) => komtVoor.test(tekst) && !uitgelegd.test(tekst)).map(([, , , zin]) => zin);
  if (!extra.length) return tekst;
  const z = extra.join('; ');
  return `${tekst} (${z[0].toUpperCase()}${z.slice(1)}.)`;
}

// Van links naar rechts vegen = een scherm terug. Niet op schuifbalken, het wiel of een simulatie.
export function veegTerug(el, terug) {
  let x0 = null, y0 = 0, t0 = 0;
  el.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    if (e.touches.length !== 1 || e.target.closest('input, .wiel, .sim, .met-sim .slot, [data-geen-veeg]')) { x0 = null; return; }
    x0 = t.clientX; y0 = t.clientY; t0 = Date.now();
  }, { passive: true });
  el.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = Math.abs(t.clientY - y0);
    x0 = null;
    if (dx > 70 && dy < dx * 0.6 && Date.now() - t0 < 800) terug();
  }, { passive: true });
}

// Bovenaan een stap: het pijltje terug (zoals in een level) en welke stap het is.
export const stapKop = (tekst, terug) => h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', margin: '-12px 0' } },
  h('button', { class: 'terugknop', type: 'button', 'aria-label': 'Vorige stap', onclick: terug }, svg('terug', 18)), tekst ? h('span', { class: 'label' }, tekst) : null);
