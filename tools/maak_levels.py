"""Maakt app/content/level2.json t.e.m. level16.json uit de export van het document (lesteksten, vragenbank,
kraakteksten), aangevuld met wat het document niet bevat: de beelden per zin, rustpunten, de simulaties,
en tekstverbeteringen volgens de feedback op level 1 (geen verwijzingen naar latere levelnummers,
begrippen uitleggen voor ze in een vraag opduiken, ...).

Gebruik: python3 tools/maak_levels.py /pad/naar/export.md
Schrijft ook tools/tekstwijzigingen.json: welke zinnen veranderden, om het document mee bij te werken.
"""
import json, os, sys, math
sys.path.insert(0, os.path.dirname(__file__))
import lees_document as ld

HIER = os.path.dirname(os.path.abspath(__file__))
UIT = os.path.join(HIER, '..', 'app', 'content')

# ---------- Hulpjes voor beelden ----------
def emoji(icoon, titel, tekst=None): return {'type': 'emoji', 'icoon': icoon, 'titel': titel, **({'tekst': tekst} if tekst else {})}
def kaarten(items, titel=None, kolommen=None, opeenvolgend=False, voetnoot=None):
    d = {'type': 'kaarten', 'items': [dict(zip(('icoon', 'titel', 'tekst'), it)) if isinstance(it, tuple) else it for it in items]}
    if titel: d['titel'] = titel
    if kolommen: d['kolommen'] = kolommen
    if opeenvolgend: d['opeenvolgend'] = True
    if voetnoot: d['voetnoot'] = voetnoot
    return d
def vergelijk(links, rechts, titel=None, voetnoot=None):
    k = lambda t: {'icoon': t[0], 'titel': t[1], 'regels': t[2], **({'accent': True} if len(t) > 3 and t[3] else {})}
    return {'type': 'vergelijk', 'links': k(links), 'rechts': k(rechts), **({'titel': titel} if titel else {}), **({'voetnoot': voetnoot} if voetnoot else {})}
def lijst(titel, regels, totaal=None, voetnoot=None):
    return {'type': 'lijst', 'titel': titel, 'regels': [{'label': a, 'waarde': b} for a, b in regels],
            **({'totaal': {'label': totaal[0], 'waarde': totaal[1]}} if totaal else {}), **({'voetnoot': voetnoot} if voetnoot else {})}
def teller(titel, stappen, **kw): return {'type': 'teller', 'titel': titel, 'stappen': stappen, **kw}
def staven(titel, items, **kw): return {'type': 'staven', 'titel': titel, 'items': items, **kw}
def stroom(titel, stappen): return {'type': 'stroom', 'titel': titel, 'stappen': [dict(zip(('icoon', 'titel', 'tekst'), s)) | ({'accent': True} if len(s) > 3 else {}) for s in stappen]}
def keuze(titel, opties, **kw): return {'type': 'keuze', 'titel': titel, 'opties': [{'label': a, 'resultaat': b, **({'kleur': c} if c else {})} for a, b, c in opties], **kw}
def afr1(x):
    """Afronden op één decimaal, een 5 naar boven (6,25 → 6,3)."""
    from decimal import Decimal, ROUND_HALF_UP
    return float(Decimal(str(round(x, 6))).quantize(Decimal('0.1'), rounding=ROUND_HALF_UP))


BENADERING = 'In euro, benadering op basis van jaarcijfers. Het verleden is geen belofte voor de toekomst.'
import corona as _corona
_cr, _ct, _cd = _corona.reeks()
CORONA_DAL = _cd / (len(_cr) - 1)
CORONA_JAN2020 = next(i for i, p in enumerate(_cr) if p['datum'] >= '20200101') / (len(_cr) - 1)
CORONA_JAN2021 = next(i for i, p in enumerate(_cr) if p['datum'] >= '20210101') / (len(_cr) - 1)
MAANDSTANDEN = 'MSCI World in euro, met dividenden, stand op het einde van elke maand. Het verleden is geen belofte voor de toekomst.'

# Reeksen die in de beelden nodig zijn
WJ = {2016: 10.73, 2017: 7.51, 2018: -4.11, 2019: 30.02, 2020: 6.33, 2021: 31.07, 2022: -12.78, 2023: 19.60, 2024: 26.60, 2025: 6.77}  # MSCI World in euro, netto (factsheets MSCI)
OJ = {2016: 2.45, 2017: 1.16, 2018: -1.14, 2019: 5.47, 2020: 4.92, 2021: -2.61, 2022: -14.95, 2023: 4.76, 2024: 0.92, 2025: 3.04}  # Bloomberg Global Aggregate Float Adjusted and Scaled, in euro afgedekt (factsheet Vanguard Global Bond Index Fund)
def cum(jaar):
    v, out = 100, [100]
    for j in range(2016, 2026): v *= 1 + jaar[j] / 100; out.append(round(v, 1))
    return out
pos = lambda i, n: round(i / (n - 1), 3)
# Landen van de MSCI-indexen (indeling van MSCI), met de namen van de wereldkaart
ONTWIKKELD = ['Australia', 'Austria', 'Belgium', 'Canada', 'Denmark', 'Finland', 'France', 'Germany', 'Hong Kong', 'Ireland', 'Israel', 'Italy', 'Japan',
              'Netherlands', 'New Zealand', 'Norway', 'Portugal', 'Singapore', 'Spain', 'Sweden', 'Switzerland', 'United Kingdom', 'United States of America']
GROEILANDEN = ['Brazil', 'Chile', 'China', 'Colombia', 'Czechia', 'Egypt', 'Greece', 'Hungary', 'India', 'Indonesia', 'South Korea', 'Kuwait', 'Malaysia',
               'Mexico', 'Peru', 'Philippines', 'Poland', 'Qatar', 'Saudi Arabia', 'South Africa', 'Taiwan', 'Thailand', 'Turkey', 'United Arab Emirates']
# Nikkei 225, slotstand op het einde van elk jaar, 1989–2024 (afgerond)
NIKKEI = [38916, 23849, 22984, 16925, 17417, 19723, 19868, 19361, 15259, 13842, 18934, 13786, 10543, 8579, 10677, 11489, 16111, 17226,
          15308, 8860, 10546, 10229, 8455, 10395, 16291, 17451, 19034, 19114, 22765, 20015, 23657, 27444, 28792, 26095, 33464, 39895]
def maand50(pct, jaren=40):
    m, v, uit = (1 + pct / 100) ** (1 / 12) - 1, 0.0, [0]
    for k in range(1, 12 * jaren + 1):
        v = v * (1 + m) + 50
        if k % 12 == 0: uit.append(round(v))
    return uit

