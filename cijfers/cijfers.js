// Dashboard voor de beheerder. De losse rijen komen uit public.cijfers_rijen (supabase/cijfers.sql), die enkel de beheerder antwoordt.
// rekenen.js maakt er cijfers van, dit bestand toont ze. Een nieuwe grafiek vraagt dus geen nieuwe SQL.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '../js/config.js';
import * as R from './rekenen.js';

// Eigen sessie, los van de app: hier in- of uitloggen verandert niets aan wie op dit toestel in de app zit.
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'kdk-cijfers' } });
const wortel = document.getElementById('pagina'); const tip = document.getElementById('tip');
const PAGINAS = [['overzicht', 'Overzicht'], ['spelers', 'Spelers'], ['levels', 'Levels'], ['vragen', 'Vragen'], ['gebruik', 'Gebruik'], ['feedback', 'Feedback en techniek']];

function h(naam, attrs = {}, ...kinderen) {
  const el = document.createElement(naam);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el[k] = v; else if (k === 'style') Object.assign(el.style, v); else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kinderen.flat(4).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
// ---------- Tekst en getallen ----------
const getal = (n, d = 0) => (n === null || n === undefined ? '–' : Number(n).toLocaleString('nl-BE', { maximumFractionDigits: d }));
const proc = (n) => (n === null || n === undefined ? '–' : `${Math.round(n)}%`);
const duur = (sec) => { if (sec === null || sec === undefined) return '–'; if (sec < 90) return `${Math.round(sec)} s`; const m = sec / 60; return m < 60 ? `${getal(m, m < 10 ? 1 : 0)} min` : m >= 600 ? `${getal(m / 60)} uur` : `${Math.floor(Math.round(m) / 60)} u ${Math.round(m) % 60} min`; };
const mv = (n, een, meer) => `${getal(n)} ${Number(n) === 1 ? een : meer}`;
const dagmaand = (t) => new Date(t * 1000).toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' });
const dagtijd = (t) => new Date(t * 1000).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const naamVan = (k) => { const s = ruw?.spelers.find((x) => x.k === k); return s ? kort(s.naam) : 'onbekend'; };
const kort = (n) => String(n || 'onbekend').replace(/ · [0-9a-f]{4}$/, '');
const levelNaam = (n) => (n === 17 ? 'Eindtest' : n > 100 ? `Bonus ${n - 100}` : `Level ${n}`);
function geleden(t) { if (!t) return 'nog niet'; const m = Math.round((Date.now() / 1000 - t) / 60); return m < 3 ? 'nu bezig' : m < 60 ? `${m} min geleden` : m < 1440 ? `${Math.round(m / 60)} uur geleden` : m < 14 * 1440 ? `${Math.round(m / 1440)} d geleden` : dagmaand(t); }
// Plaats in een level zoals de app ze toont: '4/9 · Rente tegen inflatie'
function plaats(n, o) {
  const b = inhoud[n]?.blokjes; if (!b) return o || '?'; const tot = b.length + 6; const m = /^blok(\d+)$/.exec(o || '');
  if (m) return `${Number(m[1]) + 2}/${tot} · ${b[m[1] - 1]?.titel || 'uitleg'}`;
  const v = { start: [1, 'start'], opwarmer: [2, 'opwarmer'], terugblik: [2, 'herhaling'], simulatie: [b.length + 3, 'simulatie'], vragen: [b.length + 4, 'vragen'], afsluiting: [b.length + 5, 'badge'], getal: [tot, 'getal ontcijferen'] }[o];
  return v ? `${v[0]}/${tot} · ${v[1]}` : o || '?';
}
const SCHERM = { leerpad: 'Leerpad', kluis: 'Kluis', ik: 'Ik', login: 'Inloggen', kennismaking: 'Kennismaking', installeren: 'Installeren', kaartje: 'Kaartje', beheer: 'Beheer', 'eindtest-intro': 'Eindtest, intro', 'eindtest-vragen': 'Eindtest, vragen', 'beleg-verdelen': 'Startkapitaal verdelen', 'beleg-rapport': 'Rapport' };
const scherm = (s) => { const m = /^L(\d+)-(.+)$/.exec(s || ''); return m ? `${levelNaam(+m[1])} · ${plaats(+m[1], m[2])}` : SCHERM[s] || s || '–'; };
const KNOP = { stem_aan: 'Stem aangezet', stem_uit: 'Stem uitgezet', melden_open: 'Feedback geopend', melden_gesloten: 'Feedback gesloten zonder te versturen', volgend_level: 'Volgend level', pauze_nemen: 'Pauze nemen', toch_verder: 'Toch verder (na de pauzetip)', ik_naam: 'Ik: naam', ik_uiterlijk: 'Ik: uiterlijk', ik_uitleg: 'Ik: uitleg van de knoppen', ik_kaartje: 'Ik: kaartje', privacy: 'Privacytekst', over: 'Over Beurscode', uitloggen: 'Uitloggen' };
const SOORT = { tekst: 'Tekst', werkt_niet: 'Werkt niet', geluid: 'Geluid', te_moeilijk: 'Te moeilijk', te_makkelijk: 'Te makkelijk', idee: 'Idee' };
const GEZICHT = [['😐', 'Niet zo'], ['🙂', 'Gaat wel'], ['😊', 'Leuk'], ['😄', 'Heel leuk'], ['🤩', 'Super']];
const vraagTekst = (n, code) => (n === 17 ? eindtest[code] : inhoud[n]?.vragen?.[code]);
const zinTekst = (n, id) => { for (const b of inhoud[n]?.blokjes || []) for (const k of b.kaarten) for (const z of k.coach) if (z.id === id) return z.tekst; return null; };

// ---------- Bouwstenen ----------
const kaart = (titel, uitleg, opties, ...kind) => h('section', { class: `kaart${opties?.breed ? ' breed' : ''}`, id: opties?.id }, h('h2', {}, titel), uitleg && h('p', { class: 'zacht' }, uitleg), kind);
const leeg = (t = 'Nog geen gegevens in deze periode.') => h('p', { class: 'zacht leeg' }, t);
const balk = (deel, klas = '') => h('div', { class: `balk ${klas}` }, h('i', { style: { width: `${Math.max(0, Math.min(100, deel || 0))}%` } }));
const weinig = (n, wat = '') => (n < R.MIN ? h('span', { class: 'weinig', title: 'Te weinig om iets te besluiten' }, `${mv(n, 'keer', 'keer')}${wat}: weinig`) : h('span', { class: 'zacht' }, `${getal(n)}×`));
const metN = (v, n) => h('span', { class: n < R.MIN ? 'grijs' : null }, proc(v));
function tabel(koppen, rijen) {
  const kop = koppen.map((k) => (typeof k === 'string' ? { t: k } : k));
  return h('div', { class: 'schuif', tabindex: 0 }, h('table', {}, h('thead', {}, h('tr', {}, kop.map((k) => h('th', { class: k.r ? 'r' : null }, k.doe ? h('button', { class: 'sorteer', 'aria-pressed': String(!!k.aan), onclick: k.doe }, k.t, k.aan ? (k.op ? ' ↑' : ' ↓') : '') : k.t)))),
    h('tbody', {}, rijen.map((r) => (r instanceof Node ? r : h('tr', {}, r.map((c, i) => h('td', { class: kop[i]?.r ? 'r' : null }, c))))))));
}
function openRij(cellen, koppen, sleutel, maak) { // rij die openklapt
  const detail = h('tr', { class: 'detail', hidden: !open.has(sleutel) }, h('td', { colspan: cellen.length }));
  const vul = () => { if (!detail.firstChild.firstChild) detail.firstChild.append(maak()); };
  if (open.has(sleutel)) vul();
  const wissel = () => { const toe = !detail.hidden; detail.hidden = toe; if (toe) open.delete(sleutel); else { open.add(sleutel); vul(); } rij.setAttribute('aria-expanded', String(!toe)); };
  const rij = h('tr', { class: 'klik', tabindex: 0, role: 'button', 'aria-expanded': String(open.has(sleutel)), onclick: wissel, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wissel(); } } }, cellen.map((c, i) => h('td', { class: koppen[i]?.r ? 'r' : null }, c)));
  return [rij, detail];
}
function metTip(el, tekst) {
  el.tabIndex = 0; el.setAttribute('aria-label', tekst); if (!el.getAttribute('role')) el.setAttribute('role', 'img');
  const toon = () => { const r = el.getBoundingClientRect(); tip.textContent = tekst; tip.hidden = false; const b = tip.offsetWidth / 2 + 6; tip.style.left = `${Math.max(b, Math.min(innerWidth - b, r.left + r.width / 2))}px`; tip.style.top = `${Math.max(56, r.top)}px`; };
  el.onmouseenter = toon; el.onfocus = toon; el.addEventListener('click', toon); el.onmouseleave = el.onblur = () => { tip.hidden = true; };
  return el;
}
// Staafjes in de tijd: per dag, of per week als de periode langer is dan een maand. ▾ = die dag wijzigde er iets in de app.
function tijdlijn(punten, waarde, vorm) {
  const max = Math.max(...punten.map(waarde), 1e-9); const top = punten.findIndex((p) => waarde(p) === max); const stap = Math.max(1, Math.ceil(punten.length / 6));
  return [h('div', { class: 'staafjes' }, punten.map((p, i) => { const v = waarde(p); const w = wijzigingen.filter((x) => x.t >= p.van && x.t < p.tot);
    return metTip(h('div', { class: 'staafje' }, w.length ? h('em', {}, '▾') : null, v && (i === top || i === punten.length - 1) ? h('span', {}, vorm(v)) : null, h('i', { style: { height: v ? `${Math.max(2, v / max * 80)}%` : '0' } })),
      `${dagmaand(p.van)}${p.tot - p.van > 100000 ? ` tot ${dagmaand(p.tot - 7200)}` : ''}: ${vorm(v)}${w.length ? ` · ${mv(w.length, 'aanpassing', 'aanpassingen')} in de app` : ''}`); })),
  h('div', { class: 'aslabels', 'aria-hidden': 'true' }, punten.map((p, i) => h('span', {}, i === punten.length - 1 || (i % stap === 0 && punten.length - 1 - i >= stap * 0.8) ? dagmaand(p.van) : '')))];
}
function stukken(van, tot) {
  const week = tot - van > 32 * R.DAG; const uit = []; let t = week ? R.weekBegin(van) : R.dagBegin(van);
  while (t < tot) { const d = new Date(t * 1000); d.setDate(d.getDate() + (week ? 7 : 1)); const n = d.getTime() / 1000; uit.push({ van: t, tot: n }); t = n; }
  return uit;
}
const per = (punten, rijen, f) => punten.map((p) => ({ ...p, r: rijen.filter((x) => x.t >= p.van && x.t < p.tot) })).map((p) => ({ ...p, v: f(p.r) }));
const tweeBalken = (a, b, na, nb) => h('div', { class: 'twee' }, h('div', {}, balk(a, 'een'), h('span', {}, `${na} ${proc(a)}`)), h('div', {}, balk(b), h('span', {}, `${nb} ${proc(b)}`)));

