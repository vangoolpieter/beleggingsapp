// Alles wat met Supabase te maken heeft: inloggen, profiel, voortgang, code.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, MAX_PER_DAG } from './config.js';
import * as meting from './meting.js';

export const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'kdk-sessie' },
});

const WACHT = 'kdk-wachtrij'; // schrijfacties die nog niet bij Supabase raakten (bv. geen netwerk)

// De aanmelding is er nog, maar kon niet vernieuwd worden (slecht internet): dat is iets anders dan uitgelogd zijn.
export class GeenVerbinding extends Error {}
export async function huidigeGebruiker(wachtMs = 8000) {
  const traag = new Promise((klaar) => setTimeout(() => klaar({ data: {}, error: true }), wachtMs));
  const { data, error } = await Promise.race([sb.auth.getSession(), traag]);
  if (data.session) return data.session.user;
  if (error && sessieNu()) throw new GeenVerbinding();
  return null;
}
// Zodra de aanmelding toch nog vernieuwd raakt.
export function bijAangemeld(doe) { sb.auth.onAuthStateChange((_, sessie) => { if (sessie) setTimeout(doe, 0); }); }

export async function inloggen(email, wachtwoord) {
  const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password: wachtwoord });
  if (error) {
    const m = String(error.message || '');
    if (/invalid login/i.test(m)) throw new Error('Dat e-mailadres of wachtwoord klopt niet.');
    if (/email not confirmed/i.test(m)) throw new Error('Dit account is nog niet bevestigd. Vraag de beheerder om het te bevestigen in Supabase.');
    if (/fetch|network/i.test(m)) throw new Error('Geen verbinding. Probeer opnieuw als je internet hebt.');
    throw new Error('Inloggen lukte niet: ' + m);
  }
  return data.user;
}

// Voornaam en geboortejaar van de speler: bewaard bij het eigen account (geen extra databasekolom nodig).
export async function bewaarOverJou({ voornaam, geboortejaar }) {
  const { data, error } = await sb.auth.updateUser({ data: { voornaam, geboortejaar } });
  if (error) throw new Error('Bewaren lukte niet. ' + (error.message || ''));
  return data?.user || null;
}

let voorUitloggen = null;
export function bijUitloggen(doe) { voorUitloggen = doe; }
export async function uitloggen() {
  try { await voorUitloggen?.(); } catch { /* uitloggen gaat altijd door */ }
  await sb.auth.signOut({ scope: 'local' }); // enkel op dit toestel: op andere toestellen blijf je ingelogd
  localStorage.removeItem('kdk-profiel');
}

export async function laadProfiel(id) {
  const { data, error } = await sb.from('profielen').select('*').eq('id', id).maybeSingle();
  if (error || !data) {
    const bewaard = JSON.parse(localStorage.getItem('kdk-profiel') || 'null');
    if (bewaard?.id === id) return bewaard;
    if (error) throw new Error('Je profiel kon niet geladen worden. ' + (error.message || ''));
    throw new Error('Er bestaat nog geen profiel voor dit account. Heeft de beheerder het databasescript uitgevoerd?');
  }
  localStorage.setItem('kdk-profiel', JSON.stringify(data));
  return data;
}

export async function bewaarProfiel(id, velden) {
  const { error } = await sb.from('profielen').update(velden).eq('id', id);
  if (error) throw new Error('Bewaren lukte niet. ' + (error.message || ''));
}

export async function laadVoortgang(id) {
  const { data, error } = await sb.from('voortgang').select('*').eq('speler', id);
  if (error) {
    return JSON.parse(localStorage.getItem('kdk-voortgang') || '[]');
  }
  localStorage.setItem('kdk-voortgang', JSON.stringify(data));
  return data;
}

export async function laadCode(id) {
  const { data, error } = await sb.from('code').select('level,getal,gekraakt').eq('speler', id).order('level');
  if (error) return JSON.parse(localStorage.getItem('kdk-code') || '[]');
  localStorage.setItem('kdk-code', JSON.stringify(data));
  return data;
}

// Schrijfacties: eerst proberen, anders in de wachtrij voor later.
async function schrijf(actie) {
  try {
    await voerUit(actie);
  } catch (e) {
    meting.fout('db', { bericht: `${actie.soort}: ${String(e?.message || e).slice(0, 160)}` });
    const q = JSON.parse(localStorage.getItem(WACHT) || '[]');
    q.push(actie);
    localStorage.setItem(WACHT, JSON.stringify(q));
  }
}