# ---------- Per level: beelden bij zin-index, rustpunten, simulatie, tekstverbeteringen ----------
C = {}
C[2] = dict(
    start=emoji('❄️', 'De rentesneeuwbal', 'Hij rolt vanzelf verder.'),
    badge='❄️',
    beelden={1: {0: staven('Winst per jaar op € 100 aan 7%', [{'label': f'j{k}', 'waarde': round(7 * 1.07 ** (k - 1), 2), 'tekst': f'{7 * 1.07 ** (k - 1):.0f}'} for k in range(1, 11)],
                          eenheid='€', opeenvolgend=True, tempo=300, hoogte=110, onder=[{'label': 'start', 'waarde': '€ 100'}, {'label': 'na 10 jaar', 'waarde': '± € 197'}],
                          voetnoot='Winst in euro, jaar 1 tot 10. Elk jaar iets meer.'),
                 5: {'type': 'lijnen', 'titel': '€ 100 aan 7% over 30 jaar', 'yAs': '€', 'series': [
                     {'naam': 'rente op rente', 'groei': 7, 'start': 100, 'jaren': 30, 'eindLabel': '€ 761'},
                     {'naam': 'enkelvoudige rente', 'punten': [100 + 7 * j for j in range(31)], 'kleur': 'grijs', 'stippel': True, 'eindLabel': '€ 310'}],
                     'xLabels': ['start', '15 jaar', '30 jaar']}},
             2: {0: {'type': 'lijnen', 'titel': 'Anna en Ben: allebei € 100 aan 7%', 'yAs': '€', 'series': [
                     {'naam': 'Anna (start op 15)', 'punten': [round(100 * 1.07 ** (a - 15), 1) for a in range(15, 66)], 'eindLabel': '± € 2.950'},
                     {'naam': 'Ben (start op 35)', 'punten': [0 if a < 35 else round(100 * 1.07 ** (a - 35), 1) for a in range(15, 66)], 'kleur': 'navy', 'eindLabel': '± € 760'}],
                     'xLabels': ['15 jaar', '35', '65 jaar'], 'duur': 3000},
                 3: {'type': 'lijnen', 'titel': 'Elke maand € 50, vanaf je 15de', 'yAs': '€', 'series': [
                     {'naam': 'aandelen (7%)', 'punten': maand50(7), 'eindLabel': '± € 124.000'},
                     {'naam': 'obligaties (3%)', 'punten': maand50(3), 'kleur': 'navy', 'eindLabel': '± € 46.000', 'eindOnder': True},
                     {'naam': 'spaarrekening (1%)', 'punten': maand50(1), 'kleur': 'grijs'},
                     {'naam': 'zelf ingelegd', 'punten': [600 * j for j in range(41)], 'kleur': 'grijs', 'stippel': True, 'dik': 1.6}],
                     'xLabels': ['15', '35 jaar', '45', '55 jaar'], 'duur': 3200, 'markers': [
                         {'reeks': 0, 'positie': 0.5, 'label': '20 jaar', 'tekst': 'Na 20 jaar (12.000 ingelegd): spaarrekening ± € 13.000, obligaties ± € 16.000, aandelen ± € 25.000.'},
                         {'reeks': 0, 'positie': 0.75, 'label': '30 jaar', 'tekst': 'Na 30 jaar (18.000 ingelegd): spaarrekening ± € 21.000, obligaties ± € 29.000, aandelen ± € 58.000.'},
                         {'reeks': 0, 'positie': 1, 'label': '40 jaar', 'tekst': 'Na 40 jaar (24.000 ingelegd): spaarrekening ± € 29.000, obligaties ± € 46.000, aandelen ± € 124.000.'}],
                     'voetnoot': 'Rekenvoorbeeld met 1%, 3% en 7% per jaar. Geen voorspelling: echte rendementen gaan op en neer.'}}},
    sim=dict(type='sneeuwbal', sleutels={'Coach': 'start', 'Coach als de jaren boven 30 gaan': 'steil', 'Coach als de schakelaar op winst opnemen staat': 'opnemen',
                                         'Coach als het rendement op 0 staat': 'nul', 'Coach als iemand de jaren verdubbelt': 'verdubbel'}),
    fixes=[])
C[3] = dict(
    start=emoji('🍟', 'Frituur De Gouden Friet'), badge='🍟',
    beelden={1: {0: {'type': 'raster', 'titel': 'De frituur in 100 stukjes van € 1.000', 'totaal': 100, 'kolommen': 10, 'aan': 40, 'jij': 0,
                     'legende': [{'kleur': 'accent', 'tekst': 'te koop'}, {'kleur': 'navy', 'tekst': 'jouw stukje'}, {'kleur': 'zacht', 'tekst': 'houdt de eigenares'}]},
                 2: kaarten([('🍟', 'De Gouden Friet', '100 stukjes'), ('🏢', 'Groot bedrijf', 'miljoenen stukjes'), ('🏛️', 'De beurs', 'waar je ze koopt en verkoopt')], 'Van frituur tot beurs', opeenvolgend=True),
                 3: {'type': 'pizza', 'titel': 'Twee even grote pizza’s van € 16', 'links': {'stukken': 8, 'aan': 1, 'label': '8 stukken van € 2'},
                     'rechts': {'stukken': 80, 'aan': 10, 'label': '80 stukjes van € 0,20'},
                     'conclusie': 'Voor € 2 krijg je 1 groot stuk of 10 kleine stukjes: evenveel pizza.'}},
             2: {0: stroom('Van friet tot winst', [('💶', 'Omzet', 'alles wat binnenkomt'), ('🥔', 'Kosten', 'aardappelen, olie, loon, huur'),
                                                 ('⭐', 'Winst', 'wat overblijft', 1), ('🔀', 'Twee keuzes', 'dividend voor de aandeelhouders, of terug in de frituur')]),
                 3: vergelijk(('📈', 'Voor het dividend', ['aandeel € 100', 'op je rekening € 0'], False), ('💶', 'Na het dividend', ['aandeel ± € 98', 'op je rekening € 2'], True),
                              'Een dividend is geen gratis geld', 'In beide gevallen heb je samen € 100.')},
             3: {0: {'type': 'verloop', 'titel': 'Wat jouw aandeel waard was', 'tempo': 2300, 'punten': [
                     {'waarde': 1000, 'label': 'je koopt\n1 aandeel'}, {'waarde': 600, 'label': '2de frituur:\nweinig klanten'},
                     {'waarde': 200, 'label': 'schulden\nbij de bank'}, {'waarde': 0, 'label': 'failliet'}],
                     'vloerTekst': 'Lager dan € 0 kan niet: je verliest hooguit je € 1.000. De schulden betaal jij niet.'}}},
    sim=dict(type='frituur', start='Nu ben jij aandeelhouder. Je hebt één aandeel van 1.000 euro in De Gouden Friet. Vijf jaar lang gebeurt er van alles, en twee keer mag jij mee stemmen.',
             sleutels={'Coach na een dividend': 'dividend', 'Coach na een investering': 'investering', 'Coach bij een faillissement': 'failliet', 'Coach als de frituur groeit': 'groei'}),
    fixes=[])
