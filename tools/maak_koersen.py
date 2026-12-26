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

# Echte maandstanden: MSCI World in euro, netto (met dividenden), eindstand van elke maand, opgehaald door de koersjob
# (tools/haal_koersen.py). Herschaald naar 100 op eind 2000; januari 2001 tot en met december 2025.
_echt = json.load(open(os.path.join(os.path.dirname(__file__), 'data', 'msci_world_eur_netr_maand.json'), encoding='utf-8'))['reeks']
_basis = _echt[0]['stand']  # 29 december 2000
wereld = [round(p['stand'] / _basis * 100, 2) for p in _echt if p['datum'] >= '20010101']  # tot de laatste maand die MSCI al publiceerde
assert len(wereld) >= 300, len(wereld)
WERELD_LAATST = _echt[-1]['datum']
import sys; sys.path.insert(0, os.path.dirname(__file__))
from corona import reeks as _corona_reeks
_cor = _corona_reeks()[0]
# Goud in dollar: LBMA-goudprijs (namiddag) op het einde van elk jaar, gedeeld door de top van januari 1980 ($ 850) x 100.
# 2026: begin december ($ 3.640). Bronnen: LBMA/World Gold Council; zie tools/getallen.py.
GOUD_USD = {1981: 397.5, 1982: 456.9, 1983: 382.4, 1984: 308.3, 1985: 327.0, 1986: 390.9, 1987: 486.5, 1988: 410.15, 1989: 401.0, 1990: 386.2, 1991: 353.15, 1992: 333.25, 1993: 391.75, 1994: 383.25, 1995: 387.0, 1996: 369.25, 1997: 290.2, 1998: 287.45, 1999: 290.25, 2000: 272.65, 2001: 276.5, 2002: 342.75, 2003: 417.25, 2004: 435.6, 2005: 513.0, 2006: 632.0, 2007: 833.75, 2008: 869.75, 2009: 1087.5, 2010: 1405.5, 2011: 1531.0, 2012: 1657.5, 2013: 1204.5, 2014: 1206.0, 2015: 1060.0, 2016: 1145.9, 2017: 1291.0, 2018: 1279.0, 2019: 1514.75, 2020: 1887.6, 2021: 1805.85, 2022: 1812.35, 2023: 2062.4, 2024: 2609.0, 2025: 4368.0, 2026: 3640.0}
GOUD = {1980: 100, **{j: round(p / 850 * 100, 1) for j, p in GOUD_USD.items()}}
# Bitcoin in euro (benaderd), per kwartaal of bij bekende toppen; [jaar.kwartaal, prijs].
BITCOIN = [[2015.0, 260], [2015.5, 250], [2016.0, 400], [2016.5, 600], [2017.0, 920], [2017.5, 2200], [2017.95, 16000],
           [2018.0, 11500], [2018.5, 5500], [2019.0, 3200], [2019.5, 9500], [2020.0, 6400], [2020.5, 8000], [2021.0, 23800],
           [2021.3, 52000], [2021.5, 29000], [2021.85, 58000], [2022.0, 41000], [2022.5, 19000], [2022.9, 15500],
           [2023.0, 15500], [2023.5, 28000], [2024.0, 38500], [2024.25, 65000], [2024.5, 58000], [2025.0, 90000],
           [2025.5, 92000], [2025.78, 108000], [2026.0, 75000], [2026.5, 58000], [2026.95, 42000]]
# Jaarrendementen in euro (met herbelegde dividenden, vóór kosten), voor de goudsimulatie 'sinds je geboorte'.
# Bron: Icaria Capital, op basis van MSCI World (bruto, in dollar omgerekend) en de LBMA-goudprijs (fixing van de
# namiddag, laatste dag van de maand). Vóór 1999 is de euro de Duitse mark aan 1,95583. 2026 = januari tot november.
WERELD_EUR = {1980: 45.3, 1981: 10.7, 1982: 19.2, 1983: 40.1, 1984: 19.4, 1985: 14.9, 1986: 13.1, 1987: -4.2, 1988: 33.2, 1989: 13.0,
              1990: -26.4, 1991: 21.1, 1992: 1.8, 1993: 32.1, 1994: -5.9, 1995: 12.5, 1996: 22.3, 1997: 35.6, 1998: 15.5, 1999: 46.6,
              2000: -6.0, 2001: -11.9, 2002: -32.4, 2003: 11.1, 2004: 6.9, 2005: 27.0, 2006: 8.1, 2007: -2.0, 2008: -36.9, 2009: 26.4,
              2010: 21.1, 2011: -1.9, 2012: 14.3, 2013: 21.9, 2014: 19.8, 2015: 11.2, 2016: 11.7, 2017: 8.2, 2018: -3.9, 2019: 30.9,
              2020: 6.7, 2021: 32.6, 2022: -12.6, 2023: 20.1, 2024: 26.8, 2025: 7.5, 2026: 16.38}
