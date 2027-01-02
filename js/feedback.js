// Feedbackknop: op elk scherm kort een probleem of idee melden. De plaats in de app (scherm, level, onderdeel,
// zin of vraag) gaat automatisch mee, zodat de beheerder meteen weet waar het over gaat. Zonder internet wacht
// de melding in de wachtrij van data.js en gaat ze later mee.
import { h, toast, svgVan } from './ui.js';
import { speler } from './audio.js';
import * as data from './data.js';
import * as meting from './meting.js';

export const SOORTEN = [
  ['tekst', '📝', 'Tekst klopt niet'],
  ['werkt_niet', '🐞', 'Werkt niet of loopt vast'],
  ['geluid', '🔊', 'Geluid of stem'],
  ['te_moeilijk', '🤔', 'Te moeilijk of onduidelijk'],
  ['te_makkelijk', '😴', 'Te gemakkelijk of saai'],
  ['idee', '💡', 'Idee of iets anders'],
];
export const soortNaam = (s) => { const r = SOORTEN.find((x) => x[0] === s); return r ? `${r[1]} ${r[2]}` : s; };

// Wie weet waar de speler is: een level of de eindtest zet hier een functie die { level, onderdeel, zin, vraag, sim } geeft.
let bron = null;
export function zetBron(f) { bron = f || null; }

const ICOON = '<path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16h-8l-4.5 3.5V16H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 8.3v3.4M12 13.4v.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';

export function plaatsNu() {
  const inLevel = !!document.querySelector('.levelkop');
  const b = inLevel ? (() => { try { return bron?.() || {}; } catch { return {}; } })() : {};
  const scherm = meting.huidig() || null;
  const delen = [];
  if (b.level) delen.push(b.level === 17 ? 'Eindtest' : b.level > 100 ? `Bonus ${b.level - 100}` : `L${b.level}`);
  if (b.onderdeel) delen.push(b.sim ? `${b.onderdeel} (${b.sim})` : b.onderdeel);
  if (b.vraag) delen.push(`vraag ${b.vraag}`);
  else if (b.zin) delen.push(`zin ${b.zin}`);
  if (!delen.length && scherm) delen.push(scherm);
  return { ...b, scherm, plaats: delen.join(' · ').slice(0, 120) || 'app' };
}

// De knop. In een level of de eindtest staat ze in de kop; elders vast rechtsboven (zie vasteKnop).
export const icoon = (maat = 20) => svgVan(ICOON, maat);
export function knop() {
  return h('button', { class: 'sluit feedbackknop', type: 'button', 'aria-label': 'Iets melden', onclick: open }, icoon());
}

// Groot in het midden, even maar: tikken of 2 seconden wachten, dan is het weg.
function bedank() {
  document.querySelector('.bedankt-achter')?.remove();
  const el = h('div', { class: 'bedankt-achter', role: 'status', onclick: () => el.remove() },
    h('div', { class: 'bedankt' }, h('span', { 'aria-hidden': 'true' }, '✅'), h('b', {}, 'Bedankt!'), 'Zo maken we Beurscode beter.'));
  document.body.append(el);
  setTimeout(() => el.remove(), 2000);
}

