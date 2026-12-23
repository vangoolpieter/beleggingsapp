// De motor van een level: uitleg in blokjes, vragen met score, simulatie, afsluiting en het getal kraken.
import { h, toon, begeleiderBlok, svg, sterren, schud, toast } from './ui.js';
import { beeld, simulatieMandje } from './visuals.js';
import { speler, getalId } from './audio.js';
import { maakWiel, lampjes } from './wiel.js';
import * as data from './data.js';

const geslaagd = (juist, totaal) => totaal === 0 || juist / totaal >= 0.8 || (totaal === 4 && juist >= 3);

export async function speelLevel({ inhoud, profiel, gebruiker, levels, naarHuis, naarLevel }) {
  const L = inhoud;
  const st = {
    fase: 0, opwarmer: null,
    verdiepingVanaf: profiel.niveau === 'verdieping' ? 0 : Infinity,
    reeks: 0, extraIntroGezegd: false,
    basisJuist: 0, basisTotaal: 0, extraJuist: 0, extraTotaal: 0,
    foutBlokjes: new Set(), herhaling: false, herhalingen: 0,
  };
  const fasen = 3 + L.blokjes.length + 2; // start, opwarmer, blokjes, simulatie, afsluiting, getal
  const verdiepingAan = (b) => b >= st.verdiepingVanaf;

  const levelKop = () => h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
    h('div', { class: 'levelkop' },
      h('button', { class: 'sluit', 'aria-label': 'Level stoppen', onclick: stoppen }, svg('sluit', 18)),
      h('div', { class: 'balkjes', 'aria-hidden': 'true' }, Array.from({ length: fasen }, (_, i) => h('i', { class: i <= st.fase ? 'aan' : '' }))),
      h('span', { class: 'levelnaam' }, `${Math.min(st.fase + 1, fasen)}/${fasen}`)),
    h('span', { class: 'levelnaam' }, `Level ${L.level} · ${L.titel}`));

  function stoppen() {
    speler.stop();
    if (confirm('Wil je stoppen? Je begint dit level dan later opnieuw.')) naarHuis();
  }

  // Eén scherm: kop, inhoud, knoppen onderaan. Spreekt de begeleider meteen.
  function scherm(inhoudEl, knoppen, ballon) {
    toon(h('main', { class: 'scherm' }, levelKop(), inhoudEl, h('div', { class: 'duw-onder' }, knoppen)));
    ballon?.spreek?.();
  }
  const knop = (tekst, onclick, extra = {}) => h('button', { class: 'knop', onclick, ...extra }, tekst);

  // Een reeks zinnen bij één beeld: het beeld blijft staan, de tekstballon schuift door.
  function uitleg(visual, zinnen, klaar) {
    const lijst = zinnen.filter(Boolean);
    let i = 0;
    const beeldEl = visual ? beeld(visual, { opwarmer: st.opwarmer }) : null;
    const toonZin = () => {
      const z = lijst[i];
      const ballon = begeleiderBlok(profiel, z.tekst, { audioIds: [z.id] });
      if (z.verdieping) ballon.querySelector('.ballon').prepend(h('span', { class: 'extra-label', style: { display: 'inline-block', marginBottom: '6px' } }, 'Verdieping'), h('br'));
      const laatste = i === lijst.length - 1;
      scherm(h('div', { style: { display: 'flex', flexDirection: 'column', gap: '14px' } }, ballon, beeldEl),
        knop('Verder', () => { if (laatste) klaar(); else { i++; toonZin(); } }), ballon);
    };
    if (!lijst.length) klaar(); else toonZin();
  }

  // Een meerkeuzevraag. soort: basis | extra | herkansing
  function vraag(code, soort, klaar) {
    const v = L.vragen[code];
    const volgorde = schud(v.opties.map((t, i) => ({ t, juist: i === v.juist })));
    let gekozen = null;
    const intro = soort === 'herkansing' ? L.algemeen.herkansing : null;
    const ballon = begeleiderBlok(profiel, v.vraag, { stemming: 'denkt', audioIds: [] });
    const opties = volgorde.map((o, i) => h('button', { class: 'optie', 'aria-pressed': 'false', onclick: () => {
      gekozen = i;
      opties.forEach((b, j) => { b.classList.toggle('gekozen', j === i); b.setAttribute('aria-pressed', String(j === i)); });
      controle.disabled = false;
    } }, h('span', { class: 'bol' }), o.t));
    const controle = knop('Controleer', () => antwoord(), { disabled: true });
    scherm(h('div', { style: { display: 'flex', flexDirection: 'column', gap: '14px' } },
      soort === 'extra' ? h('span', { class: 'extra-label' }, 'Extra') : null,
      intro ? h('p', { class: 'klein', style: { margin: 0 } }, intro.tekst) : null,
      ballon, h('div', { class: 'opties', role: 'group' }, opties)), controle);

    function antwoord() {
      const juist = volgorde[gekozen].juist;
      data.bewaarAntwoord({ speler: gebruiker.id, level: L.level, vraag: code, soort, gekozen: volgorde[gekozen].t, juist });
      if (soort === 'basis') { st.basisTotaal++; if (juist) { st.basisJuist++; st.reeks++; } else st.reeks = 0; }
      if (soort === 'extra') { st.extraTotaal++; if (juist) st.extraJuist++; }
      opties.forEach((b, j) => {
        b.disabled = true;
        if (volgorde[j].juist) b.classList.add('juist');
        else if (j === gekozen) b.classList.add('fout');
        b.classList.remove('gekozen');
      });
      const reactie = begeleiderBlok(profiel, juist ? 'Juist!' : 'Niet helemaal.', { stemming: juist ? 'blij' : 'bezorgd', metKnop: false });
      const uitlegEl = h('div', { class: 'kaart uitleg' }, h('h3', {}, 'Waarom?'), h('span', {}, v.uitleg));
      const punt = soort === 'basis' && juist ? h('div', { class: 'punt' }, svg('ster', 18), '+1 punt') : null;
      scherm(h('div', { style: { display: 'flex', flexDirection: 'column', gap: '14px' } },
        soort === 'extra' ? h('span', { class: 'extra-label' }, 'Extra') : null,
        reactie, h('div', { class: 'opties' }, opties), uitlegEl, punt),
      knop('Verder', () => klaar(juist)));
    }
  }

  // Een blokje: uitleg, dan de vragen; foute basisvragen komen op het einde nog eens terug.
  function blokje(b, klaar) {
    const B = L.blokjes[b];
    st.fase = 2 + b;
    const metVerdieping = verdiepingAan(b);
    const kaarten = B.kaarten.map((k) => ({ visual: k.visual, coach: k.coach.filter((z) => !z.verdieping || metVerdieping) }));
    const herkansen = [];
    let ki = 0;
    const volgendeKaart = () => {
      if (ki >= kaarten.length) return vragen();
      const k = kaarten[ki++];
      uitleg(k.visual, k.coach, volgendeKaart);
    };
    const basisLijst = st.herhaling ? schud(B.vragen) : [...B.vragen];
    let vi = 0;
    const vragen = () => {
      if (vi >= basisLijst.length) return herkansingen();
      const code = basisLijst[vi++];
      vraag(code, st.herhaling ? 'herkansing' : 'basis', (juist) => {
        if (!juist) { herkansen.push(code); if (!st.herhaling) st.foutBlokjes.add(b); }
        vragen();
      });
    };
    let hi = 0;
    const herkansingen = () => {
      if (hi >= herkansen.length) return extra();
      const code = herkansen[hi++];
      vraag(code, 'herkansing', (juist) => { if (!juist && st.herhaling) herkansen.push(code); herkansingen(); });
    };
    const extra = () => {
      if (st.herhaling) return klaar();
      let lijst = metVerdieping ? [...B.extra] : [];
      // Adaptief: 3 juist op rij in de basis geeft één extra verdiepingsvraag.
      let proef = false;
      if (!metVerdieping && st.reeks >= 3 && B.extra.length) { lijst = [B.extra[0]]; proef = true; st.reeks = 0; }
      if (!lijst.length) return klaar();
      const stel = (i) => {
        if (i >= lijst.length) return klaar();
        vraag(lijst[i], 'extra', (juist) => {
          if (proef && juist) st.verdiepingVanaf = Math.min(st.verdiepingVanaf, b + 1);
          stel(i + 1);
        });
      };
      if (!st.extraIntroGezegd) {
        st.extraIntroGezegd = true;
        const z = L.algemeen.extraIntro;
        const ballon = begeleiderBlok(profiel, z.tekst, { audioIds: [z.id] });
        scherm(ballon, knop('Verder', () => stel(0)), ballon);
      } else stel(0);
    };
    volgendeKaart();
  }

  function alleBlokjes(klaar, lijst = L.blokjes.map((_, i) => i)) {
    let i = 0;
    const volgende = () => { if (i >= lijst.length) return klaar(); blokje(lijst[i++], volgende); };
    volgende();
  }

  function simulatie(klaar) {
    st.fase = 2 + L.blokjes.length;
    const C = L.simulatie.coach;
    let laatst = 'start';
    const ballon = begeleiderBlok(profiel, C.start.tekst, { audioIds: [C.start.id] });
    const ballonTekst = ballon.querySelector('.ballon');
    let wacht;
    const sim = simulatieMandje((t) => {
      let sleutel = laatst;
      if (t.inflatie >= 10) sleutel = 'inflatieTien';
      else if (t.rente < t.inflatie) sleutel = 'renteLager';
      else if (t.rente > t.inflatie) sleutel = 'renteHoger';
      if (sleutel === laatst || laatst === 'start' && sleutel === 'renteLager' && t.rente === 1 && t.inflatie === 3 && t.jaren === 10) return;
      clearTimeout(wacht);
      wacht = setTimeout(() => {
        laatst = sleutel;
        ballonTekst.textContent = C[sleutel].tekst;
        speler.speel([C[sleutel].id]);
      }, 600);
    });
    scherm(h('div', { style: { display: 'flex', flexDirection: 'column', gap: '14px' } }, ballon, sim),
      knop('Verder', () => { clearTimeout(wacht); uitleg(null, [C.afronden], klaar); }), ballon);
  }

  async function afsluiting() {
    st.fase = 3 + L.blokjes.length;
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

    const z = L.afsluiting.coach;
    const ballon = begeleiderBlok(profiel, z.tekst, { audioIds: [z.id], stemming: 'blij' });
    const extraRegel = st.extraTotaal ? h('p', { class: 'zacht', style: { margin: 0, textAlign: 'center' } }, `Extra vragen: ${st.extraJuist} van ${st.extraTotaal} juist`) : null;
    const extraLaag = st.extraTotaal && st.extraJuist < st.extraTotaal / 2;
    const gedaan = levels.filter((l) => l.afgewerkt || l.level === L.level).length;
    scherm(h('div', { style: { display: 'flex', flexDirection: 'column', gap: '16px', alignItems: 'stretch' } },
      h('div', { class: 'kaart feest', style: { textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' } },
        h('div', { style: { fontSize: '48px' } }, '🧺'),
        h('span', { class: 'label' }, 'Badge'), h('h2', {}, L.badge),
        h('div', { style: { fontSize: '30px' } }, sterren(sterAantal))),
      extraRegel,
      h('div', { class: 'kaart', style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
        h('div', { style: { display: 'flex', justifyContent: 'space-between' } }, h('b', {}, 'Naar de kluis'), h('span', { class: 'klein' }, `${gedaan} van 16`)),
        h('div', { class: 'voortgang' }, h('i', { style: { width: `${(gedaan / 16) * 100}%` } }))),
      ballon,
      !bewaard ? h('p', { class: 'fout-tekst' }, 'Je resultaat kon nog niet bewaard worden. Zorg voor internet en tik op Verder.') : null),
    knop('Naar het getal', async () => {
      if (!bewaard) { try { await data.bewaarVoortgang(rij); bewaard = true; } catch { toast('Nog geen verbinding. Probeer zo meteen opnieuw.'); return; } }
      if (extraLaag) uitleg(null, [L.algemeen.extraLaag], kraken); else kraken();
    }), ballon);
  }

  async function kraken() {
    st.fase = fasen - 1;
    const code = await data.laadCode(gebruiker.id).catch(() => []);
    const rij = code.find((c) => c.level === L.level);
    if (!rij) { toast('Het getal kon niet geladen worden. Controleer je internet.'); return naarHuis(); }
    const K = L.kraken;
    const tekst = `${K.voorGetal.tekst} **${rij.getal}**. ${K.naGetal.tekst}`;
    const ballon = begeleiderBlok(profiel, tekst, { audioIds: [K.voorGetal.id, getalId(rij.getal), K.naGetal.id] });
    const aantalVoor = code.filter((c) => c.gekraakt && c.level !== L.level).length;
    const wiel = maakWiel({ start: 0 });
    scherm(h('div', { style: { display: 'flex', flexDirection: 'column', gap: '14px' } }, ballon, wiel, lampjes(aantalVoor)),
      knop('Zet de schijf vast', () => {
        if (wiel.waarde() !== rij.getal) { toast(`Nog niet: draai het wiel naar ${rij.getal}.`); return; }
        data.markeerGekraakt(gebruiker.id, L.level);
        gekraakt(aantalVoor + 1);
      }), ballon);
  }

  function gekraakt(aantal) {
    st.fase = fasen;
    const K = L.kraken;
    const ballon = begeleiderBlok(profiel, K.naKlik.tekst, { audioIds: [K.naKlik.id], stemming: 'blij' });
    const volgende = levels.find((l) => l.level === L.level + 1);
    if (navigator.vibrate) try { navigator.vibrate([40, 60, 120]); } catch { /* niet overal */ }
    scherm(h('div', { style: { display: 'flex', flexDirection: 'column', gap: '18px' } },
      h('h1', { class: 'feest', style: { textAlign: 'center' } }, K.titel),
      lampjes(aantal), ballon),
    [volgende?.klaar ? knop('Volgend level', () => naarLevel(volgende.level))
      : h('button', { class: 'knop', disabled: true }, `Level ${L.level + 1} komt binnenkort`),
    h('button', { class: 'knop tweede', onclick: naarHuis }, 'Pauze nemen')], ballon);
  }

  // ---- Het verloop ----
  function startScherm() {
    st.fase = 0;
    const z = L.start.coach[0];
    const ballon = begeleiderBlok(profiel, z.tekst, { audioIds: [z.id] });
    scherm(h('div', { style: { display: 'flex', flexDirection: 'column', gap: '14px' } },
      h('h1', {}, `Level ${L.level}`), h('p', { class: 'zacht', style: { margin: 0 } }, L.titel),
      beeld(L.start.visual), ballon,
      h('p', { class: 'klein', style: { margin: 0 } }, `Ongeveer ${L.duur[profiel.niveau === 'verdieping' ? 'verdieping' : 'basis']} minuten`)),
    knop('Start', opwarmer));
  }

  function opwarmer() {
    st.fase = 1;
    const O = L.opwarmer;
    const ballon = begeleiderBlok(profiel, O.coachVoor.tekst, { audioIds: [O.coachVoor.id] });
    const keuzes = O.keuzes.map((k) => h('button', { class: 'optie', onclick: () => {
      st.opwarmer = k;
      data.bewaarAntwoord({ speler: gebruiker.id, level: L.level, vraag: 'opwarmer', soort: 'opwarmer', gekozen: k, juist: null });
      uitleg(null, [O.coachNa], () => alleBlokjes(naBlokjes));
    } }, h('span', { class: 'bol' }), k));
    scherm(h('div', { style: { display: 'flex', flexDirection: 'column', gap: '14px' } }, ballon,
      h('div', { class: 'kaart' }, h('b', {}, O.vraag)), h('div', { class: 'opties' }, keuzes)), null, ballon);
  }

  function naBlokjes() {
    if (!st.herhaling && !geslaagd(st.basisJuist, st.basisTotaal)) {
      st.herhaling = true; st.herhalingen = 1;
      const z = L.algemeen.herhaling;
      return uitleg(null, [z], () => alleBlokjes(() => simulatie(afsluiting), [...st.foutBlokjes].sort()));
    }
    simulatie(afsluiting);
  }

  startScherm();
}
