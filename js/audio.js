import * as meting from './meting.js';
// De stem van de begeleider. Eén audio-element dat telkens hergebruikt wordt:
// zo mag de telefoon na de eerste tik ook de volgende zinnen afspelen.
const el = new Audio();
const klok = { ct: -1, t: 0, vorig: 0, bron: '' };
el.preload = 'auto';
let huidige = null;

function bestand(stem, id) {
  return `audio/${stem}/${id}.mp3`;
}

// Hoe luid de stem op elk moment is (per 25 ms), zodat de mond echt meebeweegt met het geluid.
const VENSTER = 0.025;
const enveloppen = new Map();
function enveloppe(url) {
  if (enveloppen.has(url)) return enveloppen.get(url);
  const belofte = (async () => {
    const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Ctx) return null;
    const buf = await (await fetch(url)).arrayBuffer();
    const ctx = new Ctx(1, 1, 24000);
    const audio = await new Promise((ok, nok) => {
      const p = ctx.decodeAudioData(buf, ok, nok);
      if (p && p.then) p.then(ok, nok);
    });
    const data = audio.getChannelData(0);
    const stap = Math.max(1, Math.round(audio.sampleRate * VENSTER));
    const n = Math.ceil(data.length / stap);
    const rms = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let som = 0; const a = i * stap, b = Math.min(data.length, a + stap);
      for (let j = a; j < b; j++) som += data[j] * data[j];
      rms[i] = Math.sqrt(som / Math.max(1, b - a));
    }
    const gesorteerd = Array.from(rms).sort((x, y) => x - y);
    const top = gesorteerd[Math.floor(n * 0.95)] || 1;
    for (let i = 0; i < n; i++) rms[i] = Math.min(1, rms[i] / top);
    return rms;
  })().catch(() => null);
  enveloppen.set(url, belofte);
  return belofte;
}

// Het geluid loslaten: een iPhone zet elk audio-element dat nog een opname vasthoudt als mediaspeler op het vergrendelscherm,
// ook als het al lang stil is. Daarom laten we de opname los zodra de zinnen uit zijn.
function leeg() {
  try { el.onended = null; el.onerror = null; el.removeAttribute('src'); el.load(); } catch { /* niets */ }
  try { if (navigator.mediaSession) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } } catch { /* niets */ }
}

const luisteraars = new Set();