// ---------- Stand en filters ----------
let ruw = null; const inhoud = {}; const eindtest = {}; let themas = []; let titels = {}; let wijzigingen = []; let extra = {}; const open = new Set(); let geladen = 0; let bezig = false;
const START = { periode: '30', sinds: '', rol: 'kind', leeftijd: '', k: '' };
let F = { ...START }; try { F = { ...F, ...JSON.parse(localStorage.getItem('kdk-cijfers-filter') || '{}') }; } catch { /* standaard */ }
let sorteer = { k: 'juist', op: true }; let vraagLevel = '';
const LEEFTIJD = { '-12': [0, 12], '13-14': [13, 14], '15-17': [15, 17], '18+': [18, 200] };
function filter() {
  const nu = Math.floor(Date.now() / 1000) + 60; const begin = R.dagBegin(nu); const eersteT = Math.min(nu - R.DAG, ...ruw.spelers.map((s) => s.sinds));
  let van = F.periode === '7' ? begin - 6 * R.DAG : F.periode === '30' ? begin - 29 * R.DAG : F.periode === 'sinds' && F.sinds ? new Date(`${F.sinds}T00:00:00`).getTime() / 1000 : R.dagBegin(eersteT);
  if (!(van < nu)) van = begin;
  const l = LEEFTIJD[F.leeftijd]; const ks = new Set(ruw.spelers.filter((s) => (!F.rol || (F.rol === 'ouder') === (s.rol === 'ouder')) && (!l || (s.leeftijd >= l[0] && s.leeftijd <= l[1])) && (!F.k || String(s.k) === F.k)).map((s) => s.k));
  const alleen = ks.size < ruw.spelers.length;
  return { nu, van, tot: nu, ks, alleen, vorig: F.periode === 'alles' ? null : { van: van - (nu - van), tot: van } };
}
function filterbalk() {
  const zet = (k) => (e) => { F[k] = e.target.value; if (k === 'periode' && F.periode === 'sinds' && !F.sinds) F.sinds = new Date(Date.now() - 864e5).toISOString().slice(0, 10); try { localStorage.setItem('kdk-cijfers-filter', JSON.stringify({ ...F, k: '' })); } catch { /* vol */ } teken(); };
  const kiezer = (naam, k, opties) => h('label', {}, h('span', {}, naam), h('select', { onchange: zet(k) }, opties.map(([w, t]) => h('option', { value: w, selected: F[k] === w }, t))));
  const anders = Object.keys(START).some((k) => k !== 'sinds' && F[k] !== START[k]);
  return h('div', { class: 'filters' }, kiezer('Periode', 'periode', [['7', 'Laatste 7 dagen'], ['30', 'Laatste 30 dagen'], ['alles', 'Alles'], ['sinds', 'Sinds een datum']]),
    F.periode === 'sinds' ? h('label', {}, h('span', {}, 'Vanaf'), h('input', { type: 'date', value: F.sinds, max: new Date().toISOString().slice(0, 10), onchange: zet('sinds') })) : null,
    kiezer('Wie', 'rol', [['', 'Iedereen'], ['kind', 'Kinderen'], ['ouder', 'Ouders']]),
    kiezer('Leeftijd', 'leeftijd', [['', 'Alle'], ['-12', 'Tot 12 jaar'], ['13-14', '13 en 14 jaar'], ['15-17', '15 tot 17 jaar'], ['18+', '18 en ouder']]),
    kiezer('Speler', 'k', [['', 'Alle'], ...[...ruw.spelers].sort((a, b) => kort(a.naam).localeCompare(kort(b.naam))).map((s) => [String(s.k), kort(s.naam)])]),
    anders ? h('button', { onclick: () => { F = { ...START }; localStorage.removeItem('kdk-cijfers-filter'); teken(); } }, 'Wis filters') : null);
}
const naar = (pagina, id) => { if (id) { open.add(id); } location.hash = pagina; };

