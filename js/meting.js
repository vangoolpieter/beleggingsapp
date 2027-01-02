// Uitgebreide gebruiksmeting (zie supabase/meting.sql en docs/meting-woordenlijst.md).
// Alles wordt eerst op het toestel bewaard en in groepjes verstuurd, ook na een tijd zonder internet.
// Elke gebeurtenis krijgt een unieke id, zodat niets dubbel telt. Meten mag de app nooit vertragen of doen vastlopen:
// elke fout hier wordt stil opgevangen.
// Staat METING_UITGEBREID in config.js op false, dan doet dit bestand niets.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, METING_UITGEBREID, BOUW } from './config.js';

export const aan = METING_UITGEBREID === true;

const WACHT = 'kdk-meting';        // gebeurtenissen die nog niet verstuurd zijn
const BEZOEK = 'kdk-bezoek';       // het lopende bezoek
const MAX_WACHT = 400;             // hoogstens zoveel bewaren op het toestel (de oudste vallen weg)
const NIEUW_BEZOEK_MS = 30 * 60 * 1000;
const TIK_MS = 15000;              // hartslag: zo vaak de actieve tijd bijwerken en bewaren
const STUUR_MS = 60000;            // zo vaak versturen terwijl de app openstaat

const nieuweId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
const lees = (k, standaard) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? standaard; } catch { return standaard; } };
const schrijf = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* vol of geblokkeerd: dan niet */ } };

// --- Het toestel, in grove klassen (geen vingerafdruk) ---
const UA = navigator.userAgent || '';
function besturing() {
  let m;
  if ((m = UA.match(/OS (\d+)[_.]\d+.* like Mac OS X/))) return `iOS ${m[1]}`;
  if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return 'iPadOS';
  if ((m = UA.match(/Android (\d+)/))) return `Android ${m[1]}`;
  if (/Mac OS X/.test(UA)) return 'macOS';
  if (/Windows/.test(UA)) return 'Windows';
  return /Linux/.test(UA) ? 'Linux' : 'ander';
}
function browserNaam() {
  const r = [[/EdgiOS\/(\d+)|Edg\/(\d+)/, 'Edge'], [/SamsungBrowser\/(\d+)/, 'Samsung'], [/CriOS\/(\d+)|Chrome\/(\d+)/, 'Chrome'],
    [/FxiOS\/(\d+)|Firefox\/(\d+)/, 'Firefox'], [/Version\/(\d+).*Safari/, 'Safari']];
  for (const [re, naam] of r) { const m = UA.match(re); if (m) return `${naam} ${m[1] || m[2] || ''}`.trim(); }
  return /AppleWebKit/.test(UA) ? 'WebKit' : 'ander';
}
function toestel() {
  if (/iPhone|iPod/.test(UA)) return 'iphone';
  if (/iPad/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ipad';
  return /Android/.test(UA) ? 'android' : 'computer';
}
function schermKlasse() {
  const b = Math.min(window.innerWidth || 0, window.screen?.width || 9999);
  return b < 360 ? 'klein' : b < 400 ? 'gewoon' : b < 600 ? 'groot' : 'tablet';
}
const beginscherm = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch { return false; } };
export const techniek = () => ({ versie: BOUW, os: besturing(), browser: browserNaam(), scherm_klasse: schermKlasse(), toestel: toestel() });

// --- Wie is ingelogd (rechtstreeks uit de bewaarde sessie, zonder te wachten) ---
function sessie() {
  const s = lees('kdk-sessie', null);
  const tok = s?.access_token, id = s?.user?.id;
  if (!tok || !id) return null;
  if (s.expires_at && s.expires_at * 1000 < Date.now() + 10000) return { id, tok: null }; // verlopen: de app vernieuwt ze zelf
  return { id, tok };
}

// --- Actieve tijd: enkel als de app in beeld is ---
let zichtbaarSinds = document.visibilityState === 'visible' ? performance.now() : null;
let actiefTotaal = 0; // ms, sinds het laden van de pagina
export function actiefMs() { return actiefTotaal + (zichtbaarSinds !== null ? performance.now() - zichtbaarSinds : 0); }