C[4] = dict(
    start=emoji('📈', 'Koersen op het scherm', 'Ze gaan op en neer.'), badge='📈',
    beelden={1: {0: kaarten([('🙋', 'Verkopers', 'willen verkopen'), ('🏛️', 'Euronext Brussel', 'de markt in het midden'), ('🛒', 'Kopers', 'willen kopen')], 'De beurs is een markt',
                            opeenvolgend=True, voetnoot='Andere beurzen: Amsterdam, Parijs, Frankfurt, New York.')},
             2: {0: vergelijk(('🛒', 'Kopers bieden', ['€ 980', '€ 990', '€ 1.000']), ('🙋', 'Verkopers vragen', ['€ 1.000', '€ 1.010', '€ 1.020']), 'Een veiling van het aandeel',
                              'Ze raken elkaar bij € 1.000: dat is de koers.'),
                 2: teller('De koers van De Gouden Friet', [{'label': 'Kopers en verkopers zijn het eens', 'waarde': 1000}, {'label': 'Er komen kopers bij', 'waarde': 1010},
                                                           {'label': 'Nog meer kopers', 'waarde': 1020}, {'label': 'Meer kopers dan verkopers', 'waarde': 1030, 'sub': 'Aan de frituur veranderde niets.'}],
                           eenheid='€', tempo=1100)},
             3: {0: kaarten([('🧑', 'Jij', 'geeft een opdracht'), ('🚪', 'De broker', 'brengt ze naar de beurs'), ('🏛️', 'De beurs', 'koper en verkoper vinden elkaar')], 'Zo koop je', opeenvolgend=True),
                 1: lijst('Kassabon van een aankoop (voorbeeld)', [('Aankoop', '€ 300,00'), ('Transactiekost broker', '€ 1,00'), ('Beurstaks 0,12%', '€ 0,36')], ('Samen', '€ 301,36'))}},
    sim=dict(type='broker', start='Nu koop je zelf een ETF in een broker-app. Volg telkens het knipperende knopje.',
             sleutels={'Coach bij stap 2': 'beurs', 'Coach bij stap 3': 'biedLaat', 'Coach bij de marktorder': 'markt', 'Coach bij de limiet van €10,95': 'limietLaag', 'Coach bij de limiet van €11,05': 'limietHoog',
                       'Coach bij stap 6': 'overzicht', 'Coach na stap 6': 'na'}),
    fixes=[])
n240 = 240
C[5] = dict(
    start=emoji('🌊', 'Op en neer, en toch vooruit'), badge='🌊',
    beelden={1: {0: keuze('Je wereldaandelen-ETF na een maand', [('Verkopen', 'Je hebt nu € 800 cash. Het verlies van € 200 staat vast.', 'fout'),
                                                                  ('Laten staan', 'Je bezit is nu € 800 waard, maar het verlies staat nog niet vast. De koers kan ook weer stijgen.', None)],
                          icoon='📉', waarde='€ 1.000 → € 800', tekst='Wat doe je?')},
             2: {0: {'type': 'lijnen', 'titel': 'Twintig jaar wereldaandelen (start € 1.000)', 'yAs': '€', 'eindWaarde': True, 'series': [{'bron': 'wereldMaand', 'van': [2006, 1], 'tot': [2025, 12], 'start': 1000}],
                     'xLabels': ['2006', '2015', '2025'], 'duur': 3000, 'markers': [
                         {'positie': pos(37, n240), 'label': '2008', 'tekst': '2008, bankencrisis: veel Amerikanen konden hun huislening niet meer betalen. Banken kwamen in de problemen en Lehman Brothers ging failliet. Van de top in mei 2007 tot februari 2009: ongeveer de helft lager. Pas in februari 2013, bijna 6 jaar na de top, stond de koers terug op het oude niveau.'},
                         {'positie': pos(170, n240), 'label': '2020', 'tekst': '2020, corona: winkels en fabrieken gingen dicht en niemand wist hoe lang het zou duren. In een paar weken ongeveer een derde lager. De grafiek toont de stand op het einde van elke maand, daarom zie je hier een kleinere daling. Binnen het jaar was het oude niveau terug.'},
                         {'positie': pos(200, n240), 'label': '2022', 'tekst': '2022, inflatie: de prijzen stegen snel, onder meer door dure energie, en daarom ging de rente snel omhoog. Over het hele jaar ongeveer 13% lager. Halfweg 2023, anderhalf jaar na de top van eind 2021, stond de koers terug op het oude niveau.'}], 'voetnoot': MAANDSTANDEN},
                 3: {'type': 'bereik', 'titel': 'Slechtste en beste rendement per jaar, naargelang je belegd bleef', 'eenheid': '%', 'items': [
                     {'label': '1 jaar', 'min': -39, 'max': 47}, {'label': '5 jaar', 'min': -3, 'max': 28}, {'label': '10 jaar', 'min': -1, 'max': 19}, {'label': '20 jaar', 'min': 6, 'max': 17}],
                     'voetnoot': 'S&P 500 met dividenden, in dollar, 1950–2021. Bron: J.P. Morgan Asset Management, Guide to the Markets. Het verleden is geen garantie.'},
                 5: vergelijk(('🐂', 'Stierenmarkt', ['minstens 20% boven het dieptepunt', 'de stier stoot zijn hoorns omhoog'], True), ('🐻', 'Berenmarkt', ['minstens 20% onder de top', 'de beer slaat zijn klauwen omlaag']), 'Een weetje')},
             3: {0: staven('Hoeveel schommelt het meestal per jaar?', [{'label': 'spaargeld', 'waarde': 0.5, 'tekst': '± 0%'}, {'label': 'obligaties', 'waarde': 5, 'tekst': '± 5%'},
                                                                        {'label': 'aandelen', 'waarde': 13, 'tekst': '± 13%'}, {'label': 'bitcoin', 'waarde': 57, 'tekst': '± 57%', 'accent': True}],
                         voetnoot='Afgeronde voorbeelden van de normale schommeling per jaar.'),
                 1: emoji('💰', 'Geld dat je lang kan missen', 'Alleen dat geld beleg je.')}},
    sim=dict(type='blijven', start='Nu speel je twintig jaar af als een film. Je start met 1.000 euro. Bij elke grote daling pauzeert de film en kies jij: blijven of verkopen.',
             sleutels={'Coach bij de eerste pauze': 'pauze', 'Coach als iemand verkoopt': 'verkoopt', 'Coach als iemand blijft': 'blijft', 'Coach op het einde': 'einde'}),
    fixes=[])
