// Persoonlijk kaartje van de ouders (zie supabase/kaartjes.sql). Teksten en opnames staan enkel in de databank.
import { h, toon, toast } from './ui.js';
import { speler } from './audio.js';
import * as data from './data.js';
import * as meting from './meting.js';

let klank = null;
// Een opname die uit is, loslaten: anders blijft er op de iPhone een mediaspeler op het vergrendelscherm staan.
const laatLos = (a) => { try { a.onpause = null; a.removeAttribute('src'); a.load(); } catch { /* niets */ } };
export function stopOpname() { if (klank) { klank.pause(); laatLos(klank); klank = null; } }
// De app gaat naar de achtergrond: de opname pauzeren (verder luisteren kan met dezelfde knop).
export function pauzeerOpname() {
  const k = klank;
  if (!k || !k.getAttribute('src')) return;
  try { k._tijd = k.currentTime; k.pause(); k.onpause?.(); k.removeAttribute('src'); k.load(); } catch { /* niets */ } // load() slikt het pause-signaal in: zelf doorgeven
  try { if (navigator.mediaSession) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } } catch { /* niets */ }
}

// Knop om de opname te beluisteren; nog eens tikken stopt ze.
export function luisterKnop(spelerId, soort) {
  const rust = 'Luister naar papa';
  let bron = null;
  const laden = data.laadOpname(spelerId, soort).then((b) => { bron = b; }, () => {}); // vooraf laden: iPhone speelt enkel af vlak na een tik
  const knop = h('button', { class: 'knop tweede', type: 'button', onclick: async () => {
    if (klank) { stopOpname(); knop.textContent = rust; return; }
    if (!bron) { knop.textContent = 'Even geduld…'; await laden; }
    if (!bron) { knop.textContent = rust; toast('De opname kon niet geladen worden.'); return; }
    speler.stop();
    const a = new Audio(bron); klank = a; knop.textContent = 'Stop';
    a.onended = () => { if (klank === a) klank = null; laatLos(a); knop.textContent = rust; };
    a.play().catch(() => { if (klank === a) klank = null; knop.textContent = rust; toast('Tik nog eens om te luisteren.'); });
  } }, rust);
  return knop;
}

const sleutel = (id) => `kdk-kaartje-${id}`;
export const kaartjeGezien = (id) => localStorage.getItem(sleutel(id)) === '1';