// ---------- 1. Overzicht ----------
function overzicht(P) {
  const { D, V, f } = P; const nu = R.totalen(D); const was = V && R.totalen(V);
  const tegel = (naam, k, vorm, n) => h('div', { class: 'kaart tegel' }, h('span', { class: 'zacht' }, naam), h('b', { class: n !== undefined && n < R.MIN ? 'grijs' : null }, nu[k] === null ? '–' : vorm(nu[k])),
    h('span', { class: 'zacht' }, was && was[k] !== null ? `periode ervoor: ${vorm(was[k])}` : 'nog geen vergelijking'));
  const lvls = Array.from({ length: 16 }, (_, i) => R.levelCijfers(D, i + 1)); const punten = [];
  const zet = (ernst, tekst, sub, pagina, id) => punten.push({ ernst, tekst, sub, pagina, id });
  [...R.groepeer(D.fouten.filter((x) => x.soort === 'js' || x.soort === 'db'), (x) => x.bericht)].sort((a, b) => b[1].length - a[1].length).slice(0, 2).forEach(([b, r]) => zet(3, `Fout in de app: ${b || 'onbekend'}`, `${r.length}×, bij ${mv(new Set(r.map((x) => x.k)).size, 'speler', 'spelers')}, laatst ${dagmaand(Math.max(...r.map((x) => x.t)))}`, 'feedback'));
  const fb = D.feedback.filter((x) => !x.opgelost); [...R.groepeer(fb.filter((x) => x.plaats), (x) => x.zin || x.plaats)].filter(([, r]) => new Set(r.map((x) => x.k)).size > 1).sort((a, b) => b[1].length - a[1].length).slice(0, 2).forEach(([, r]) => zet(3, `${mv(new Set(r.map((x) => x.k)).size, 'speler meldt', 'spelers melden')} hetzelfde: ${r[0].level ? `${levelNaam(r[0].level)} · ${plaats(r[0].level, r[0].onderdeel)}` : scherm(r[0].scherm)}`, r.map((x) => x.tekst).filter(Boolean)[0], 'feedback'));
  lvls.filter((l) => l.stopPct >= 20 && l.gestopt >= 3).sort((a, b) => b.stopPct - a.stopPct).slice(0, 2).forEach((l) => zet(2, `Level ${l.level}: ${proc(l.stopPct)} stopt tussendoor`, `Vooral bij ${plaats(l.level, l.stopplaatsen[0].onderdeel)}`, 'levels', `l${l.level}`));
  R.vraagCijfers(D).filter((v) => v.n >= R.MIN && v.juist < 55).sort((a, b) => a.juist - b.juist).slice(0, 3).forEach((v) => zet(2, `Moeilijke vraag: ${proc(v.juist)} juist bij de eerste keer`, `${levelNaam(v.level)} · ${vraagTekst(v.level, v.vraag)?.vraag || v.vraag}`, 'vragen', `v${v.level}-${v.vraag}`));
  const stand = D.spelers.map((s) => ({ s, ...R.stand(s, ruw, f.nu) })); const hulp = stand.filter((x) => x.groep === 'heeft het moeilijk'); if (hulp.length) zet(2, `${mv(hulp.length, 'speler heeft', 'spelers hebben')} het moeilijk`, hulp.slice(0, 5).map((x) => kort(x.s.naam)).join(', '), 'spelers');
  const stil = stand.filter((x) => x.groep === 'stil' && x.stil < 30); if (stil.length) zet(1, `${mv(stil.length, 'speler is', 'spelers zijn')} al een week of langer stil`, stil.slice(0, 5).map((x) => kort(x.s.naam)).join(', ') + (stil.length > 5 ? '…' : ''), 'spelers');
  punten.sort((a, b) => b.ernst - a.ernst);
  const st = stukken(f.van, f.tot); const spel = per(st, D.bezoeken, (r) => R.som(r.map((b) => b.actief))); const tv = [2, 9, 17].map((m) => { const s = D.ev.filter((e) => e.soort === 'tevreden' && e.level === m).map((e) => Number(e.w.score)); return { m, s, gem: R.gem(s) }; });
  return [h('div', { class: 'tegels' }, tegel('Actieve spelers', 'spelers', getal), tegel('Speeltijd', 'minuten', (m) => duur(m * 60)), tegel('Levels afgewerkt', 'levels', getal), tegel('Juist bij de eerste keer', 'juist', proc, nu.juistN), tegel('Hoe leuk (op 5)', 'tevreden', (x) => getal(x, 1), nu.tevredenN), tegel('Bezoeken zonder fout', 'foutloos', (x) => `${getal(x, 1)}%`)),
    h('div', { class: 'raster' },
      kaart('Eerst bekijken', 'Wat nu het meest aandacht vraagt. Tik voor de details.', {}, punten.length ? h('div', { class: 'lijst' }, punten.slice(0, 8).map((p) => h('button', { class: `punt e${p.ernst}`, onclick: () => naar(p.pagina, p.id) }, h('span', { class: 'teken', 'aria-hidden': 'true' }, p.ernst === 3 ? '!' : p.ernst === 2 ? '?' : '·'), h('span', {}, h('b', {}, p.tekst), p.sub && h('small', {}, p.sub))))) : leeg('Niets dringends. Goed bezig.')),
      kaart('Speeltijd', `Per ${st.length && st[0].tot - st[0].van > 100000 ? 'week' : 'dag'}, enkel met de app in beeld. ▾ = die dag wijzigde er iets in de app.`, {}, tijdlijn(spel, (p) => p.v, duur)),
      kaart('Hoe leuk vinden ze het?', 'Smileyvraag op drie momenten, op 5. Kijk vooral naar het verschil: de eerste indruk is vaak wat hoger.', {}, tv.some((x) => x.s.length) ? tv.map((x) => h('div', { class: 'tvr' }, h('div', { class: 'kopje' }, h('b', {}, x.m === 17 ? 'Na de eindtest' : `Na level ${x.m}`), h('span', { class: x.s.length < R.MIN ? 'grijs' : null }, x.s.length ? `${getal(x.gem, 1)} op 5` : '–'), weinig(x.s.length)),
        h('div', { class: 'verdeling' }, GEZICHT.map(([g, n], i) => { const c = x.s.filter((s) => s === i + 1).length; const p = R.pct(c, x.s.length) || 0; return metTip(h('div', {}, h('div', { class: 'kol' }, h('i', { style: { height: `${p}%` } })), h('span', {}, g), h('small', {}, getal(c))), `${n}: ${mv(c, 'speler', 'spelers')} (${proc(p)})`); })))) : leeg('Nog geen antwoorden. De vraag komt na level 2, level 9 en de eindtest.')),
      kaart('Hoe ver staan ze?', 'Spelers die elk level afwerkten. Dit toont altijd de stand van nu.', {}, trap(D)))];
}
function trap(D) { const n = D.spelers.length; if (!n) return leeg(); return h('div', { class: 'trap' }, Array.from({ length: 17 }, (_, i) => { const c = D.voortgang.filter((v) => v.level === i + 1 && v.af).length; return metTip(h('div', { class: 'trede' }, h('span', { class: 'lab' }, i === 16 ? 'Eindtest' : `Level ${i + 1}`), balk(100 * c / n), h('span', { class: 'r' }, getal(c))), `${levelNaam(i + 1)}: ${c} van de ${n} spelers`); })); }

