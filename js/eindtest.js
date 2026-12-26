// De eindtest: de sleutel van de kluis. 20 vragen, 2 per thema; 16 juist (80%) opent de kluis.
// Herkansen mag onbeperkt: eerst komen vragen die de speler nog niet kreeg. Pas na de poging zie je
// welke vragen fout waren, met het juiste antwoord en de uitleg, en per thema welk level je kan herhalen.
// Resultaat: voortgang level 17 (afgewerkt = geslaagd, basis_juist = beste score, herhalingen = aantal pogingen).
import { h, toon, begeleiderBlok, stemKnop, svg, schud, toast } from './ui.js';
import { speler, getalId, geluid } from './audio.js';
import { pasIn } from './level.js';
import * as data from './data.js';
import { KLUIS_BEDRAG } from './config.js';

export async function speelEindtest({ profiel, gebruiker, levels, naarHuis, naarLevel }) {
  const E = await fetch('content/eindtest.json').then((r) => r.json());
  const T = E.teksten;
  const verdieping = profiel.niveau === 'verdieping';
  let opruimen = null;

  // Eén scherm met de vaste opbouw, zoals in de levels.
  function pagina({ stemming = 'neutraal', voortgang = null, klasse = '' } = {}) {
    opruimen?.(); opruimen = null;
    const blok = begeleiderBlok(profiel, '', { stemming, vast: true });
    const slot = h('div', { class: 'slot' });
    const knoppen = h('div', { class: 'knoppen' });
    const kop = h('div', { class: 'levelkop-blok' },
      h('div', { class: 'levelkop' },
        h('button', { class: 'sluit', 'aria-label': 'Eindtest stoppen', onclick: stoppen }, svg('sluit', 18)),
        voortgang ? h('div', { class: 'balkjes', 'aria-hidden': 'true' }, Array.from({ length: E.aantal }, (_, i) => h('i', { class: i < voortgang ? 'aan' : '' }))) : h('div', { style: { flex: 1 } }),
        voortgang ? h('span', { class: 'levelnaam' }, `${voortgang}/${E.aantal}`) : null,
        stemKnop()),
      h('span', { class: 'levelnaam' }, '🔑 Eindtest · de sleutel van de kluis'));
    toon(h('main', { class: `scherm les ${klasse}` }, kop, blok, slot, knoppen));
    return {
      blok,
      zetSlot(...inhoud) { slot.replaceChildren(h('div', { class: 'slot-inhoud' }, inhoud)); pasIn(slot); },
      // Een lange lijst (thema's, uitleg bij fouten) mag scrollen in plaats van te krimpen.
      zetLijst(...inhoud) { slot.classList.add('lijst'); slot.replaceChildren(h('div', { class: 'slot-inhoud' }, inhoud)); },
      zetKnoppen(...k) { knoppen.replaceChildren(...k.flat().filter(Boolean)); },
    };
  }
  const knop = (tekst, onclick, extra = {}) => h('button', { class: 'knop', onclick, ...extra }, tekst);
  const tweede = (tekst, onclick) => h('button', { class: 'knop tweede', onclick }, tekst);
  let bezig = false;
  function stoppen() {
    if (!bezig) { speler.stop(); naarHuis(); return; }
    speler.pauzeer();
    if (confirm('Wil je stoppen? Deze poging telt dan niet. Je kan later opnieuw beginnen.')) { speler.stop(); naarHuis(); } else speler.hervat();
  }

  // Eerdere pogingen
  const vroeger = (await data.laadVoortgang(gebruiker.id).catch(() => [])).find((v) => v.level === 17);
  const pogingen = vroeger?.herhalingen || 0;
  const beste = vroeger?.basis_juist || 0;
  // Zwakke extra vragen in de levels? Dan eerst een korte herhaling aanraden.
  const extraJ = levels.reduce((a, l) => a + (l.extra_juist || 0), 0), extraT = levels.reduce((a, l) => a + (l.extra_totaal || 0), 0);
  const zwak = extraT >= 4 && extraJ / extraT < 0.5;

  function intro() {
    bezig = false;
    const P = pagina();
    P.zetSlot(
      h('div', { class: 'kaart', style: { textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' } },
        h('div', { style: { fontSize: '48px' }, 'aria-hidden': 'true' }, '🔑'),
        h('h2', { style: { margin: 0 } }, 'De sleutel van de kluis'),
        h('div', { class: 'rij', style: { width: '100%' } },
          h('div', { class: 'vakje' }, h('span', {}, 'vragen'), h('b', {}, '20')),
          h('div', { class: 'vakje' }, h('span', {}, 'thema’s'), h('b', {}, '10')),
          h('div', { class: 'vakje' }, h('span', {}, 'nodig'), h('b', {}, '16 juist')))),
      pogingen ? h('p', { class: 'zacht', style: { margin: 0, textAlign: 'center' } }, `Poging ${pogingen + 1} · je beste score tot nu toe: ${beste} van 20`) : null,
      verdieping ? h('p', { class: 'klein', style: { margin: 0, textAlign: 'center' } }, 'Verdieping: per thema een basisvraag en een verdiepingsvraag.') : null);
    P.zetKnoppen(knop('Start de eindtest', poging), tweede('Eerst de thema’s herhalen', herhaling));
    const zinnen = [T.intro, verdieping ? T.verdieping : null, zwak ? T.herhalingTip : null].filter(Boolean);
    let i = 0;
    const volgende = (r) => { if (r === 'gestopt' || !P.blok.isConnected || i >= zinnen.length) return; P.blok.zeg(zinnen[i++], volgende); };
    volgende();
  }

  function herhaling() {
    const P = pagina();
    P.zetLijst(...E.themas.map((t) => h('div', { class: 'thema-rij' },
      h('b', {}, `${t.nr}. ${t.naam}`), h('span', {}, t.kern),
      h('div', { class: 'chips' }, t.levels.map((n) => h('button', { class: 'chip', onclick: () => naarLevel(n) }, `Level ${n}`))))));
    P.zetKnoppen(knop('Start de eindtest', poging), tweede('Terug', intro));
    P.blok.zeg(T.herhaling);
  }

  // Kies per thema 2 vragen: in de basis 2 basisvragen, in de verdieping 1 basis + 1 verdieping.
  // Eerst vragen die de speler nog niet kreeg; zijn die op, dan willekeurig uit de rest.
  async function kiesVragen() {
    const gesteld = await data.laadGesteldeVragen(gebruiker.id).catch(() => new Set());
    const trek = (pool, n) => {
      const nieuw = schud(pool.filter((q) => !gesteld.has(q.code))), oud = schud(pool.filter((q) => gesteld.has(q.code)));
      return [...nieuw, ...oud].slice(0, n);
    };
    const gekozen = [];
    for (const t of E.themas) {
      const qs = verdieping ? [...trek(t.basis, 1), ...trek(t.verdieping, 1)] : trek(t.basis, 2);
      qs.forEach((q) => gekozen.push({ ...q, thema: t }));
    }
    return schud(gekozen);
  }

  async function poging() {
    bezig = true;
    const vragen = await kiesVragen();
    const antwoorden = [];
    let i = 0;
    const toonVraag = () => {
      if (i >= vragen.length) return resultaat(vragen, antwoorden);
      const v = vragen[i];
      const P = pagina({ stemming: 'denkt', voortgang: i + 1 });
      P.blok.vervang(v.vraag, { stemming: 'denkt', label: v.thema.naam });
      const volgorde = schud(v.opties.map((t, k) => ({ t, juist: k === v.juist })));
      let gekozen = null;
      const opties = volgorde.map((o, k) => h('button', { class: 'optie', 'aria-pressed': 'false', onclick: () => {
        gekozen = k;
        opties.forEach((b, j) => { b.classList.toggle('gekozen', j === k); b.setAttribute('aria-pressed', String(j === k)); });
        verder.disabled = false;
      } }, h('span', { class: 'bol' }), o.t));
      const verder = knop(i === vragen.length - 1 ? 'Klaar' : 'Volgende', () => {
        const juist = volgorde[gekozen].juist;
        antwoorden.push({ juist, gekozen: volgorde[gekozen].t });
        data.bewaarAntwoord({ speler: gebruiker.id, level: 17, vraag: v.code, soort: 'basis', gekozen: volgorde[gekozen].t, juist });
        data.onthoudGesteld([v.code]);
        i++; toonVraag();
      }, { disabled: true });
      P.zetSlot(h('div', { class: 'opties', role: 'group' }, opties),
        i === 0 ? h('p', { class: 'klein', style: { margin: 0, textAlign: 'center' } }, T.tijdens.tekst) : null);
      P.zetKnoppen(verder);
    };
    toonVraag();
  }

  async function resultaat(vragen, antwoorden) {
    bezig = false;
    const score = antwoorden.filter((a) => a.juist).length;
    const geslaagd = score >= E.drempel;
    const rij = { speler: gebruiker.id, level: 17, sterren: 0, basis_juist: Math.max(beste, score), basis_totaal: E.aantal, extra_juist: 0, extra_totaal: 0,
      herhalingen: pogingen + 1, afgewerkt: geslaagd || !!vroeger?.afgewerkt, ...(geslaagd ? { afgewerkt_op: new Date().toISOString() } : {}) };
    try { await data.bewaarVoortgang(rij); } catch { toast('Je resultaat kon nog niet bewaard worden. Het wordt later doorgestuurd.'); }

    const P = pagina({ stemming: geslaagd ? 'blij' : 'bezorgd' });
    // Per thema twee bolletjes: groen juist, rood fout.
    const perThema = E.themas.map((t) => {
      const idx = vragen.map((v, k) => (v.thema.nr === t.nr ? k : -1)).filter((k) => k >= 0);
      return { t, uitslag: idx.map((k) => antwoorden[k].juist) };
    });
    const themaKaart = h('div', { class: 'kaart thema-overzicht' },
      geslaagd && profiel.voornaam ? h('b', { class: 'feest-naam' }, `Proficiat, ${profiel.voornaam}!`) : null,
      h('div', { class: 'groot-getal' }, `${score}/20`),
      h('div', { class: 'thema-bollen' }, perThema.map(({ t, uitslag }) => h('div', { class: 'thema-bol' },
        h('span', {}, uitslag.map((j) => h('i', { class: j ? 'juist' : 'fout' }))), h('small', {}, t.naam)))));
    const fouten = vragen.map((v, k) => ({ v, a: antwoorden[k] })).filter(({ a }) => !a.juist);
    const foutKaarten = fouten.map(({ v, a }) => h('div', { class: 'kaart fout-uitleg' },
      h('span', { class: 'label' }, v.thema.naam), h('b', {}, v.vraag),
      h('div', { class: 'klein' }, `Jij koos: ${a.gekozen}`), h('div', { class: 'melding goed', style: { textAlign: 'left' } }, `Juist: ${v.opties[v.juist]}`),
      h('p', { style: { margin: 0, fontSize: '14px' } }, v.uitleg),
      h('div', { class: 'chips' }, v.thema.levels.map((n) => h('button', { class: 'chip', onclick: () => naarLevel(n) }, `Herhaal level ${n}`)))));
    const zin = { ids: [T[geslaagd ? 'geslaagdVoor' : 'nietVoor'].id, getalId(score), T[geslaagd ? 'geslaagdNa' : 'nietNa'].id],
      tekst: `${T[geslaagd ? 'geslaagdVoor' : 'nietVoor'].tekst} **${score}** ${T[geslaagd ? 'geslaagdNa' : 'nietNa'].tekst}` };
    if (geslaagd) {
      P.zetSlot(themaKaart);
      P.zetKnoppen(knop('Open de kluis', kluisOpen));
      geluid.klaarzetten();
    } else {
      // Bij een mislukte poging mag deze pagina scrollen: de uitleg bij elke foute vraag moet leesbaar blijven.
      P.zetLijst(themaKaart, ...foutKaarten);
      P.zetKnoppen(knop('Opnieuw proberen', () => speelEindtest({ profiel, gebruiker, levels, naarHuis, naarLevel })), tweede('Later', naarHuis));
    }
    P.blok.zeg(zin);
  }

  // De kluis openen: de speler sleept de sleutel van het boek naar het sleutelgat. De video volgt de vinger
  // (de video is zo gemaakt dat elk beeldje apart op te zoeken is). Loslaten te vroeg: de sleutel gaat terug.
  // Bij het sleutelgat speelt de video verder, de kluis gaat open en het bedrag verschijnt.
  function kluisOpen() {
    const P = pagina({ stemming: 'blij' });
    const T0 = 0.5, T1 = 2.9;                    // sleutel bij het boek → sleutel in het slot (seconden)
    const VAN = { x: 0.153, y: 0.458 }, NAAR = { x: 0.444, y: 0.452 }; // plaats in het beeld (0 tot 1)
    const video = h('video', { src: 'img/kluis-open.mp4', poster: 'img/kluis-start.jpg', muted: true, playsinline: true, preload: 'auto', 'aria-hidden': 'true' });
    video.muted = true;
    const hint = h('i', { class: 'kluis-hint', 'aria-hidden': 'true' });
    hint.style.left = `${VAN.x * 100}%`; hint.style.top = `${VAN.y * 100}%`;
    const bedrag = h('div', { class: 'kluis-bedrag', 'aria-live': 'polite' });
    const vak = h('div', { class: 'kluis-video' }, video, hint, bedrag);
    const uitleg = h('p', { class: 'klein', style: { textAlign: 'center', margin: '6px 0 0' } }, 'Sleep de sleutel naar het sleutelgat.');
    let p = 0, slepen = false, klaar = false, wacht = null;
    const zoek = (t) => { if (typeof video.fastSeek === 'function') video.fastSeek(t); else video.currentTime = t; };
    const zet = (nieuw) => {
      p = Math.max(0, Math.min(1, nieuw));
      if (wacht) return;
      wacht = requestAnimationFrame(() => { wacht = null; hint.style.opacity = p > 0.02 ? 0 : 1; if (video.readyState >= 1) zoek(T0 + p * (T1 - T0)); });
    };
    // Zodra de video klaar is: naar het beeld waar de vinger nu is (bij de start: de sleutel bij het boek).
    video.addEventListener('loadedmetadata', () => { video.currentTime = T0 + p * (T1 - T0); });
    video.load();
    const plek = (e) => { const r = vak.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
    // Hoe ver de vinger op de weg van boek naar sleutelgat is (0 tot 1).
    const vordering = (q) => { const dx = NAAR.x - VAN.x, dy = NAAR.y - VAN.y; return ((q.x - VAN.x) * dx + (q.y - VAN.y) * dy) / (dx * dx + dy * dy); };
    vak.addEventListener('pointerdown', (e) => {
      if (klaar) return;
      const q = plek(e);
      if (Math.hypot(q.x - VAN.x, (q.y - VAN.y) * 1.1) > 0.14 && Math.abs(vordering(q) - p) > 0.15) return; // begin bij de sleutel
      slepen = true; vak.setPointerCapture(e.pointerId); geluid.klaarzetten();
      video.play().then(() => video.pause()).catch(() => {}); // iPhone: eerst één keer spelen, dan volgt het beeld de vinger
      e.preventDefault();
    });
    vak.addEventListener('pointermove', (e) => { if (slepen && !klaar) zet(vordering(plek(e))); });
    const los = () => {
      if (!slepen || klaar) return;
      slepen = false;
      if (p >= 0.85) return open();
      const start = p, t0 = performance.now(); // terug naar het boek
      const terug = (nu) => { const f = Math.min(1, (nu - t0) / 400); zet(start * (1 - f)); if (f < 1 && !slepen) requestAnimationFrame(terug); };
      requestAnimationFrame(terug);
    };
    vak.addEventListener('pointerup', los); vak.addEventListener('pointercancel', los);
    function open() {
      if (klaar) return;
      klaar = true; hint.remove(); uitleg.remove(); noodknop.remove();
      zoek(T1); geluid.vast();
      if (navigator.vibrate) try { navigator.vibrate([40, 60, 160]); } catch { /* niet overal */ }
      video.play().catch(() => toonBedrag());
      video.addEventListener('ended', toonBedrag, { once: true });
      setTimeout(toonBedrag, 6000); // voor het geval de video niet speelt
    }
    let getoond = false;
    function toonBedrag() {
      if (getoond) return; getoond = true;
      bedrag.replaceChildren(h('b', {}, `€ ${KLUIS_BEDRAG.toLocaleString('nl-BE')}`), h('span', {}, 'zit in de kluis'));
      bedrag.classList.add('zichtbaar');
      geluid.vast();
      sprankelOver(vak);
      P.zetSlot(h('h1', { class: 'feest', style: { textAlign: 'center' } }, profiel.voornaam ? `Proficiat, ${profiel.voornaam}!` : 'De kluis is open!'), vak);
      P.zetKnoppen(knop('Naar het leerpad', naarHuis));
      P.blok.zeg(T.kluisOpen);
    }
    // Voor wie niet kan slepen (toetsenbord, schermlezer): één tik volstaat.
    const noodknop = h('button', { class: 'knop tweede klein-knop', onclick: open }, 'Lukt slepen niet? Tik hier');
    P.zetSlot(h('h1', { style: { textAlign: 'center' } }, 'Open de kluis'), vak, uitleg);
    P.zetKnoppen(noodknop);
    P.blok.zeg(T.sleutel);
  }

  function sprankelOver(houder) {
    for (let k = 0; k < 26; k++) {
      const hoek = Math.random() * Math.PI * 2, afstand = 60 + Math.random() * 110;
      const sp = h('i', { class: `sprankel${k % 3 === 0 ? ' ster' : ''}`, 'aria-hidden': 'true' });
      sp.style.left = '50%'; sp.style.top = '45%';
      sp.style.setProperty('--dx', `${Math.cos(hoek) * afstand}px`); sp.style.setProperty('--dy', `${Math.sin(hoek) * afstand}px`);
      sp.style.animationDelay = `${Math.round(Math.random() * 400)}ms`;
      houder.append(sp); setTimeout(() => sp.remove(), 1700);
    }
  }

  intro();
}
