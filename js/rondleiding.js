// Rondleiding: wijst de knoppen één voor één aan op het echte scherm, met een pijl en een korte uitleg.
// Eén keer op het leerpad (na de kennismaking) en één keer bij het eerste level, telkens met een aankondiging vooraf.
// Wie al een level afwerkte, krijgt ze niet meer vanzelf. Opnieuw via Ik › Uitleg van de knoppen.
import { h, avatarSrc } from './ui.js';
import { speler } from './audio.js';
import * as meting from './meting.js';

const SLEUTEL = (naam) => `kdk-rondleiding-${naam}`;
export const gezien = (naam) => { try { return localStorage.getItem(SLEUTEL(naam)) === '1'; } catch { return true; } };
const markeer = (naam) => { try { localStorage.setItem(SLEUTEL(naam), '1'); } catch { /* niets */ } };
// '0' = zelf opnieuw gevraagd via Ik: dan ook tonen aan wie al levels afwerkte.
export function opnieuw() { try { ['thuis', 'level'].forEach((n) => localStorage.setItem(SLEUTEL(n), '0')); } catch { /* niets */ } }
const gevraagd = (naam) => { try { return localStorage.getItem(SLEUTEL(naam)) === '0'; } catch { return false; } };
export const nodig = (naam, levels = []) => !gezien(naam) && (gevraagd(naam) || !levels.some((l) => l.afgewerkt));

let bezig = false;
// stappen: [{ doel: () => element, titel, tekst }]. Stappen zonder zichtbaar doel vallen weg.
// intro: { titel, tekst: (aantal) => string, profiel }: een kaartje zonder pijl dat de rondleiding aankondigt.
export function start(naam, stappen, { intro = null, klaar = () => {} } = {}) {
  if (bezig) return;
  const lijst = stappen.filter((s) => { const el = s.doel(); return el && el.getClientRects().length; });
  if (!lijst.length) { markeer(naam); klaar(); return; }
  bezig = true;
  document.documentElement.classList.add('in-rondleiding');
  // De stem wacht tot de rondleiding af is (ook als ze pas begint terwijl de rondleiding loopt).
  let stemWacht = false;
  const houStil = () => { if (speler.speelt) { speler.pauzeer(); stemWacht = true; } };
  houStil();
  const stilKlok = setInterval(houStil, 150);
  let i = intro ? -1 : 0;
  const licht = h('div', { class: 'rl-licht', 'aria-hidden': 'true' });
  const pijl = h('div', { class: 'rl-pijl', 'aria-hidden': 'true' });
  const titel = h('b', {}); const tekst = h('p', { style: { margin: '4px 0 0' } }); const teller = h('span', { class: 'klein' });
  const volgende = h('button', { class: 'knop', type: 'button', style: { minHeight: '44px', flex: 1 } });
  const overslaan = h('button', { class: 'linkknop', type: 'button' }, 'Overslaan');
  const gezicht = intro ? h('img', { class: 'rl-gezicht', src: avatarSrc(intro.profiel), alt: '' }) : null;
  const ballon = h('div', { class: 'rl-ballon', role: 'dialog', 'aria-live': 'polite' }, pijl, gezicht, titel, tekst,
    h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px', marginTop: '12px' } }, teller, overslaan, volgende));
  const laag = h('div', { class: 'rl-laag', onclick: (e) => { e.stopPropagation(); } }, licht, ballon);
  const plaats = () => {
    if (i < 0) { // de aankondiging: midden op het scherm, zonder pijl
      const b = Math.min(330, innerWidth - 24);
      Object.assign(licht.style, { left: '50%', top: '50%', width: '0', height: '0' });
      Object.assign(ballon.style, { width: `${b}px`, left: `${(innerWidth - b) / 2}px`, bottom: 'auto', top: `${Math.max(12, (innerHeight - ballon.offsetHeight) / 2)}px` });
      return;
    }
    const el = lijst[i].doel();
    if (!el) return;
    const r = el.getBoundingClientRect(); const m = 6;
    Object.assign(licht.style, { left: `${r.left - m}px`, top: `${r.top - m}px`, width: `${r.width + 2 * m}px`, height: `${r.height + 2 * m}px` });
    const vw = innerWidth; const vh = innerHeight;
    const w = Math.min(330, vw - 24);
    const midden = r.left + r.width / 2;
    const links = Math.max(12, Math.min(midden - w / 2, vw - w - 12));
    const boven = r.top + r.height / 2 > vh / 2; // doel onderaan: ballon erboven
    Object.assign(ballon.style, { width: `${w}px`, left: `${links}px`, top: boven ? 'auto' : `${r.bottom + m + 14}px`, bottom: boven ? `${vh - r.top + m + 14}px` : 'auto' });
    pijl.className = `rl-pijl ${boven ? 'onder' : 'boven'}`;
    pijl.style.left = `${Math.max(18, Math.min(midden - links, w - 18)) - 9}px`;
  };
  const toon = () => {
    laag.classList.toggle('intro', i < 0);
    if (i < 0) {
      titel.textContent = intro.titel; tekst.textContent = intro.tekst(lijst.length);
      teller.textContent = ''; volgende.textContent = 'Toon maar';
      plaats(); volgende.focus({ preventScroll: true });
      return;
    }
    const s = lijst[i];
    titel.textContent = s.titel; tekst.textContent = s.tekst;
    teller.textContent = `${i + 1}/${lijst.length}`;
    volgende.textContent = i === lijst.length - 1 ? 'Klaar' : 'Volgende';
    plaats();
    volgende.focus({ preventScroll: true });
  };
  const zelfGevraagd = gevraagd(naam);
  const einde = (hoe) => {
    meting.meet('rondleiding', { waarde: { deel: naam, hoe, stap: i + 1, stappen: lijst.length, gevraagd: zelfGevraagd } }); // stap 0 = de aankondiging
    clearInterval(stilKlok); removeEventListener('resize', plaats); document.removeEventListener('keydown', toets);
    laag.remove(); document.documentElement.classList.remove('in-rondleiding');
    bezig = false; markeer(naam);
    if (stemWacht) speler.hervat();
    klaar();
  };
  const toets = (e) => { if (e.key === 'Escape') einde('overgeslagen'); };
  volgende.onclick = () => { if (i < lijst.length - 1) { i++; toon(); } else einde('klaar'); };
  overslaan.onclick = () => einde('overgeslagen');
  addEventListener('resize', plaats);
  document.addEventListener('keydown', toets);
  document.body.append(laag);
  toon();
}