// --- Het bezoek ---
let bezoek = null; let vorigBezoek = null; let laadtijd = null; let huidigScherm = null; let schermSinds = 0;
function bewaarBezoek() { if (bezoek) schrijf(BEZOEK, bezoek); }
function begin(nu = Date.now()) {
  const oud = lees(BEZOEK, null);
  if (oud && nu - (oud.laatst || 0) < NIEUW_BEZOEK_MS && oud.speler === (sessie()?.id || null)) {
    bezoek = oud; bezoek.keer_open = (bezoek.keer_open || 1) + 1; bezoek.vuil = true;
  } else {
    if (oud?.vuil) vorigBezoek = oud; // het vorige bezoek is nog niet helemaal verstuurd
    bezoek = { id: nieuweId(), speler: sessie()?.id || null, begin: new Date(nu).toISOString(), laatst: nu, actief_ms: 0, keer_open: 1, schermen: [], vuil: true };
  }
  bewaarBezoek();
}
function tik() {
  if (!bezoek || zichtbaarSinds === null) return;
  const nu = performance.now();
  const erbij = Math.min(nu - zichtbaarSinds, TIK_MS * 4); // een bevroren pagina telt niet als actief
  bezoek.actief_ms += erbij; actiefTotaal += erbij; zichtbaarSinds = nu;
  bezoek.laatst = Date.now(); bezoek.vuil = true;
  bewaarBezoek();
}
function sluitScherm() {
  if (!huidigScherm || !bezoek) return;
  const ms = Math.max(0, Math.round(actiefMs() - schermSinds));
  const lijst = bezoek.schermen;
  const laatste = lijst[lijst.length - 1];
  if (laatste && laatste[0] === huidigScherm) laatste[1] += ms;
  else lijst.push([huidigScherm, ms]);
  if (lijst.length > 120) lijst.splice(0, lijst.length - 120);
  schermSinds = actiefMs();
}
// Een scherm: altijd een vaste naam (nooit een naam of tekst van de speler).
export function scherm(naam) {
  const n = String(naam || '').slice(0, 40);
  if (!aan) { huidigScherm = n; return; } // ook zonder meting: de feedbackknop wil weten waar de speler is
  try {
    if (n === huidigScherm) return;
    sluitScherm(); huidigScherm = n; schermSinds = actiefMs();
    if (bezoek) { bezoek.laatste_scherm = n; bezoek.vuil = true; bewaarBezoek(); }
  } catch { /* niets */ }
}
export const huidig = () => huidigScherm;
export const bezoekId = () => bezoek?.id || null;

// --- Gebeurtenissen ---
let huidigLevel = null;
export function zetLevel(n) { huidigLevel = n ?? null; }
export function meet(soort, { level = null, stap = null, waarde = null } = {}) {
  if (!aan) return;
  try {
    const s = sessie();
    const q = lees(WACHT, []);
    q.push({ uid: nieuweId(), speler: s?.id || null, soort, level, stap, waarde, tijd_toestel: new Date().toISOString(),
      bezoek: bezoek?.id || null, sessie: bezoek?.id || null, online: navigator.onLine !== false, beginscherm: beginscherm(), ...techniek() });
    if (q.length > MAX_WACHT) q.splice(0, q.length - MAX_WACHT);
    schrijf(WACHT, q);
  } catch { /* niets */ }
}
// Een tik op een knop zonder eigen gebeurtenis: altijd een vaste sleutel (zie de woordenlijst), nooit de tekst op de knop.
export function knop(sleutel) { meet('knop', { level: huidigLevel, waarde: { knop: sleutel } }); }
let fouten = 0;
export function fout(soort, info = {}) {
  if (!aan) return;
  if (navigator.onLine === false && (soort === 'audio' || soort === 'db')) return; // geen internet: daar kan de app niets aan doen
  if (fouten++ >= 20) return;
  const w = { soort };
  for (const k of ['bericht', 'bron', 'pagina', 'id']) if (info[k] != null) w[k] = String(info[k]).slice(0, k === 'bericht' ? 300 : 120);
  if (info.ms != null) w.ms = Math.round(info.ms);
  if (huidigScherm) w.scherm = huidigScherm;
  meet('fout', { level: huidigLevel, waarde: w });
}

