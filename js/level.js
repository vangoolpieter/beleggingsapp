// De motor van een level: uitleg in blokjes, vragen met score, simulatie, afsluiting en het getal kraken.
// Elk scherm heeft dezelfde opbouw, zodat niets verspringt: bovenaan de voortgang, dan de begeleider met een
// tekstballon van vaste grootte, dan een vak voor het beeld of de vraag (dat krimpt mee tot alles op één scherm past),
// en onderaan de knop.
import { h, toon, veegTerug, begeleiderBlok, stemKnop, svg, sterren, schud, toast, vraag as bevestigVraag, toonIcoon, metBegrippen, leesTijd, lichtOpNa } from './ui.js';
import { beeld, simulatieGsm } from './visuals.js';
import { bouwBeeld } from './bouwstenen.js';
import { SIMULATIES, EXTRA_BEELDEN } from './simulaties.js';
import { speler, getalId } from './audio.js';
import { maakWiel } from './wiel.js';
import * as data from './data.js';
import * as meting from './meting.js';
import * as feedback from './feedback.js';
import * as rondleiding from './rondleiding.js';
import * as bezig from './bezig.js';
import * as tevreden from './tevreden.js';

// Vaste zinnen van de coach over het dagritme (ingesproken via tools/make_audio.py, VAST).
const VAST_ZIN = {
  pauze: 'Goed bezig, je bent alweer twee levels verder. Een pauze helpt om te onthouden wat je leerde. Wil je toch verder, dan kan dat.',
  genoeg: 'Genoeg levels voor vandaag. Wat je leerde, blijft beter hangen als je er een nacht over slaapt. Morgen gaat het volgende level open.',
};

const geslaagd = (juist, totaal) => totaal === 0 || juist / totaal >= 0.8 || (totaal === 4 && juist >= 3);
// Rustpunten: na zoveel alinea's wacht de tekst op "Verder". Een nieuw beeld komt pas als het vorige
// minstens zo lang te zien was, zodat zijn animatie kon afspelen.
const ALINEAS_PER_RUST = 3;
const MIN_BEELD_MS = 4000;
// Kijkmoment: tijdens een animatie zwijgt de begeleider en krijgt het beeld een gouden randje. Hooguit zo lang.
const MAX_KIJK_MS = 8000;
// Tijd tussen twee stappen van een animatie, als het beeld er zelf geen opgeeft (om een pauze niet voor het einde te houden).
const STAP_MS = { teller: 1000, verloop: 2200, honderd: 3200, ranglijst: 2600, periodes: 2600, 'mandje-teller': 1100, koersbord: 1700 };
const beweegt = (el) => !!el?.start && !!el.querySelector?.('.speelknop');
// Wacht tot er in het beeld niets meer verandert (of tot MAX_KIJK_MS). Geeft een functie terug om ermee te stoppen.
function kijkMoment(el, beeld, klaar) {
  const stil = Math.max(900, (beeld?.tempo || STAP_MS[beeld?.type || beeld] || 0) + 300);
  const begin = Date.now(); let laatst = begin;
  el.classList.add('kijk');
  const kijker = new MutationObserver(() => { laatst = Date.now(); });
  kijker.observe(el, { subtree: true, childList: true, characterData: true, attributes: true });
  const loopt = () => (el.getAnimations?.({ subtree: true }) || []).some((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime));
  const stop = () => { clearInterval(tik); kijker.disconnect(); el.classList.remove('kijk'); };
  const tik = setInterval(() => {
    if (loopt()) laatst = Date.now();
    if (Date.now() - laatst >= stil || Date.now() - begin >= MAX_KIJK_MS || !el.isConnected) { stop(); klaar(); }
  }, 150);
  return stop;
}

// Het vak voor het beeld krimpt mee als het scherm te klein is, zodat je niet hoeft te scrollen.
export function pasIn(slot) {
  const binnen = slot.firstElementChild;
  if (!binnen) return;
  const meet = () => {
    if (!binnen.isConnected) { ro.disconnect(); return; }
    binnen.style.transform = ''; binnen.style.width = ''; binnen.style.marginBottom = '';
    const plaats = slot.clientHeight; let nodig = binnen.scrollHeight;
    // Lange overzichten (zoals de afsluiting) schalen niet: daar scroll je, zodat de tekst leesbaar blijft.
    let s = nodig > plaats && !binnen.querySelector('[data-scrollen]') ? Math.max(0.62, plaats / nodig) : 1;
    // Verkleind beeld blijft even breed als de ballon erboven: het krijgt eerst meer breedte (dus minder
    // regels), en wordt dan verkleind tot precies de breedte van het vak.
    for (let k = 0; k < 8 && s < 1; k++) {
      binnen.style.width = `${(100 / s).toFixed(2)}%`;
      nodig = binnen.scrollHeight;
      if (nodig * s <= plaats + 1 || s <= 0.62) break;
      s = Math.max(0.62, Math.min(s - 0.01, plaats / nodig));
    }
    binnen.style.transformOrigin = 'top left';
    binnen.style.transform = s < 1 ? `scale(${s.toFixed(3)})` : '';
    // Een verkleind beeld neemt ook maar zoveel plaats in als het groot is: geen lege ruimte eronder,
    // en de ballon erboven krijgt de vrijgekomen ruimte.
    if (s < 1) binnen.style.marginBottom = `${-(binnen.scrollHeight * (1 - s)).toFixed(1)}px`;
    slot.classList.toggle('scrolt', binnen.scrollHeight * s > plaats + 1);
  };
  const ro = new ResizeObserver(() => requestAnimationFrame(meet));
  ro.observe(slot); ro.observe(binnen);
  meet();
}

