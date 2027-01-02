// De smileyvraag: "Hoe leuk vind je Beurscode?" Na level 2, na level 9 en na de eindtest, telkens één keer en altijd over te slaan.
// Vijf vooral positieve gezichtjes: zo gebruiken kinderen de hele schaal. Wie laag scoort, mag kort zeggen wat beter kan.
import { h, toast } from './ui.js';
import * as data from './data.js';
import * as meting from './meting.js';

const MOMENTEN = { 2: 'na level 2', 9: 'na level 9', 17: 'na de eindtest' };
const GEZICHTEN = [['😐', 'Niet zo'], ['🙂', 'Gaat wel'], ['😊', 'Leuk'], ['😄', 'Heel leuk'], ['🤩', 'Super']];
const sleutel = (id, moment) => `kdk-tevreden-${id}-${moment}`;

// Toont de vraag als dit het moment is, en is klaar zodra de speler geantwoord of overgeslagen heeft.
export function vraag(gebruikerId, moment) {
  if (!MOMENTEN[moment] || !meting.aan || !gebruikerId || localStorage.getItem(sleutel(gebruikerId, moment))) return Promise.resolve();
  if (document.querySelector('.tevreden')) return Promise.resolve();
  localStorage.setItem(sleutel(gebruikerId, moment), '1');
  return new Promise((klaar) => {
    const kaart = h('div', { class: 'kaart' });
    const venster = h('div', { class: 'tevreden', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Hoe leuk vind je Beurscode?' }, kaart);
    const toets = (e) => { if (e.key === 'Escape') sluit(); };
    const sluit = () => { document.removeEventListener('keydown', toets); venster.remove(); klaar(); };
    const overslaan = (t) => h('button', { class: 'linkknop', type: 'button', onclick: sluit }, t);
    const waarom = () => {
      const tekst = h('textarea', { maxlength: 200, rows: 3, id: 'tv-tekst', class: 'tv-tekst' });
      kaart.replaceChildren(h('h2', {}, 'Wat zou het leuker maken?'), h('label', { for: 'tv-tekst', class: 'klein' }, 'Eén zin is genoeg. Je mag dit overslaan.'), tekst,
        h('button', { class: 'knop', type: 'button', onclick: () => {
          const t = tekst.value.trim(); if (!t) return sluit();
          const tech = meting.techniek();
          data.bewaarFeedback({ uid: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`, speler: gebruikerId, soort: 'idee', tekst: t.slice(0, 200),
            plaats: `Smileyvraag ${MOMENTEN[moment]}`, scherm: 'tevreden', level: moment, onderdeel: null, zin: null, vraag: null, versie: tech.versie, toestel: tech.toestel, os: tech.os, browser: tech.browser,
            kleur: matchMedia('(prefers-color-scheme: dark)').matches ? 'donker' : 'licht', bezoek: meting.bezoekId() });
          sluit(); toast('Bedankt! Zo maken we Beurscode beter.');
        } }, 'Versturen'), overslaan('Overslaan'));
      tekst.focus({ preventScroll: true });
    };
    kaart.append(h('h2', {}, moment === 17 ? 'Hoe leuk vond je Beurscode?' : 'Hoe leuk vind je Beurscode?'),
      h('div', { class: 'tv-rij' }, GEZICHTEN.map(([icoon, naam], i) => h('button', { type: 'button', class: 'tv-keuze', onclick: () => {
        data.meld('tevreden', { level: moment, waarde: { score: i + 1 } });
        if (i < 2) waarom(); else { sluit(); toast('Bedankt!'); }
      } }, h('span', { 'aria-hidden': 'true' }, icoon), naam))),
      overslaan('Overslaan'));
    document.addEventListener('keydown', toets);
    document.body.append(venster);
    kaart.querySelector('.tv-keuze').focus({ preventScroll: true });
  });
}