// ---------- 2. Spelers ----------
function spelers(P) {
  const { D, f } = P; const lijst = D.spelers.map((s) => ({ s, ...R.stand(s, ruw, f.nu), min: R.som(D.bezoeken.filter((b) => b.k === s.k).map((b) => b.actief)) })).sort((a, b) => (b.laatst || 0) - (a.laatst || 0));
  const groepen = ['bezig', 'heeft het moeilijk', 'stil', 'klaar', 'nog niet begonnen']; const UITLEG = { bezig: 'speelde de voorbije 7 dagen', 'heeft het moeilijk': 'speelt, maar minder dan 60% juist en een level herhaald', stil: 'al 7 dagen of langer niet gespeeld', klaar: 'eindtest geslaagd', 'nog niet begonnen': 'account zonder bezoek' };
  const kop = [{ t: 'Speler' }, { t: 'Stand' }, { t: 'Laatst actief' }, { t: 'Levels klaar' }, { t: 'Juist', r: 1 }, { t: 'Sterren', r: 1 }, { t: 'Speeltijd', r: 1 }];
  const gez = [...R.groepeer(D.spelers.filter((s) => s.gezin), (s) => s.gezin)];
  return h('div', { class: 'raster' },
    kaart('Waar staan ze?', null, { breed: 1 }, h('div', { class: 'tegels klein' }, groepen.map((g) => h('div', { class: 'tegel vlak' }, h('b', {}, getal(lijst.filter((x) => x.groep === g).length)), h('span', {}, g), h('small', { class: 'zacht' }, UITLEG[g]))))),
    kaart('Alle spelers', 'Tik op een speler voor de resultaten per level en per vraag. Speeltijd volgt de gekozen periode, de rest toont de stand van nu.', { breed: 1 }, lijst.length ? tabel(kop, lijst.flatMap((x) => { const s = x.s;
      return openRij([[h('b', {}, kort(s.naam)), h('div', { class: 'zacht' }, [s.rol, s.leeftijd && `${s.leeftijd} jaar`].filter(Boolean).join(' · '))], h('span', { class: `label g-${x.groep.split(' ')[0]}` }, x.groep), [geleden(x.laatst), x.scherm && h('div', { class: 'zacht' }, scherm(x.scherm))], h('div', { style: { minWidth: '100px' } }, `${s.levels_af} van 16`, balk(100 * s.levels_af / 16)), h('span', { class: s.antwoorden < R.MIN ? 'grijs' : null }, proc(s.pct_juist)), getal(s.sterren), duur(x.min)], kop, `s${s.k}`, () => spelerDetail(s)); })) : leeg('Geen spelers in deze groep. Wis de filters bovenaan.')),
    kaart('Per gezin', 'Hoe ver de kinderen staan, en of de ouder meespeelt.', { breed: 1 }, gez.length ? tabel(['Gezin', 'Kinderen', 'Ouder speelt mee', { t: 'Levels klaar per kind', r: 1 }, { t: 'Samen gespeeld', r: 1 }, 'Laatst actief'], gez.map(([g, r]) => { const kind = r.filter((s) => s.rol === 'kind'); return [kort(g), kind.map((s) => kort(s.naam)).join(', ') || '–', r[0].ouder_speelt_mee ? 'ja' : 'nee', getal(R.gem(kind.map((s) => s.levels_af)), 1), duur(R.som(r.map((s) => s.actieve_minuten)) * 60), geleden(Math.max(...r.map((s) => R.stand(s, ruw, f.nu).laatst || 0)) || null)]; })) : leeg('Nog geen gezinnen in deze groep.')));
}
function spelerDetail(s) {
  const vg = ruw.voortgang.filter((v) => v.k === s.k); const an = ruw.antwoorden.filter((a) => a.k === s.k); const tijd = (n) => R.mediaan(ruw.ev.filter((e) => e.k === s.k && e.soort === 'level_afgewerkt' && e.level === n).map((e) => Number(e.w.actief_s)));
  const mis = an.filter((a) => a.juist === false && (a.soort === 'basis' || a.soort === 'extra')).reverse(); const st = s.stem_aan === null || s.stem_aan === undefined ? null : s.stem_aan ? 'stem aan' : 'stem uit';
  return h('div', { class: 'binnen' }, h('p', { class: 'zacht' }, [`account sinds ${dagmaand(s.sinds)}`, s.gezin && `gezin ${kort(s.gezin)}`, `coach: ${s.begeleider || '–'}${s.coach_naam ? ` (${s.coach_naam})` : ''}`, st, s.kleurmodus, s.os, s.op_beginscherm ? 'app op het beginscherm' : 'in de browser', s.seintjes_aan ? 'seintjes aan' : 'seintjes uit'].filter(Boolean).join(' · ')),
    vg.length ? tabel(['Level', 'Sterren', { t: 'Vragen', r: 1 }, { t: 'Extra (vroeger)', r: 1 }, { t: 'Herhaald', r: 1 }, { t: 'Tijd', r: 1 }, 'Klaar op'], vg.map((v) => [levelNaam(v.level), v.level <= 16 && v.sterren ? '★'.repeat(v.sterren) : '–', v.bt ? `${v.bj}/${v.bt}` : '–', v.et ? `${v.ej}/${v.et}` : '–', v.level === 17 ? mv(v.herhaald, 'poging', 'pogingen') : v.herhaald ? 'ja' : 'nee', duur(tijd(v.level)), v.af && v.t ? dagmaand(v.t) : '–'])) : leeg('Nog geen level afgewerkt.'),
    mis.length ? [h('h3', {}, `Fout bij de eerste keer (${mis.length})`), h('div', { class: 'lijst' }, mis.slice(0, 12).map((a) => h('div', { class: 'item' }, h('span', { class: 'zacht' }, `${levelNaam(a.level)}${a.soort === 'extra' ? ' · verdieping' : ''} · ${dagmaand(a.t)}`), h('div', {}, vraagTekst(a.level, a.vraag)?.vraag || a.vraag), h('div', { class: 'zacht' }, `Koos: ${a.gekozen || '–'}`))), mis.length > 12 ? h('p', { class: 'zacht' }, `En nog ${mis.length - 12} oudere.`) : null)] : null);
}