async function voerUit({ soort, rij }) {
  let res;
  if (soort === 'voortgang') res = await sb.from('voortgang').upsert(rij, { onConflict: 'speler,level' });
  else if (soort === 'feedback') res = await sb.from('feedback').upsert(rij, { onConflict: 'uid', ignoreDuplicates: true });
  else if (soort === 'antwoord') res = rij.uid ? await sb.from('antwoorden').upsert(rij, { onConflict: 'uid', ignoreDuplicates: true }) : await sb.from('antwoorden').insert(rij);
  else if (soort === 'gekraakt') res = await sb.from('code').update({ gekraakt: true }).eq('speler', rij.speler).eq('level', rij.level);
  if (res?.error) throw res.error;
}

export async function wachtrijLegen() {
  const q = JSON.parse(localStorage.getItem(WACHT) || '[]');
  if (!q.length) return;
  const over = [];
  for (const actie of q) {
    try { await voerUit(actie); } catch { over.push(actie); }
  }
  localStorage.setItem(WACHT, JSON.stringify(over));
}

// Feedbackknop: één melding, via de wachtrij (zonder internet gaat ze later mee; de uid voorkomt dubbels).
export const bewaarFeedback = (rij) => schrijf({ soort: 'feedback', rij });
// Wie nu ingelogd is, meteen (uit de bewaarde sessie), of null.
export function sessieNu() { try { return JSON.parse(localStorage.getItem('kdk-sessie') || 'null')?.user?.id || null; } catch { return null; } }
export async function laadFeedback() {
  const { data, error } = await sb.from('feedback').select('*').order('tijd', { ascending: false }).limit(200);
  if (error) throw new Error(/does not exist|PGRST205|42P01/i.test(`${error.code} ${error.message}`) ? 'Voer eerst supabase/feedback.sql uit in Supabase.' : 'De meldingen konden niet geladen worden.');
  return data || [];
}
export async function zetOpgelost(id, opgelost) {
  const { error } = await sb.from('feedback').update({ opgelost, opgelost_op: opgelost ? new Date().toISOString() : null }).eq('id', id);
  if (error) throw new Error('Bewaren lukte niet.');
}
// Met de uitgebreide meting ook de antwoordtijd, de poging en een unieke id (niets dubbel); anders enkel het antwoord.
export function bewaarAntwoord(rij) {
  const { duur_ms: duur, poging, ...basis } = rij;
  const volledig = meting.aan ? { ...basis, duur_ms: duur ?? null, poging: poging ?? null, uid: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}` } : basis;
  return schrijf({ soort: 'antwoord', rij: volledig });
}

// Alle antwoorden van een speler, oudste eerst (voor de herhaling bij de start van een level).
// Antwoorden die nog in de wachtrij staan (offline), tellen ook mee.
export async function laadAntwoorden(id) {
  const wacht = JSON.parse(localStorage.getItem(WACHT) || '[]').filter((a) => a.soort === 'antwoord').map((a) => a.rij);
  const { data, error } = await sb.from('antwoorden').select('level, vraag, soort, juist, tijd').eq('speler', id).order('id', { ascending: true });
  return [...(error ? [] : data), ...wacht];
}

// Welke vragen van de eindtest (level 17) kreeg deze speler al? Zo komen eerst nieuwe vragen.
export async function laadGesteldeVragen(id, level = 17) {
  const lokaal = JSON.parse(localStorage.getItem(`kdk-gesteld-${level}`) || '[]');
  const { data, error } = await sb.from('antwoorden').select('vraag').eq('speler', id).eq('level', level);
  if (error) return new Set(lokaal);
  return new Set([...lokaal, ...data.map((r) => r.vraag)]);
}
export function onthoudGesteld(codes, level = 17) {
  const oud = JSON.parse(localStorage.getItem(`kdk-gesteld-${level}`) || '[]');
  localStorage.setItem(`kdk-gesteld-${level}`, JSON.stringify([...new Set([...oud, ...codes])]));
}
// Bonuslevels: afgewerkt bewaren op het toestel, en (als de databank het al toelaat) ook in de voortgang.
export function bewaarBonusAf(id, level, rij) {
  const sleutel = `kdk-bonus-af-${id}`;
  const af = new Set(JSON.parse(localStorage.getItem(sleutel) || '[]')); af.add(level);
  localStorage.setItem(sleutel, JSON.stringify([...af]));
  voerUit({ soort: 'voortgang', rij: { ...rij, bijgewerkt: new Date().toISOString() } }).catch(() => {});
}
export function bonusAf(id, voortgang = []) {
  const af = new Set(JSON.parse(localStorage.getItem(`kdk-bonus-af-${id}`) || '[]'));
  voortgang.forEach((v) => { if (v.level > 100 && v.afgewerkt) af.add(v.level); });
  return af;
}
export async function bewaarVoortgang(rij) {
  await voerUit({ soort: 'voortgang', rij: { ...rij, bijgewerkt: new Date().toISOString() } });
}
export const markeerGekraakt = (speler, level) => schrijf({ soort: 'gekraakt', rij: { speler, level } });

// Beheer
export async function laadSpelers() {
  const { data: profielen, error } = await sb.from('profielen').select('*').order('aangemaakt');
  if (error) throw error;
  const { data: voortgang } = await sb.from('voortgang').select('*');
  return profielen.map((p) => ({ ...p, voortgang: (voortgang || []).filter((v) => v.speler === p.id) }));
}
export async function verwijderGebruiker(speler) {
  const { error } = await sb.rpc('verwijder_gebruiker', { p_speler: speler });
  if (!error) return;
  if (/could not find|does not exist|PGRST202/i.test(`${error.code} ${error.message}`)) throw new Error('Voer eerst supabase/gebruiker_verwijderen.sql uit in Supabase.');
  throw new Error(error.message || 'Verwijderen lukte niet.');
}
export async function zetTest(speler, test) {
  const { error } = await sb.rpc('zet_test', { p_speler: speler, p_test: test });
  if (error) throw new Error(/could not find|PGRST202/i.test(`${error.code} ${error.message}`) ? 'Voer eerst supabase/meting.sql uit in Supabase.' : 'Bewaren lukte niet.');
}
export async function zetWeergavenaam(speler, naam) {
  const { error } = await sb.rpc('zet_weergavenaam', { p_speler: speler, p_naam: naam });
  if (error) throw error;
}

// Persoonlijk kaartje (tabel kaartjes, zie supabase/kaartjes.sql). Bestaat de tabel nog niet, dan is er gewoon geen kaartje.
export async function laadKaartje(id) {
  try { const { data } = await sb.from('kaartjes').select('kaart, kluis, heeft_audio_kaart, heeft_audio_kluis, heeft_foto_kaart, heeft_foto_kluis').eq('speler', id).maybeSingle(); return data || null; } catch { return null; }
}
export async function laadKaartjes() {
  const { data, error } = await sb.from('kaartjes').select('speler, kaart, kluis, heeft_audio_kaart, heeft_audio_kluis, heeft_foto_kaart, heeft_foto_kluis');
  return error ? null : data || [];
}
export const laadOpname = (id, soort) => laadBijlage(id, soort === 'kluis' ? 'audio_kluis' : 'audio_kaart');
export const laadFoto = (id, soort) => laadBijlage(id, soort === 'kluis' ? 'foto_kluis' : 'foto_kaart');
async function laadBijlage(id, kolom) {
  const { data } = await sb.from('kaartjes').select(kolom).eq('speler', id).maybeSingle();
  return data?.[kolom] || null;
}
export async function bewaarKaartje(id, velden) {
  const { error } = await sb.from('kaartjes').upsert({ speler: id, ...velden }, { onConflict: 'speler' });
  if (error) throw new Error('Bewaren lukte niet. ' + (error.message || ''));
}

// Pushmeldingen (zie supabase/pushmeldingen.sql). Zonder die tabellen is er geen sleutel en verschijnt de vraag niet.
export async function pushSleutel() { const { data, error } = await sb.rpc('push_publiek'); return error || typeof data !== 'string' ? null : data; }
export async function pushAan(endpoint, p256dh, auth) { const { error } = await sb.rpc('push_aan', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth }); if (error) throw new Error(error.message); }
export async function pushUit(endpoint) { await sb.rpc('push_uit', { p_endpoint: endpoint }); }

// Bonuslevel 'Beleg je € 1.000': één verdeling per speler (tabel bonus_portefeuille, zie supabase/bonus.sql).
// Geeft null als er nog geen verdeling is; gooit 'niet-klaar' als de tabel nog niet bestaat.
export async function laadBonus(id) {
  const { data, error } = await sb.from('bonus_portefeuille').select('*').eq('speler', id).maybeSingle();
  if (error) {
    if (/does not exist|schema cache|permission|relation/i.test(error.message || '') || error.code === '42P01' || error.code === 'PGRST205') throw new Error('niet-klaar');
    throw new Error(error.message || 'laden mislukt');
  }
  return data || null;
}
export async function bewaarBonus(rij) {
  const { error } = await sb.from('bonus_portefeuille').insert(rij);
  if (error) throw new Error(/duplicate/i.test(error.message || '') ? 'Je verdeling was al bewaard.' : 'Bewaren lukte niet. ' + (error.message || ''));
}
export async function wisBonus(id) {
  const { error } = await sb.from('bonus_portefeuille').delete().eq('speler', id);
  if (error) throw new Error('Wissen lukte niet. ' + (error.message || ''));
}

// ---------------------------------------------------------------------------
// Uitnodigingen (zie supabase/uitnodigingen.sql)
// ---------------------------------------------------------------------------
export async function uitnodigingInfo(code) {
  const { data, error } = await sb.rpc('uitnodiging_info', { p_code: code });
  if (error) throw new Error('niet-klaar');
  return data?.[0] || null;
}
// Elk kind krijgt een eigen login op basis van het adres van de ouder: ouder+kdk-naam-xxxx@domein.
export function loginVoorKind(ouderEmail, voornaam) {
  const [lokaal, domein] = ouderEmail.toLowerCase().split('@');
  const slug = voornaam.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '').slice(0, 12) || 'kind';
  const r = Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, '0')).join('');
  return `${lokaal}+kdk-${slug}-${r}@${domein}`;
}
export async function maakKind({ code, ouderEmail, voornaam, geboortejaar, wachtwoord, naamOuder, toestemmingTekst }) {
  const email = loginVoorKind(ouderEmail, voornaam);
  const { data, error } = await sb.auth.signUp({ email, password: wachtwoord, options: { data: {
    uitnodiging: code, toestemming: 'ja', toestemming_naam: naamOuder, toestemming_tekst: toestemmingTekst, voornaam, geboortejaar } } });
  if (error) {
    const m = error.message || '';
    if (/password/i.test(m)) throw new Error('Kies een wachtwoord van minstens 8 tekens.');
    if (/database error|geldig|geen kinderen meer/i.test(m)) throw new Error('Dit kind kon niet toegevoegd worden: de gezinslink is verlopen of al voor 3 kinderen gebruikt. Vraag een nieuwe link aan de beheerder.');
    throw new Error('Het account maken lukte niet. ' + m);
  }
  if (!data.session) throw new Error('Het account is gemaakt, maar moet nog bevestigd worden. Vraag de beheerder om hulp.');
  return data.user;
}
export async function maakOuder({ code, email, voornaam, geboortejaar, wachtwoord }) {
  const { data, error } = await sb.auth.signUp({ email, password: wachtwoord, options: { data: {
    uitnodiging: code, rol: 'ouder', toestemming: 'ja', toestemming_naam: voornaam, toestemming_tekst: 'Eigen account van de ouder', voornaam, geboortejaar } } });
  if (error) {
    const m = error.message || '';
    if (/already registered|already exists/i.test(m)) throw new Error('Er bestaat al een account met dit e-mailadres. Log gewoon in.');
    if (/password/i.test(m)) throw new Error('Kies een wachtwoord van minstens 8 tekens.');
    if (/database error|speelt de ouder al/i.test(m)) throw new Error('Met deze gezinslink speelt de ouder al mee, of de link is niet meer geldig.');
    throw new Error('Het account maken lukte niet. ' + m);
  }
  if (!data.session) throw new Error('Het account is gemaakt, maar moet nog bevestigd worden. Vraag de beheerder om hulp.');
  return data.user;
}
export async function laadUitnodigingen() {
  const { data, error } = await sb.from('uitnodigingen').select('*, gezin_leden(voornaam, geboortejaar, ouder)').order('aangemaakt', { ascending: false });
  if (error) throw new Error(/does not exist|schema cache|relation/i.test(error.message || '') ? 'niet-klaar' : error.message);
  return data || [];
}
export async function maakUitnodiging(rij) {
  const tekens = 'abcdefghjkmnpqrstuvwxyz23456789';
  const code = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => tekens[b % tekens.length]).join('');
  const { data, error } = await sb.from('uitnodigingen').insert({ code, ...rij }).select().single();
  if (error) throw new Error('De uitnodiging maken lukte niet. ' + (error.message || ''));
  return data;
}
export async function markeerVerstuurd(code) {
  await sb.from('uitnodigingen').update({ verstuurd_op: new Date().toISOString() }).eq('code', code);
}
// Uitnodigingsmail in de wachtrij zetten (supabase/uitnodigingsmail.sql): de taak 'Uitnodigingsmails' in GitHub verstuurt ze
// vanaf het adres van Beurscode. Zonder mail: uit de wachtrij halen.
export async function zetMailKlaar(code, mail) {
  const { error } = await sb.from('uitnodigingen').update({ mail_gevraagd_op: mail ? new Date().toISOString() : null,
    mail_onderwerp: mail?.onderwerp ?? null, mail_tekst: mail?.tekst ?? null, mail_fout: null }).eq('code', code);
  if (error) throw new Error(mail ? 'De mail klaarzetten lukte niet.' : 'Annuleren lukte niet.');
}
// Tweede ouder: krijgt enkel de rapporten. Lukt het niet, dan is het kind wel al toegevoegd.
export async function zetTweedeOuder(email) {
  try { const { data, error } = await sb.rpc('zet_tweede_ouder', { p_email: email }); return !error && data === true; } catch { return false; }
}
export async function wijzigTweedeOuder(code, email) {
  const { error } = await sb.from('uitnodigingen').update({ tweede_email: email }).eq('code', code);
  if (error) throw new Error('Bewaren lukte niet.');
}
export async function wisUitnodiging(code) {
  const { error } = await sb.from('uitnodigingen').delete().eq('code', code);
  if (error) throw new Error('Wissen lukte niet.');
}

// Vergelijken binnen het gezin: de leden met dezelfde gezinslink, en hun bonusportefeuilles.
export async function laadGezin(id) {
  const { data: leden, error } = await sb.from('gezin_leden').select('speler, code, voornaam, ouder');
  if (error || !leden) return [];
  const codes = new Set(leden.filter((l) => l.speler === id).map((l) => l.code));
  const gezin = leden.filter((l) => codes.has(l.code));
  if (gezin.length < 2) return [];
  const { data: porten } = await sb.from('bonus_portefeuille').select('*').in('speler', gezin.map((l) => l.speler));
  return gezin.map((l) => ({ ...l, port: (porten || []).find((p) => p.speler === l.speler) || null }));
}
export async function laadGezinsleden() {
  const { data } = await sb.from('gezin_leden').select('speler, code, ouder');
  return data || [];
}
export async function koppelAanGezin(speler, code, ouder = false) {
  const { error } = await sb.rpc('koppel_aan_gezin', { p_speler: speler, p_code: code || '', p_ouder: ouder });
  if (error) throw new Error('Koppelen lukte niet. ' + (error.message || ''));
}

// ---------------------------------------------------------------------------
// Gebruik meten (zie supabase/statistieken.sql): een korte, vaste lijst momenten, in de eigen databank.
// Mag nooit iets tegenhouden: fouten worden stil genegeerd.
// ---------------------------------------------------------------------------
const SESSIE = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)).slice(0, 12);
let meldSpeler = null;
export function zetMeldSpeler(id) { meldSpeler = id || null; }
function toestel() {
  const u = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/.test(u) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iphone';
  return /Android/.test(u) ? 'android' : 'computer';
}
const beginscherm = (() => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch { return false; } })();
export function meld(soort, { level = null, stap = null, waarde = null } = {}) {
  if (meting.aan) { // de uitgebreide meting neemt het over: met wachtrij, groepjes en unieke id
    if (soort === 'fout') meting.fout(waarde?.soort || 'js', waarde || {});
    else meting.meet(soort, { level, stap, waarde });
    return;
  }
  try {
    sb.from('gebeurtenissen').insert({ speler: meldSpeler, soort, level, stap, waarde, toestel: toestel(), beginscherm, sessie: SESSIE })
      .then(() => {}, () => {});
  } catch { /* niets */ }
}

// Nieuwe levels (1 tot 16) per kalenderdag, voor de pauzetip en de daggrens (MAX_PER_DAG in config.js, 0 = geen).
// Opnieuw spelen, de eindtest en de bonuslevels tellen niet.
export const dagVol = (aantal) => MAX_PER_DAG > 0 && aantal >= MAX_PER_DAG;
const dag = (d) => { const x = new Date(d); return `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`; };
export function vandaagAf(voortgang = [], behalve = null) {
  const vandaag = dag(Date.now());
  return voortgang.filter((v) => v.level >= 1 && v.level <= 16 && v.level !== behalve && v.afgewerkt && v.afgewerkt_op && dag(v.afgewerkt_op) === vandaag).length;
}
export const opDag = (d) => !!d && dag(d) === dag(Date.now());