// --- Versturen ---
let bezig = false;
async function post(pad, rijen, { tok, keepalive, samenvoegen }) {
  const headers = { apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json',
    Prefer: `resolution=${samenvoegen ? 'merge' : 'ignore'}-duplicates,return=minimal` };
  if (tok) headers.Authorization = `Bearer ${tok}`;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${pad}`, { method: 'POST', headers, body: JSON.stringify(rijen), keepalive: !!keepalive });
  if (!r.ok && r.status !== 409) throw new Error(`HTTP ${r.status}`);
}
function bezoekRij(b) {
  const schermen = b.schermen.slice();
  if (b === bezoek && huidigScherm) { // het scherm dat nu openstaat, tot nu
    const ms = Math.max(0, Math.round(actiefMs() - schermSinds));
    const laatste = schermen[schermen.length - 1];
    if (laatste && laatste[0] === huidigScherm) schermen[schermen.length - 1] = [laatste[0], laatste[1] + ms]; else schermen.push([huidigScherm, ms]);
  }
  return { id: b.id, speler: b.speler, begin_toestel: b.begin, laatst_toestel: new Date(b.laatst || Date.now()).toISOString(),
    actief_s: Math.round((b.actief_ms || 0) / 1000), keer_open: b.keer_open || 1, schermen: schermen.slice(-120), laatste_scherm: b.laatste_scherm || null,
    laadtijd_ms: b.laadtijd_ms ?? null, beginscherm: beginscherm(), ...techniek() };
}
export async function stuur({ keepalive = false } = {}) {
  if (!aan || bezig || navigator.onLine === false) return;
  bezig = true;
  try {
    tik();
    const s = sessie();
    // Gebeurtenissen: enkel die van wie nu ingelogd is (of zonder account); van een ander account wachten ze.
    const q = lees(WACHT, []);
    const mag = (e) => (e.speler ? s?.tok && e.speler === s.id : true);
    const klaar = new Set();
    const groepen = [q.filter((e) => mag(e) && e.speler), q.filter((e) => mag(e) && !e.speler)];
    for (const groep of groepen) {
      for (let i = 0; i < groep.length; i += 50) {
        const deel = groep.slice(i, i + 50);
        await post('gebeurtenissen?on_conflict=uid', deel, { tok: deel[0].speler ? s.tok : null, keepalive });
        deel.forEach((e) => klaar.add(e.uid));
      }
    }
    // Wat ouder is dan 14 dagen en niet verstuurd kon worden (bv. van een account dat hier niet meer inlogt), valt weg.
    const grens = Date.now() - 14 * 86400000;
    schrijf(WACHT, lees(WACHT, []).filter((e) => !klaar.has(e.uid) && Date.parse(e.tijd_toestel) > grens));
    // Het bezoek (en een vorig bezoek dat nog niet helemaal verstuurd was)
    for (const b of [vorigBezoek, bezoek]) {
      if (!b || !b.vuil || !b.speler || !s?.tok || b.speler !== s.id) continue;
      await post('bezoeken?on_conflict=id', [bezoekRij(b)], { tok: s.tok, keepalive, samenvoegen: true });
      b.vuil = false;
      if (b === vorigBezoek) vorigBezoek = null;
    }
    bewaarBezoek();
  } catch { /* volgende keer opnieuw */ } finally { bezig = false; }
}

// --- Starten (één keer, bij het openen van de app) ---
let gestart = false;
export function start({ laadtijdMs = null } = {}) {
  if (!aan || gestart) return;
  gestart = true;
  try {
    laadtijd = laadtijdMs;
    begin();
    if (bezoek && laadtijd != null && bezoek.laadtijd_ms == null) bezoek.laadtijd_ms = Math.round(laadtijd);
    if (!bezoek.speler && sessie()?.id) bezoek.speler = sessie().id;
    if (beginscherm() && !lees('kdk-beginscherm-gemeld', false)) { meet('beginscherm_eerst'); schrijf('kdk-beginscherm-gemeld', true); }
    if (laadtijd != null && laadtijd > 5000) fout('traag', { ms: laadtijd, bericht: 'Opstarten duurde lang' });
    setInterval(tik, TIK_MS);
    setInterval(() => { if (document.visibilityState === 'visible') stuur(); }, STUUR_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        tik(); sluitScherm(); zichtbaarSinds = null; bewaarBezoek(); stuur({ keepalive: true });
      } else {
        const nu = Date.now();
        if (!bezoek || nu - (bezoek.laatst || 0) >= NIEUW_BEZOEK_MS) { const scr = huidigScherm; begin(nu); huidigScherm = null; if (scr) scherm(scr); }
        else { bezoek.keer_open = (bezoek.keer_open || 1) + 1; bezoek.laatst = nu; bezoek.vuil = true; bewaarBezoek(); }
        zichtbaarSinds = performance.now(); schermSinds = actiefMs();
        stuur();
      }
    });
    window.addEventListener('pagehide', () => { tik(); sluitScherm(); bewaarBezoek(); stuur({ keepalive: true }); });
    window.addEventListener('online', () => stuur());
    setTimeout(() => stuur(), 3000);
  } catch { /* niets */ }
}
// Na inloggen of uitloggen: het bezoek hoort bij de nieuwe speler.
export function wisselSpeler() {
  if (!aan || !bezoek) return;
  const id = sessie()?.id || null;
  if (bezoek.speler === id) return;
  tik(); sluitScherm(); vorigBezoek = bezoek.vuil ? bezoek : null;
  bezoek = null; begin(); huidigScherm = null;
}