GOUD_EUR = {1980: 31.0, 1981: -22.9, 1982: 23.1, 1983: -4.9, 1984: -9.0, 1985: -14.1, 1986: -5.8, 1987: 2.1, 1988: -8.9, 1989: -6.4,
            1990: -14.6, 1991: -6.9, 1992: 0.7, 1993: 26.2, 1994: -12.8, 1995: -6.4, 1996: 2.4, 1997: -8.3, 1998: -8.2, 1999: 18.0,
            2000: 2.1, 2001: 6.4, 2002: 5.5, 2003: -0.5, 2004: -3.0, 2005: 36.0, 2006: 10.4, 2007: 18.0, 2008: 10.3, 2009: 20.8,
            2010: 39.3, 2011: 12.5, 2012: 6.2, 2013: -30.5, 2014: 13.7, 2015: -2.0, 2016: 11.7, 2017: -1.0, 2018: 3.8, 2019: 20.7,
            2020: 14.1, 2021: 3.7, 2022: 6.7, 2023: 10.6, 2024: 33.5, 2025: 48.0, 2026: -9.6}
uit = {
    'opmerking': 'Wereldaandelen: echte maandstanden van MSCI World in euro (netto), januari 2001 tot de laatste gepubliceerde maand. Goud: slotprijzen per jaar. Bitcoin: benadering per kwartaal.',
    'wereldCorona': {'bron': 'MSCI World Index, EUR, netto, dagstanden van eind mei 2019 tot eind juni 2021 (elke 5de beursdag, plus de top en de laagste dag)',
                     'datums': [p['datum'] for p in _cor], 'waarden': [round(p['stand'] / _cor[0]['stand'] * 100, 2) for p in _cor]},
    'wereldMaand': {'start': '2001-01', 'bron': 'MSCI World Index, EUR, netto, eindstand van de maand (MSCI End of Day Index Data)', 'laatsteMaand': WERELD_LAATST[:4] + '-' + WERELD_LAATST[4:6], 'waarden': wereld},
    'wereldJaar': WERELD_JAAR,
    'goudJaar': GOUD,
    'jaarEUR': {'bron': 'Icaria Capital: MSCI World (bruto, met dividenden) en LBMA-goudprijs, in euro (vóór 1999 Duitse mark); 2026 tot eind november', 'wereld': WERELD_EUR, 'goud': GOUD_EUR},
    'bitcoin': BITCOIN,
}
pad = os.path.join(os.path.dirname(__file__), '..', 'app', 'js', 'koersen.js')
with open(pad, 'w', encoding='utf-8') as f:
    f.write('// Gemaakt door tools/maak_koersen.py. ' + uit['opmerking'] + '\n')
    f.write('export const KOERSEN = ' + json.dumps(uit, ensure_ascii=False) + ';\n')
# Controle
def dd(reeks, a, b):
    top = max(reeks[:a + 1]); laag = min(reeks[a:b]); return round((laag / top - 1) * 100, 1)
i = lambda j, m: (j - 2001) * 12 + m - 1
print('2008-crisis daling', dd(wereld, i(2008, 1), i(2009, 6)), '% ; corona', dd(wereld, i(2020, 1), i(2020, 6)), '% ; 2022', dd(wereld, i(2022, 1), i(2022, 12)))
herstel = next(k for k in range(i(2009, 3), len(wereld)) if wereld[k] >= max(wereld[:i(2008, 1)]))
print('herstel na 2008 in', 2001 + herstel // 12, herstel % 12 + 1)
print('eind 2025', wereld[299], '; laatste', WERELD_LAATST, wereld[-1])
