// Alles wat met Supabase te maken heeft: inloggen, profiel, voortgang, code.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

export const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'kdk-sessie' },
});

const WACHT = 'kdk-wachtrij'; // schrijfacties die nog niet bij Supabase raakten (bv. geen netwerk)

export async function huidigeGebruiker() {
  const { data } = await sb.auth.getSession();
  return data.session?.user || null;
}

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

export async function uitloggen() {
  await sb.auth.signOut();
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
  } catch {
    const q = JSON.parse(localStorage.getItem(WACHT) || '[]');
    q.push(actie);
    localStorage.setItem(WACHT, JSON.stringify(q));
  }
}

async function voerUit({ soort, rij }) {
  let res;
  if (soort === 'voortgang') res = await sb.from('voortgang').upsert(rij, { onConflict: 'speler,level' });
  else if (soort === 'antwoord') res = await sb.from('antwoorden').insert(rij);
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

export const bewaarAntwoord = (rij) => schrijf({ soort: 'antwoord', rij });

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
export async function zetNiveau(speler, niveau) {
  const { error } = await sb.rpc('zet_niveau', { p_speler: speler, p_niveau: niveau });
  if (error) throw error;
}
export async function zetWeergavenaam(speler, naam) {
  const { error } = await sb.rpc('zet_weergavenaam', { p_speler: speler, p_naam: naam });
  if (error) throw error;
}
