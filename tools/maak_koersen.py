"""Maakt app/js/koersen.js: vereenvoudigde koersreeksen voor de grafieken en simulaties.
Dit zijn BENADERINGEN op basis van jaarcijfers (geen echte maandkoersen). Zodra de koersjob echte
koershistoriek levert, vervangt die deze reeksen. Op het scherm staat daarom 'benadering'."""
import json, math, random, os

random.seed(7)
# Wereldaandelen in euro (MSCI World, netto, benaderd), jaarrendement in %.
WERELD_JAAR = {2005: 26.8, 2006: 7.9, 2007: -1.7, 2008: -37.6, 2009: 25.9, 2010: 19.5, 2011: -2.4, 2012: 14.0, 2013: 21.2,
               2014: 19.5, 2015: 10.4, 2016: 10.7, 2017: 7.5, 2018: -4.1, 2019: 30.0, 2020: 6.3, 2021: 31.1, 2022: -12.8,
               2023: 19.6, 2024: 26.6, 2025: 6.8}
# Vaste vormen binnen een jaar (maandrendement in %), voor de bekende dalingen; de rest wordt aangevuld.
VORM = {
    2007: {10: 1.5, 11: -3.5, 12: -1.5},
    2008: {1: -8, 2: -2, 3: -4, 6: -7, 7: -2, 9: -9, 10: -14, 11: -6},
    2009: {1: -6, 2: -9, 3: 4, 4: 10, 5: 5},
    2011: {8: -9, 9: -6},
    2018: {10: -6.5, 12: -7.5},
    2020: {2: -10, 3: -25, 4: 12, 5: 5, 6: 3},
    2022: {1: -4.5, 2: -2.5, 4: -3, 6: -6.5, 9: -5, 10: 6},
}
def maandreeks():
    waarde, uit = 100.0, []
    for jaar in sorted(WERELD_JAAR):
        doel = math.log(1 + WERELD_JAAR[jaar] / 100)
        vast = {m: math.log(1 + p / 100) for m, p in VORM.get(jaar, {}).items()}
        vrij = [m for m in range(1, 13) if m not in vast]
        ruis = {m: random.gauss(0, 0.025) for m in vrij}
        rest = (doel - sum(vast.values()) - sum(ruis.values())) / len(vrij)
        for m in range(1, 13):
            r = vast.get(m, ruis.get(m, 0) + rest)
            waarde *= math.exp(r)
            uit.append(round(waarde, 2))
    return uit  # eind januari 2005 ... eind december 2025

wereld = maandreeks()
# Goud: vorm van de goudprijs (in USD benaderd, herschaald), jaarlijkse punten 1980-2026; top begin 1980 = 100.
GOUD = {1980: 100, 1981: 62, 1982: 56, 1983: 52, 1984: 42, 1985: 40, 1986: 46, 1987: 55, 1988: 49, 1989: 46, 1990: 45,
        1991: 42, 1992: 39, 1993: 44, 1994: 45, 1995: 45, 1996: 43, 1997: 35, 1998: 34, 1999: 33, 2000: 32, 2001: 33,
        2002: 40, 2003: 48, 2004: 51, 2005: 59, 2006: 72, 2007: 98, 2008: 104, 2009: 120, 2010: 160, 2011: 175,
        2012: 180, 2013: 125, 2014: 135, 2015: 128, 2016: 140, 2017: 145, 2018: 148, 2019: 175, 2020: 200,
        2021: 210, 2022: 225, 2023: 245, 2024: 330, 2025: 470, 2026: 340}
# Bitcoin in euro (benaderd), per kwartaal of bij bekende toppen; [jaar.kwartaal, prijs].
BITCOIN = [[2015.0, 260], [2015.5, 250], [2016.0, 400], [2016.5, 600], [2017.0, 920], [2017.5, 2200], [2017.95, 16000],
           [2018.0, 11500], [2018.5, 5500], [2019.0, 3200], [2019.5, 9500], [2020.0, 6400], [2020.5, 8000], [2021.0, 23800],
           [2021.3, 52000], [2021.5, 29000], [2021.85, 58000], [2022.0, 41000], [2022.5, 19000], [2022.9, 15500],
           [2023.0, 15500], [2023.5, 28000], [2024.0, 38500], [2024.25, 65000], [2024.5, 58000], [2025.0, 90000],
           [2025.5, 92000], [2025.78, 108000], [2026.0, 75000], [2026.5, 58000], [2026.95, 42000]]
uit = {
    'opmerking': 'Benaderingen op basis van jaarcijfers, geen echte maandkoersen. Worden later vervangen door de koershistoriek.',
    'wereldMaand': {'start': '2005-01', 'waarden': wereld},
    'wereldJaar': WERELD_JAAR,
    'goudJaar': GOUD,
    'bitcoin': BITCOIN,
}
pad = os.path.join(os.path.dirname(__file__), '..', 'app', 'js', 'koersen.js')
with open(pad, 'w', encoding='utf-8') as f:
    f.write('// Gemaakt door tools/maak_koersen.py. ' + uit['opmerking'] + '\n')
    f.write('export const KOERSEN = ' + json.dumps(uit, ensure_ascii=False) + ';\n')
# Controle
def dd(reeks, a, b):
    top = max(reeks[:a + 1]); laag = min(reeks[a:b]); return round((laag / top - 1) * 100, 1)
i = lambda j, m: (j - 2005) * 12 + m - 1
print('2008-crisis daling', dd(wereld, i(2008, 1), i(2009, 6)), '% ; corona', dd(wereld, i(2020, 1), i(2020, 6)), '% ; 2022', dd(wereld, i(2022, 1), i(2022, 12)))
herstel = next(k for k in range(i(2009, 3), len(wereld)) if wereld[k] >= max(wereld[:i(2008, 1)]))
print('herstel na 2008 in', 2005 + herstel // 12, herstel % 12 + 1)
print('eind 2025', wereld[-1])