let openStaat = false;
export function open() {
  if (openStaat) return;
  const s = data.sessieNu?.();
  if (!s) return;
  openStaat = true;
  meting.knop('melden_open');
  const p = plaatsNu();
  const wasBezig = speler.speelt && !speler.gepauzeerd;
  const inStilte = !wasBezig && !!speler.tussen?.pauzeer(); // tussen twee zinnen: wat volgt, wacht tot het venster dicht is
  if (wasBezig) speler.pauzeer();
  let gekozen = null;
  const fout = h('p', { class: 'fout-tekst', role: 'alert', style: { margin: 0 } });
  const teller = h('span', {}, '0/200');
  const uitleg = h('textarea', { id: 'fb-uitleg', rows: 2, maxlength: 200, style: { minHeight: '64px', border: '1.5px solid var(--rand)', borderRadius: '14px', padding: '10px 12px', font: 'inherit', fontSize: '16px', color: 'var(--tekst)', background: 'var(--card)', resize: 'none' },
    oninput: () => { teller.textContent = `${uitleg.value.length}/200`; } });
  const keuzes = SOORTEN.map(([code, emoji, naam]) => {
    const b = h('button', { type: 'button', class: 'fb-keuze', 'aria-pressed': 'false', onclick: () => {
      gekozen = code; fout.textContent = '';
      keuzes.forEach((k) => k.setAttribute('aria-pressed', String(k === b)));
    } }, h('span', { 'aria-hidden': 'true', class: 'fb-emoji' }, emoji), naam);
    return b;
  });
  const sluit = (bedankt) => {
    venster.remove(); openStaat = false;
    if (!bedankt) meting.knop('melden_gesloten'); // zonder iets te versturen
    document.removeEventListener('keydown', toets);
    if (bedankt) bedank();
    if (wasBezig) speler.hervat(); else if (inStilte) speler.tussen?.hervat();
  };
  const toets = (e) => { if (e.key === 'Escape') sluit(false); };
  const verstuur = h('button', { class: 'knop', type: 'button', onclick: () => {
    if (!gekozen) { fout.textContent = 'Kies eerst wat er aan de hand is.'; return; }
    const tech = meting.techniek();
    data.bewaarFeedback({
      uid: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      speler: s, soort: gekozen, tekst: uitleg.value.trim().slice(0, 200) || null,
      plaats: p.plaats, scherm: p.scherm, level: p.level || null, onderdeel: p.onderdeel || null, zin: p.zin || null, vraag: p.vraag || null,
      versie: tech.versie, toestel: tech.toestel, os: tech.os, browser: tech.browser,
      kleur: matchMedia('(prefers-color-scheme: dark)').matches ? 'donker' : 'licht', bezoek: meting.bezoekId(),
    });
    sluit(true);
  } }, 'Versturen');
  const venster = h('div', { class: 'venster-achter', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Iets melden',
    style: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 60, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
    onclick: (e) => { if (e.target === venster) sluit(false); } },
  h('div', { class: 'kaart', style: { maxWidth: '560px', width: '100%', maxHeight: '92dvh', overflow: 'auto', borderRadius: '22px 22px 0 0', display: 'flex', flexDirection: 'column', gap: '10px', paddingBottom: 'calc(16px + env(safe-area-inset-bottom))' } },
    h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' } },
      h('h2', { style: { margin: 0, fontSize: '20px' } }, 'Iets melden'),
      h('span', { class: 'fb-plaats' }, p.plaats)),
    h('p', { class: 'klein', style: { margin: 0 } }, 'Wat is er aan de hand?'),
    h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } }, keuzes),
    h('label', { for: 'fb-uitleg', class: 'klein' }, 'Kort uitleggen (mag je overslaan)'),
    uitleg,
    h('div', { class: 'klein', style: { textAlign: 'right' } }, teller),
    fout, verstuur,
    h('button', { class: 'linkknop', type: 'button', onclick: () => sluit(false) }, 'Annuleren')));
  document.addEventListener('keydown', toets);
  document.body.append(venster);
}

// Op schermen zonder eigen kop (leerpad, kluis, ik, kaartje …): één vaste knop rechtsboven.
// Verborgen in een level of de eindtest (die hebben de knop in hun kop) en als er niemand ingelogd is.
export function vasteKnop() {
  const k = knop(); k.classList.add('feedback-vast');
  document.body.append(k);
  const app = document.getElementById('app');
  const bijwerken = () => {
    const eigenKop = !!document.querySelector('.levelkop .feedbackknop, .eindtest-kop .feedbackknop');
    k.hidden = eigenKop || !data.sessieNu?.() || !!document.querySelector('form.scherm');
  };
  new MutationObserver(bijwerken).observe(app, { childList: true });
  bijwerken();
}
