// Pushmelding op de gsm: na 3 dagen zonder nieuw level, en later als het maandrapport klaarstaat. Enkel als de speler dat zelf aanzet (zie supabase/pushmeldingen.sql).
import { h, toast } from './ui.js';
import { isIos, opBeginscherm } from './installeren.js';
import * as data from './data.js';

const KAN = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const NEE = 'kdk-melding-nee', VOOR = 'kdk-melding-speler';
let sleutel = null;

async function toestel() {
  const reg = KAN && await navigator.serviceWorker.getRegistration();
  return reg ? { reg, sub: await reg.pushManager.getSubscription() } : null;
}

// 'aan', 'uit', 'geweigerd', 'beginscherm' (iPhone in Safari) of null (kan hier niet, of de databank is nog niet klaar).
async function stand(spelerId) {
  try {
    sleutel = await data.pushSleutel();
    if (!sleutel) return null;
    if (isIos && !opBeginscherm()) return 'beginscherm';
    const t = await toestel();
    if (!t) return null;
    if (Notification.permission === 'denied') return 'geweigerd';
    return t.sub && Notification.permission === 'granted' && localStorage.getItem(VOOR) === spelerId ? 'aan' : 'uit';
  } catch { return null; }
}

async function zetAan(spelerId) {
  if (await Notification.requestPermission() !== 'granted') { data.meld('melding_geweigerd'); return false; }
  const t = await toestel();
  if (t.sub) await t.sub.unsubscribe();
  const ruw = atob(sleutel.replace(/-/g, '+').replace(/_/g, '/'));
  const sub = await t.reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(ruw, (c) => c.charCodeAt(0)) });
  const { endpoint, keys } = sub.toJSON();
  try { await data.pushAan(endpoint, keys.p256dh, keys.auth); } catch (e) { await sub.unsubscribe().catch(() => {}); throw e; }
  localStorage.setItem(VOOR, spelerId); localStorage.removeItem(NEE);
  data.meld('melding_aangezet');
  return true;
}

async function zetUit() {
  const t = await toestel();
  localStorage.removeItem(VOOR);
  if (t?.sub) { const { endpoint } = t.sub; await t.sub.unsubscribe(); await data.pushUit(endpoint); data.meld('melding_uitgezet'); }
}
// Bij uitloggen: dit toestel krijgt geen meldingen meer van de vorige speler. Hoogstens 3 seconden wachten.
data.bijUitloggen(() => Promise.race([zetUit(), new Promise((r) => { setTimeout(r, 3000); })]));

// De vraag of schakelaar. vragen: true toont ze enkel zolang de speler nog niet koos (scherm van de buit); anders altijd (bij 'Ik').
export function meldingVak(spelerId, { vragen = false } = {}) {
  const vak = h('div', { class: 'kaart', hidden: true, style: { display: 'none', flexDirection: 'column', gap: '10px' } });
  const teken = async () => {
    const s = await stand(spelerId);
    const weg = !s || (vragen && (s === 'aan' || s === 'geweigerd' || localStorage.getItem(NEE)));
    vak.hidden = weg; vak.style.display = weg ? 'none' : 'flex';
    if (weg) return;
    const knop = (tekst, klasse, doe) => { const k = h('button', { class: klasse, type: 'button', onclick: async () => { k.disabled = true; try { await doe(); } catch { toast('Dat lukte niet. Probeer het later nog eens.'); } teken(); } }, tekst); return k; };
    const aan = (tekst) => knop(tekst, 'knop', async () => { toast(await zetAan(spelerId) ? 'Je krijgt een seintje op dit toestel' : 'Meldingen staan niet aan'); });
    const nee = h('button', { class: 'linkknop', type: 'button', onclick: () => { localStorage.setItem(NEE, '1'); teken(); } }, 'Nee, dank je');
    const uitleg = { aan: 'Als je 3 dagen geen level speelde, en later één keer per maand bij je rapport.', uit: 'Als je 3 dagen geen level speelde, en later één keer per maand als je rapport klaarstaat. Uitzetten kan altijd bij ‘Ik’.',
      geweigerd: 'Meldingen zijn geblokkeerd op dit toestel. Je kan ze weer toelaten in de instellingen van je telefoon of browser.',
      beginscherm: 'Op een iPhone of iPad kan dat enkel als de app op je beginscherm staat. Tik in Safari op Deel en kies ‘Zet op beginscherm’. Open de app daarna van daar.' }[s];
    vak.replaceChildren(h('b', {}, s === 'aan' ? '🔔 Seintjes staan aan' : 'Wil je een seintje op je gsm?'), h('span', { class: 'zacht' }, uitleg),
      ...(s === 'uit' ? [aan('Ja, graag')] : []), ...(s === 'aan' ? [knop('Uitzetten', 'knop tweede', zetUit)] : []), ...(vragen ? [nee] : []));
  };
  teken();
  return vak;
}