// ---------- 3. Levels ----------
function levels(P) {
  const { D } = P; const nrs = [...Array.from({ length: 16 }, (_, i) => i + 1), 101, 102, 103]; const c = nrs.map((n) => R.levelCijfers(D, n)).filter((l) => l.gestart || l.beurten || l.klaar); const n = D.spelers.length || 1;
  const kop = [{ t: 'Level' }, { t: 'Spelers klaar' }, { t: 'Gestart', r: 1 }, { t: 'Stopt tussendoor', r: 1 }, { t: 'Tijd', r: 1 }, { t: 'Juist', r: 1 }, { t: 'Herhaald', r: 1 }, { t: 'Meldingen', r: 1 }];
  const w = wijzigingen.filter((x) => !x.vraag);
  return h('div', { class: 'raster' }, kaart('Alle levels', '“Spelers klaar” toont de stand van nu, de rest volgt de periode. Tijd = de middelste speler. Tik op een level voor de tijd per blokje, de animaties en de simulatie. Grijs = weinig gegevens.', { breed: 1 }, c.length ? tabel(kop, c.flatMap((l) => openRij([[h('b', {}, levelNaam(l.level)), h('div', { class: 'zacht' }, titels[l.level] || inhoud[l.level]?.titel || '')], h('div', { style: { minWidth: '100px' } }, getal(l.klaar), balk(100 * l.klaar / n)), getal(l.gestart), metN(l.stopPct, l.gestopt + l.beurten), h('span', { class: l.beurten < R.MIN ? 'grijs' : null }, duur(l.tijd)), metN(l.juist, l.juistN), metN(l.herhaald, l.beurten), getal(l.feedback)], kop, `l${l.level}`, () => levelDetail(l)))) : leeg()),
    kaart('Voor en na een aanpassing', 'Hielp het? Altijd over de hele tijd, los van de periode. Er staat pas een besluit als er aan beide kanten minstens 10 antwoorden of beurten zijn.', { breed: 1 }, voorNaTabel(P, w)));
}
function levelDetail(l) {
  const volg = Object.entries(l.onderdelen).filter(([o]) => o !== 'getal' && o !== 'afsluiting'); const rang = (o) => Number(/^\d+/.exec(plaats(l.level, o))?.[0] || 99); volg.sort((a, b) => rang(a[0]) - rang(b[0])); const max = Math.max(...volg.map((x) => x[1]), 1); const stop = Object.fromEntries(l.stopplaatsen.map((s) => [s.onderdeel, s.n]));
  l.stopplaatsen.filter((s) => !(s.onderdeel in l.onderdelen)).forEach((s) => volg.push([s.onderdeel, null]));
  const kz = R.groepeer(l.verder, (x) => x.w.keuze);
  return h('div', { class: 'binnen' }, volg.length ? [h('h3', {}, 'Tijd en stops per blokje'), tabel(['Blokje', 'Tijd', { t: '', r: 1 }, { t: 'Hier gestopt', r: 1 }], volg.map(([o, s]) => [plaats(l.level, o), h('div', { style: { minWidth: '90px' } }, balk(100 * (s || 0) / max)), duur(s), stop[o] ? h('b', {}, `${stop[o]}×`) : '–']))] : leeg('Nog niemand werkte dit level af in deze periode.'),
    h('p', { class: 'regels' }, [l.beurten && `Gemiddeld ${getal(l.terug, 1)}× teruggebladerd en ${getal(l.overslaan, 1)}× doorgetikt terwijl de coach nog sprak.`, l.beurten && `${proc(l.stil)} speelde met de stem uit.`, l.verder.length && `Heropend na een stop: ${kz.get('verder')?.length || 0}× verdergegaan, ${kz.get('opnieuw')?.length || 0}× opnieuw begonnen.`, l.simGestart && `Simulatie: ${l.simGestart}× gestart, ${l.simKlaar}× uitgespeeld, meestal ${duur(l.simTijd)}.`].filter(Boolean).join(' ')),
    l.animaties.length ? [h('h3', {}, 'Animaties'), h('p', { class: 'zacht' }, 'Bekeken = minstens 4 seconden in beeld.'), tabel(['Soort beeld', { t: 'Getoond', r: 1 }, { t: 'Bekeken', r: 1 }, { t: 'In beeld', r: 1 }], l.animaties.map((a) => [a.beeld, getal(a.n), metN(a.volledig, a.n), duur(a.tijd)]))] : null);
}
function voorNaTabel(P, lijst) {
  const D = R.kies(ruw, { van: 0, tot: P.f.tot, ks: P.f.ks, alleen: P.f.alleen }); // altijd over de hele tijd, los van de periode
  const rijen = lijst.map((w) => ({ w, r: R.voorNa(D, w) })).reverse(); if (!rijen.length) return leeg('Nog geen aanpassingen genoteerd.');
  const cel = (d) => h('span', {}, metN(d.v, d.n), ' ', h('small', { class: 'zacht' }, `(${getal(d.n)}×)`)); const oordeel = (a, b, omlaag) => { if (a.n < R.MIN || b.n < R.MIN) return h('span', { class: 'zacht' }, 'nog te vroeg'); const v = b.v - a.v; if (Math.abs(v) < 8) return 'ongeveer gelijk'; const goed = omlaag ? v < 0 : v > 0; return h('b', { class: goed ? 'goed' : 'fout' }, `${goed ? '✓ beter' : '✗ minder goed'} (${v > 0 ? '+' : ''}${Math.round(v)})`); };
  return tabel(['Aanpassing', { t: 'Wat we vergelijken' }, { t: 'Ervoor', r: 1 }, { t: 'Erna', r: 1 }, 'Besluit'], rijen.flatMap(({ w, r }) => { const naam = [h('b', {}, w.wat), h('div', { class: 'zacht' }, [dagmaand(w.t), w.level ? `${levelNaam(w.level)}${w.onderdeel ? ` · ${plaats(w.level, w.onderdeel)}` : ''}` : 'hele app'].join(' · '))];
    const uit = [[naam, 'juist bij de eerste keer', cel(r.delen[0]), cel(r.delen[1]), oordeel(...r.delen)]]; if (r.stop) uit.push(['', 'stopt tussendoor', cel(r.stop[0]), cel(r.stop[1]), oordeel(...r.stop, true)]); return uit; }));
}