export const speler = {
  stem: 'vrouw',
  get uit() { return localStorage.getItem('kdk-stil') === '1'; },
  set uit(v) {
    localStorage.setItem('kdk-stil', v ? '1' : '0');
    if (v) this.pauzeer(); // uitzetten pauzeert: bij weer aanzetten gaat de stem verder waar ze was
    luisteraars.forEach((f) => { try { f(v); } catch { /* niets */ } });
  },
  // Wordt verwittigd als de stem aan- of uitgezet wordt (vanaf elk scherm).
  opWissel(f) { luisteraars.add(f); return () => luisteraars.delete(f); },

  // Speelt één of meer zinnen na elkaar. Een ontbrekend bestand wordt stil overgeslagen.
  // einde(reden): 'klaar' (helemaal afgespeeld), 'gestopt', 'stil' (stem staat uit) of 'fout'.
  // start() volgt telkens het geluid (opnieuw) begint, pauze() als het gepauzeerd wordt.
  speel(ids, { start, einde, pauze } = {}) {
    this.stop();
    if (this.uit) { einde?.('stil'); return; }
    if (!ids?.length) { einde?.('klaar'); return; }
    const sessie = { ids: [...ids], start, einde, pauze, gepauzeerd: false, env: null, gespeeld: 0 };
    huidige = sessie;
    const volgende = () => {
      if (huidige !== sessie) return;
      const id = sessie.ids.shift();
      // Geen enkele opname gevonden (bv. een level zonder stem): dan geldt de leestijd, zoals met de stem uit.
      if (!id) { huidige = null; leeg(); einde?.(sessie.gespeeld ? 'klaar' : 'fout'); return; }
      const url = bestand(this.stem, id);
      sessie.env = null;
      enveloppe(url).then((e) => { if (huidige === sessie && el.src.endsWith(url)) sessie.env = e; });
      el.src = url;
      el.onended = () => { sessie.gespeeld++; volgende(); };
      el.onerror = () => { meting.fout('audio', { id, bericht: 'Opname ontbreekt of kon niet laden' }); volgende(); };
      el.play().then(() => { if (huidige === sessie && !sessie.gepauzeerd) start?.(); })
        // Gepauzeerd voor het geluid begon (bv. door de rondleiding): geen fout, hervat() start het opnieuw.
        .catch((e) => { if (huidige === sessie && !sessie.gepauzeerd && e?.name !== 'AbortError') { huidige = null; einde?.('fout'); } });
    };
    volgende();
  },

  // Speelt er nu iets? En hoe luid (0 tot 1)? Zonder gegevens over het geluid: een zachte schatting.
  get speelt() { return !!huidige && !huidige.gepauzeerd && !el.paused && !el.ended; },
  get gepauzeerd() { return !!huidige?.gepauzeerd; },

  // Pauzeren en later verdergaan op hetzelfde punt.
  pauzeer() {
    if (!huidige || huidige.gepauzeerd) return false;
    huidige.gepauzeerd = true;
    try { el.pause(); } catch { /* niets */ }
    huidige.pauze?.();
    return true;
  },
  // De app gaat naar de achtergrond: pauzeren en het geluid loslaten, zodat er geen mediaspeler op het vergrendelscherm blijft staan.
  // Bij hervat() komt dezelfde zin terug, op dezelfde plaats.
  loslaten() {
    this.pauzeer();
    if (!el.getAttribute('src')) return;
    if (huidige) huidige.bewaard = { src: el.src, tijd: el.currentTime, fout: el.onerror };
    try { el.onerror = null; el.removeAttribute('src'); el.load(); } catch { /* niets */ }
    try { if (navigator.mediaSession) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } } catch { /* niets */ }
  },
  hervat() {
    const s = huidige;
    if (!s || !s.gepauzeerd || this.uit) return false;
    if (s.bewaard && !el.getAttribute('src')) {
      const { src, tijd, fout } = s.bewaard; s.bewaard = null;
      el.src = src; el.onerror = fout;
      el.addEventListener('loadedmetadata', () => { try { el.currentTime = tijd; } catch { /* niets */ } }, { once: true });
    }
    s.gepauzeerd = false;
    el.play().then(() => { if (huidige === s && !s.gepauzeerd) s.start?.(); })
      .catch((e) => { if (huidige === s && !s.gepauzeerd && e?.name !== 'AbortError') { huidige = null; s.einde?.('fout'); } });
    return true;
  },
  // De korte stilte tussen twee zinnen: een les zet hier wat er straks vanzelf volgt ({ pauzeer, hervat }).
  // Zo kan een venster (bv. feedback) ook dat laten wachten.
  tussen: null,
  niveau() {
    if (!this.speelt) return 0;
    const env = huidige.env;
    if (!env) return 0.5 + 0.5 * Math.sin(el.currentTime * 22);
    const i = Math.floor(el.currentTime / VENSTER);
    return env[Math.min(env.length - 1, i)] || 0;
  },
  // Hoe ver de huidige zin is (0 tot 1), om de tekst mee te laten schuiven.
  voortgang() {
    if (!this.speelt || !el.duration || !isFinite(el.duration)) { klok.ct = -1; return null; }
    // Sommige telefoons werken de afspeeltijd maar een paar keer per seconde bij. Tussendoor schatten we hem
    // met de klok, en hij gaat nooit een klein stukje achteruit: zo schuift de tekst vloeiend mee.
    const nu = performance.now() / 1000; const ct = el.currentTime;
    if (el.src !== klok.bron) { klok.bron = el.src; klok.vorig = 0; klok.ct = -1; }
    if (ct !== klok.ct) { klok.ct = ct; klok.t = nu; }
    let schat = ct + Math.min(0.4, (nu - klok.t) * (el.playbackRate || 1));
    if (schat < klok.vorig && klok.vorig - schat < 1) schat = klok.vorig;
    klok.vorig = schat;
    return Math.min(1, schat / el.duration);
  },

  stop() {
    const oud = huidige;
    huidige = null;
    try { el.pause(); } catch { /* niets */ }
    el.onended = null; el.onerror = null;
    oud?.einde?.('gestopt');
  },
};

// Een getal (10–99) als losse opname, voor de zin met het getal van de code.
export const getalId = (n) => `getal-${String(n).padStart(2, '0')}`;

// Korte geluidjes (het wiel van de kluis), met Web Audio zodat ze meteen klinken.
let fxCtx = null;
const fxBuffers = {};
function fxStart() {
  if (fxCtx) { if (fxCtx.state === 'suspended') fxCtx.resume().catch(() => {}); return fxCtx; }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  fxCtx = new Ctx();
  for (const naam of ['tik', 'vast']) {
    fetch(`audio/fx/${naam}.mp3`).then((r) => r.arrayBuffer())
      .then((b) => new Promise((ok, nok) => { const p = fxCtx.decodeAudioData(b, ok, nok); if (p && p.then) p.then(ok, nok); }))
      .then((buf) => { fxBuffers[naam] = buf; }).catch(() => {});
  }
  return fxCtx;
}
let laatsteTik = 0;
export const geluid = {
  // Roep dit op bij de eerste aanraking, zodat de telefoon geluid toelaat.
  klaarzetten() { fxStart(); },
  speel(naam, volume = 1) {
    const ctx = fxStart();
    const buf = fxBuffers[naam];
    if (!ctx || !buf) return;
    const bron = ctx.createBufferSource(); bron.buffer = buf;
    const gain = ctx.createGain(); gain.gain.value = volume;
    bron.connect(gain).connect(ctx.destination);
    bron.start();
  },
  tik() {
    const nu = performance.now();
    if (nu - laatsteTik < 35) return; // bij snel draaien niet elke stap
    laatsteTik = nu;
    this.speel('tik', 0.7);
  },
  vast() { this.speel('vast', 1); },
};
