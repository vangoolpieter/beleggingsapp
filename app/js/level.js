// De motor van een level: uitleg in blokjes, vragen met score, simulatie, afsluiting en het getal kraken.
// Elk scherm heeft dezelfde opbouw, zodat niets verspringt: bovenaan de voortgang, dan de begeleider met een
// tekstballon van vaste grootte, dan een vak voor het beeld of de vraag (dat krimpt mee tot alles op één scherm past),
// en onderaan de knop.
import { h, toon, begeleiderBlok, stemKnop, svg, sterren, schud, toast, toonIcoon } from './ui.js';
import { beeld, simulatieGsm } from './visuals.js';
import { bouwBeeld } from './bouwstenen.js';
import { SIMULATIES, EXTRA_BEELDEN } from './simulaties.js';
import { speler, getalId } from './audio.js';
import { maakWiel } from './wiel.js';
import * as data from './data.js';

const geslaagd = (juist, totaal) => totaal === 0 || juist / totaal >= 0.8 || (totaal === 4 && juist >= 3);
// Hoe lang iemand ongeveer nodig heeft om een zin te lezen als de stem uit staat.
const leesTijd = (tekst) => Math.max(2500, (String(tekst).split(/\s+/).length / 2.6) * 1000);
// Rustpunten: na zoveel alinea's wacht de tekst op "Verder". Een nieuw beeld komt pas als het vorige
// minstens zo lang te zien was, zodat zijn animatie kon afspelen.
const ALINEAS_PER_RUST = 3;
const MIN_BEELD_MS = 4000;

// Het vak voor het beeld krimpt mee als het scherm te klein is, zodat je niet hoeft te scrollen.
export function pasIn(slot) {
  const binnen = slot.firstElementChild;
  if (!binnen) return;
  const meet = () => {
    if (!binnen.isConnected) { ro.disconnect(); return; }
    const plaats = slot.clientHeight, nodig = binnen.scrollHeight;
    // Lange overzichten (zoals de afsluiting) schalen niet: daar scroll je, zodat de tekst leesbaar blijft.
    const s = nodig > plaats && !binnen.querySelector('[data-scrollen]') ? Math.max(0.62, plaats / nodig) : 1;
    binnen.style.transform = s < 1 ? `scale(${s.toFixed(3)})` : '';
    slot.classList.toggle('scrolt', nodig * s > plaats + 1);
  };
  const ro = new ResizeObserver(() => requestAnimationFrame(meet));
  ro.observe(slot); ro.observe(binnen);
  meet();
}