// ---------- 4. Vragen ----------
function vragen(P) {
  const { D } = P; const eind = vraagLevel === '17'; let v = R.vraagCijfers(D, eind).filter((x) => !vraagLevel || String(x.level) === vraagLevel); const s = sorteer;
  const w = (x) => (s.k === 'plaats' ? x.level * 1000 + (x.soort === 'extra' ? 100 : 0) + Number(/\d+$/.exec(x.vraag)?.[0] || 0) : x[s.k]); v = v.sort((a, b) => { if (s.k !== 'plaats' && (a.n < R.MIN) !== (b.n < R.MIN)) return a.n < R.MIN ? 1 : -1; const x = w(a) ?? (s.op ? 1e9 : -1e9), y = w(b) ?? (s.op ? 1e9 : -1e9); return s.op ? x - y : y - x; });
  const kopje = (t, k, r = 1) => ({ t, r, aan: s.k === k, op: s.op, doe: () => { sorteer = { k, op: s.k === k ? !s.op : k !== 'tijd' && k !== 'n' }; teken(); } });
  const kop = [kopje('Vraag', 'plaats', 0), kopje('Juist', 'juist'), kopje('Antwoorden', 'n'), kopje('Denktijd', 'tijd'), kopje('Onderscheid', 'onderscheid')]; const O = R.onthouden(D); const gevraagd = [...new Set(D.antwoorden.map((a) => a.level))].filter((n) => n <= 17).sort((a, b) => a - b);
  const themaRij = themas.map((t) => { const r = D.antwoorden.filter((a) => a.level === 17 && a.vraag.startsWith(`T${t.nr}-`)); const e = R.eersteAntwoorden(D).filter((a) => t.levels.includes(a.level)); return { t, n: r.length, later: R.pct(r.filter((a) => a.juist).length, r.length), eerst: R.pct(e.filter((a) => a.juist).length, e.length) }; }).filter((x) => x.n);
  return h('div', { class: 'raster' },
    kaart('Blijft het hangen?', 'Dezelfde vraag, dezelfde speler: de eerste keer in het level, en later in de herhaling.', {}, O.alles.n ? [h('div', { class: 'legende' }, h('span', { class: 'een' }, 'eerste keer'), h('span', {}, 'later')), h('p', { class: 'regels' }, `Over alles: ${proc(O.alles.eerst)} juist de eerste keer, ${proc(O.alles.later)} later. ${mv(O.alles.vergeten, 'antwoord', 'antwoorden')} vergeten, ${getal(O.alles.bijgeleerd)} bijgeleerd.`),
      O.levels.map((l) => h('div', { class: `paar${l.n < R.MIN ? ' grijs' : ''}` }, h('div', { class: 'kopje' }, h('b', {}, levelNaam(l.level)), weinig(l.n)), tweeBalken(l.eerst, l.later, 'eerst', 'later')))] : leeg('Nog niets herhaald. De herhaling start vanaf level 2.')),
    kaart('Eindtest per thema', 'Juist in de eindtest, naast de eerste keer in de levels van dat thema.', {}, themaRij.length ? [h('div', { class: 'legende' }, h('span', { class: 'een' }, 'in de levels'), h('span', {}, 'eindtest')), themaRij.map((x) => h('div', { class: `paar${x.n < R.MIN ? ' grijs' : ''}` }, h('div', { class: 'kopje' }, h('b', {}, x.t.naam), weinig(x.n)), tweeBalken(x.eerst, x.later, 'levels', 'eindtest')))] : leeg('Nog niemand deed de eindtest in deze periode.')),
    kaart('Alle vragen', 'Tik op een kop om te sorteren, op een vraag voor de antwoorden. Onderscheid = hoeveel beter sterke spelers het doen dan zwakke. Is dat laag of negatief, dan is de vraag vaak onduidelijk gesteld.', { breed: 1 },
      h('div', { class: 'filters' }, h('label', {}, h('span', {}, 'Level'), h('select', { onchange: (e) => { vraagLevel = e.target.value; teken(); } }, h('option', { value: '' }, 'Alle levels'), gevraagd.map((n) => h('option', { value: String(n), selected: vraagLevel === String(n) }, levelNaam(n)))))),
      v.length ? tabel(kop, v.slice(0, 60).flatMap((x) => { const q = vraagTekst(x.level, x.vraag); return openRij([[h('div', { class: 'zacht' }, `${levelNaam(x.level)}${x.soort === 'extra' ? ' · verdieping' : ''} · ${x.vraag}`), q?.vraag || x.vraag], h('div', { style: { minWidth: '80px' } }, metN(x.juist, x.n), balk(x.juist)), h('span', { class: x.n < R.MIN ? 'weinig' : null }, getal(x.n)), duur(x.tijd), x.onderscheid === null ? h('span', { class: 'zacht' }, 'te weinig') : h('span', { class: x.onderscheid < 5 ? 'fout' : null }, `${x.onderscheid > 0 ? '+' : ''}${Math.round(x.onderscheid)}`)], kop, `v${x.level}-${x.vraag}`, () => vraagDetail(x, q)); })) : leeg(), v.length > 60 ? h('p', { class: 'zacht leeg' }, `De eerste 60 van ${v.length}. Kies een level om de rest te zien.`) : null),
    kaart('Aangepaste vragen: voor en na', 'Altijd over de hele tijd, los van de periode.', { breed: 1 }, voorNaTabel(P, wijzigingen.filter((x) => x.vraag))));
}
function vraagDetail(x, q) {
  const alle = q ? q.opties : Object.keys(x.gekozen); const oud = Object.keys(x.gekozen).filter((t) => !alle.includes(t));
  return h('div', { class: 'binnen' }, [...alle, ...oud].map((o) => { const n = x.gekozen[o] || 0; const goed = q && o === q.opties[q.juist]; return h('div', { class: 'optie' }, h('div', { class: 'kopje' }, h('span', {}, goed ? h('b', { class: 'goed' }, '✓ ') : '', o, oud.includes(o) ? h('em', { class: 'zacht' }, ' (oude tekst)') : null), h('span', { class: 'r' }, `${proc(R.pct(n, x.n))} · ${getal(n)}×`)), balk(R.pct(n, x.n), goed ? '' : 'mis'), !n && !goed && x.n >= R.MIN ? h('p', { class: 'zacht' }, 'Niemand koos dit: waarschijnlijk te makkelijk te schrappen.') : null); }));
}

