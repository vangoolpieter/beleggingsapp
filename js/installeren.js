// De app op het beginscherm zetten, vóór het eerste gebruik.
// Android: de app op het beginscherm deelt de login met de browser. iPhone en iPad: daar begint ze leeg, dus moet de speler
// er nog één keer inloggen. Daarom krijgt het icoon daar de gezinslink mee (manifest-ios zonder start_url: iOS neemt het adres van de pagina).
import { h, toon, toast } from './ui.js';
import * as meting from './meting.js';

export const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /android/i.test(navigator.userAgent);
const isChromeIos = isIos && /crios/i.test(navigator.userAgent);
const isSamsung = /samsungbrowser/i.test(navigator.userAgent);
export const opBeginscherm = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const LATER = 'kdk-installeren-later', CODE = 'kdk-gezinscode';

// Het manifest zelf (met of zonder startadres) wordt in index.html gekozen, voor de rest van de pagina laadt.

// Chrome en Samsung Internet geven zelf een seintje als installeren met één tik kan. Bewaren tot het nodig is.
let aanbod = null, bijAanbod = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); aanbod = e; bijAanbod?.(); });

export const bewaarCode = (code) => { try { localStorage.setItem(CODE, code); } catch { /* mag niet: dan zonder */ } };
export const gezinscode = () => { try { return localStorage.getItem(CODE) || ''; } catch { return ''; } };
// Uit een geplakte gezinslink (of enkel de code) de code halen.
export function codeUit(tekst) { const m = String(tekst).trim().match(/(?:[?&]uitnodiging=|^)([a-z0-9]{6,40})(?:[&#\s]|$)/i); return m ? m[1] : ''; }

// Een nieuw account begint opnieuw met deze stap, ook als iemand op dit toestel vroeger 'Nu niet' koos.
export const vraagOpnieuw = () => { try { localStorage.removeItem(LATER); } catch { /* mag niet: dan zonder */ } };
export const moetInstalleren = () => (isIos || isAndroid) && !opBeginscherm() && !localStorage.getItem(LATER);

export function stappen() {
  if (isChromeIos) return ['Tik naast de adresbalk op Deel: het vierkantje met een pijl omhoog.', 'Tik op ‘Toon meer’ als dat er staat. Scrol naar beneden en kies ‘Zet op beginscherm’.', 'Laat ‘Open als webapp’ aan staan en tik op ‘Voeg toe’.'];
  if (isIos) return ['Tik onderaan op de streepjes en kies ‘Deel’ of ‘Delen’. Zie je geen streepjes? Tik dan op het vierkantje met een pijl omhoog, of eerst op de drie puntjes.', 'Tik op ‘Toon meer’ als dat er staat. Scrol naar beneden en kies ‘Zet op beginscherm’.', 'Laat ‘Open als webapp’ aan staan en tik op ‘Voeg toe’. Staat ‘Zet op beginscherm’ er niet bij? Open de pagina dan in Safari.'];
  if (isSamsung) return ['Tik onderaan op het menu met de drie streepjes.', 'Kies ‘Toevoegen aan’ en dan ‘Startscherm’ of ‘Apps-scherm’.', 'Bevestig met ‘Toevoegen’ of ‘Installeren’.'];
  return ['Tik naast de adresbalk op de drie puntjes.', 'Scrol naar beneden en kies ‘Installeren en snelkoppeling maken’. Soms heet het ‘App installeren’ of ‘Toevoegen aan startscherm’.', 'Kies ‘Installeren’, niet ‘Snelle link maken’. Tik daarna nog eens op ‘Installeren’.'];
}

export function installeerScherm({ naam = '', verder }) {
  meting.scherm('installeren');
  const code = gezinscode();
  if (isIos && code) history.replaceState(null, '', `${location.pathname}?uitnodiging=${encodeURIComponent(code)}`); // dit adres komt achter het icoon
  const daarna = isIos
    ? (code ? `Sluit deze pagina en open Beurscode met het icoon op het beginscherm. Kies daar ${naam ? `‘${naam}’` : 'je naam'} en vul één keer het wachtwoord in.` : 'Sluit deze pagina en open Beurscode met het icoon op het beginscherm. Log daar één keer in.')
    : 'Staat het icoon op je beginscherm? Sluit dan deze pagina en open Beurscode met dat icoon. Zie je het niet? Zoek ‘Beurscode’ tussen al je apps en sleep het naar je beginscherm.';
  const later = () => { localStorage.setItem(LATER, '1'); bijAanbod = null; if (location.search) history.replaceState(null, '', location.pathname); verder(); };
  const vak = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } });
  const nietNu = h('button', { class: 'linkknop', type: 'button', onclick: later }, 'Nu niet, ga verder in de browser');
  const klaar = () => { bijAanbod = null; nietNu.remove(); vak.replaceChildren(h('div', { class: 'kaart' }, h('b', {}, 'De app wordt toegevoegd'), h('p', { style: { margin: '6px 0 0' } }, daarna))); };
  const teken = () => vak.replaceChildren(...(aanbod
    ? [h('button', { class: 'knop', type: 'button', onclick: async () => {
      const a = aanbod; aanbod = null;
      try { await a.prompt(); if ((await a.userChoice).outcome === 'accepted') { klaar(); return; } } catch { toast('Dat lukte niet. Volg de stappen hieronder.'); }
      teken();
    } }, 'Zet op mijn beginscherm')]
    : [h('div', { class: 'kaart' }, h('ol', { style: { margin: 0, paddingLeft: '22px', display: 'flex', flexDirection: 'column', gap: '10px' } }, stappen().map((s) => h('li', {}, s)))),
      h('div', { class: 'kaart' }, h('b', {}, 'Gelukt?'), h('p', { style: { margin: '6px 0 0' } }, daarna))]));
  bijAanbod = teken;
  window.addEventListener('appinstalled', klaar, { once: true });
  teken();
  // iPhone: de zwevende adresbalk ligt over de onderkant van de pagina, dus daar extra ruimte laten.
  toon(h('main', { class: 'scherm', style: isIos ? { paddingBottom: '96px' } : {} },
    h('div', { style: { display: 'flex', justifyContent: 'center', paddingTop: '16px' } }, h('img', { src: 'img/icon-192.png', alt: '', style: { width: '88px', height: '88px', borderRadius: '20px' } })),
    h('h1', { style: { textAlign: 'center' } }, 'Zet de app eerst op je beginscherm'),
    h('p', { class: 'zacht', style: { margin: 0, textAlign: 'center' } }, 'Dan vind je ze altijd terug, en kan je later een seintje krijgen als er iets klaarstaat.'),
    vak,
    h('div', { class: 'duw-onder' }, nietNu)));
}
