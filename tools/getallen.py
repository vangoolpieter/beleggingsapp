"""Bronnenbibliotheek en berekeningen van alle getallen in de app.

Elk getal heeft:
- level: waar het staat (1-16, of 'eindtest')
- tekst: een stukje tekst zoals het letterlijk in de app staat (zo vindt de controle het terug)
- soort: 'bron' (feit uit een bron) of 'berekening' (uitgerekend)
- bron: sleutel (of lijst van sleutels) uit BRONNEN (ook bij een berekening: waar de invoer vandaan komt)
- berekening: de uitgewerkte berekening in woorden, zoals ze in het leerplan komt
- reken: een functie die de berekening opnieuw uitvoert (enkel bij soort 'berekening')
- verwacht: het getal zoals het in de app staat; afronding: tot op hoeveel het afgerond is
- status: 'ok', of 'na te kijken' met een opmerking

Afrondingsregel voor tieners: bedragen tot 100 op € 1, daarboven op € 10 of € 100; procenten op hele procenten
(kleine verschillen zoals 0,5% mogen met één cijfer na de komma); altijd 'ongeveer' of '±' als er afgerond is.
"""

GERAADPLEEGD = '25 december 2026'

BRONNEN = {
    'ecb-strategie': {'naam': 'Europese Centrale Bank: strategie van het monetair beleid (doel van 2% inflatie op middellange termijn)',
                      'url': 'https://www.ecb.europa.eu/mopo/strategy/html/index.nl.html'},
    'nbb-2022': {'naam': 'Nationale Bank van België, Verslag 2022, hoofdstuk 3: inflatie 2022 gemiddeld 9,6%, hoogste sinds de jaren 1970',
                 'url': 'https://nbb.be/doc/ts/publications/nbbreport/2022/nl/t1/verslag2022_tii_h3.pdf'},
    'statbel-cpi-2021-01': {'naam': 'Statbel, consumptieprijsindex januari 2021: 109,97 punten (2013 = 100)',
                            'url': 'https://statbel.fgov.be/en/news/inflation-decreases-and-amounts-026'},
    'statbel-cpi-2025-12': {'naam': 'Statbel, consumptieprijsindex december 2025: 136,29 punten (2013 = 100)',
                            'url': 'https://bestat.statbel.fgov.be/bestat/api/views/1e33c9bc-20f4-4699-adff-f800da946ed9/result/PDF'},
    'ubs-yearbook-2025': {'naam': 'UBS Global Investment Returns Yearbook 2025 (Dimson, Marsh, Staunton): wereldwijd sinds 1900 reëel per jaar aandelen 5,2%, obligaties 1,7%, kortlopend spaargeld (bills) 0,5%',
                          'url': 'https://www.jbs.cam.ac.uk/2025/report-stocks-have-far-outperformed-over-the-past-125-years/'},
    'rekenvoorbeeld': {'naam': 'Rekenvoorbeeld in de app zelf (geen externe bron nodig)', 'url': ''},
}