C[6] = dict(
    start=emoji('🧺', 'Alle eieren in één mand?'), badge='🥚',
    beelden={1: {0: {'type': 'manden', 'titel': 'Eén mand of tien manden?'}},
             2: {0: kaarten([('🇧🇪', 'BEL20', '20 grote bedrijven op de beurs van Brussel'), ('🇪🇺', 'Euro Stoxx 50', '50 grote bedrijven uit de eurozone'),
                             ('🇺🇸', 'S&P 500', '500 grote Amerikaanse bedrijven'), ('🌍', 'Wereldaandelen-ETF', '± 8.000 bedrijven uit de hele wereld')],
                            'Indexen: lijsten van bedrijven', kolommen=2, opeenvolgend=True)},
             3: {0: vergelijk(('✨', 'Glimmend product', ['Hoe verdient dit geld?', 'Snel gestegen, iemand raadt het aan']), ('🌍', 'Brede ETF', ['Een stukje van ± 8.000 bedrijven', 'In een paar zinnen uit te leggen'], True),
                              'Snap je het?'),
                 2: {'type': 'raster', 'titel': 'Ongeveer 4 op de 100 aandelen waren steraandelen', 'totaal': 100, 'kolommen': 20, 'aan': 4,
                     'legende': [{'kleur': 'accent', 'tekst': 'steraandeel'}], 'voetnoot': 'Amerikaanse beursbedrijven van 1926 tot 2016 (onderzoek van Hendrik Bessembinder).'}}},
    sim=dict(type='spreiding', sleutels={'Coach bij het kiezen': 'start', 'Coach op het einde': 'einde', 'Coach na een paar keer': 'naPaarKeer'}),
    fixes=[])
C[7] = dict(
    start=emoji('🌍', 'Wat zit er in het mandje?'), badge='🌍',
    beelden={1: {0: {'type': 'wereld', 'titel': 'Twee keer ‘wereld’', 'groepen': [
                         {'naam': '23 ontwikkelde landen: in IWDA én IMIE', 'kleur': 'accent', 'landen': ONTWIKKELD},
                         {'naam': '24 groeilanden: enkel in IMIE', 'kleur': 'navy', 'landen': GROEILANDEN}],
                     'feiten': [{'titel': 'MSCI World (IWDA)', 'tekst': '23 landen · ruim 1.200 bedrijven'},
                                {'titel': 'MSCI ACWI IMI (IMIE)', 'tekst': '47 landen · ± 8.000 bedrijven, ook kleinere'}]}},
             2: {0: staven('Waar gaat € 100 in de wereldaandelen-ETF naartoe?', [{'label': 'VS', 'waarde': 63, 'accent': True}, {'label': 'Europa', 'waarde': 14},
                                                                                {'label': 'Japan', 'waarde': 6}, {'label': 'Canada', 'waarde': 3}, {'label': 'Taiwan', 'waarde': 3}, {'label': 'rest', 'waarde': 11}],
                           eenheid='€', voetnoot='Afgerond. Europa: de landen van de Europese Unie, samen met het Verenigd Koninkrijk, Zwitserland en Noorwegen.'),
                 3: {'type': 'lijnen', 'titel': 'De Japanse beurs, 1989–2024', 'duur': 3500, 'vanNul': True, 'series': [
                         {'naam': 'Japanse beurs', 'punten': NIKKEI},
                         {'naam': 'de top van 1989', 'punten': [NIKKEI[0]] * len(NIKKEI), 'kleur': 'grijs', 'stippel': True, 'dik': 1.4}],
                     'xLabels': ['1989', '2024'], 'markers': [
                         {'positie': 0, 'label': 'top 1989', 'tekst': 'Eind 1989 was Japan de grootste beurs ter wereld.'},
                         {'positie': 13 / 35, 'label': '−78%', 'tekst': 'Eind 2002 stond de Japanse beurs 78% lager dan op de top van 1989.'},
                         {'positie': 1, 'label': '2024', 'tekst': 'Pas in 2024, 34 jaar later, stond ze weer even hoog als in 1989.'}],
                     'voetnoot': 'Nikkei 225 in yen, stand op het einde van elk jaar, zonder dividenden. Afgerond.'},
                 5: kaarten([('🇧🇪', 'België', 'zit erin, met een klein stukje'), ('🇪🇺', 'Een Europa-ETF erbij?', 'extra gewicht op Europa, geen extra spreiding')], 'Spreiden gaat over wat erin zit')},
             3: {0: kaarten([('🌍', 'Wereldaandelen-ETF', 'een index van aandelen uit de hele wereld'), ('📄', 'Obligatie-ETF', 'een index van obligaties'),
                             ('💻', 'ETF op de Nasdaq-100', '100 grote bedrijven op de Amerikaanse technologiebeurs'), ('🪙', 'Goud', 'volgt de goudprijs'), ('₿', 'Bitcoin', 'volgt de bitcoinprijs')],
                            'Wat volgt elke belegging?', voetnoot='Er bestaan duizenden ETF’s; dit zijn maar voorbeelden.') | {'rijen': True},
                 2: vergelijk(('💵⬇️', 'De dollar daalt', ['de ETF is in euro minder waard']), ('💵⬆️', 'De dollar stijgt', ['de ETF is in euro meer waard']), 'Dollar en euro')}},
    sim=dict(type='wereldkaart', sleutels={'Coach bij de start': 'start', 'Coach na de opdrachten': 'na'}),
    fixes=[])