export async function speelLevel({ inhoud, profiel, gebruiker, levels, naarHuis, naarLevel, naarEindtest }) {
  const L = inhoud;
  const st = {
    fase: 0, opwarmer: null,
    verdiepingVanaf: profiel.niveau === 'verdieping' ? 0 : Infinity,
    reeks: 0, extraIntroGezegd: false,
    basisJuist: 0, basisTotaal: 0, extraJuist: 0, extraTotaal: 0,
    foutBlokjes: new Set(), herhaling: false, herhalingen: 0, terugblikJuist: 0,
  };
  const fasen = L.blokjes.length + 6; // start, opwarmer, blokjes, simulatie, vragen, afsluiting, getal
  const verdiepingAan = (b) => b >= st.verdiepingVanaf;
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
    speler.stop();
    toonPositie(positie - 1);
  }
  const geenTerug = () => { geschiedenis.length = 0; positie = -1; };
  // Voorlopig, om te testen: de beheerder kan ook vooruit, zonder elk scherm volledig te doorlopen.
  const magVooruit = profiel.rol === 'beheerder';
  const kanVooruit = () => magVooruit && positie >= 0 && (positie < geschiedenis.length - 1 || !!geschiedenis[positie]?.verder);
  function vooruit() {
    if (!kanVooruit()) return;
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
      stemKnop()),
    h('span', { class: 'levelnaam' }, `Level ${L.level} · ${L.titel}`));

  function stoppen() {
    const wasGepauzeerd = speler.gepauzeerd;
    speler.pauzeer();
    if (confirm('Wil je stoppen? Je begint dit level dan later opnieuw.')) { speler.stop(); opruimen?.(); naarHuis(); }
    else if (!wasGepauzeerd && !speler.hervat() && !speler.gepauzeerd && !speler.speelt) hervat?.();
  }

  // Eén scherm met de vaste opbouw.
  function pagina({ stemming = 'neutraal', klasse = '' } = {}) {
    opruimen?.(); opruimen = null; hervat = null;
    const blok = begeleiderBlok(profiel, '', { stemming, vast: true });
    const slot = h('div', { class: 'slot' });
    const knoppen = h('div', { class: 'knoppen' });
    const main = h('main', { class: `scherm les ${klasse}` }, levelKop(), blok, slot, knoppen);
    veegTerug(main);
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
  const knop = (tekst, onclick, extra = {}) => h('button', { class: 'knop', onclick, ...extra }, tekst);

  // Van links naar rechts vegen = een scherm terug. Niet op schuifbalken, het wiel of een simulatie.
  function veegTerug(el) {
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
    let sindsRust = 0; let beeldSinds = Date.now(); let keuzeOpen = null; // keuzeOpen: een beeld waarin je nog moet kiezen
    const verderKnop = knop('Verder', () => {
      sindsRust = 0; keuzeOpen = null;
      if (i < lijst.length - 1) volgende();
      else { stopAlles(); klaar(); }
    });
    P.zetKnoppen(verderKnop);
    const naZin = (reden) => {
      if (reden === 'gestopt' || !P.blok.isConnected) return;
      const door = () => {
        if (teStarten?.start) { teStarten.start(); beeldSinds = Date.now(); }
        teStarten = null;
        sindsRust++;
        const nz = lijst[i + 1];
        const rust = () => verderKnop.classList.add('wenkt');
        // Rustpunt: op het einde, na ALINEAS_PER_RUST alinea's, of waar de inhoud dat vraagt (wachtVoor).
        if (!nz || nz.wachtVoor || sindsRust >= ALINEAS_PER_RUST) return rust();
        // Een beeld waarin je zelf kiest: de tekst gaat pas verder als je gekozen hebt.
        if (keuzeOpen) { keuzeOpen.wachter = () => { wacht = setTimeout(volgende, 1800); }; return rust(); }
        const nieuwBeeld = nz.visual && nz.visual !== beeldNaam;
        const pauze = reden === 'klaar' ? 600 : 0;
        wacht = setTimeout(volgende, nieuwBeeld ? Math.max(pauze, MIN_BEELD_MS - (Date.now() - beeldSinds)) : pauze);
      };
      clearTimeout(wacht);
      if (reden === 'klaar') door(); else wacht = setTimeout(door, leesTijd(lijst[i].tekst));
    };
    function volgende() {
      clearTimeout(wacht);
      if (!P.blok.isConnected) return;
      verderKnop.classList.remove('wenkt');
      teStarten?.start?.(); // wie doorspringt, ziet het vorige beeld toch nog bewegen
      teStarten = null;
      i++;
      const z = lijst[i];
      if (z.visual && z.visual !== beeldNaam) {
        beeldNaam = z.visual;
        teStarten = maakBeeld(z.visual);
        P.zetSlot(teStarten);
        beeldSinds = Date.now();
        keuzeOpen = null;
        if (['keuze', 'manden'].includes(z.visual?.type)) { // wacht op een keuze; een tik op een knop zet de tekst weer in gang
          const k = { wachter: null }; keuzeOpen = k;
          teStarten.addEventListener('click', (e) => {
            if (!e.target.closest('button') || keuzeOpen !== k) return;
            keuzeOpen = null; sindsRust = 0; verderKnop.classList.remove('wenkt');
            k.wachter?.();
          });
        }
      }
      P.blok.zeg(z, naZin);
    }
    // Stem aan of uit tijdens het lezen: uit = verder op leestijd, aan = de huidige zin opnieuw.
    const weg = speler.opWissel((uit) => {
      if (!P.blok.isConnected) { weg(); return; }
      clearTimeout(wacht);
      if (uit) naZin('stil');
      else setTimeout(() => { if (!speler.speelt && !speler.gepauzeerd) P.blok.spreek(); }, 0); // al verder gelezen: de huidige zin
    });
    function stopAlles() { clearTimeout(wacht); weg(); }
    opruimen = stopAlles;
    volgende();
  }

  // Kaarten van een blokje omzetten naar één doorlopende reeks zinnen, met het beeld bij de eerste zin.
  const zinnenVan = (kaarten, metVerdieping) => kaarten.flatMap((k) => {
    const coach = k.coach.filter((z) => !z.verdieping || metVerdieping);
    return coach.map((z, j) => ({ ...z, visual: j === 0 ? k.visual : undefined }));
  });

  // Een meerkeuzevraag. soort: basis | extra | herkansing
  function vraag(code, soort, klaar, eigen = null) {
    const v = eigen || L.vragen[code];
    const volgorde = schud(v.opties.map((t, i) => ({ t, juist: i === v.juist })));
    const label = soort === 'extra' ? 'Extra' : soort === 'herkansing' ? 'Nog eens' : soort === 'terugblik' ? 'Terugblik' : null;
    const bewaard = { gekozen: null }; // het antwoord blijft staan als je terugbladert
    scherm((naVerder) => tekenVraag(v, code, soort, volgorde, label, bewaard, naVerder || ((juist) => klaar(juist))), () => klaar(true));
  }
  function tekenVraag(v, code, soort, volgorde, label, bewaard, klaar) {
    const P = pagina({ stemming: 'denkt', klasse: 'vraag-scherm' });
    P.blok.vervang(v.vraag, { stemming: 'denkt', label });
    let gekozen = null;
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
      data.bewaarAntwoord({ speler: gebruiker.id, level: L.level, vraag: code, soort, gekozen: volgorde[gekozen].t, juist });
      if (soort === 'terugblik') { if (juist) st.terugblikJuist++; }
      if (soort === 'basis') { st.basisTotaal++; if (juist) { st.basisJuist++; st.reeks++; } else st.reeks = 0; }
      if (soort === 'extra') { st.extraTotaal++; if (juist) st.extraJuist++; }
      toonAntwoord(juist);
    }
    function toonAntwoord(juist) {
      opties.forEach((b, j) => {
        b.disabled = true;
        if (volgorde[j].juist) b.classList.add('juist');
        else if (j === gekozen) b.classList.add('fout');
        b.classList.remove('gekozen');
      });
      P.blok.vervang(`**${juist ? 'Juist!' : 'Niet helemaal.'}** ${v.uitleg}`, { stemming: juist ? 'blij' : 'bezorgd', label });
      if (soort === 'basis' && juist) punt.classList.remove('verborgen');
      P.zetKnoppen(knop('Verder', () => klaar(juist)));
    }
    if (bewaard.gekozen !== null) { gekozen = bewaard.gekozen; antwoord(true); }
  }

  // Een blokje: enkel de uitleg. De vragen komen allemaal samen op het einde van het level.
  function blokje(b, klaar) {
    const B = L.blokjes[b];
    st.fase = 2 + b;
    const metVerdieping = verdiepingAan(b);
    if (B.enkelVerdieping && !metVerdieping) return klaar(); // blokje enkel voor de verdieping
    lesPagina(zinnenVan(B.kaarten, metVerdieping), klaar);
  }

  function alleBlokjes(klaar, lijst = L.blokjes.map((_, i) => i)) {
    let i = 0;
    const volgende = () => { if (i >= lijst.length) return klaar(); blokje(lijst[i++], volgende); };
    volgende();
  }

  // De vragenronde op het einde: eerst alle basisvragen in de volgorde van de blokjes, dan de foute nog eens
  // (telt niet meer mee), en in de verdieping daarna de extra vragen. Bij een herhaling: enkel de vragen van
  // de blokjes met fouten, door elkaar, tot ze juist zijn.
  function vragenRonde(lijst, klaar) {
    st.fase = 3 + L.blokjes.length;
    const telt = (b) => !L.blokjes[b].enkelVerdieping || verdiepingAan(b);
    const basis = lijst.filter(telt).flatMap((b) => L.blokjes[b].vragen.map((code) => ({ b, code })));
    const reeks = st.herhaling ? schud(basis) : basis;
    const herkansen = [];
    let i = 0;
    const vragen = () => {
      if (i >= reeks.length) return herkansingen();
      const { b, code } = reeks[i++];
      vraag(code, st.herhaling ? 'herkansing' : 'basis', (juist) => {
        if (!juist) { herkansen.push(code); if (!st.herhaling) st.foutBlokjes.add(b); }
        vragen();
      });
    };
    let h = 0;
    const herkansingen = () => {
      if (h >= herkansen.length) return extra();
      const code = herkansen[h++];
      vraag(code, 'herkansing', (juist) => { if (!juist && st.herhaling) herkansen.push(code); herkansingen(); });
    };
    const extra = () => {
      if (st.herhaling) return klaar();
      const lijstV = lijst.filter((b) => verdiepingAan(b)).flatMap((b) => L.blokjes[b].extra || []);
      if (!lijstV.length) return klaar();
      let k = 0;
      const stel = () => { if (k >= lijstV.length) return klaar(); vraag(lijstV[k++], 'extra', stel); };
      lesPagina([L.algemeen.extraIntro], stel);
    };
    lesPagina([st.herhaling ? null : L.algemeen.vragenIntro].filter(Boolean), vragen);
  }

  // Simulaties van level 2 en verder: de begeleider reageert op wat je doet.
  function simulatie(klaar) {
    const S = L.simulatie;
    const metVerdieping = verdiepingAan(L.blokjes.length);
    if (!S || (S.enkelVerdieping && !metVerdieping)) return klaar();
    if (S.type === 'gsm') return simulatieLevel1(klaar);
    st.fase = 2 + L.blokjes.length;
    scherm((naVerder) => tekenSimulatie(S, metVerdieping, naVerder || klaar), klaar);
  }
  function tekenSimulatie(S, metVerdieping, klaar) {
    const C = S.coach;
    const P = pagina({ klasse: 'met-sim' });
    const gezegd = new Set();
    const ctx = { verdieping: metVerdieping, geboortejaar: profiel.geboortejaar, zeg: (k, opnieuw = false) => {
      if (!C[k] || !P.blok.isConnected || (!opnieuw && gezegd.has(k))) return;
      gezegd.add(k); P.blok.zeg(C[k]);
    } };
    P.zetSlot(SIMULATIES[S.type](S, ctx));
    let afgerond = !C.afronden;
    const verder = knop('Verder', () => {
      if (!afgerond) { afgerond = true; P.blok.zeg(C.afronden, (r) => { if (r !== 'gestopt') verder.classList.add('wenkt'); }); return; }
      klaar();
    });
    P.zetKnoppen(verder);
    P.blok.zeg(C.start);
  }

  function simulatieLevel1(klaar) {
    st.fase = 2 + L.blokjes.length;
    scherm((naVerder) => tekenSimulatieLevel1(naVerder || klaar), klaar);
  }
  function tekenSimulatieLevel1(klaar) {
    const C = L.simulatie.coach;
    const P = pagina();
    let laatst = 'start';
    let wacht;
    const sim = simulatieGsm((t) => {
      let sleutel;
      if (t.rente === t.inflatie) sleutel = 'renteGelijk';
      else if (t.inflatie >= 10 && t.rente < t.inflatie) sleutel = 'inflatieTien';
      else sleutel = t.rente < t.inflatie ? 'renteLager' : 'renteHoger';
      if (laatst === 'start' && t.rente === 1 && t.inflatie === 3 && t.jaren === 1) return; // de beginstand
      if (sleutel === laatst) return;
      clearTimeout(wacht);
      wacht = setTimeout(() => { if (!P.blok.isConnected) return; laatst = sleutel; P.blok.zeg(C[sleutel]); }, 600);
    });
    P.zetSlot(sim);
    let afgerond = false;
    const verder = knop('Verder', () => {
      clearTimeout(wacht);
      if (!afgerond) {
        afgerond = true;
        P.blok.zeg(C.afronden, (r) => { if (r !== 'gestopt') verder.classList.add('wenkt'); });
        return;
      }
      klaar();
    });
    P.zetKnoppen(verder);
    opruimen = () => clearTimeout(wacht);
    P.blok.zeg(C.start);
  }

  async function afsluiting() {
    st.fase = 4 + L.blokjes.length;
    geenTerug(); // vanaf de badge kan je niet meer terug
    const sterAantal = st.herhalingen > 0 ? 1 : (st.basisJuist === st.basisTotaal ? 3 : 2);
    const rij = {
      speler: gebruiker.id, level: L.level, sterren: sterAantal,
      basis_juist: st.basisJuist, basis_totaal: st.basisTotaal, extra_juist: st.extraJuist, extra_totaal: st.extraTotaal,
      herhalingen: st.herhalingen, afgewerkt: true, afgewerkt_op: new Date().toISOString(),
    };
    // Een betere score van vroeger blijft staan.
    const vroeger = (await data.laadVoortgang(gebruiker.id).catch(() => [])).find((v) => v.level === L.level);
    if (vroeger && vroeger.sterren > rij.sterren) Object.assign(rij, { sterren: vroeger.sterren, basis_juist: vroeger.basis_juist, basis_totaal: vroeger.basis_totaal });
    let bewaard = true;
    try { await data.bewaarVoortgang(rij); } catch { bewaard = false; }

    const P = pagina({ stemming: 'blij' });
    const extraLaag = st.extraTotaal && st.extraJuist < st.extraTotaal / 2;
    const gedaan = levels.filter((l) => l.afgewerkt || l.level === L.level).length;
    const foutTekst = h('p', { class: 'fout-tekst' }, 'Je resultaat kon nog niet bewaard worden. Zorg voor internet en tik op Verder.');
    P.zetSlot(h('div', { 'data-scrollen': '', style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
      h('div', { class: 'kaart feest', style: { textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'center' } },
        h('div', { style: { fontSize: '36px', lineHeight: 1 } }, toonIcoon(L.badgeIcoon && L.badgeIcoon !== 'mandje' ? L.badgeIcoon : '🧺')),
        profiel.voornaam ? h('b', { class: 'feest-naam' }, `Proficiat, ${profiel.voornaam}!`) : null,
        h('span', { class: 'label' }, 'Badge behaald'), h('h2', {}, L.badge)),
      st.extraTotaal ? h('p', { class: 'zacht', style: { margin: 0, textAlign: 'center' } }, `Extra vragen: ${st.extraJuist} van ${st.extraTotaal} juist`) : null,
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
      if (!bewaard) { try { await data.bewaarVoortgang(rij); bewaard = true; foutTekst.remove(); } catch { toast('Nog geen verbinding. Probeer zo meteen opnieuw.'); return; } }
      if (extraLaag) lesPagina([L.algemeen.extraLaag], kraken); else kraken();
    }));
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
    const vorig = code.find((c) => c.level === L.level - 1 && c.gekraakt)?.getal ?? 0; // het wiel staat nog op het vorige getal
    // Draai het wiel; zodra het op het juiste getal staat, valt de schijf meteen vast.
    const wiel = maakWiel({ start: vorig, aan: aantalVoor, knoppen: false, doel: rij.getal, onJuist: () => {
      wiel.vergrendel(aantalVoor); // klik, het volgende lampje gaat aan, sprankels
      data.markeerGekraakt(gebruiker.id, L.level);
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
    const P = pagina({ stemming: 'blij' });
    const volgende = levels.find((l) => l.level === L.level + 1);
    if (navigator.vibrate) try { navigator.vibrate([40, 60, 120]); } catch { /* niet overal */ }
    P.zetSlot(h('div', { style: { display: 'flex', flexDirection: 'column', gap: '18px', paddingTop: '8px' } },
      h('h1', { class: 'feest', style: { textAlign: 'center', fontSize: '24px' } }, K.titel),
      maakWiel({ start: getal, aan: aantal, alleenTonen: true })));
    if (L.level >= 16) { // na het laatste getal: de eindtest
      P.zetKnoppen(naarEindtest ? knop('Naar de eindtest', naarEindtest) : h('button', { class: 'knop', disabled: true }, 'De eindtest komt binnenkort'),
        h('button', { class: 'knop tweede', onclick: naarHuis }, 'Later'));
    } else {
      P.zetKnoppen(volgende?.beschikbaar ? knop('Volgend level', () => naarLevel(volgende.level))
        : h('button', { class: 'knop', disabled: true }, `Level ${L.level + 1} komt binnenkort`),
      h('button', { class: 'knop tweede', onclick: naarHuis }, 'Pauze nemen'));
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
      h('div', {}, h('h1', {}, `Level ${L.level}`), h('p', { class: 'zacht', style: { margin: 0 } }, L.titel)),
      maakBeeld(L.start.visual),
      h('p', { class: 'klein', style: { margin: 0 } }, `Ongeveer ${L.duur[profiel.niveau === 'verdieping' ? 'verdieping' : 'basis']} minuten`)));
    P.zetKnoppen(knop('Start', verder));
    P.blok.zeg(L.start.coach[0]);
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
  // Binnen een level: eerst wat je eerder fout had, dan wat je het langst niet zag. Wie de verdieping volgt,
  // kan ook verdiepingsvragen krijgen. Telt niet mee voor de score.
  async function terugblik() {
    st.fase = 1;
    const metV = profiel.niveau === 'verdieping';
    const pool = [];
    for (let n = 1; n < L.level; n++) {
      try {
        const inh = await fetch(`content/level${n}.json`).then((r) => r.json());
        for (const [c, v] of Object.entries(inh.vragen)) if (c.startsWith('B') || (metV && c.startsWith('V'))) pool.push({ n, c, v, sleutel: `L${n}-${c}` });
      } catch { /* offline: dan minder keuze */ }
    }
    const historiek = await data.laadAntwoorden(gebruiker.id).catch(() => []);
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
    const aantal = L.level >= 4 ? 3 : 2;
    const gekozen = [];
    const neem = (q) => { if (!q) return; gekozen.push(q); perLevel[q.n] = (perLevel[q.n] || 0) + 1; };
    neem(kiesUit(pool.filter((q) => q.n === L.level - 1)));
    while (gekozen.length < aantal) {
      const vrij = pool.filter((q) => !gekozen.includes(q));
      if (!vrij.length) break;
      const ouder = vrij.filter((q) => q.n < L.level - 1);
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

  startScherm();
}