export async function speelLevel({ inhoud, profiel, gebruiker, levels, naarHuis, naarLevel, naarEindtest }) {
  const terugNaarHuis = naarHuis; const openLevel = naarLevel;
  const L = inhoud;
  const begin = Date.now();
  // Was de speler al bezig aan dit level? Dan kiezen: verdergaan of opnieuw beginnen.
  const vorm = JSON.stringify(L.blokjes.map((b) => [b.vragen, b.extra || []])); // past de inhoud niet meer bij wat bewaard werd: opnieuw
  let hervatStand = bezig.lees(gebruiker.id, L.level);
  if (hervatStand && hervatStand.vorm !== vorm) { bezig.wis(gebruiker.id, L.level); hervatStand = null; }
  if (hervatStand) {
    const keuze = await bezig.vraagVerder(hervatStand);
    const { punt, tijd } = hervatStand;
    meting.meet('level_verder', { level: L.level, waarde: { keuze: keuze || 'weg', dagen: Math.floor((Date.now() - (tijd || Date.now())) / 864e5),
      onderdeel: punt.f === 'blok' ? `blok${punt.lijst[punt.i] + 1}` : punt.f === 'sim' ? 'simulatie' : 'vragen' } });
    if (!keuze) return naarHuis();
    if (keuze === 'opnieuw') { bezig.wis(gebruiker.id, L.level); hervatStand = null; }
  }
  // Meting: hervat (verdergegaan waar de speler zat), actieve tijd per onderdeel, terugbladeren, overslaan, stem
  data.meld('level_gestart', { level: L.level, waarde: { hervat: !!hervatStand } });
  meting.zetLevel(L.level);
  const tel = { terug: 0, vooruit: 0, overslaan: 0, stem: 0 };
  const pogingen = { ...hervatStand?.pogingen }; // per vraag: de hoeveelste keer ze gesteld wordt
  const simGemeld = new Set();
  const actiefBegin = meting.actiefMs(); const onderdelen = {}; let ondNaam = null; let ondSinds = actiefBegin;
  const stemWeg = speler.opWissel(() => { tel.stem++; });
  const st = {
    fase: 0, opwarmer: null,
    reeks: 0, basisJuist: 0, basisTotaal: 0,
    foutBlokjes: new Set(), herhaling: false, herhalingen: 0, terugblikJuist: 0,
  };
  if (hervatStand) Object.assign(st, hervatStand.st, { foutBlokjes: new Set(hervatStand.st.foutBlokjes) });
  // Onthouden waar de speler zit: aan het begin van elk blokje, bij de simulatie en na elk antwoord.
  let onthouden = !!hervatStand;
  function onthoud(punt) {
    onthouden = true;
    const { opwarmer, reeks, basisJuist, basisTotaal, foutBlokjes, herhaling, herhalingen, terugblikJuist } = st;
    bezig.bewaar(gebruiker.id, L.level, { vorm, punt, pogingen,
      st: { opwarmer, reeks, basisJuist, basisTotaal, foutBlokjes: [...foutBlokjes], herhaling, herhalingen, terugblikJuist } });
  }
  const fasen = L.blokjes.length + 6; // start, opwarmer, blokjes, simulatie, vragen, afsluiting, getal
  const n = L.blokjes.length;
  const onderdeelVan = (f) => (f === 0 ? 'start' : f === 1 ? (L.opwarmer ? 'opwarmer' : 'terugblik') : f <= n + 1 ? `blok${f - 1}`
    : f === n + 2 ? 'simulatie' : f === n + 3 ? 'vragen' : f === n + 4 ? 'afsluiting' : 'getal');
  // Feedbackknop: waar zit de speler nu precies (onderdeel, zin, vraag, simulatie)?
  const fb = { zin: null, vraag: null, sim: null };
  feedback.zetBron(() => ({ level: L.level, onderdeel: onderdeelVan(st.fase), ...fb }));
  function volgOnderdeel() {
    const naam = onderdeelVan(st.fase);
    if (naam === ondNaam) return;
    const nu = meting.actiefMs();
    if (ondNaam) onderdelen[ondNaam] = (onderdelen[ondNaam] || 0) + (nu - ondSinds) / 1000;
    ondNaam = naam; ondSinds = nu;
    meting.scherm(`L${L.level}-${naam}`);
  }
  const meetWaarden = () => {
    volgOnderdeel();
    const nu = meting.actiefMs();
    const ond = { ...onderdelen }; if (ondNaam) ond[ondNaam] = (ond[ondNaam] || 0) + (nu - ondSinds) / 1000;
    Object.keys(ond).forEach((k) => { ond[k] = Math.round(ond[k]); });
    return { actief_s: Math.round((nu - actiefBegin) / 1000), onderdelen: ond };
  };
  const isVerdieping = new Set(L.blokjes.flatMap((b) => b.verdieping || [])); // vragen met het label Verdieping (tellen gewoon mee)
  const maakBeeld = (v) => (typeof v === 'string' && !EXTRA_BEELDEN[v] ? beeld(v, { opwarmer: st.opwarmer }) : bouwBeeld(v, {}, EXTRA_BEELDEN));
  let hervat = null; // wat er moet gebeuren als iemand toch niet stopt
  let opruimen = null; // timers van het vorige scherm

  // Terugbladeren: elk scherm wordt bewaard als een functie die het opnieuw tekent. Een scherm dat je
  // al verliet, gaat bij "Verder" naar het volgende bewaarde scherm (zijn eigen vervolg liep al).
  // Het laatste scherm is het levende: dat tekent zich opnieuw met zijn echte vervolg.
  // Beantwoorde vragen onthouden hun antwoord, zodat je ze niet opnieuw kan beantwoorden.
  const geschiedenis = []; let positie = -1;
  function scherm(teken, verder = null) {
    geschiedenis.push({ teken, fase: st.fase, verder });
    positie = geschiedenis.length - 1;
    teken(null);
  }
  function toonPositie(n) {
    positie = n;
    const e = geschiedenis[n];
    st.fase = e.fase;
    const live = n === geschiedenis.length - 1;
    e.teken(live ? null : () => toonPositie(n + 1));
  }
  function terug() {
    if (positie <= 0) return;
    tel.terug++;
    speler.stop();
    toonPositie(positie - 1);
  }
  const geenTerug = () => { geschiedenis.length = 0; positie = -1; };
  function meldAfgewerkt() {
    const m = meetWaarden();
    data.meld('level_afgewerkt', { level: L.level, waarde: { duur_s: Math.round((Date.now() - begin) / 1000), herhalingen: st.herhalingen,
      ...(meting.aan ? { actief_s: m.actief_s, onderdelen: m.onderdelen, stem_aan: !speler.uit, stem_wissels: tel.stem, terug: tel.terug, vooruit: tel.vooruit, overslaan: tel.overslaan } : {}) } });
    stemWeg();
  }
  // Voorlopig, om te testen: de beheerder kan ook vooruit, zonder elk scherm volledig te doorlopen.
  const magVooruit = profiel.rol === 'beheerder';
  const kanVooruit = () => magVooruit && positie >= 0 && (positie < geschiedenis.length - 1 || !!geschiedenis[positie]?.verder);
  function vooruit() {
    if (!kanVooruit()) return;
    tel.vooruit++;
    speler.stop();
    if (positie < geschiedenis.length - 1) return toonPositie(positie + 1);
    geschiedenis[positie].verder();
  }

  const levelKop = () => h('div', { class: 'levelkop-blok' },
    h('div', { class: 'levelkop' },
      h('button', { class: 'sluit', 'aria-label': 'Level stoppen', onclick: stoppen }, svg('sluit', 18)),
      h('button', { class: `terugknop${positie > 0 ? '' : ' weg'}`, 'aria-label': 'Vorig scherm', onclick: terug, tabindex: positie > 0 ? 0 : -1 }, svg('terug', 18)),
      magVooruit ? h('button', { class: `terugknop vooruitknop${kanVooruit() ? '' : ' weg'}`, 'aria-label': 'Volgend scherm (beheerder)', onclick: vooruit }, svg('terug', 18)) : null,
      h('div', { class: 'balkjes', 'aria-hidden': 'true' }, Array.from({ length: fasen }, (_, i) => h('i', { class: i <= st.fase ? 'aan' : '' }))),
      h('span', { class: 'levelnaam' }, `${Math.min(st.fase + 1, fasen)}/${fasen}`),
      feedback.knop(), stemKnop()),
    h('span', { class: 'levelnaam' }, `${L.bonus ? `Bonus ${L.level - 100}` : `Level ${L.level}`} · ${L.titel}`));

  // Rondleiding bij het eerste level: pijlen naar de knoppen bovenaan.
  function rondleidingLevel() {
    if (!rondleiding.nodig('level', levels) || !document.querySelector('.levelkop')) return;
    const kop = (sel) => () => document.querySelector(`.levelkop ${sel}`);
    rondleiding.start('level', [
      { doel: kop('.sluit[aria-label="Level stoppen"]'), titel: 'Stoppen', tekst: 'Je kan later verdergaan.' },
      { doel: kop('.terugknop:not(.vooruitknop)'), titel: 'Terug', tekst: 'Nog eens lezen wat er stond.' },
      { doel: kop('.balkjes'), titel: 'Blokjes', tekst: 'Hoe ver je bent.' },
      { doel: kop('.feedbackknop'), titel: 'Iets melden', tekst: 'Iets mis of een idee? Laat het weten.' },
      { doel: kop('.stemknop'), titel: 'Stem', tekst: 'Stem aan of uit.' },
    ], { intro: { profiel, titel: 'Nog snel de knoppen van een level', tekst: () => 'Ik wijs ze je even aan. Daarna beginnen we eraan.' } });
  }
  let afgesloten = false; // na de afsluiting is het level bewaard: dan gewoon terug, zonder vraag
  let stopVraagOpen = false; // een tweede tik op het kruisje opent geen tweede vraag (anders blijft de stem daarna gepauzeerd)
  async function stoppen() {
    if (afgesloten) { speler.stop(); opruimen?.(); naarHuis(); return; }
    if (stopVraagOpen) return;
    stopVraagOpen = true;
    const wasGepauzeerd = speler.gepauzeerd;
    speler.pauzeer();
    const stop = await bevestigVraag(onthouden ? 'Wil je stoppen? Je kan later verdergaan waar je zat.' : 'Wil je stoppen? Je begint dit level dan later opnieuw.', { ja: 'Stoppen', nee: 'Doorgaan' });
    stopVraagOpen = false;
    if (stop) {
      const m = meetWaarden();
      data.meld('level_gestopt', { level: L.level, stap: st.fase, waarde: { onderdeel: ondNaam, actief_s: m.actief_s } });
      stemWeg(); speler.stop(); opruimen?.(); naarHuis();
    }
    else if (!wasGepauzeerd && !speler.hervat() && !speler.gepauzeerd && !speler.speelt) hervat?.();
  }

  // Eén scherm met de vaste opbouw.
  function pagina({ stemming = 'neutraal', klasse = '' } = {}) {
    opruimen?.(); opruimen = null; hervat = null;
    fb.zin = fb.vraag = fb.sim = null;
    volgOnderdeel();
    if (rondleiding.nodig('level', levels)) setTimeout(rondleidingLevel, 0); // meteen, vóór de begeleider begint te praten
    const blok = begeleiderBlok(profiel, '', { stemming, vast: true });
    const slot = h('div', { class: 'slot' });
    const knoppen = h('div', { class: 'knoppen' });
    const main = h('main', { class: `scherm les ${klasse}` }, levelKop(), blok, slot, knoppen);
    veegTerug(main, terug);
    toon(main);
    hervat = () => blok.spreek();
    // Stem weer aan: verdergaan waar ze gepauzeerd werd.
    const weg = speler.opWissel((uit) => { if (!blok.isConnected) { weg(); return; } if (!uit) speler.hervat(); });
    return {
      blok,
      zetSlot(...inhoudEl) { slot.replaceChildren(h('div', { class: 'slot-inhoud' }, inhoudEl)); pasIn(slot); },
      zetKnoppen(...k) { knoppen.replaceChildren(...k.flat().filter(Boolean)); },
    };
  }
  // Een knop die een dubbele of snelle tik negeert (bv. twee keer Verder na een vraag zou een vraag overslaan),
  // en niets doet zolang een vorige tik nog bezig is (bv. bewaren zonder internet).
  const knop = (tekst, onclick, extra = {}) => {
    let laatst = 0; let bezig = false;
    return h('button', { class: 'knop', ...extra, onclick: async (e) => {
      const nu = Date.now();
      if (bezig || nu - laatst < 450) return;
      laatst = nu; bezig = true;
      try { await Promise.race([onclick(e), new Promise((ok) => setTimeout(ok, 8000))]); } finally { bezig = false; } // nooit langer dan 8 s geblokkeerd
    } }, tekst);
  };

  // Uitleg: de zinnen lopen door in dezelfde ballon. Met de stem aan gaat de volgende zin vanzelf verder
  // als de vorige uit is; met de stem uit na de leestijd. Op rustpunten wacht de tekst op "Verder".
  // "Verder" springt ook meteen naar de volgende zin.
  // Een nieuw beeld komt bij de zin die erover gaat, en de animatie start pas als die zin uitgesproken is.
  function lesPagina(stappen, klaar, opties = {}) {
    const lijst = stappen.filter(Boolean);
    if (!lijst.length) return klaar();
    scherm((naVerder) => tekenLes(lijst, naVerder || klaar, opties), klaar);
  }
  function tekenLes(lijst, klaar, opties) {
    const P = pagina(opties);
    let i = -1; let beeldNaam = null; let teStarten = null; let wacht = null;
    let sindsRust = 0; let beeldSinds = Date.now(); let puntjes = null; let stopKijk = null; let keuzeOpen = null; // keuzeOpen: een beeld waarin je nog moet kiezen
    // Wat straks vanzelf volgt (de volgende zin). Een venster kan dat laten wachten (speler.tussen).
    let straks = null;
    const annuleer = () => { clearTimeout(wacht); straks = null; };
    const plan = (doe, ms) => { annuleer(); straks = doe; wacht = setTimeout(() => { straks = null; doe(); }, ms); };
    const tussen = {
      pauzeer() { if (!straks || !P.blok.isConnected) return false; clearTimeout(wacht); return true; },
      hervat() { const doe = straks; if (!doe || !P.blok.isConnected) return; plan(doe, 300); },
    };
    speler.tussen = tussen;
    let inRust = false; // de tekst wacht op 'Verder' (of op een keuze)
    let beeldMeting = null; // welk beeld (animatie) er staat, en sinds wanneer (actieve tijd)
    const sluitBeeld = () => {
      if (!beeldMeting) return;
      const duur = (meting.actiefMs() - beeldMeting.sinds) / 1000;
      data.meld('animatie', { level: L.level, waarde: { beeld: beeldMeting.naam, volledig: duur * 1000 >= MIN_BEELD_MS, duur_s: Math.round(duur) } });
      beeldMeting = null;
    };
    const verderKnop = knop('Verder', () => {
      if (speler.speelt) tel.overslaan++;
      sindsRust = 0; keuzeOpen = null;
      if (i < lijst.length - 1) volgende();
      else { stopAlles(); sluitBeeld(); klaar(); }
    });
    P.zetKnoppen(verderKnop);
    const naZin = (reden) => {
      if (reden === 'gestopt' || !P.blok.isConnected) return;
      if (inRust) return; // deze zin was al uit (opnieuw beluisterd, of de stem aan- of uitgezet): het blijft jouw beurt
      const door = () => {
        const el = teStarten; teStarten = null;
        sindsRust++;
        if (el?.start) { el.start(); beeldSinds = Date.now(); }
        // Eerst kijken, dan pas verder praten (of de beurt aan de speler geven).
        if (beweegt(el)) stopKijk = kijkMoment(el, beeldNaam, () => { stopKijk = null; naBeeld(true); }); else naBeeld();
      };
      const naBeeld = (naAnimatie = false) => {
        const nz = lijst[i + 1];
        const rust = () => { inRust = true; verderKnop.classList.add('wenkt'); puntjes?.classList.add('klaar'); };
        // Rustpunt: op het einde, na ALINEAS_PER_RUST alinea's, of waar de inhoud dat vraagt (wachtVoor).
        if (!nz || nz.wachtVoor || sindsRust >= ALINEAS_PER_RUST) return rust();
        // Een beeld waarin je zelf kiest: de tekst gaat pas verder als je gekozen hebt.
        if (keuzeOpen) { keuzeOpen.wachter = () => plan(volgende, 1800); return rust(); }
        // Na een animatie altijd wachten: zo kan je op je gemak kijken, of ze nog eens afspelen.
        if (naAnimatie) return rust();
        const nieuwBeeld = nz.visual && nz.visual !== beeldNaam;
        const pauze = reden === 'klaar' ? 600 : 0;
        plan(volgende, nieuwBeeld ? Math.max(pauze, MIN_BEELD_MS - (Date.now() - beeldSinds)) : pauze);
      };
      annuleer();
      if (reden === 'klaar') door(); else plan(door, leesTijd(lijst[i].tekst));
    };
    function volgende() {
      annuleer();
      stopKijk?.(); stopKijk = null;
      if (!P.blok.isConnected) return;
      verderKnop.classList.remove('wenkt'); inRust = false;
      teStarten?.start?.(); // wie doorspringt, ziet het vorige beeld toch nog bewegen
      teStarten = null;
      i++;
      const z = lijst[i];
      fb.zin = z.id || null;
      if (z.visual && z.visual !== beeldNaam) {
        if (meting.aan) { sluitBeeld(); beeldMeting = { naam: String(typeof z.visual === 'string' ? z.visual : z.visual.type || 'beeld').slice(0, 40), sinds: meting.actiefMs() }; }
        beeldNaam = z.visual;
        teStarten = maakBeeld(z.visual);
        P.zetSlot(teStarten);
        beeldSinds = Date.now();
        keuzeOpen = null;
        if (['keuze', 'manden'].includes(z.visual?.type) || teStarten?.wachtOpKeuze) { // wacht op een keuze; een tik op een knop (of een gelukte opdracht) zet de tekst weer in gang
          const k = { wachter: null }; keuzeOpen = k;
          const verderNaKeuze = () => { if (keuzeOpen !== k) return; keuzeOpen = null; sindsRust = 0; inRust = false; verderKnop.classList.remove('wenkt'); k.wachter?.(); };
          if (teStarten.wachtOpKeuze) teStarten.addEventListener('gekozen', verderNaKeuze);
          else teStarten.addEventListener('click', (e) => { if (e.target.closest('button')) verderNaKeuze(); });
        }
      }
      P.blok.zeg(z, naZin);
      // Drie rustige puntjes achter de zin als er vanzelf nog tekst volgt. Bij de laatste zin, als je eerst op
      // 'Verder' moet tikken of als er eerst een animatie komt, staan ze er niet. Zo heeft elk signaal één betekenis:
      // puntjes = er komt tekst, gouden randje = kijk naar het beeld, 'Verder' licht op = jouw beurt.
      puntjes?.remove(); puntjes = null;
      const nz = lijst[i + 1];
      if (nz && !nz.wachtVoor && !keuzeOpen && !beweegt(teStarten) && sindsRust + 1 < ALINEAS_PER_RUST) {
        puntjes = h('span', { class: 'puntjes', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
        P.blok.ballon.querySelector('.zin:last-child')?.append(puntjes);
      }
    }
    // Stem aan of uit tijdens het lezen: uit = verder op leestijd, aan = de huidige zin opnieuw.
    const weg = speler.opWissel((uit) => {
      if (!P.blok.isConnected) { weg(); return; }
      if (stopKijk) return; // de zin is al uit: na de animatie gaat het vanzelf verder
      annuleer();
      if (uit) naZin('stil');
      else setTimeout(() => { if (!speler.speelt && !speler.gepauzeerd) P.blok.spreek(); }, 0); // al verder gelezen: de huidige zin
    });
    function stopAlles() { annuleer(); if (speler.tussen === tussen) speler.tussen = null; stopKijk?.(); stopKijk = null; weg(); }
    opruimen = stopAlles;
    volgende();
  }

  // Kaarten van een blokje omzetten naar één doorlopende reeks zinnen, met het beeld bij de eerste zin.
  const zinnenVan = (kaarten) => kaarten.flatMap((k) => k.coach.map((z, j) => ({ ...z, visual: j === 0 ? k.visual : undefined })));

  // Een meerkeuzevraag. soort: basis | herkansing | terugblik
  // naAntwoord(juist): meteen bij het controleren, nog voor de speler op Verder tikt.
  function vraag(code, soort, klaar, eigen = null, naAntwoord = null) {
    const v = eigen || L.vragen[code];
    const volgorde = schud(v.opties.map((t, i) => ({ t, juist: i === v.juist })));
    const label = soort === 'herkansing' ? 'Nog eens' : soort === 'terugblik' ? 'Terugblik' : isVerdieping.has(code) ? 'Verdieping' : null;
    const bewaard = { gekozen: null, naAntwoord }; // het antwoord blijft staan als je terugbladert
    scherm((naVerder) => tekenVraag(v, code, soort, volgorde, label, bewaard, naVerder || ((juist) => klaar(juist))), () => klaar(true));
  }
  function tekenVraag(v, code, soort, volgorde, label, bewaard, klaar) {
    const P = pagina({ stemming: 'denkt', klasse: 'vraag-scherm' });
    fb.vraag = String(code).slice(0, 40);
    P.blok.vervang(v.vraag, { stemming: 'denkt', label });
    let gekozen = null;
    const getoondOp = meting.actiefMs();
    const opties = volgorde.map((o, i) => h('button', { class: 'optie', 'aria-pressed': 'false', onclick: () => {
      gekozen = i;
      opties.forEach((b, j) => { b.classList.toggle('gekozen', j === i); b.setAttribute('aria-pressed', String(j === i)); });
      controle.disabled = false;
    } }, h('span', { class: 'bol' }), o.t));
    const punt = h('div', { class: 'punt verborgen' }, svg('ster', 18), '+1 punt');
    const controle = knop('Controleer', () => antwoord(), { disabled: true });
    P.zetSlot(h('div', { class: 'opties', role: 'group' }, opties), punt);
    P.zetKnoppen(controle);

    function antwoord(alGegeven = false) {
      const juist = volgorde[gekozen].juist;
      if (alGegeven) return toonAntwoord(juist);
      bewaard.gekozen = gekozen;
      pogingen[code] = (pogingen[code] || 0) + 1;
      data.bewaarAntwoord({ speler: gebruiker.id, level: L.level, vraag: code, soort, gekozen: volgorde[gekozen].t, juist,
        duur_ms: Math.round(meting.actiefMs() - getoondOp), poging: pogingen[code] });
      if (soort === 'terugblik') { if (juist) st.terugblikJuist++; }
      if (soort === 'basis') { st.basisTotaal++; if (juist) { st.basisJuist++; st.reeks++; } else st.reeks = 0; }
      bewaard.naAntwoord?.(juist);
      toonAntwoord(juist);
    }
    function toonAntwoord(juist) {
      opties.forEach((b, j) => {
        b.disabled = true;
        if (volgorde[j].juist) b.classList.add('juist');
        else if (j === gekozen) b.classList.add('fout');
        b.classList.remove('gekozen');
      });
      P.blok.vervang(`**${juist ? 'Juist!' : 'Mis.'}** ${metBegrippen(v.uitleg)}`, { stemming: juist ? 'blij' : 'bezorgd', label });
      if (soort === 'basis' && juist) punt.classList.remove('verborgen');
      const verder = knop('Verder', () => klaar(juist));
      P.zetKnoppen(verder);
      lichtOpNa(verder, v.uitleg)('stil'); // een uitleg bij een antwoord wordt niet voorgelezen: na de leestijd
    }
    if (bewaard.gekozen !== null) { gekozen = bewaard.gekozen; antwoord(true); }
  }

  // Een blokje: enkel de uitleg. De vragen komen allemaal samen op het einde van het level.
  function blokje(b, klaar) {
    const B = L.blokjes[b];
    st.fase = 2 + b;
    lesPagina(zinnenVan(B.kaarten), klaar);
  }

  function alleBlokjes(klaar, lijst = L.blokjes.map((_, i) => i), vanaf = 0) {
    let i = vanaf;
    const volgende = () => {
      if (i >= lijst.length) return klaar();
      onthoud({ f: 'blok', lijst, i });
      blokje(lijst[i++], volgende);
    };
    volgende();
  }

  // De vragenronde op het einde: alle vragen in de volgorde van de blokjes, dan de foute nog eens
  // (telt niet meer mee). Bij een herhaling: enkel de vragen van
  // de blokjes met fouten, door elkaar, tot ze juist zijn.
  // De stand van de ronde (R) wordt na elk antwoord onthouden, zodat je bij de eerste onbeantwoorde vraag kan verdergaan.
  function vragenRonde(lijst, klaar, bewaard = null) {
    st.fase = 3 + L.blokjes.length;
    const nieuw = () => {
      const basis = lijst.flatMap((b) => L.blokjes[b].vragen.map((code) => ({ b, code })));
      return { deel: 'basis', reeks: st.herhaling ? schud(basis) : basis, i: 0, herkansen: [], h: 0 };
    };
    const R = bewaard || nieuw();
    const bewaar = () => onthoud({ f: 'vragen', R });
    const vragen = () => {
      if (R.i >= R.reeks.length) return herkansingen();
      const { b, code } = R.reeks[R.i];
      bewaar();
      R.i++;
      vraag(code, st.herhaling ? 'herkansing' : 'basis', vragen, null, (juist) => {
        if (!juist) { R.herkansen.push(code); if (!st.herhaling) st.foutBlokjes.add(b); }
        bewaar();
      });
    };
    const herkansingen = () => {
      R.deel = 'herkansing';
      if (R.h >= R.herkansen.length) return klaar();
      const code = R.herkansen[R.h];
      bewaar();
      R.h++;
      vraag(code, 'herkansing', herkansingen, null, (juist) => { if (!juist && st.herhaling) R.herkansen.push(code); bewaar(); });
    };
    if (R.deel === 'herkansing') return herkansingen();
    if (R.i > 0) return vragen();
    bewaar();
    lesPagina([st.herhaling ? null : L.algemeen.vragenIntro].filter(Boolean), vragen);
  }

  // Simulaties van level 2 en verder: de begeleider reageert op wat je doet.
  function simulatie(klaar) {
    const S = L.simulatie;
    if (!S) return klaar();
    if (S.type === 'gsm') return simulatieLevel1(klaar);
    st.fase = 2 + L.blokjes.length;
    scherm((naVerder) => tekenSimulatie(S, naVerder || klaar), klaar);
  }
  function tekenSimulatie(S, klaar) {
    const C = S.coach;
    const P = pagina({ klasse: 'met-sim' });
    fb.sim = S.type;
    const gezegd = new Set();
    const keuzes = []; const simBegin = meting.actiefMs(); // meting: welke afloop of reactie de speler kreeg (vaste sleutels)
    if (!simGemeld.has(S.type)) { simGemeld.add(S.type); data.meld('sim_gestart', { level: L.level, waarde: { sim: S.type } }); }
    // Wat vanzelf gebeurt, onderbreekt de begeleider nooit: het wacht in de rij tot hij uitgesproken is (of tot de leestijd
    // om is als de stem uit staat). Wat de speler zelf doet, krijgt wel meteen een reactie.
    let praat = false, beurt = 0, leest = null, rij = [], uitgesproken = null;
    const zegNu = (z, na) => {
      clearTimeout(leest); rij = []; praat = true;
      const mijn = ++beurt;
      uitgesproken = () => {
        clearTimeout(leest);
        if (mijn !== beurt || !P.blok.isConnected) return;
        const eerst = praat; praat = false;
        if (eerst) na?.(); // niet nog eens als je de zin opnieuw beluistert
        while (!praat && rij.length) rij.shift()();
      };
      const klaarMet = uitgesproken; const naLezen = () => { if (!speler.speelt) klaarMet(); }; // stem intussen aangezet: dan telt het einde van de zin
      P.blok.zeg(z, (r) => {
        if (mijn !== beurt || r === 'gestopt') return;
        if (r === 'klaar') klaarMet(); else { clearTimeout(leest); leest = setTimeout(naLezen, leesTijd(z.tekst)); }
      });
      leestijdNu = leesTijd(z.tekst);
    };
    let leestijdNu = 0;
    // Stem uitgezet terwijl hij sprak: dan geldt de leestijd.
    const weg = speler.opWissel((uit) => {
      if (!P.blok.isConnected) { weg(); return; }
      if (uit && (praat || rij.length)) { clearTimeout(leest); leest = setTimeout(uitgesproken, leestijdNu); }
    });
    opruimen = () => { clearTimeout(leest); rij = []; weg(); };
    const ctx = { geboortejaar: profiel.geboortejaar, zeg: (k, opnieuw = false) => {
      if (!C[k] || !P.blok.isConnected || (!opnieuw && gezegd.has(k))) return;
      if (k !== 'start' && k !== 'afronden' && keuzes.length < 20) keuzes.push(String(k).slice(0, 30));
      gezegd.add(k); zegNu(C[k]);
    } };
    ctx.zodraStil = (doe) => { if (praat || speler.speelt) rij.push(doe); else doe(); };
    ctx.zegStraks = (k, opnieuw) => ctx.zodraStil(() => ctx.zeg(k, opnieuw));
    praat = true; // de begeleider begint zo: wat vanzelf start, wacht daarop
    P.zetSlot(SIMULATIES[S.type](S, ctx));
    const wachtend = rij;
    let afgerond = !C.afronden;
    const verder = knop('Verder', () => {
      if (!afgerond) { afgerond = true; zegNu(C.afronden, () => verder.classList.add('wenkt')); return; }
      data.meld('sim_klaar', { level: L.level, waarde: { sim: S.type, keuzes, duur_s: Math.round((meting.actiefMs() - simBegin) / 1000) } });
      klaar();
    });
    P.zetKnoppen(verder);
    zegNu(C.start); rij.push(...wachtend);
  }

  function simulatieLevel1(klaar) {
    st.fase = 2 + L.blokjes.length;
    scherm((naVerder) => tekenSimulatieLevel1(naVerder || klaar), klaar);
  }
  function tekenSimulatieLevel1(klaar) {
    const C = L.simulatie.coach;
    const P = pagina();
    let wacht;
    // De coach zegt altijd hetzelfde, los van hoe de speler de schuifbalken zet: eerst de opdracht, daarna de uitleg.
    const sim = simulatieGsm(() => {});
    P.zetSlot(sim);
    const simBegin = meting.actiefMs();
    fb.sim = 'gsm';
    if (!simGemeld.has('gsm')) { simGemeld.add('gsm'); data.meld('sim_gestart', { level: L.level, waarde: { sim: 'gsm' } }); }
    // Na de start komt het eerste stukje uitleg vanzelf; elk volgend stukje na 'Verder', zodat de tekst zonder schuiven past.
    const stukjes = [C.uitleg, C.uitleg2, C.afronden].filter(Boolean); let volgende = 0;
    const zegVolgende = () => {
      clearTimeout(wacht);
      verder.classList.remove('wenkt');
      P.blok.zeg(stukjes[volgende++], (r) => { if (r !== 'gestopt') verder.classList.add('wenkt'); });
    };
    const verder = knop('Verder', () => {
      if (volgende < stukjes.length) return zegVolgende();
      data.meld('sim_klaar', { level: L.level, waarde: { sim: 'gsm', keuzes: [], duur_s: Math.round((meting.actiefMs() - simBegin) / 1000) } });
      klaar();
    });
    P.zetKnoppen(verder);
    opruimen = () => clearTimeout(wacht);
    P.blok.zeg(C.start, (r) => { if (r !== 'gestopt' && C.uitleg) wacht = setTimeout(() => { if (P.blok.isConnected && !volgende) zegVolgende(); }, 400); });
  }

  async function afsluiting() {
    st.fase = 4 + L.blokjes.length;
    geenTerug(); // vanaf de badge kan je niet meer terug
    const sterAantal = st.herhalingen > 0 ? 1 : (st.basisJuist === st.basisTotaal ? 3 : 2);
    const rij = {
      speler: gebruiker.id, level: L.level, sterren: sterAantal,
      basis_juist: st.basisJuist, basis_totaal: st.basisTotaal, extra_juist: 0, extra_totaal: 0,
      herhalingen: st.herhalingen, afgewerkt: true, afgewerkt_op: new Date().toISOString(),
    };
    // Een betere score van vroeger blijft staan.
    const vroeger = (await data.laadVoortgang(gebruiker.id).catch(() => [])).find((v) => v.level === L.level);
    if (vroeger && vroeger.sterren > rij.sterren) Object.assign(rij, { sterren: vroeger.sterren, basis_juist: vroeger.basis_juist, basis_totaal: vroeger.basis_totaal });
    // Opnieuw gespeeld: de datum van de eerste keer blijft staan (die telt voor de dagelimiet).
    if (vroeger?.afgewerkt && vroeger.afgewerkt_op) rij.afgewerkt_op = vroeger.afgewerkt_op;
    let bewaard = true;
    if (L.bonus) { data.bewaarBonusAf(gebruiker.id, L.level, rij); bezig.wis(gebruiker.id, L.level); afgesloten = true; meldAfgewerkt(); return afsluitingBonus(); }
    try { await data.bewaarVoortgang(rij); } catch { bewaard = false; }
    afgesloten = bewaard;
    if (bewaard) bezig.wis(gebruiker.id, L.level); // niet bewaard: dan kan je later nog verder vanaf hier
    meldAfgewerkt();

    const P = pagina({ stemming: 'blij' });
    const gedaan = levels.filter((l) => l.afgewerkt || l.level === L.level).length;
    const foutTekst = h('p', { class: 'fout-tekst' }, 'Je resultaat kon nog niet bewaard worden. Zorg voor internet en tik op Verder.');
    P.zetSlot(h('div', { 'data-scrollen': '', style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
      h('div', { class: 'kaart feest', style: { textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'center' } },
        h('div', { style: { fontSize: '36px', lineHeight: 1 } }, toonIcoon(L.badgeIcoon && L.badgeIcoon !== 'mandje' ? L.badgeIcoon : '🧺')),
        profiel.voornaam ? h('b', { class: 'feest-naam' }, `Proficiat, ${profiel.voornaam}!`) : null,
        h('span', { class: 'label' }, 'Badge behaald'), h('h2', {}, L.badge)),
      // Alle badges: wat je al hebt in kleur, wat nog komt in grijs
      h('div', { class: 'kaart badges-overzicht' },
        h('div', { style: { display: 'flex', justifyContent: 'space-between' } }, h('b', {}, 'Jouw badges'), h('span', { class: 'klein' }, `${gedaan} van 16`)),
        h('div', { class: 'badges groot' }, levels.map((l) => {
          const heb = l.afgewerkt || l.level === L.level;
          return h('div', { class: `badge-tegel${heb ? ' heb' : ''}${l.level === L.level ? ' nieuw' : ''}`, title: heb ? l.badge : `Level ${l.level}` },
            h('span', { class: 'badge-icoon', 'aria-hidden': 'true' }, heb ? toonIcoon(l.badgeIcoon || '🏅') : '🔒'),
            h('small', {}, heb ? l.badge : `Level ${l.level}`));
        }))),
      bewaard ? null : foutTekst));
    P.zetKnoppen(knop('Naar het getal', async () => {
      if (!bewaard) { try { await data.bewaarVoortgang(rij); bewaard = true; bezig.wis(gebruiker.id, L.level); foutTekst.remove(); } catch { toast('Nog geen verbinding. Probeer zo meteen opnieuw.'); return; } }
      kraken();
    }));
    P.blok.zeg(L.afsluiting.coach);
  }

  // Bonuslevels: een badge, geen getal en geen kluis. Terug naar het leerpad.
  function afsluitingBonus() {
    st.fase = fasen;
    const P = pagina({ stemming: 'blij' });
    P.zetSlot(h('div', { class: 'kaart feest', style: { textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'center' } },
      h('div', { style: { fontSize: '36px', lineHeight: 1 } }, toonIcoon(L.badgeIcoon || '🏅')),
      profiel.voornaam ? h('b', { class: 'feest-naam' }, `Proficiat, ${profiel.voornaam}!`) : null,
      h('span', { class: 'label' }, 'Badge behaald'), h('h2', { style: { margin: 0 } }, L.badge)));
    P.zetKnoppen(knop('Naar het leerpad', () => naarHuis()));
    P.blok.zeg(L.afsluiting.coach);
  }

  async function kraken() {
    st.fase = fasen - 1;
    geenTerug();
    const code = await data.laadCode(gebruiker.id).catch(() => []);
    const rij = code.find((c) => c.level === L.level);
    if (!rij) { toast('Het getal kon niet geladen worden. Controleer je internet.'); return naarHuis(); }
    const K = L.kraken;
    const P = pagina();
    const aantalVoor = code.filter((c) => c.gekraakt && c.level !== L.level).length;
    const vorig = code.find((c) => c.level === L.level - 1 && c.gekraakt)?.getal ?? 0;
    // Het wiel staat nog op het vorige getal. Ligt dat te dicht bij het nieuwe, dan begint het aan de overkant:
    // zo valt er altijd iets te draaien.
    const afstand = Math.min(Math.abs(vorig - rij.getal), 100 - Math.abs(vorig - rij.getal));
    const wielStart = afstand < 25 ? (rij.getal + 50) % 100 : vorig;
    // Draai het wiel; zodra het op het juiste getal staat, valt de schijf meteen vast.
    const wielBegin = meting.actiefMs();
    const wiel = maakWiel({ start: wielStart, aan: aantalVoor, knoppen: false, doel: rij.getal, onJuist: () => {
      wiel.vergrendel(aantalVoor); // klik, het volgende lampje gaat aan, sprankels
      data.markeerGekraakt(gebruiker.id, L.level);
      data.meld('getal_ontcijferd', { level: L.level, waarde: { duur_s: Math.round((meting.actiefMs() - wielBegin) / 1000) } });
      setTimeout(() => gekraakt(aantalVoor + 1, rij.getal), 1500);
    } });
    P.zetSlot(wiel);
    P.zetKnoppen();
    P.blok.zeg({ ids: [K.voorGetal.id, getalId(rij.getal), K.naGetal?.id].filter(Boolean), tekst: `${K.voorGetal.tekst} **${rij.getal}**.${K.naGetal ? ` ${K.naGetal.tekst}` : ''}` });
  }

  function gekraakt(aantal, getal) {
    st.fase = fasen;
    geenTerug();
    const K = L.kraken;
    // Na level 2 en level 9 eerst de smileyvraag, dan pas verder.
    const naarHuis = async () => { await tevreden.vraag(gebruiker.id, L.level); return terugNaarHuis(); };
    const naarLevel = async (n) => { await tevreden.vraag(gebruiker.id, L.level); return openLevel(n); };
    const P = pagina({ stemming: 'blij' });
    const volgende = levels.find((l) => l.level === L.level + 1);
    if (navigator.vibrate) try { navigator.vibrate([40, 60, 120]); } catch { /* niet overal */ }
    P.zetSlot(h('div', { style: { display: 'flex', flexDirection: 'column', gap: '18px', paddingTop: '8px' } },
      h('h1', { class: 'feest', style: { textAlign: 'center', fontSize: '24px' } }, K.titel),
      maakWiel({ start: getal, aan: aantal, alleenTonen: true })));
    if (L.level >= 16) { // na het laatste getal: de eindtest
      P.zetKnoppen(naarEindtest ? knop('Naar de eindtest', naarEindtest) : h('button', { class: 'knop', disabled: true }, 'De eindtest komt binnenkort'),
        knop('Later', naarHuis, { class: 'knop tweede' }));
    } else {
      // Hoeveel nieuwe levels vandaag, dit level meegeteld (als het vandaag voor het eerst afgewerkt werd).
      const dit = levels.find((l) => l.level === L.level);
      const vandaag = data.vandaagAf(levels, L.level) + (!dit?.afgewerkt || data.opDag(dit.afgewerkt_op) ? 1 : 0);
      const beheerder = profiel.rol === 'beheerder';
      const genoeg = !beheerder && data.dagVol(vandaag);
      const pauze = !beheerder && vandaag > 0 && vandaag % 2 === 0; // na elke twee nieuwe levels op een dag
      if (genoeg) {
        P.zetKnoppen(knop('Naar het leerpad', naarHuis));
        return P.blok.zeg({ ids: [K.naKlik.id, 'alg-genoeg-1'], tekst: `${K.naKlik.tekst} ${VAST_ZIN.genoeg}` });
      }
      if (pauze && volgende?.beschikbaar) {
        P.zetKnoppen(knop('Pauze nemen', () => { meting.knop('pauze_nemen'); return naarHuis(); }), knop('Toch verder', () => { meting.knop('toch_verder'); return naarLevel(volgende.level); }, { class: 'knop tweede' }));
        return P.blok.zeg({ ids: [K.naKlik.id, 'alg-pauze-1'], tekst: `${K.naKlik.tekst} ${VAST_ZIN.pauze}` });
      }
      P.zetKnoppen(volgende?.beschikbaar ? knop('Volgend level', () => { meting.knop('volgend_level'); return naarLevel(volgende.level); })
        : h('button', { class: 'knop', disabled: true }, `Level ${L.level + 1} komt binnenkort`),
      knop('Pauze nemen', () => { meting.knop('pauze_nemen'); return naarHuis(); }, { class: 'knop tweede' }));
    }
    P.blok.zeg(K.naKlik);
  }

  // ---- Het verloop ----
  function startScherm() {
    st.fase = 0;
    scherm((naVerder) => tekenStart(naVerder || (L.opwarmer ? opwarmer : terugblik)), L.opwarmer ? opwarmer : terugblik);
  }
  function tekenStart(verder) {
    const P = pagina();
    P.zetSlot(h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
      h('div', {}, h('h1', {}, L.bonus ? `Bonus ${L.level - 100}` : `Level ${L.level}`), h('p', { class: 'zacht', style: { margin: 0 } }, L.titel)),
      maakBeeld(L.start.visual),
      h('p', { class: 'klein', style: { margin: 0 } }, `Ongeveer ${L.duur} minuten`)));
    // Eén tik is genoeg: de knop toont meteen dat hij gehoord heeft, en een tweede tik doet niets meer.
    const start = knop('Start', (e) => { const b = e.currentTarget; if (b.disabled) return; b.disabled = true; b.classList.remove('wenkt'); b.textContent = 'Even geduld…'; verder(); });
    P.zetKnoppen(start);
    P.blok.zeg(L.start.coach[0], lichtOpNa(start, L.start.coach[0].tekst));
  }

  // De opwarmer: één vraag zonder fout antwoord. Na de keuze praat de begeleider verder op dezelfde pagina.
  function opwarmer() {
    st.fase = 1;
    scherm((naVerder) => tekenOpwarmer(naVerder || (() => alleBlokjes(naBlokjes))), () => alleBlokjes(naBlokjes));
  }
  function tekenOpwarmer(vervolg) {
    const O = L.opwarmer;
    const P = pagina();
    const kies = (k, nieuw) => {
      keuzes.forEach((b) => { b.disabled = true; b.classList.toggle('gekozen', b.dataset.k === k); });
      if (nieuw) {
        st.opwarmer = k;
        data.bewaarAntwoord({ speler: gebruiker.id, level: L.level, vraag: 'opwarmer', soort: 'opwarmer', gekozen: k, juist: null });
      }
      const verder = knop('Verder', vervolg);
      P.zetKnoppen(verder);
      P.blok.zeg(O.coachNa, (r) => { if (r !== 'gestopt') verder.classList.add('wenkt'); });
    };
    const keuzes = O.keuzes.map((k) => h('button', { class: 'optie', onclick: () => kies(k, true), 'data-k': k }, h('span', { class: 'bol' }), k));
    P.zetSlot(h('div', { class: 'kaart' }, h('b', {}, O.vraag)), h('div', { class: 'opties' }, keuzes));
    if (st.opwarmer) return kies(st.opwarmer, false);
    P.zetKnoppen(h('p', { class: 'klein', style: { margin: 0, textAlign: 'center' } }, 'Kies een antwoord.'));
    P.blok.zeg(O.coachVoor);
  }

  // Een vraag uit een vorig level: zinnen die naar dat level verwijzen (de schuifbalken, 'later meer') vallen weg.
  const zonderVerwijzing = (t) => t.replace(/; daarover later meer/g, '')
    .split(/(?<=[.!?])\s+/).filter((z) => !/schuifbalk|in dit level|simulatie|later nog uit|later meer|in level \d/i.test(z)).join(' ');

  // Terugblik (level 2 en verder): 2 vragen uit eerdere levels, die niet meetellen.
  // Eén uit het vorige level en één uit een ouder level, zodat oudere leerstof terugkomt.
  // De herhaling bij de start: vanaf level 4 drie vragen, anders twee. Eén uit het vorige level, de rest uit
  // de oudere levels die tot nu toe het minst herhaald werden, zodat elk level evenveel terugkomt.
  // Binnen een level: eerst wat je eerder fout had, dan wat je het langst niet zag. Telt niet mee voor de score.
  async function terugblik() {
    st.fase = 1;
    const { pool, historiek } = await terugblikData;
    // Per vraag: hoe vaak herhaald, wanneer laatst gezien (volgnummer) en of het laatste antwoord fout was.
    const info = {}; const perLevel = {};
    historiek.forEach((r, k) => {
      const sleutel = r.soort === 'terugblik' ? r.vraag : `L${r.level}-${r.vraag}`;
      const i = (info[sleutel] ||= { herhaald: 0, laatst: -1, fout: false });
      i.laatst = k; if (r.juist !== null && r.juist !== undefined) i.fout = r.juist === false;
      if (r.soort === 'terugblik') { i.herhaald++; const n = Number(r.vraag.slice(1).split('-')[0]); perLevel[n] = (perLevel[n] || 0) + 1; }
    });
    const gezien = (q) => info[q.sleutel] || { herhaald: 0, laatst: -1, fout: false };
    const kiesUit = (lijst) => { // fout eerst, dan minst herhaald, dan het langst geleden gezien; gelijk = toeval
      const r = lijst.map((q) => ({ q, t: Math.random() }));
      r.sort((x, y) => (gezien(y.q).fout - gezien(x.q).fout) || (gezien(x.q).herhaald - gezien(y.q).herhaald) || (gezien(x.q).laatst - gezien(y.q).laatst) || (x.t - y.t));
      return r[0]?.q;
    };
    const aantal = L.bonus || L.level >= 4 ? 3 : 2;
    const vorig = L.bonus ? 16 : L.level - 1;
    const gekozen = [];
    const neem = (q) => { if (!q) return; gekozen.push(q); perLevel[q.n] = (perLevel[q.n] || 0) + 1; };
    neem(kiesUit(pool.filter((q) => q.n === vorig)));
    while (gekozen.length < aantal) {
      const vrij = pool.filter((q) => !gekozen.includes(q));
      if (!vrij.length) break;
      const ouder = vrij.filter((q) => q.n < vorig);
      const bron = ouder.length ? ouder : vrij;
      const levelsHier = [...new Set(bron.map((q) => q.n))].filter((n) => !gekozen.some((g) => g.n === n) || bron.every((q) => gekozen.some((g) => g.n === q.n)));
      const minst = Math.min(...levelsHier.map((n) => perLevel[n] || 0));
      const kandidaten = levelsHier.filter((n) => (perLevel[n] || 0) === minst);
      const n = kandidaten[Math.floor(Math.random() * kandidaten.length)];
      neem(kiesUit(bron.filter((q) => q.n === n)));
    }
    const vragen = schud(gekozen);
    let i = 0;
    const volgende = () => {
      if (i >= vragen.length) return alleBlokjes(naBlokjes);
      const q = vragen[i++];
      vraag(q.sleutel, 'terugblik', volgende, { ...q.v, uitleg: zonderVerwijzing(q.v.uitleg) });
    };
    lesPagina([L.terugblik], volgende);
  }

  // Na de uitleg: de simulatie, dan de vragenronde. Te weinig juist: de blokjes met fouten nog eens, dan hun vragen.
  function naBlokjes() {
    onthoud({ f: 'sim' });
    simulatie(() => vragenRonde(L.blokjes.map((_, b) => b), naVragen));
  }
  function naVragen() {
    if (!st.herhaling && !geslaagd(st.basisJuist, st.basisTotaal)) {
      st.herhaling = true; st.herhalingen = 1;
      const fout = [...st.foutBlokjes].sort((a, b) => a - b);
      return lesPagina([L.algemeen.herhaling], () => alleBlokjes(() => vragenRonde(fout, afsluiting), fout));
    }
    afsluiting();
  }

  // De vragen voor de herhaling worden al geladen terwijl het startscherm openstaat, allemaal tegelijk,
  // zodat "Start" meteen reageert.
  const terugblikData = (async () => {
    if (hervatStand) return { pool: [], historiek: [] }; // de herhaling is dan al voorbij
    const levels = await Promise.all(Array.from({ length: L.bonus ? 16 : Math.max(0, L.level - 1) }, (_, k) =>
      fetch(`content/level${k + 1}.json`).then((r) => r.json()).catch(() => null))); // offline: dan minder keuze
    const pool = [];
    levels.forEach((inh, k) => {
      if (!inh) return;
      for (const [c, v] of Object.entries(inh.vragen)) pool.push({ n: k + 1, c, v, sleutel: `L${k + 1}-${c}` });
    });
    const historiek = await data.laadAntwoorden(gebruiker.id).catch(() => []);
    return { pool, historiek };
  })();
  // Verdergaan waar de speler zat, of van het begin.
  function verdergaan({ punt }) {
    if (punt.f === 'vragen') return vragenRonde([], naVragen, punt.R);
    if (punt.f === 'sim') return naBlokjes();
    alleBlokjes(st.herhaling ? () => vragenRonde(punt.lijst, afsluiting) : naBlokjes, punt.lijst, punt.i);
  }
  if (hervatStand) verdergaan(hervatStand); else startScherm();
}