C[8] = dict(
    start=emoji('🍰', 'Telkens een klein hapje', 'Kosten komen elk jaar terug.'), badge='🔍',
    beelden={1: {0: lijst('Aankoop van € 300 in een ETF', [('Transactiekost → broker', '€ 1,00'), ('Beurstaks → overheid', '€ 0,36'), ('Jaarlijkse kost (TER) → beheerder', '± € 0,60 per jaar')])},
             2: {0: {'type': 'lijnen', 'titel': '€ 10.000, 30 jaar, 7% per jaar vóór kosten', 'yAs': '€', 'series': [
                     {'naam': 'brede ETF (0,2% per jaar)', 'groei': 7, 'kost': 0.2, 'start': 10000, 'jaren': 30, 'eindLabel': '± € 72.000'},
                     {'naam': 'fonds via de bank (1,8% per jaar en 2% instap)', 'groei': 7, 'kost': 1.8, 'instap': 2, 'start': 10000, 'jaren': 30, 'kleur': 'fout', 'eindLabel': '± € 45.000'}],
                     'xLabels': ['start', '30 jaar'], 'duur': 3000, 'voetnoot': 'Rekenvoorbeeld, geen voorspelling.'}},
             3: {0: vergelijk(('🏦', 'Fonds via de bank', ['instapkost, bv. 2%', 'jaarlijks vaak 1,5 à 2%']), ('💻', 'Brede ETF via een broker', ['€ 1 à € 3 per aankoop', 'beurstaks 0,12%', 'jaarlijks vaak 0,1 à 0,3%'], True),
                              'Twee manieren om te beleggen'),
                 4: kaarten([('🧮', '€ 3 op € 50', '6% gaat meteen naar kosten'), ('🧮', '€ 3 op € 300', '1% gaat naar kosten')], 'Vaste kosten bij kleine bedragen')}},
    sim=dict(type='kostenschuif', sleutels={'Coach bij de start': 'start', 'Coach na de opdracht': 'na'}),
    fixes=[])
C[9] = dict(
    start=dict(emoji('🚴', 'Beheerder tegen index', 'Wie wint de wedstrijd?'), spiegel=True), badge='🌴',
    beelden={1: {0: vergelijk(('🧑‍💼', 'Actief beheerd fonds', ['een beheerder kiest', 'meer werk, meer kosten', 'jaarlijks ± 1,5 à 2%']), ('📋', 'Indexfonds of ETF', ['passief: volgt een index', 'niemand kiest, lage kosten', 'jaarlijks ± 0,1 à 0,3%'], True), 'Actief of passief')},
             2: {0: {'type': 'periodes', 'titel': 'Hoeveel fondsen versloegen hun index?',
                     'stappen': [{'label': '1 jaar', 'wint': 21}, {'label': '5 jaar', 'wint': 11}, {'label': '15 jaar', 'wint': 10}, {'label': '20 jaar', 'wint': 7}],
                     'voetnoot': 'Bron: SPIVA, S&P Dow Jones Indices, Amerikaanse fondsen voor grote bedrijven, tot eind 2025.'},
                 2: {'type': 'ranglijst', 'titel': 'Tien beheerders: wie staat bovenaan?',
                     'deelnemers': {'Vos': '🦊', 'Uil': '🦉', 'Beer': '🐻', 'Hert': '🦌', 'Kat': '🐱', 'Haas': '🐰', 'Egel': '🦔', 'Pinguïn': '🐧', 'Panda': '🐼', 'Wolf': '🐺'},
                     'jaren': [['Vos', 'Uil', 'Beer', 'Hert', 'Kat', 'Haas', 'Egel', 'Pinguïn', 'Panda', 'Wolf'],
                               ['Panda', 'Haas', 'Wolf', 'Egel', 'Hert', 'Vos', 'Beer', 'Kat', 'Uil', 'Pinguïn'],
                               ['Kat', 'Beer', 'Pinguïn', 'Vos', 'Uil', 'Wolf', 'Panda', 'Hert', 'Haas', 'Egel'],
                               ['Hert', 'Egel', 'Uil', 'Haas', 'Pinguïn', 'Panda', 'Kat', 'Vos', 'Wolf', 'Beer'],
                               ['Egel', 'Wolf', 'Panda', 'Kat', 'Vos', 'Hert', 'Beer', 'Uil', 'Haas', 'Pinguïn']],
                     'markt': [12, -4, 18, 7, 9]}},
             3: {0: kaarten([('🌍', 'Brede ETF’s'), ('📅', 'Regelmatig bijleggen'), ('🙉', 'Niet verkopen door nieuws'), ('⏳', 'Vele jaren laten groeien')], '🌴 De hangmatbelegger', kolommen=2, opeenvolgend=True)}},
    sim=dict(type='beheerders', start='Tien beheerders en de index starten elk met 1.000 euro. Kijk hoe ze het jaar na jaar doen.',
             sleutels={'Coach bij de pauze': 'pauze', 'Coach op het einde': 'einde'}),
    fixes=[])
C[10] = dict(
    start=emoji('📝', 'Ik beloof terug te betalen'), badge='📜',
    beelden={1: {0: kaarten([('↗️', 'Jaar 0', '− € 1.000: je leent uit'), ('💶', 'Jaar 1', '+ € 30'), ('💶', 'Jaar 2', '+ € 30'), ('💶', 'Jaar 3', '+ € 30'), ('💶', 'Jaar 4', '+ € 30'),
                             {'icoon': '🎉', 'titel': 'Jaar 5', 'tekst': '+ € 30 en je € 1.000 terug', 'accent': True}], 'Een obligatie van € 1.000 aan 3%, op 5 jaar', kolommen=3, opeenvolgend=True)},
             2: {0: kaarten([('🏛️', 'Sterk land', 'veilig · lage rente'), ('🏢', 'Stabiel bedrijf', 'iets meer risico · iets hogere rente'), ('🏚️', 'Bedrijf met veel schulden', 'meer risico · hogere rente')], 'Aan wie leen je?',
                            opeenvolgend=True, voetnoot='Meer kans dat je je geld niet terugkrijgt → meer rente.')},
             3: {0: {'type': 'lijnen', 'titel': '€ 100 over 10 jaar', 'yAs': '€', 'eindWaarde': True, 'series': [{'naam': 'wereldaandelen', 'punten': cum(WJ)}, {'naam': 'wereldobligaties', 'punten': cum(OJ), 'kleur': 'navy'}],
                     'xLabels': ['2015', '2020', '2025'], 'voetnoot': 'In euro, met dividenden, op basis van de jaarcijfers van de indexen. Het verleden is geen belofte voor de toekomst.'}},
             4: {0: kaarten([('⬆️', 'De rente stijgt', 'bestaande obligaties dalen in waarde'), ('⬇️', 'De rente daalt', 'bestaande obligaties stijgen in waarde')], '⚖️ De rentewip')}},
    sim=dict(type='rentewip', sleutels={'Coach bij de start': 'start', 'Coach na het schuiven': 'naSchuiven', 'Coach op het einde': 'einde'}),
    fixes=[])
