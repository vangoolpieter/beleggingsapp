// Kleine hulpmiddelen om schermen op te bouwen.
import { speler } from './audio.js';

export function h(tag, attrs = {}, ...kinderen) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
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
// Beelden die elkaar afwisselen terwijl de begeleider praat (de mond beweegt mee).
const PRAATBEELDEN = { vrouw: ['praat', 'neutraal'], man: ['praat', 'praat2', 'praat3', 'neutraal'] };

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

// De begeleider met tekstballon en een knop om opnieuw te beluisteren.
export function begeleiderBlok(profiel, tekst, { audioIds = [], stemming = 'neutraal', klein = false, metKnop = true } = {}) {
  const img = h('img', { class: `avatar${klein ? ' klein' : ''}`, src: avatarSrc(profiel, stemming), alt: profiel?.begeleider_naam || 'Begeleider' });
  const golf = h('div', { class: 'golf', 'aria-hidden': 'true' }, Array.from({ length: 12 }, () => h('i')));
  const naam = profiel?.begeleider_naam || 'Je begeleider';
  const knop = h('button', { class: 'spreekknop', 'aria-label': 'Opnieuw beluisteren', onclick: () => spreek() },
    svgVan('<path d="M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>', 18));
  const status = h('span', { class: 'klein' }, naam);
  let mond;
  const spreek = () => {
    if (!audioIds.length) return;
    speler.speel(audioIds, {
      start: () => {
        golf.classList.add('speelt'); status.textContent = `${naam} praat`;
        if (stemming !== 'neutraal') return; // bij blij, bezorgd of denkend blijft de uitdrukking staan
        const beelden = PRAATBEELDEN[wieVan(profiel)];
        let vorige = '';
        mond = setInterval(() => {
          let b; do { b = beelden[Math.floor(Math.random() * beelden.length)]; } while (b === vorige && beelden.length > 1);
          vorige = b; img.src = avatarSrc(profiel, b);
        }, 170);
      },
      einde: () => { clearInterval(mond); golf.classList.remove('speelt'); status.textContent = naam; img.src = avatarSrc(profiel, stemming); },
    });
  };
  const blok = h('div', { class: 'begeleider' }, img,
    h('div', { style: { flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' } },
      h('div', { class: 'ballon', 'aria-live': 'polite' }, rijkeTekst(tekst)),
      metKnop && audioIds.length ? h('div', { class: 'spreek' }, knop, golf, status) : null));
  blok.spreek = spreek;
  return blok;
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

export function kop(totaalSterren) {
  return h('header', { class: 'kop' },
    h('img', { class: 'logo', src: 'img/logo.webp', alt: '' }),
    h('div', {}, h('div', { class: 'titel' }, 'Kraak de kluis'), h('div', { class: 'ondertitel' }, 'leren beleggen is de sleutel')),
    h('div', { class: 'sterren-pil', 'aria-label': `${totaalSterren} sterren` }, h('span', { class: 'ster' }, '★'), totaalSterren));
}

export function schud(lijst) {
  const a = [...lijst];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export const euro = (x, dec = 2) => '€ ' + Number(x).toLocaleString('nl-BE', { minimumFractionDigits: dec, maximumFractionDigits: dec });
