# Zorgt dat de 16 getallen van de kluis ver genoeg uit elkaar liggen.
# Regel: elk getal ligt op het wiel (0 tot 99, rond) minstens AFSTAND stappen van het vorige getal
# (voor level 1: van 0, want daar staat het wiel bij de start), en geen getal komt twee keer voor.
# Al gekraakte getallen blijven zoals ze zijn. Wie al aan de regel voldoet, krijgt niets nieuws.
# Getallen en sleutels worden nooit getoond.
import json, os, random, urllib.error, urllib.request

AFSTAND = 25
URL = os.environ['SUPABASE_URL'].rstrip('/') + '/rest/v1/code'
SLEUTEL = os.environ['SUPABASE_SECRET_KEY']
KOP = {'apikey': SLEUTEL, 'Content-Type': 'application/json', 'User-Agent': 'kraakdekluis-code'}  # nieuwe sleutels: enkel apikey, geen Bearer


def vraag(methode, url, data=None):
    req = urllib.request.Request(url, method=methode, headers=KOP, data=json.dumps(data).encode() if data is not None else None)
    try:
        with urllib.request.urlopen(req) as r:
            tekst = r.read().decode()
            return json.loads(tekst) if tekst else None
    except urllib.error.HTTPError as e:  # de foutmelding van de server bevat geen sleutels of getallen
        raise SystemExit(f'{methode} mislukt: {e.code} {e.read().decode()[:300]}')


def afstand(a, b):
    d = abs(a - b) % 100
    return min(d, 100 - d)


def in_orde(rij, vanaf=0):
    # Alleen de getallen vanaf positie 'vanaf' moeten aan de regel voldoen (gekraakte kunnen we niet meer veranderen).
    vorige, gezien = 0, set()
    for i, r in enumerate(rij):
        if i >= vanaf and (afstand(r['getal'], vorige) < AFSTAND or r['getal'] in gezien):
            return False
        vorige = r['getal']; gezien.add(r['getal'])
    return True


def nieuw(rij):
    # Gekraakte getallen blijven; de rest wordt opnieuw getrokken, één voor één.
    for _ in range(1000):
        vorige, gezien, uit = 0, set(), []
        gelukt = True
        for r in rij:
            if r['gekraakt']:
                g = r['getal']
            else:
                kandidaten = [g for g in range(10, 100) if afstand(g, vorige) >= AFSTAND and g not in gezien]
                if not kandidaten:
                    gelukt = False; break
                g = random.SystemRandom().choice(kandidaten)
            uit.append(g); vorige = g; gezien.add(g)
        if gelukt:
            return uit
    raise SystemExit('Geen geldige code gevonden.')


rijen = vraag('GET', URL + '?select=speler,level,getal,gekraakt&order=speler,level')
spelers = {}
for r in rijen:
    spelers.setdefault(r['speler'], []).append(r)

for nr, (speler, rij) in enumerate(spelers.items(), 1):
    if len(rij) != 16:
        print(f'Speler {nr}: {len(rij)} getallen in plaats van 16, overgeslagen.'); continue
    vanaf = sum(1 for r in rij if r['gekraakt'])
    if in_orde(rij, vanaf):
        print(f'Speler {nr}: voldoet al aan de regel.'); continue
    nieuwe = nieuw(rij)
    veranderd = 0
    for r, g in zip(rij, nieuwe):
        if g != r['getal']:
            vraag('PATCH', f"{URL}?speler=eq.{speler}&level=eq.{r['level']}", {'getal': g}); veranderd += 1
    controle = vraag('GET', f'{URL}?select=level,getal,gekraakt&speler=eq.{speler}&order=level')
    print(f'Speler {nr}: {veranderd} getallen vernieuwd, {vanaf} gekraakte behouden, regel nu '
          f'{"in orde" if in_orde(controle, vanaf) else "NIET in orde"}.')