C[11] = dict(
    start=emoji('img/goudstaven.svg', 'Al duizenden jaren gewild'), badge='img/goudstaven.svg',
    beelden={1: {0: vergelijk(('🏭', 'Een bedrijf', ['maakt producten', 'maakt winst, betaalt soms dividend']), ('🪙', 'Goud', ['ligt stil in een kluis', 'geen winst, geen rente']), 'Werkt het?')},
             2: {0: {'type': 'plusmin', 'titel': 'Wereldaandelen en goud in drie jaren', 'eenheid': '%',
                     'reeksen': [{'naam': 'wereldaandelen', 'kleur': 'navy'}, {'naam': 'goud', 'kleur': 'accent'}],
                     'groepen': [{'label': '2008', 'waarden': [-38, 10]}, {'label': '2013', 'waarden': [21, -31]}, {'label': '2022', 'waarden': [-13, 7]}],
                     'voetnoot': 'Rendement over het hele jaar, in euro, met dividenden, afgerond.'}},
             3: {0: {'type': 'lijnen', 'titel': '€ 100 in goud, gekocht op de top van 1980', 'yAs': '€', 'series': [{'bron': 'goud'}], 'xLabels': ['1980', {'tekst': '2000', 'positie': 20 / 46}, '2026'], 'duur': 3000,
                     'waarden': [{'positie': 0, 'tekst': '€ 100'}, {'positie': 20 / 46, 'tekst': '± € 32', 'onder': False}, {'positie': 45 / 46, 'tekst': '± € 510'}], 'markers': [
                     {'positie': pos(10, 47), 'label': '1980–2000', 'tekst': '1980–2000: twintig jaar na de top was goud nog ongeveer een derde waard. Wie op de top kocht, wachtte meer dan 25 jaar.'},
                     {'positie': pos(45, 47), 'label': '2024–2026', 'tekst': '2024 en 2025: ± +34% en ± +48% in euro, tot een record eind januari 2026. In december 2026 in dollar ongeveer een derde lager dan dat record.'}],
                     'voetnoot': 'December 2026: ± € 430. Goudprijs in dollar op het einde van elk jaar (LBMA), omgerekend naar € 100 aan de start.'}},
             4: {0: kaarten([('🪙', 'Goud-ETC', 'volgt de goudprijs · kleine jaarlijkse kost · schommelt ongeveer even sterk als aandelen'), ('🏦', 'Bij een bewaarder', 'echte goudstaven in een kluis')], 'Goud zonder goudstaaf')}},
    sim=dict(type='goudcrisis', sleutels={'Coach bij de start': 'start', 'Coach na een paar keer': 'naPaarKeer'}),
    fixes=[])
C[12] = dict(
    start=emoji('img/bitcoin.svg', 'Bitcoin', 'Een munt die op en neer stuitert'), badge='img/bitcoin.svg',
    beelden={1: {0: kaarten([('🖥️', 'Duizenden computers', 'houden samen bij wie wat heeft'), ('🔢', 'Maximaal 21 miljoen', 'er kunnen er nooit meer bestaan'), ('🪙', 'Zoals goud', 'geen winst, geen rente')],
                            'Wat is bitcoin?', opeenvolgend=True)},
             2: {0: {'type': 'lijnen', 'titel': 'De bitcoinprijs sinds 2015', 'meeschalen': True, 'yAs': '€', 'yBreed': 52, 'series': [{'bron': 'bitcoin'}], 'xLabels': [{'tekst': '2015', 'positie': 0}, {'tekst': '2020', 'positie': 11 / 30}, {'tekst': '2026', 'positie': 1}], 'duur': 6000, 'markers': [
                     {'positie': pos(6, 31), 'label': '2017', 'tekst': 'Begin 2015 tot eind 2017: ruim 60 keer hoger, in dollar. Een jaar later stond de prijs meer dan 80% lager dan die top.'},
                     {'positie': pos(16, 31), 'label': '2021', 'tekst': 'Eind 2018 tot eind 2021: ruim 20 keer hoger, in dollar. Een jaar later stond de prijs ongeveer driekwart lager dan die top.'},
                     {'positie': pos(27, 31), 'label': '2025', 'tekst': 'Eind 2022 tot oktober 2025: ongeveer 8 keer hoger, tot een record rond 126.000 dollar. In december 2026 stond de prijs meer dan 60% lager dan dat record.'}],
                     'voetnoot': 'In euro, benadering per kwartaal. Kijk naar de bedragen links: die schuiven mee omhoog naarmate de prijs stijgt.'}},
             3: {0: kaarten([('₿', 'Bitcoin-ETP', 'volgt de bitcoinprijs · kleine jaarlijkse kost · risicoscore meestal 6 op 7')], 'Bitcoin via de beurs', kolommen=1)}},
    sim=dict(type='instap', sleutels={'Coach bij de start': 'start', 'Coach na een paar keer': 'naPaarKeer'}),
    fixes=[])
C[13] = dict(
    start=emoji('📱', '€ 300 wordt € 5.000!', 'Te mooi om waar te zijn?'), badge='🕵️',
    beelden={1: {0: kaarten([('🚨', 'Veel winst, geen risico'), ('⏰', 'Haast: beslis vandaag nog')], 'Twee alarmsignalen', kolommen=2, opeenvolgend=True)},
             2: {0: vergelijk(('✅', 'Goed teken', ['legt uit hoe iets werkt', 'vertelt ook over risico’s en kosten', 'toont ook verliezen', 'zegt wanneer hij betaald wordt']), ('🚩', 'Alarmsignaal', ['‘dit aandeel gaat zeker verdubbelen’', 'alleen winst en luxe', 'verzwijgt betalingen', '‘koop nu, samen met mij’']),
                              'Finfluencers: waar let je op?'),
                 2: kaarten([('🗨️', '‘Ik won 40% met dat aandeel’'), ('🗨️', '‘Mijn crypto verdubbelde’'), ('🗨️', '‘Ik zat er net op tijd in’'),
                             {'icoon': '💭', 'titel': '‘Op dat andere aandeel verloor ik 500 euro’', 'tekst': 'zegt niemand'}, {'icoon': '💭', 'titel': '‘Ik verkocht te laat’', 'tekst': 'zegt niemand'}],
                            'Op een feest', opeenvolgend=True) | {'rijen': True}}},
    sim=dict(type='fraude', sleutels={'Coach bij de start': 'start', 'Coach na bericht 1': 'na1', 'Coach na bericht 2': 'na2', 'Coach na bericht 3': 'na3'}),
    fixes=[])