// ---------- 5. Gebruik ----------
function gebruik(P) {
  const { D, f } = P; const rooster = Array.from({ length: 7 }, () => Array(24).fill(0)); D.bezoeken.forEach((b) => { const d = new Date(b.t * 1000); rooster[(d.getDay() + 6) % 7][d.getHours()]++; }); const rm = Math.max(...rooster.flat(), 1); const DG = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];
  const sch = [...R.groepeer(D.bezoeken.flatMap((b) => b.schermen.map(([s, ms]) => ({ s: /^L\d+-/.test(s) ? 'Levels' : SCHERM[s] || s, ms }))), (x) => x.s)].map(([s, r]) => ({ s, n: r.length, tijd: R.som(r.map((x) => x.ms)) / 1000 })).sort((a, b) => b.tijd - a.tijd).slice(0, 10); const st = R.som(sch.map((x) => x.tijd)) || 1;
  const eind = [...R.groepeer(D.bezoeken.filter((b) => b.laatste), (b) => scherm(b.laatste))].sort((a, b) => b[1].length - a[1].length).slice(0, 6); const kn = [...R.groepeer(D.ev.filter((e) => e.soort === 'knop'), (e) => e.w.knop)].sort((a, b) => b[1].length - a[1].length); const rl = D.ev.filter((e) => e.soort === 'rondleiding');
  const alles = R.kies(ruw, { van: 0, tot: f.tot, ks: f.ks, alleen: f.alleen }); const T = R.terugkeer(alles, f.nu); const cel = (x) => (x.n ? h('span', { class: x.n < R.MIN ? 'grijs' : null }, proc(x.v), h('small', { class: 'zacht' }, ` van ${x.n}`)) : '–');
  const eersteL = D.spelers.map((s) => { const v = ruw.voortgang.find((x) => x.k === s.k && x.level === 1 && x.t); return v ? v.t - s.sinds : null; }).filter((x) => x !== null && x >= 0); const tr = (extra.trechter || []).filter((t) => t.aantal || t.nr < 5 || t.nr > 18); const tm = Math.max(...tr.map((t) => t.aantal), 1);
  const STAP = { 'link geopend': 'Gezinslink geopend', account: 'Account gemaakt', beginscherm: 'App op het beginscherm', 'kluis open': 'Kluis geopend', verdeling: 'Startkapitaal verdeeld' }; const mel = extra.meldingen || [];
  return h('div', { class: 'raster' },
    kaart('Wanneer spelen ze?', 'Bezoeken per dag en uur. Hoe donkerder, hoe meer.', { breed: 1 }, D.bezoeken.length ? h('div', { class: 'schuif', tabindex: 0 }, h('div', { class: 'rooster' }, h('span'), Array.from({ length: 24 }, (_, u) => h('small', {}, u % 3 === 0 ? `${u}u` : '')), rooster.flatMap((r, d) => [h('small', { class: 'dg' }, DG[d]), ...r.map((n, u) => metTip(h('i', { style: { opacity: n ? 0.18 + 0.82 * n / rm : 1 }, class: n ? 'vol' : null }), `${DG[d]} ${u} uur: ${mv(n, 'bezoek', 'bezoeken')}`))]))) : leeg()),
    kaart('Komen ze terug?', 'Altijd over alle spelers in de groep, los van de periode. Enkel wie al lang genoeg meedoet, telt mee.', {}, D.spelers.length ? tabel(['Gestart in de week van', { t: 'Spelers', r: 1 }, { t: 'Dag erna', r: 1 }, { t: 'Na 7 dagen', r: 1 }, { t: 'Na 30 dagen', r: 1 }], [[h('b', {}, 'Iedereen'), getal(T.alles.spelers), cel(T.alles.d1), cel(T.alles.d7), cel(T.alles.d30)], ...T.weken.slice(0, 8).map((w) => [dagmaand(w.week), getal(w.spelers), cel(w.d1), cel(w.d7), cel(w.d30)])]) : leeg()),
    kaart('Van gezinslink tot rapport', `Hoeveel spelers elke stap haalden, over iedereen. Eerste succes: van account tot level 1 klaar duurt meestal ${eersteL.length ? (R.mediaan(eersteL) > 2 * R.DAG ? `${getal(R.mediaan(eersteL) / R.DAG)} dagen` : duur(R.mediaan(eersteL))) : '–'}.`, {}, tr.length ? h('div', { class: 'trap' }, tr.map((t) => h('div', { class: 'trede breedlab' }, h('span', { class: 'lab' }, STAP[t.stap] || t.stap.replace(/^level 0?/, 'Level ').replace(/^./, (c) => c.toUpperCase())), balk(100 * t.aantal / tm), h('span', { class: 'r' }, getal(t.aantal))))) : leeg()),
    kaart('Schermen', 'Waar de tijd naartoe gaat.', {}, sch.length ? tabel(['Scherm', 'Aandeel', { t: 'Tijd', r: 1 }, { t: 'Keer', r: 1 }], sch.map((x) => [x.s, h('div', { style: { minWidth: '80px' } }, balk(100 * x.tijd / st)), duur(x.tijd), getal(x.n)])) : leeg()),
    kaart('Waar sluiten ze af?', 'Het laatste scherm van een bezoek. Het leerpad of het einde van een level is prima, midden in een level minder.', {}, eind.length ? tabel(['Laatste scherm', { t: 'Bezoeken', r: 1 }, { t: '', r: 1 }], eind.map(([s, r]) => [s, getal(r.length), proc(R.pct(r.length, D.bezoeken.length))])) : leeg()),
    kaart('Knoppen en rondleiding', rl.length ? `Rondleiding: ${rl.filter((x) => x.w.hoe === 'klaar').length} van de ${rl.length} keer helemaal bekeken.` : null, {}, kn.length ? tabel(['Knop', { t: 'Keer', r: 1 }, { t: 'Spelers', r: 1 }], kn.map(([k, r]) => [KNOP[k] || k, getal(r.length), getal(new Set(r.map((x) => x.k)).size)])) : leeg()),
    kaart('Seintjes en mails', 'Per maand, over iedereen.', {}, mel.length ? tabel(['Maand', { t: 'Verstuurd', r: 1 }, { t: 'Aangetikt', r: 1 }, { t: 'Aangezet', r: 1 }, { t: 'Geweigerd', r: 1 }, { t: 'Mails', r: 1 }], [...mel].sort((a, b) => (a.maand < b.maand ? 1 : -1)).map((m) => [new Date(m.maand).toLocaleDateString('nl-BE', { month: 'long', year: 'numeric' }), getal(m.pushmeldingen_verstuurd ?? 0), getal(m.aangetikt ?? 0), getal(m.aangezet ?? 0), getal(m.geweigerd ?? 0), getal(m.mails_verstuurd ?? 0)])) : leeg('Nog geen seintjes of mails.')));
}

// ---------- 6. Feedback en techniek ----------
function feedback(P) {
  const { D } = P; const groep = [...R.groepeer(D.feedback, (f) => f.zin || f.vraag && `${f.level}-${f.vraag}` || f.plaats || f.scherm || 'app')].map(([, r]) => r).sort((a, b) => b.filter((x) => !x.opgelost).length - a.filter((x) => !x.opgelost).length || new Set(b.map((x) => x.k)).size - new Set(a.map((x) => x.k)).size || b[0].t - a[0].t);
  const fout = [...R.groepeer(D.fouten, (x) => `${x.soort}|${x.bericht}|${(x.bron || '').replace(/-\d+$/, '')}`)].map(([, r]) => r).sort((a, b) => b.length - a.length); const tl = (sl) => [...R.groepeer(D.bezoeken, sl)].map(([n, r]) => [n || 'onbekend', getal(new Set(r.map((x) => x.k)).size), getal(r.length), duur(R.mediaan(r.map((x) => (x.laadtijd ? x.laadtijd / 1000 : null))))]).sort((a, b) => Number(b[2]) - Number(a[2]));
  const soorten = [...R.groepeer(D.feedback, (f) => f.soort)].sort((a, b) => b[1].length - a[1].length);
  return h('div', { class: 'raster' },
    kaart('Meldingen, per plaats', `${mv(D.feedback.filter((f) => !f.opgelost).length, 'open melding', 'open meldingen')} van ${getal(D.feedback.length)}${soorten.length ? `: ${soorten.map(([s, r]) => `${r.length}× ${(SOORT[s] || s).toLowerCase()}`).join(', ')}` : ''}. Meldingen over dezelfde zin staan samen.`, { breed: 1 }, groep.length ? groep.map((r) => { const f = r[0]; const zin = f.zin && zinTekst(f.level, f.zin); const vr = f.vraag && vraagTekst(f.level, f.vraag)?.vraag; const l = f.level && f.level <= 16 && f.onderdeel ? R.levelCijfers(D, f.level).stopplaatsen.find((s) => s.onderdeel === f.onderdeel)?.n : 0; const op = r.every((x) => x.opgelost);
      return h('div', { class: `item${op ? ' af' : ''}` }, h('div', { class: 'kopje' }, h('b', {}, f.scherm === 'tevreden' ? f.plaats : f.level ? `${levelNaam(f.level)} · ${plaats(f.level, f.onderdeel)}` : scherm(f.scherm)), h('span', { class: 'zacht' }, op ? '✓ opgelost' : mv(new Set(r.map((x) => x.k)).size, 'speler', 'spelers'))), zin || vr ? h('blockquote', {}, zin || vr) : null,
        r.map((x) => h('div', {}, h('span', { class: 'soort' }, SOORT[x.soort] || x.soort), ' ', x.tekst || '(geen uitleg)', h('span', { class: 'zacht' }, ` · ${naamVan(x.k)}, ${dagtijd(x.t)}${x.opgelost && !op ? ' · ✓' : ''}`))), l ? h('p', { class: 'zacht' }, `Hier stopte ook ${l}× iemand met het level.`) : null); }) : leeg('Geen meldingen in deze periode.')),
    kaart('Fouten in de app', 'Gelijke fouten samen. Fouten door geen internet tellen niet mee.', { breed: 1 }, fout.length ? tabel(['Wat', 'Waar', { t: 'Keer', r: 1 }, { t: 'Spelers', r: 1 }, 'Toestel', 'Laatst'], fout.slice(0, 20).map((r) => [[h('b', {}, r[0].bericht || r[0].bron || r[0].soort), h('div', { class: 'zacht' }, [r[0].soort, r[0].bron].filter(Boolean).join(' · '))], scherm(r[0].scherm), getal(r.length), getal(new Set(r.map((x) => x.k)).size), [...new Set(r.map((x) => x.os).filter(Boolean))].slice(0, 3).join(', '), dagtijd(Math.max(...r.map((x) => x.t)))])) : leeg('Geen fouten in deze periode.')),
    kaart('Toestellen', 'Laadtijd = de middelste keer openen.', {}, D.bezoeken.length ? tabel(['Systeem', { t: 'Spelers', r: 1 }, { t: 'Bezoeken', r: 1 }, { t: 'Laadtijd', r: 1 }], tl((b) => b.os)) : leeg()), kaart('Browsers', null, {}, D.bezoeken.length ? tabel(['Browser', { t: 'Spelers', r: 1 }, { t: 'Bezoeken', r: 1 }, { t: 'Laadtijd', r: 1 }], tl((b) => b.browser)) : leeg()));
}