// Eén kaartje: foto, opname en tekst. soort 'kaart' is het kaartje bij de start, 'kluis' dat als de kluis opengaat.
// Met een opname: een opvallende luisterknop, en de tekst schuift mee met de stem, zoals een aftiteling.
// De eerste keer verschijnt de knop om verder te gaan pas als de opname gedaan is (of als ze niet kan spelen).
export function toonKaartje(kaartje, spelerId, verder, knopTekst = 'Let’s go!', soort = 'kaart') {
  meting.scherm(soort === 'kluis' ? 'kaartje-kluis' : 'kaartje');
  let beeld = h('div', { style: { fontSize: '56px', textAlign: 'center', paddingTop: '12px' }, 'aria-hidden': 'true' }, soort === 'kluis' ? '🔑' : '🎁');
  if (kaartje[`heeft_foto_${soort}`]) {
    beeld = h('div', { class: 'kaartje-foto' });
    data.laadFoto(spelerId, soort).then((bron) => { if (bron) beeld.replaceChildren(h('img', { src: bron, alt: 'Foto van mama en papa' })); else beeld.remove(); }, () => beeld.remove());
  }
  const metAudio = !!kaartje[`heeft_audio_${soort}`];
  const wachten = metAudio && knopTekst !== 'Terug'; // opnieuw lezen via 'Ik': de knop staat er meteen
  const verderKnop = h('button', { class: `knop${wachten ? ' verborgen-knop' : ''}`, onclick: () => { stopOpname(); if (soort === 'kaart') localStorage.setItem(sleutel(spelerId), '1'); verder(); } }, knopTekst);
  const toonVerder = () => { if (!verderKnop.classList.contains('verborgen-knop')) return; verderKnop.classList.remove('verborgen-knop'); verderKnop.classList.add('verschijnt'); overslaan.remove(); };
  const overslaan = h('button', { class: 'linkknop klein', type: 'button', onclick: () => { stopOpname(); knop?.zetRust(); toonVerder(); } }, 'Verder zonder luisteren');

  // De tekst in alinea's, zodat we weten waar de stem ongeveer is.
  const alineas = String(kaartje[soort] || '').split(/\n\s*\n/).map((a) => a.trim()).filter(Boolean).map((a) => h('p', {}, a));
  const tekst = h('div', { class: `kaart persoonlijk-kaartje${metAudio ? ' aftiteling' : ''}` }, alineas);
  const knop = metAudio ? aftitelKnop(spelerId, soort, tekst, alineas, toonVerder) : null;

  toon(h('main', { class: 'scherm' },
    beeld,
    h('h1', { style: { textAlign: 'center' } }, 'Een woordje van mama en papa'),
    knop, tekst,
    h('div', { class: 'duw-onder', style: { display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' } }, verderKnop, wachten ? overslaan : null)));
}

// De grote luisterknop met de aftiteling. Tik: afspelen, nog eens tikken: pauze, dan verder waar het was.
function aftitelKnop(spelerId, soort, tekst, alineas, klaar) {
  let bron = null, a = null, lus = 0, handmatig = false, huidig = -1;
  const laden = data.laadOpname(spelerId, soort).then((b) => { bron = b; }, () => {}); // vooraf laden: iPhone speelt enkel af vlak na een tik
  const label = h('span', {}, 'Luister naar papa');
  const icoon = h('span', { class: 'luister-icoon', 'aria-hidden': 'true' }, '▶');
  const knop = h('button', { class: 'knop luister-knop', type: 'button' }, icoon, label);
  const zet = (i, t) => { icoon.textContent = i; label.textContent = t; };
  knop.zetRust = () => { cancelAnimationFrame(lus); knop.classList.remove('speelt'); zet('▶', 'Luister naar papa'); };
  // Gewicht per alinea: het aantal tekens, plus een korte pauze tussen twee alinea's.
  const gewicht = alineas.map((p) => p.textContent.length + 25);
  const totaal = gewicht.reduce((s, g) => s + g, 0) || 1;
  const volg = () => {
    if (!a) return;
    const d = a.duration && isFinite(a.duration) ? a.duration : 0;
    if (d) {
      // Een halve seconde vooruit kijken: de alinea staat er al als de stem eraan begint.
      let rest = (Math.min(d, a.currentTime + 0.5) / d) * totaal, i = 0;
      while (i < alineas.length - 1 && rest > gewicht[i]) { rest -= gewicht[i]; i += 1; }
      if (i !== huidig) {
        // Per alinea één vloeiende beweging tot ze bovenaan volledig in beeld staat, en dan stilstaan tot de volgende.
        huidig = i;
        alineas.forEach((x, k) => x.classList.toggle('nu', k === i));
        if (!handmatig) tekst.scrollTo({ top: Math.max(0, alineas[i].offsetTop - 14), behavior: 'smooth' });
      }
    }
    lus = requestAnimationFrame(volg);
  };
  ['wheel', 'touchmove'].forEach((e) => tekst.addEventListener(e, () => { handmatig = true; }, { passive: true }));
  knop.addEventListener('click', async () => {
    if (a && !a.paused) { a.pause(); knop.zetRust(); zet('▶', 'Verder luisteren'); return; }
    if (!bron) { zet('…', 'Even geduld…'); await laden; }
    if (!bron) { knop.zetRust(); toast('De opname kon niet geladen worden.'); klaar(); return; }
    speler.stop();
    if (!a) {
      a = new Audio(bron); klank = a;
      a.onpause = () => { if (!a.ended && (a._tijd || a.currentTime) > 0) { knop.zetRust(); zet('▶', 'Verder luisteren'); } };
      a.onended = () => {
        cancelAnimationFrame(lus); knop.classList.remove('speelt'); zet('↺', 'Nog eens luisteren');
        alineas.forEach((x) => x.classList.remove('nu')); tekst.classList.add('gedaan');
        tekst.scrollTo({ top: tekst.scrollHeight, behavior: 'smooth' });
        const oud = a; a = null; klank = null; laatLos(oud); klaar();
      };
    }
    if (!a.getAttribute('src')) { // na de achtergrond: de opname terugzetten op de plaats waar ze was
      const t = a._tijd || 0; a._tijd = 0; a.src = bron;
      a.addEventListener('loadedmetadata', () => { try { a.currentTime = t; } catch { /* niets */ } }, { once: true });
    }
    klank = a; handmatig = false; huidig = -1; tekst.classList.remove('gedaan');
    knop.scrollIntoView({ behavior: 'smooth', block: 'start' });
    try { await a.play(); } catch { knop.zetRust(); toast('Tik nog eens om te luisteren.'); return; }
    knop.classList.add('speelt'); zet('❚❚', 'Pauze');
    cancelAnimationFrame(lus); lus = requestAnimationFrame(volg);
  });
  return knop;
}

// Foto verkleinen tot hoogstens 1200 beeldpunten. Zo laadt ze snel, en verdwijnen ook de verborgen gegevens zoals de plaats.
async function verkleinFoto(bestand) {
  const adres = URL.createObjectURL(bestand);
  try {
    const im = new Image(); im.src = adres; await im.decode();
    const f = Math.min(1, 1200 / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * f); c.height = Math.round(im.naturalHeight * f);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } catch { throw new Error('Deze foto kan niet gelezen worden. Kies een JPG of PNG.'); } finally { URL.revokeObjectURL(adres); }
}

// Beheer: het kaartje van één speler schrijven, met een eigen opname erbij.
export function kaartjeBeheer(s, bestaand) {
  const k = { ...(bestaand || {}) };
  const deel = (soort, titel, rijen) => {
    const vak = h('textarea', { rows: rijen, 'aria-label': titel, style: { width: '100%', borderRadius: '10px', border: '1.5px solid var(--rand)', padding: '10px', background: 'var(--card)', color: 'inherit', font: 'inherit', fontSize: '16px' } });
    vak.value = k[soort] || '';
    const stand = h('span', { class: 'klein' });
    const wis = h('button', { class: 'linkknop', type: 'button', onclick: async () => { try { await data.bewaarKaartje(s.id, { [`audio_${soort}`]: null }); k[`heeft_audio_${soort}`] = false; werkBij(); toast('Opname gewist'); } catch (e) { toast(e.message); } } }, 'Opname wissen');
    const hoor = h('div');
    const werkBij = () => { const er = k[`heeft_audio_${soort}`]; stand.textContent = er ? 'Er staat een opname bij.' : 'Nog geen opname.'; wis.hidden = !er; hoor.replaceChildren(...(er ? [luisterKnop(s.id, soort)] : [])); };
    const bestand = h('input', { type: 'file', accept: 'audio/*,.m4a,.mp3,.aac', 'aria-label': `Opname bij: ${titel}`, onchange: async (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 4e6) { toast('Deze opname is te groot (meer dan 4 MB). Hou ze korter dan 2 minuten.'); e.target.value = ''; return; }
      stand.textContent = 'Opname wordt bewaard…';
      try {
        const url = await new Promise((ja, nee) => { const r = new FileReader(); r.onload = () => ja(r.result); r.onerror = nee; r.readAsDataURL(f); });
        await data.bewaarKaartje(s.id, { [`audio_${soort}`]: url }); k[`heeft_audio_${soort}`] = true; toast('Opname bewaard');
      } catch (err) { toast(err.message || 'Bewaren lukte niet.'); }
      e.target.value = ''; werkBij();
    } });
    werkBij();
    const fotoStand = h('span', { class: 'klein' }), fotoVak = h('div', { class: 'kaartje-foto klein-beeld' });
    const fotoWis = h('button', { class: 'linkknop', type: 'button', onclick: async () => { try { await data.bewaarKaartje(s.id, { [`foto_${soort}`]: null }); toonFoto(null); toast('Foto gewist'); } catch (e) { toast(e.message); } } }, 'Foto wissen');
    const toonFoto = (bron) => { fotoStand.textContent = bron ? 'Er staat een foto bij.' : 'Nog geen foto.'; fotoWis.hidden = !bron; fotoVak.hidden = !bron; fotoVak.replaceChildren(...(bron ? [h('img', { src: bron, alt: 'Foto bij het kaartje' })] : [])); };
    toonFoto(null);
    if (k[`heeft_foto_${soort}`]) data.laadFoto(s.id, soort).then(toonFoto, () => {});
    const foto = h('input', { type: 'file', accept: 'image/*', 'aria-label': `Foto bij: ${titel}`, onchange: async (e) => {
      const f = e.target.files[0]; if (!f) return;
      fotoStand.textContent = 'Foto wordt bewaard…';
      try { const url = await verkleinFoto(f); await data.bewaarKaartje(s.id, { [`foto_${soort}`]: url }); toonFoto(url); toast('Foto bewaard'); } catch (err) { toast(err.message || 'Bewaren lukte niet.'); fotoStand.textContent = 'De foto is niet bewaard.'; }
      e.target.value = '';
    } });
    return [h('b', {}, titel), vak, h('button', { class: 'knop tweede klein-knop', type: 'button', onclick: async () => { try { await data.bewaarKaartje(s.id, { [soort]: vak.value.trim() || null }); toast('Tekst bewaard'); } catch (e) { toast(e.message); } } }, 'Tekst bewaren'), h('b', { class: 'klein' }, 'Opname'), stand, bestand, hoor, wis, h('b', { class: 'klein' }, 'Foto'), fotoStand, foto, fotoVak, fotoWis];
  };
  return h('details', {}, h('summary', { style: { fontWeight: 700, padding: '6px 0' } }, `Persoonlijk kaartje${k.kaart ? ' ✓' : ''}`),
    h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '6px' } }, deel('kaart', 'Bij de start', 9), deel('kluis', 'Als de kluis opengaat', 5)));
}
