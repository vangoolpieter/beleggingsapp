// Onthouden waar een speler in een level zat, per speler en per level, op het toestel zelf (werkt ook zonder internet).
// Bewaard: het punt in het verloop (blokje, simulatie of vraag) en de stand van de antwoorden. Wissen: als het level afgewerkt is.
import { h } from './ui.js';

const SLEUTEL = (speler, level) => `kdk-bezig-${speler}-${level}`;
const LANG = 7 * 24 * 3600 * 1000; // na een week raden we aan om opnieuw te beginnen

export function bewaar(speler, level, stand) {
  try { localStorage.setItem(SLEUTEL(speler, level), JSON.stringify({ ...stand, tijd: Date.now() })); } catch { /* geen plaats: dan zoals vroeger */ }
}
export function lees(speler, level) {
  try { const s = JSON.parse(localStorage.getItem(SLEUTEL(speler, level))); return s?.punt && s.st ? s : null; } catch { return null; }
}
export function wis(speler, level) { try { localStorage.removeItem(SLEUTEL(speler, level)); } catch { /* niets */ } }

// Het kaartje bij het heropenen. Antwoord: 'verder', 'opnieuw' of null (ernaast getikt: terug naar het leerpad).
export function vraagVerder(stand) {
  const lang = Date.now() - (stand.tijd || 0) > LANG;
  return new Promise((klaar) => {
    const sluit = (a) => { document.removeEventListener('keydown', toets); achter.remove(); klaar(a); };
    const toets = (e) => { if (e.key === 'Escape') sluit(null); };
    const verder = h('button', { class: `knop${lang ? ' tweede' : ''}`, type: 'button', onclick: () => sluit('verder') }, 'Verdergaan');
    const opnieuw = h('button', { class: `knop${lang ? '' : ' tweede'}`, type: 'button', onclick: () => sluit('opnieuw') }, 'Opnieuw beginnen');
    const achter = h('div', { class: 'dialoog-achter', onclick: (e) => { if (e.target === achter) sluit(null); } },
      h('div', { class: 'dialoog', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': 'Verdergaan met dit level' },
        h('p', {}, h('b', {}, 'Je was al bezig aan dit level.')),
        h('p', {}, lang ? 'Dat is meer dan een week geleden. Begin je opnieuw, dan ben je zeker weer mee.' : 'Wil je verdergaan waar je zat?'),
        h('div', { class: 'dialoog-knoppen onder-elkaar' }, lang ? [opnieuw, verder] : [verder, opnieuw])));
    document.body.append(achter);
    document.addEventListener('keydown', toets);
    (lang ? opnieuw : verder).focus();
  });
}
