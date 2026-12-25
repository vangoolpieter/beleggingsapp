// Kleine hulpmiddelen om schermen op te bouwen.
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
    el.append(kind instanceof Node ? kind : document.createTextNode(String(kind)));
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
  return `img/${wie}-${BEELDEN[wie][stemming] || 'neutraal'}.webp`;
}
// Alle beelden van de begeleider alvast laden, zodat er niets knippert.
export function laadBeeldenVoor(profiel) {
  const wie = wieVan(profiel);
  for (const s of Object.keys(BEELDEN[wie])) { const i = new Image(); i.src = avatarSrc(profiel, s); }
}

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
// vast: de ballon heeft een vaste hoogte; nieuwe zinnen komen eronder en de tekst schuift mee met de stem.
export function begeleiderBlok(profiel, tekst, { audioIds = [], stemming = 'neutraal', klein = false, groot = false, metKnop = true, vast = false } = {}) {
  const wie = wieVan(profiel);
  let stem = stemming;
  const img = h('img', { class: `avatar${klein ? ' klein' : ''}`, src: avatarSrc(profiel, stem), alt: profiel?.begeleider_naam || 'Begeleider' });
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
  let raf = null; let beeldNu = stem; let wisselNa = 0;
  const zetBeeld = (b) => { if (b !== beeldNu) { img.src = avatarSrc(profiel, b); beeldNu = b; } };
  const lus = () => {
    if (!blok.isConnected || !speler.speelt) { raf = null; return; }
    const nu = performance.now();
    if (stem === 'neutraal' && nu >= wisselNa) {
      const b = mondVoor(wie, speler.niveau());
      if (b !== beeldNu) { zetBeeld(b); wisselNa = nu + 70; }
    }
    const v = speler.voortgang();
    if (vast && huidigePara && !handmatig && v !== null) {
      const teVeel = huidigePara.offsetHeight - ballon.clientHeight + 24;
      if (teVeel > 0) ballon.scrollTop = huidigePara.offsetTop - 10 + teVeel * Math.min(1, Math.max(0, (v - 0.1) / 0.8));
    }
    raf = requestAnimationFrame(lus);
  };
  const stopMond = () => { if (raf) cancelAnimationFrame(raf); raf = null; zetBeeld(stem); };

  function spreek(nieuweIds = ids, nieuwNa = na) {
    ids = nieuweIds; na = nieuwNa;
    herhaal.hidden = !ids.length;
    actief = true;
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
    huidigePara = p; handmatig = false;
    if (vast) ballon.scrollTo({ top: Math.max(0, p.offsetTop - 10), behavior: 'smooth' });
    spreek(z.ids || (z.id ? [z.id] : []), naZin);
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
    knop('leerpad', 'Leerpad', 'leerpad'), knop('kluis', 'Kluis', 'kluis'), knop('spelletjes', 'Spelletjes', 'spel'), knop('ik', 'Ik', 'ik')));
}

export function kop() {
  return h('header', { class: 'kop' },
    h('img', { class: 'logo', src: 'img/logo.webp', alt: '' }),
    h('div', {}, h('div', { class: 'titel' }, 'Kraak de kluis'), h('div', { class: 'ondertitel' }, 'leren beleggen is de sleutel')));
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