// ---------- Tekenen, laden, inloggen ----------
const TEKEN = { overzicht, spelers, levels, vragen, gebruik, feedback };
const huidig = () => { const p = location.hash.slice(1); return TEKEN[p] ? p : 'overzicht'; };
function teken() {
  if (!ruw) return; tip.hidden = true; const f = filter(); const D = R.kies(ruw, f); const vroegste = Math.min(...ruw.bezoeken.map((b) => b.t), f.nu); const V = f.vorig && f.vorig.tot > vroegste ? R.kies(ruw, { ...f, ...f.vorig }) : null; const p = huidig(); const y = scrollY;
  wortel.replaceChildren(h('header', { class: 'kop' }, h('div', {}, h('h1', {}, 'Cijfers'), h('p', { class: 'zacht' }, `${mv(f.ks.size, 'speler', 'spelers')}, ${dagmaand(f.van)} tot nu. Bijgewerkt om ${new Date(geladen).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' })}.`)), h('button', { onclick: laad }, 'Vernieuwen'), h('button', { onclick: uitloggen }, 'Uitloggen')),
    h('nav', { class: 'tabs', 'aria-label': 'Pagina’s' }, PAGINAS.map(([id, t]) => h('a', { href: `#${id}`, 'aria-current': id === p ? 'page' : null }, t))), filterbalk(), ruw.afgekapt ? h('p', { class: 'fout' }, 'Er zijn heel veel gegevens: je ziet enkel de recentste. Zeg het aan Claude.') : '', h('main', {}, TEKEN[p]({ D, V, f })));
  scrollTo(0, y); wortel.querySelector('.tabs a[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
addEventListener('hashchange', () => { teken(); const o = wortel.querySelector('tr.klik[aria-expanded="true"]'); if (o) o.scrollIntoView({ block: 'center' }); else scrollTo(0, 0); });
function login(melding = '') {
  ruw = null; const mail = h('input', { type: 'email', autocomplete: 'username', required: true, id: 'mail' }); const ww = h('input', { type: 'password', autocomplete: 'current-password', required: true, id: 'ww' });
  const knop = h('button', { class: 'hoofd' }, 'Inloggen'); const fout = h('p', { class: 'fout', role: 'alert' }, melding);
  wortel.replaceChildren(h('form', { onsubmit: async (e) => {
    e.preventDefault(); knop.disabled = true; fout.textContent = ''; const { error } = await sb.auth.signInWithPassword({ email: mail.value.trim(), password: ww.value }); knop.disabled = false;
    if (error) { fout.textContent = /invalid login/i.test(error.message) ? 'Dat e-mailadres of wachtwoord klopt niet.' : 'Inloggen lukte niet. Probeer opnieuw.'; return; } laad();
  } }, h('h1', {}, 'Cijfers'), h('p', { class: 'zacht' }, 'Alleen voor de beheerder van Beurscode.'), h('label', { for: 'mail' }, 'E-mailadres'), mail, h('label', { for: 'ww' }, 'Wachtwoord'), ww, knop, fout));
}
const uitloggen = async () => { await sb.auth.signOut({ scope: 'local' }); login(); };
const haal = (n) => fetch(n).then((r) => (r.ok ? r.json() : null)).catch(() => null);
async function laadInhoud() {
  if (themas.length) return; const nrs = [...Array.from({ length: 16 }, (_, i) => i + 1), 101, 102, 103];
  const [lv, et, wz, ...alle] = await Promise.all([haal('../content/levels.json'), haal('../content/eindtest.json'), haal('wijzigingen.json'), ...nrs.map((n) => haal(`../content/level${n}.json`))]);
  nrs.forEach((n, i) => { if (alle[i]) inhoud[n] = alle[i]; }); titels = Object.fromEntries((lv?.levels || []).map((x) => [x.level, x.titel])); themas = et?.themas || []; themas.forEach((t) => t.vragen.forEach((q) => { eindtest[q.code] = q; }));
  wijzigingen = (wz?.lijst || []).map((w) => ({ ...w, t: new Date(w.tijd).getTime() / 1000 }));
}
async function laad() {
  if (bezig) return; bezig = true;
  try {
    const [r, x] = await Promise.all([sb.rpc('cijfers_rijen', { p_dagen: 365 }), sb.rpc('cijfers', { p_lijst: ['trechter', 'meldingen'] }), laadInhoud()]); const error = r.error || x.error;
    if (error) {
      const m = `${error.code} ${error.message}`;
      if (/Alleen voor de beheerder/.test(m)) { await sb.auth.signOut({ scope: 'local' }); return login('Dit account is niet dat van de beheerder.'); }
      if (/PGRST301|JWT/i.test(m)) return login('Je sessie is verlopen. Log opnieuw in.');
      const tekst = /PGRST202|42883/.test(m) ? 'Voer eerst de nieuwe versie van cijfers.sql uit in Supabase › SQL Editor.' : 'De cijfers konden niet geladen worden. Controleer je internet en probeer opnieuw.';
      return wortel.replaceChildren(h('h1', {}, 'Cijfers'), h('p', { class: 'fout', role: 'alert', style: { margin: '12px 0' } }, tekst), h('button', { class: 'hoofd', onclick: laad }, 'Opnieuw proberen'), ' ', h('button', { onclick: uitloggen }, 'Uitloggen'));
    }
    ruw = R.lees(r.data); extra = x.data || {}; geladen = Date.now(); if (F.k && !ruw.spelers.some((s) => String(s.k) === F.k)) F.k = ''; teken();
  } finally { bezig = false; }
}
// Vanzelf vernieuwen: elke 5 minuten zolang de pagina in beeld is, en als je terugkomt.
const ververs = () => { if (ruw && document.visibilityState === 'visible' && Date.now() - geladen > 290000) laad(); };
setInterval(ververs, 60000); document.addEventListener('visibilitychange', ververs);
sb.auth.getSession().then(({ data }) => (data.session ? laad() : login()));
