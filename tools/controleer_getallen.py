"""Controleert alle getallen uit tools/getallen.py.

1. Staat het stukje tekst nog letterlijk in de app? (anders is de tekst gewijzigd en moet de bibliotheek mee)
2. Geeft de berekening opnieuw uitgevoerd hetzelfde getal, binnen de afronding?

Gebruik: python3 tools/controleer_getallen.py            (controle; stopt met een fout als iets niet klopt)
         python3 tools/controleer_getallen.py --markdown (tekst voor het tabblad 'Bronnen en berekeningen')
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from getallen import GETALLEN, BRONNEN, GERAADPLEEGD

APP = os.path.join(os.path.dirname(__file__), '..', 'app', 'content')


def inhoud(level, bestand=None):
    if bestand:  # bv. 'js/simulaties.js': getallen die in de code van een simulatie staan
        with open(os.path.join(APP, '..', bestand), encoding='utf-8') as f:
            return f.read()
    naam = 'eindtest.json' if level == 'eindtest' else f'level{level}.json'
    with open(os.path.join(APP, naam), encoding='utf-8') as f:
        return json.dumps(json.load(f), ensure_ascii=False)


def bronnen(g):
    return g['bron'] if isinstance(g['bron'], list) else [g['bron']]


def getal(x):
    s = f'{x:,.2f}'.replace(',', ' ').replace('.', ',').replace(' ', '.')
    return s.rstrip('0').rstrip(',') if ',' in s else s


def controleer():
    fouten, open_ = [], []
    cache = {}
    for g in GETALLEN:
        sleutel = (g['level'], g.get('bestand'))
        if sleutel not in cache: cache[sleutel] = inhoud(*sleutel)
        t = cache[sleutel]
        if g['tekst'] not in t:
            fouten.append(f"Level {g['level']}: tekst niet meer gevonden: «{g['tekst']}»")
        if g['soort'] == 'berekening':
            w = g['reken']()
            if abs(w - g['verwacht']) > g['afronding'] / 2 + 1e-9:
                fouten.append(f"Level {g['level']}: «{g['tekst']}» geeft {getal(w)}, de app zegt {getal(g['verwacht'])}")
        for b in bronnen(g):
            if b not in BRONNEN: fouten.append(f"Level {g['level']}: onbekende bron {b}")
        if g.get('status') != 'ok':
            open_.append(f"Level {g['level']}: «{g['tekst']}» — {g.get('opmerking', '')}")
    print(f'{len(GETALLEN)} getallen nagekeken, {len(fouten)} fouten, {len(open_)} nog na te kijken.')
    for f in fouten: print('FOUT  ', f)
    for o in open_: print('OPEN  ', o)
    return not fouten


def markdown():
    nummers = {k: i + 1 for i, k in enumerate(BRONNEN)}
    uit = ['# Bronnen en berekeningen', '',
           'Elk getal in de app, met waar het vandaan komt of hoe het berekend is. Bij elke publicatie rekent een script '
           'alle berekeningen opnieuw uit en kijkt het na of de tekst nog in de app staat. Klopt iets niet, dan wordt er niet gepubliceerd.', '',
           '**Afrondingsregel (hoogstens zo grof, preciezer mag altijd):** bedragen tot 100 op € 1, tot 1.000 op € 10, tot 10.000 op € 100, daarboven op € 1.000; procenten op hele procenten (kleine verschillen '
           'met één cijfer na de komma); altijd ‘ongeveer’ of ‘±’ als er afgerond is.', '',
           f'Bronnen geraadpleegd op {GERAADPLEEGD}.', '', '## Bronnenlijst', '']
    for k, b in BRONNEN.items():
        uit.append(f"{nummers[k]}. {b['naam']}" + (f" — {b['url']}" if b['url'] else ''))
    levels = []
    for g in GETALLEN:
        if g['level'] not in levels: levels.append(g['level'])
    levels.sort(key=lambda lv: 99 if lv == 'eindtest' else lv)
    open_ = [g for g in GETALLEN if g.get('status') != 'ok']
    uit[uit.index('## Bronnenlijst'):uit.index('## Bronnenlijst')] = [f'**Stand:** {len(GETALLEN)} getallen nagekeken, waarvan {len(open_)} nog met een bron te bevestigen (gemarkeerd als ‘Na te kijken’).', '']
    for lv in levels:
        uit += ['', f'## Getallen in level {lv}' if lv != 'eindtest' else '## Getallen in de eindtest', '',
                '| In de app | Bron of berekening | Status |', '| --- | --- | --- |']
        for g in [x for x in GETALLEN if x['level'] == lv]:
            uitleg = g.get('berekening') or ''
            echte = [nummers[b] for b in bronnen(g) if b != 'rekenvoorbeeld']
            bron = ('bron ' + ' en '.join(map(str, echte))) if echte else 'rekenvoorbeeld'
            uitleg = f'{uitleg} ({bron})' if uitleg else bron.capitalize()
            status = '✓' if g.get('status') == 'ok' else f"Na te kijken: {g.get('opmerking', '')}"
            if g.get('bestand') == 'js/simulaties.js' and not uitleg.startswith('Simulatie'): uitleg = f"Simulatie: {uitleg}"
            uit.append(f"| {g.get('toon', g['tekst'])} | {uitleg} | {status} |")
    return '\n'.join(uit)


if __name__ == '__main__':
    if '--markdown' in sys.argv:
        print(markdown())
    else:
        sys.exit(0 if controleer() else 1)
