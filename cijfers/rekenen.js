// Rekenwerk voor het dashboard: van losse rijen (public.cijfers_rijen) naar cijfers per periode en groep. Geen schermwerk.
export const MIN = 10; // onder zoveel antwoorden of beurten: 'weinig gegevens'
export const DAG = 86400;
export const mediaan = (r) => { const s = r.filter((x) => x !== null && x !== undefined && !Number.isNaN(x)).sort((a, b) => a - b); const m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
export const som = (r) => r.reduce((t, x) => t + (Number(x) || 0), 0);
export const gem = (r) => (r.length ? som(r) / r.length : null);
export const pct = (n, van) => (van ? 100 * n / van : null);
export const groepeer = (r, f) => { const m = new Map(); r.forEach((x) => { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }); return m; };
export const dagBegin = (t) => { const d = new Date(t * 1000); d.setHours(0, 0, 0, 0); return d.getTime() / 1000; };
export const weekBegin = (t) => { const d = new Date(dagBegin(t) * 1000); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime() / 1000; };

export function lees(r) { // compacte rijen → objecten
  return {
    nu: r.nu, afgekapt: r.afgekapt, spelers: r.spelers,
    voortgang: r.voortgang.map(([k, level, sterren, bj, bt, ej, et, herhaald, af, t]) => ({ k, level, sterren, bj, bt, ej, et, herhaald, af, t })),
    antwoorden: r.antwoorden.map(([k, level, vraag, soort, juist, poging, duur, g, t]) => ({ k, level, vraag, soort, juist, poging: poging ?? 1, duur, gekozen: g === null ? null : r.gekozen[g], t })),
    ev: r.gebeurtenissen.map(([k, soort, level, w, t]) => ({ k, soort, level, w: w || {}, t })),
    fouten: r.fouten.map(([k, t, soort, bericht, bron, scherm, level, versie, os, browser]) => ({ k, t, soort, bericht, bron, scherm, level, versie, os, browser })),
    bezoeken: r.bezoeken.map(([k, t, actief, open, laatste, schermen, toestel, os, browser, versie, laadtijd, beginscherm, einde]) => ({ k, t, actief: actief || 0, open, laatste, schermen: schermen || [], toestel, os, browser, versie, laadtijd, beginscherm, einde })),
    feedback: r.feedback,
  };
}

// filter = { van, tot, k: Set van spelers }. Feedback of gebeurtenissen zonder speler tellen enkel mee als er geen groep gekozen is.
export function kies(D, { van, tot, ks, alleen }) {
  const ok = (x) => x.t >= van && x.t < tot && (ks.has(x.k) || (!alleen && (x.k === null || x.k === undefined)));
  return { ...D, spelers: D.spelers.filter((s) => ks.has(s.k)), voortgang: D.voortgang.filter((v) => ks.has(v.k)), antwoorden: D.antwoorden.filter(ok), ev: D.ev.filter(ok), fouten: D.fouten.filter(ok), bezoeken: D.bezoeken.filter(ok), feedback: D.feedback.filter(ok) };
}

const eerste = (a) => (a.soort === 'basis' || a.soort === 'extra') && a.poging === 1;
export const eersteAntwoorden = (D) => D.antwoorden.filter((a) => a.level !== 17 && eerste(a));

export function totalen(D) {
  const eerst = eersteAntwoorden(D); const metFout = D.bezoeken.filter((b) => D.fouten.some((f) => f.k === b.k && f.t >= b.t - 60 && f.t <= (b.einde || b.t) + 60)).length;
  const tv = D.ev.filter((e) => e.soort === 'tevreden').map((e) => Number(e.w.score));
  return { spelers: new Set(D.bezoeken.map((b) => b.k)).size, bezoeken: D.bezoeken.length, minuten: som(D.bezoeken.map((b) => b.actief)) / 60, levels: D.ev.filter((e) => e.soort === 'level_afgewerkt' && e.level <= 16).length,
    juist: pct(eerst.filter((a) => a.juist).length, eerst.length), juistN: eerst.length, foutloos: pct(D.bezoeken.length - metFout, D.bezoeken.length), tevreden: gem(tv), tevredenN: tv.length };
}

export function levelCijfers(D, n) {
  const e = D.ev.filter((x) => x.level === n); const is = (s) => e.filter((x) => x.soort === s); const af = is('level_afgewerkt'); const stop = is('level_gestopt');
  const ond = {}; af.forEach((x) => Object.entries(x.w.onderdelen || {}).forEach(([o, s]) => (ond[o] ||= []).push(Number(s))));
  const eerst = eersteAntwoorden(D).filter((a) => a.level === n);
  return { level: n, gestart: new Set(is('level_gestart').map((x) => x.k)).size, klaar: D.voortgang.filter((v) => v.level === n && v.af).length, beurten: af.length, gestopt: stop.length, stopPct: pct(stop.length, stop.length + af.length),
    tijd: mediaan(af.map((x) => Number(x.w.actief_s))), onderdelen: Object.fromEntries(Object.entries(ond).map(([o, r]) => [o, mediaan(r)])), stopplaatsen: [...groepeer(stop, (x) => x.w.onderdeel || '?')].map(([o, r]) => ({ onderdeel: o, n: r.length })).sort((a, b) => b.n - a.n),
    juist: pct(eerst.filter((a) => a.juist).length, eerst.length), juistN: eerst.length, herhaald: pct(af.filter((x) => Number(x.w.herhalingen) > 0).length, af.length), terug: gem(af.map((x) => Number(x.w.terug) || 0)), overslaan: gem(af.map((x) => Number(x.w.overslaan) || 0)),
    stil: pct(af.filter((x) => x.w.stem_aan === false).length, af.length), verder: is('level_verder'), animaties: [...groepeer(is('animatie'), (x) => x.w.beeld)].map(([beeld, r]) => ({ beeld, n: r.length, volledig: pct(r.filter((x) => x.w.volledig).length, r.length), tijd: mediaan(r.map((x) => Number(x.w.duur_s))) })).sort((a, b) => a.volledig - b.volledig),
    simGestart: is('sim_gestart').length, simKlaar: is('sim_klaar').length, simTijd: mediaan(is('sim_klaar').map((x) => Number(x.w.duur_s))), feedback: D.feedback.filter((f) => f.level === n && f.scherm !== 'tevreden').length };
}

// Per vraag: % juist bij de eerste keer, tijd, gekozen antwoorden, en of sterke spelers ze beter doen dan zwakke (onderscheid).
export function vraagCijfers(D, metEindtest = false) {
  const eerst = metEindtest ? D.antwoorden.filter((a) => a.level === 17) : eersteAntwoorden(D);
  const perSpeler = [...groepeer(eerst, (a) => a.k)].map(([k, r]) => [k, gem(r.map((a) => (a.juist ? 1 : 0)))]).sort((a, b) => a[1] - b[1]);
  const helft = perSpeler.length >> 1; const zwak = new Set(perSpeler.slice(0, helft).map((x) => x[0])); const sterk = new Set(perSpeler.slice(-helft || perSpeler.length).map((x) => x[0]));
  return [...groepeer(eerst, (a) => `${a.level}|${a.vraag}`)].map(([, r]) => {
    const p = (s) => { const q = r.filter((a) => s.has(a.k)); return q.length >= 5 ? gem(q.map((a) => (a.juist ? 1 : 0))) : null; }; const ps = p(sterk), pz = p(zwak);
    return { level: r[0].level, vraag: r[0].vraag, soort: r[0].soort, n: r.length, juist: pct(r.filter((a) => a.juist).length, r.length), tijd: mediaan(r.map((a) => a.duur)), gekozen: Object.fromEntries([...groepeer(r.filter((a) => a.gekozen), (a) => a.gekozen)].map(([t, q]) => [t, q.length])),
      onderscheid: r.length >= 20 && ps !== null && pz !== null ? 100 * (ps - pz) : null };
  });
}

// Blijft het hangen? Zelfde vraag, eerste keer in het level tegenover later in de herhaling (terugblik).
export function onthouden(D) {
  const begin = new Map(); D.antwoorden.forEach((a) => { if (a.level !== 17 && eerste(a) && !begin.has(`${a.k}|L${a.level}-${a.vraag}`)) begin.set(`${a.k}|L${a.level}-${a.vraag}`, a); });
  const paren = D.antwoorden.filter((a) => a.soort === 'terugblik' && a.juist !== null).map((a) => ({ level: Number(/^L(\d+)-/.exec(a.vraag)?.[1]), later: a, eerst: begin.get(`${a.k}|${a.vraag}`) })).filter((p) => p.level && p.eerst);
  const tel = (r) => ({ n: r.length, eerst: pct(r.filter((p) => p.eerst.juist).length, r.length), later: pct(r.filter((p) => p.later.juist).length, r.length), vergeten: r.filter((p) => p.eerst.juist && !p.later.juist).length, bijgeleerd: r.filter((p) => !p.eerst.juist && p.later.juist).length });
  return { alles: tel(paren), levels: [...groepeer(paren, (p) => p.level)].map(([level, r]) => ({ level, ...tel(r) })).sort((a, b) => a.level - b.level) };
}

export function voorNa(D, w) { // cijfers voor en na één aanpassing
  const t = new Date(w.tijd).getTime() / 1000; const deel = (r) => [r.filter((x) => x.t < t), r.filter((x) => x.t >= t)];
  const juist = (r) => ({ n: r.length, v: pct(r.filter((a) => a.juist).length, r.length) });
  if (w.vraag) return { maat: 'juist', delen: deel(eersteAntwoorden(D).filter((a) => a.level === w.level && a.vraag === w.vraag)).map(juist) };
  const inLevel = (x) => !w.level || x.level === w.level;
  const af = deel(D.ev.filter((e) => e.soort === 'level_afgewerkt' && inLevel(e))), st = deel(D.ev.filter((e) => e.soort === 'level_gestopt' && inLevel(e)));
  return { maat: 'level', delen: deel(eersteAntwoorden(D).filter(inLevel)).map(juist), stop: af.map((r, i) => ({ n: r.length + st[i].length, v: pct(st[i].length, r.length + st[i].length) })) };
}

export function terugkeer(D, nu) { // per startweek: kwam terug na 1, 7 en 30 dagen (enkel wie daar al tijd voor had)
  const dagen = groepeer(D.bezoeken, (b) => b.k); const rij = D.spelers.map((s) => { const d = [...new Set((dagen.get(s.k) || []).map((b) => dagBegin(b.t)))].sort((a, b) => a - b); return d.length ? { start: d[0], d } : null; }).filter(Boolean);
  const meet = (r, a, b) => { const kon = r.filter((x) => nu - x.start >= (b + 1) * DAG); return { n: kon.length, v: pct(kon.filter((x) => x.d.some((t) => { const v = Math.round((t - x.start) / DAG); return v >= a && v <= b; })).length, kon.length) }; };
  const tel = (r) => ({ spelers: r.length, d1: meet(r, 1, 1), d7: meet(r, 6, 8), d30: meet(r, 28, 32) });
  return { alles: tel(rij), weken: [...groepeer(rij, (x) => weekBegin(x.start))].sort((a, b) => b[0] - a[0]).map(([week, r]) => ({ week, ...tel(r) })) };
}
export function stand(s, D, nu) { // waar staat deze speler?
  const b = D.bezoeken.filter((x) => x.k === s.k); const laatst = b.length ? Math.max(...b.map((x) => x.einde || x.t)) : null; const stil = laatst ? Math.floor((nu - laatst) / DAG) : null;
  const vast = laatst && stil < 7 && D.voortgang.some((v) => v.k === s.k && v.herhaald > 0 && v.t > nu - 14 * DAG) && s.pct_juist !== null && s.pct_juist < 60;
  return { laatst, stil, groep: s.eindtest_geslaagd ? 'klaar' : !laatst ? 'nog niet begonnen' : stil >= 7 ? 'stil' : vast ? 'heeft het moeilijk' : 'bezig', scherm: b.length ? b.reduce((x, y) => (y.t > x.t ? y : x)).laatste : null };
}