GETALLEN = [
    # ---------------- Level 1 ----------------
    dict(level=1, tekst='Europese Centrale Bank op ongeveer 2 procent inflatie per jaar', soort='bron', bron='ecb-strategie',
         status='ok'),
    dict(level=1, tekst='In 2022 stegen de prijzen met bijna 10 procent, het hoogste sinds de jaren zeventig', soort='bron', bron='nbb-2022',
         berekening='Gemiddelde inflatie 2022 volgens de NBB: 9,6% → ‘bijna 10 procent’.', status='ok'),
    dict(level=1, tekst='kostte eind 2025 ongeveer 37 euro', soort='berekening', bron=['statbel-cpi-2021-01', 'statbel-cpi-2025-12'],
         berekening='30 euro × 136,29 / 109,97 (index december 2025 / index januari 2021) = 37,18 euro → ongeveer 37 euro',
         reken=lambda: 30 * 136.29 / 109.97, verwacht=37, afronding=1, status='ok'),
    dict(level=1, tekst='bijna een kwart duurder', soort='berekening', bron=['statbel-cpi-2021-01', 'statbel-cpi-2025-12'],
         berekening='136,29 / 109,97 − 1 = 0,239 → 23,9% duurder, dus bijna een kwart (25%)',
         reken=lambda: (136.29 / 109.97 - 1) * 100, verwacht=24, afronding=1, status='ok'),
    dict(level=1, tekst='Precies gerekend deel je 1,02 door 1,03: dat geeft min 0,97 procent', soort='berekening', bron='rekenvoorbeeld',
         berekening='1,02 / 1,03 − 1 = −0,0097 → −0,97%', reken=lambda: (1.02 / 1.03 - 1) * 100, verwacht=-0.97, afronding=0.01, status='ok'),
    dict(level=1, tekst='nog ongeveer voor 82 euro kopen', soort='berekening', bron='rekenvoorbeeld',
         berekening='100 euro / 1,02¹⁰ = 100 / 1,219 = 82,03 euro → ongeveer 82 euro',
         reken=lambda: 100 / 1.02 ** 10, verwacht=82, afronding=1, status='ok'),
    dict(level=1, tekst='300 euro voor een fiets in juni, dus ik leg elke maand 50 euro opzij', soort='berekening', bron='rekenvoorbeeld',
         berekening='Januari tot en met juni = 6 maanden × 50 euro = 300 euro', reken=lambda: 6 * 50, verwacht=300, afronding=1, status='ok'),
    dict(level=1, tekst='€750 voor een nieuwe gsm over 10 maanden: €75 per maand', soort='berekening', bron='rekenvoorbeeld',
         berekening='750 euro / 10 maanden = 75 euro per maand', reken=lambda: 750 / 10, verwacht=75, afronding=1, status='ok'),
    dict(level=1, tekst='Je hebt nu €101, maar wat vorig jaar €100 kostte, kost nu €103', soort='berekening', bron='rekenvoorbeeld',
         berekening='100 × 1,01 = 101 euro spaargeld; 100 × 1,03 = 103 euro prijs', reken=lambda: 100 * 1.01, verwacht=101, afronding=1, status='ok'),
    dict(level=1, tekst='Je spaarrente is 2,5%, de inflatie 3%', soort='berekening', bron='rekenvoorbeeld',
         berekening='Juiste antwoord ‘ongeveer −0,5%’: 1,025 / 1,03 − 1 = −0,49%', reken=lambda: (1.025 / 1.03 - 1) * 100, verwacht=-0.5, afronding=0.1, status='ok'),
    dict(level=1, tekst='Je spaarrente is 3% en de prijzen stijgen 2%', soort='berekening', bron='rekenvoorbeeld',
         berekening='Juiste antwoord ‘iets meer kopen’: 1,03 / 1,02 − 1 = +0,98% koopkracht', reken=lambda: (1.03 / 1.02 - 1) * 100, verwacht=1, afronding=1, status='ok'),
    dict(level=1, tekst='Sinds 1900 bleef spaargeld in België gemiddeld net onder de inflatie', soort='bron', bron='ubs-yearbook-2025',
         status='na te kijken', opmerking='Het cijfer voor België alleen staat in het volledige Yearbook (niet publiek); de publieke samenvatting geeft enkel het wereldcijfer. Nog te bevestigen.'),
    dict(level=1, tekst='Wereldwijd bracht het ongeveer 1% per jaar boven de inflatie op', soort='bron', bron='ubs-yearbook-2025',
         status='na te kijken', opmerking='Het Yearbook 2025 geeft wereldwijd 0,5% per jaar boven de inflatie voor kortlopend spaargeld, niet 1%. Voorstel: ‘ongeveer een half procent’.'),
    dict(level=1, tekst='op 6 maanden kunnen ze 20% of meer dalen', soort='bron', bron='rekenvoorbeeld',
         status='na te kijken', opmerking='Klopt (bv. begin 2020 en 2008), maar de bron moet nog genoteerd worden.'),
]