C[14] = dict(
    start=emoji('🧠', 'Verkopen! Kopen!', 'Wat gebeurt er in je hoofd?'), badge='🧘',
    beelden={1: {0: {'type': 'lijnen', 'titel': '📱 Beurs zakt 30%', 'yAs': '€', 'eindWaarde': True, 'series': [{'bron': 'wereldCorona', 'start': 1000}],
                     'xLabels': [{'tekst': 'jan 2020', 'positie': CORONA_JAN2020}, {'tekst': 'jan 2021', 'positie': CORONA_JAN2021}],
                     'markers': [{'positie': CORONA_DAL, 'label': 'corona', 'tekst': 'Van 19 februari tot 23 maart 2020: ongeveer een derde lager. Begin januari 2021 stond de koers terug op het niveau van februari 2020.'}],
                     'voetnoot': 'MSCI World in euro, met dividenden, stand van elke week en van de laagste dag. Het verleden is geen belofte voor de toekomst.'}},
             2: {0: emoji('🐑🐑🐑', 'Stijgt al maanden!', 'Met de kudde meelopen voelt veilig.')},
             3: {0: staven('Elke maand € 50: bij een lage koers meer stukjes', [{'label': f'{m} (koers {k})', 'waarde': afr1(50 / k), 'tekst': f"{f'{afr1(50 / k):.1f}'.replace('.', ',')} st."}
                                                                               for m, k in [('jan', 10), ('feb', 8), ('maa', 6), ('apr', 8), ('mei', 10), ('jun', 12)]],
                         opeenvolgend=True, tempo=450),
                 4: 'strategieen'},
             4: {0: vergelijk(('💸', 'Verkopen zonder doel', ['geld terug op de bank', 'de rentesneeuwbal stopt', 'kosten en beurstaks']), ('❄️', 'Laten staan tot je het nodig hebt', ['de rentesneeuwbal rolt verder', '🏠 verkopen voor een doel'], True),
                              'Je ETF staat 30% hoger')}},
    sim=None, fixes=[])
C[15] = dict(
    start=emoji('🥧', 'Wie krijgt welk stukje?', 'jij · broker · fonds · overheid'), badge='🧮',
    beelden={1: {0: lijst('Aankoop en verkoop van € 300 in een ETF', [('Aankoop: beurstaks 0,12%', '€ 0,36'), ('Verkoop: beurstaks 0,12%', '€ 0,36')], ('Samen naar de overheid', '€ 0,72'))},
             2: {0: staven('Winst bij verkoop in één jaar: € 12.000', [{'label': 'vrijgesteld', 'waarde': 10000, 'kleur': 'juist'}, {'label': 'belast aan 10%', 'waarde': 2000, 'kleur': 'fout'}],
                           eenheid='€', onder=[{'label': 'belasting', 'waarde': '€ 200'}])},
             3: {0: vergelijk(('💶', 'Uitkerende ETF', ['dividend op je rekening', '30% roerende voorheffing']), ('❄️', 'Kapitaliserende ETF', ['dividend terug in het mandje', 'geen roerende voorheffing'], True), 'Wat gebeurt er met het dividend?')},
             4: {0: 'samHanne',
                 3: {'type': 'jaarrekening', 'titel': 'Jaarrekening van een beurshobby',
                     'links': {'icoon': '🌴', 'naam': 'Hangmat', 'regels': [['Kost van de ETF (0,2%)', '€ 20'], ['Kopen en verkopen', '€ 0']], 'totaal': '€ 20'},
                     'rechts': {'icoon': '🎯', 'naam': 'Hobby', 'regels': [['Beurstaks op 12 aankopen', '€ 42'], ['Beurstaks op 12 verkopen', '€ 42'], ['Broker: 24 orders à € 2', '€ 48']], 'totaal': '€ 132'},
                     'verschil': 'De hobby kost € 112 per jaar meer',
                     'later': 'Na 20 jaar: ongeveer € 7.100 minder',
                     'voetnoot': 'Elk € 10.000 belegd · elke maand een aandeel van € 1.000 wisselen · beurstaks 0,35% · 7% per jaar vóór kosten, beiden even goed als de markt.'}}},
    sim=None,
    fixes=[])
C[16] = dict(
    start=emoji('🪜', 'De risicoladder', 'Alles op een rij'), badge='🔑',
    beelden={1: {0: {'type': 'ladder', 'titel': 'De risicoladder', 'treden': [
                     {'icoon': '🏦', 'naam': 'Spaarrekening', 'level': 'level 1', 'score': 0}, {'icoon': '📄', 'naam': 'Wereldobligaties', 'level': 'level 10', 'score': 2},
                     {'icoon': '🌍', 'naam': 'Wereldaandelen', 'level': 'level 6 en 7', 'score': 4}, {'icoon': '🪙', 'naam': 'Goud', 'level': 'level 11', 'score': 4},
                     {'icoon': '💻', 'naam': 'Nasdaq-100', 'level': 'level 7', 'score': 5}, {'icoon': '₿', 'naam': 'Bitcoin', 'level': 'level 12', 'score': 6}],
                     'voetnoot': 'Bron: het essentiële-informatiedocument (EID) van elke belegging.'}},
             2: {0: {'type': 'tabel', 'titel': 'Wat het verleden toont (voorbeeld, 10 jaar)', 'kolommen': ['', 'Score', 'Per jaar', 'Schom\u00admeling', 'Slecht\u00adste jaar'],
                     'rijen': [[a, b, c.replace(' ', '\u00a0'), d.replace(' ', '\u00a0'), e.replace(' ', '\u00a0')] for a, b, c, d, e in [
                         ['Spaar\u00adrekening', 'geen', 'laag', 'geen', '–'], ['Obligaties', '2/7', '± 0%', '± 5%', '−15%'], ['Aandelen', '4/7', '± 11%', '± 13%', '−13%'],
                         ['Goud', '4/7', '± 14%', '± 15%', '−1%'], ['Nasdaq-100', '5/7', '± 19%', '± 18%', '−28%'], ['Bitcoin', '6/7', '± 69%', '± 57%', '−72%']]],
                     'voetnoot': 'Voorbeeldcijfers in euro over 2016–2025. Het verleden is geen belofte voor de toekomst.'},
                 1: {'type': 'puntenwolk', 'titel': 'Meer schommeling, meer rendement', 'xLabel': 'schommeling', 'yLabel': 'rendement per jaar', 'xMax': 20, 'yMax': 20, 'punten': [
                     {'icoon': '🏦', 'label': 'sparen', 'x': 0, 'y': 1, 'dx': 2, 'dy': -16}, {'icoon': '📄', 'label': 'obligaties', 'x': 5, 'y': 0}, {'icoon': '🌍', 'label': 'aandelen', 'x': 13, 'y': 11, 'dx': 14, 'dy': 10},
                     {'icoon': '🪙', 'label': 'goud', 'x': 15, 'y': 14, 'dx': -14, 'dy': -8}, {'icoon': '💻', 'label': 'Nasdaq-100', 'x': 18, 'y': 19}],
                     'buiten': {'icoon': '₿', 'tekst': 'bitcoin: ± 57% schommeling, ± 69% per jaar, ver buiten de grafiek'},
                     'voetnoot': 'Dezelfde voorbeeldcijfers als in de tabel. Het verleden is geen belofte voor de toekomst.'}},
             3: {0: 'watPast'}},
    sim=None, fixes=[])


def maak(md):
    lessen, vragen, kraken = ld.lees_lesteksten(md), ld.lees_vragen(md), ld.lees_kraken(md)
    wijzigingen = []
    for n in range(2, 17):
        L, cfg = lessen[n], C[n]
        def fix(t, waar):
            for oud, nieuw in cfg['fixes']:
                if oud in t:
                    t = t.replace(oud, nieuw); wijzigingen.append({'level': n, 'waar': waar, 'oud': oud, 'nieuw': nieuw})
            return t
        uit = {'level': n, 'titel': L['titel'], 'badge': L.get('badge', ''), 'badgeIcoon': cfg['badge'], 'duur': L['duur'], 'stem': False,
               'start': {'visual': cfg['start'], 'coach': [{'id': f'l{n}-start-1', 'tekst': fix(L['start']['coach'], 'les')}]},
               'terugblik': {'id': f'l{n}-terug-1', 'tekst': L.get('terugblik', 'Eerst twee vragen van de vorige levels.')}, 'blokjes': []}
        for b, B in enumerate(L['blokjes'], 1):
            zinnen = [z for K in B['kaarten'] for z in K['coach']]
            beelden = cfg.get('beelden', {}).get(b, {})
            wacht = set(cfg.get('wacht', {}).get(b, []))
            kaarten_uit, huidige = [], None
            for i, z in enumerate(zinnen):
                if i in beelden or huidige is None:
                    huidige = {'visual': beelden.get(i), 'coach': []}; kaarten_uit.append(huidige)
                regel = {'id': f'l{n}-b{b}-{i + 1}', 'tekst': fix(z['tekst'], 'les')}
                if z['verdieping']: regel['verdieping'] = True
                if i in wacht and i not in beelden: regel['wachtVoor'] = True
                huidige['coach'].append(regel)
            blok = {'titel': B['titel'], 'kaarten': kaarten_uit, 'vragen': B['vragen'], 'extra': B['extra']}
            if B['enkelVerdieping']: blok['enkelVerdieping'] = True
            uit['blokjes'].append(blok)
        S, sc = L['sim'], cfg.get('sim')
        if S and sc:
            coach, k = {}, 0
            if sc.get('start'): coach['start'] = {'id': f'l{n}-sim-0', 'tekst': sc['start']}
            for r in S['regels']:
                sleutel = sc['sleutels'].get(r['label'])
                if sleutel:
                    k += 1; coach[sleutel] = {'id': f'l{n}-sim-{k}', 'tekst': fix(r['tekst'], 'les')}
            uit['simulatie'] = {'titel': S['titel'], 'type': sc['type'], 'coach': coach, **({'enkelVerdieping': True} if S['enkelVerdieping'] else {})}
        uit['afsluiting'] = {'coach': {'id': f'l{n}-einde-1', 'tekst': fix(L['afsluiting'], 'les')}}
        K = kraken[n]
        uit['kraken'] = {'voorGetal': {'id': f'l{n}-kraak-1', 'tekst': K['voorGetal']}, 'titel': K['titel'], 'naKlik': {'id': f'l{n}-kraak-3', 'tekst': K['naKlik']},
                         **({'naGetal': {'id': f'l{n}-kraak-2', 'tekst': K['naGetal']}} if K['naGetal'] else {})}
        uit['vragen'] = {c: {**v, 'vraag': fix(v['vraag'], 'vragen'), 'uitleg': fix(v['uitleg'], 'vragen'), 'opties': [fix(o, 'vragen') for o in v['opties']]} for c, v in vragen[n].items()}
        uit['algemeen'] = {'vragenIntro': {'id': 'alg-vragen-1', 'tekst': 'Eens kijken of je alles goed onthouden hebt.'}, 'extraIntro': {'id': 'alg-extra-1', 'tekst': 'Nu volgen extra vragen voor wie verder wil. Ze tellen niet mee voor je badge, dus probeer gerust.'},
                           'extraLaag': {'id': 'alg-extra-2', 'tekst': 'De extra vragen waren moeilijker. Die ideeën komen terug in de terugblik van de volgende levels.'},
                           'herhaling': {'id': 'alg-herh-1', 'tekst': 'Nog niet genoeg juist voor dit level. We doen de blokjes met fouten nog eens, met dezelfde vragen in een andere volgorde.'},
                           'herkansing': {'id': 'alg-herk-1', 'tekst': 'Deze vraag kwam al eens. Probeer opnieuw.'}}
        # Controle: elke tekstverbetering moet ergens gebruikt zijn
        for oud, _ in cfg['fixes']:
            if not any(w['oud'] == oud and w['level'] == n for w in wijzigingen): print(f'!! level {n}: verbetering niet gevonden: {oud[:60]}')
        with open(os.path.join(UIT, f'level{n}.json'), 'w', encoding='utf-8') as f:
            json.dump(uit, f, ensure_ascii=False, indent=1); f.write('\n')
    # unieke wijzigingen voor het document
    uniek = []
    for w in wijzigingen:
        if not any(u['oud'] == w['oud'] and u['waar'] == w['waar'] for u in uniek): uniek.append(w)
    with open(os.path.join(HIER, 'tekstwijzigingen.json'), 'w', encoding='utf-8') as f:
        json.dump(uniek, f, ensure_ascii=False, indent=1)
    print(f'{len(range(2, 17))} levels gemaakt, {len(uniek)} tekstwijzigingen.')

if __name__ == '__main__':
    maak(open(sys.argv[1] if len(sys.argv) > 1 else '/home/claude/doc.md', encoding='utf-8').read())
