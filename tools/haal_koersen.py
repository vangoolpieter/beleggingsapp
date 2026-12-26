"""Haalt echte koershistoriek op bij MSCI (officiële index-eindstanden per maand) en bewaart die in tools/data.
Draait in GitHub Actions (workflow 'Koersen ophalen'); de app zelf leest niets van buiten.
Bron: MSCI End of Day Index Data (app2.msci.com), index 990100 = MSCI World, 664204 = MSCI ACWI IMI, netto (NETR), in euro."""
import json, os, sys, urllib.request, datetime

INDEXEN = {'msci_world_eur_netr': '990100', 'msci_acwi_imi_eur_netr': '664204'}
EINDE = datetime.date.today().strftime('%Y%m%d')
URL = ('https://app2.msci.com/products/service/index/indexmaster/getLevelDataForGraph?currency_symbol=EUR'
       '&index_variant=NETR&start_date=19991231&end_date={einde}&data_frequency=END_OF_MONTH&index_codes={code}')
MAP = os.path.join(os.path.dirname(__file__), 'data')

def haal(code, url=None):
    url = url or URL.format(einde=EINDE, code=code)
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (beleggingsapp koersjob)', 'Accept': 'application/json'})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = json.load(r)
    reeks = data['indexes']['INDEX_LEVELS']
    return url, [{'datum': str(p['calc_date']), 'stand': p['level_eod']} for p in reeks]

os.makedirs(MAP, exist_ok=True)
fout = False
for naam, code in INDEXEN.items():
    try:
        url, reeks = haal(code)
    except Exception as e:  # geen geheimen in deze job; toon enkel het soort fout
        print(f'{naam}: ophalen mislukt ({type(e).__name__}: {e})'); fout = True; continue
    if len(reeks) < 100:
        print(f'{naam}: te weinig punten ({len(reeks)})'); fout = True; continue
    pad = os.path.join(MAP, f'{naam}_maand.json')
    with open(pad, 'w', encoding='utf-8') as f:
        json.dump({'bron': 'MSCI End of Day Index Data', 'url': url, 'opgehaald': datetime.date.today().isoformat(),
                   'index': code, 'munt': 'EUR', 'variant': 'netto (NETR)', 'frequentie': 'einde van de maand', 'reeks': reeks},
                  f, ensure_ascii=False, indent=0)
    print(f'{naam}: {len(reeks)} maandstanden, van {reeks[0]["datum"]} tot {reeks[-1]["datum"]}')
# Dagstanden rond corona (juni 2019 tot juni 2021), voor de grafiek 'Beurs zakt 30%' in level 14:
# met maandstanden zie je de laagste dag van maart 2020 niet.
DAG = URL.replace('start_date=19991231', 'start_date=20190531').replace('end_date={einde}', 'end_date=20210630').replace('END_OF_MONTH', 'DAILY')
try:
    url, reeks = haal('990100', DAG.format(code='990100'))
    if len(reeks) < 400:
        raise ValueError(f'te weinig punten ({len(reeks)})')
    with open(os.path.join(MAP, 'msci_world_eur_netr_dag_2019_2021.json'), 'w', encoding='utf-8') as f:
        json.dump({'bron': 'MSCI End of Day Index Data', 'url': url, 'opgehaald': datetime.date.today().isoformat(),
                   'index': '990100', 'munt': 'EUR', 'variant': 'netto (NETR)', 'frequentie': 'elke beursdag', 'reeks': reeks},
                  f, ensure_ascii=False, indent=0)
    print(f'msci_world dagstanden: {len(reeks)}, van {reeks[0]["datum"]} tot {reeks[-1]["datum"]}')
except Exception as e:
    print(f'dagstanden: ophalen mislukt ({type(e).__name__}: {e})'); fout = True
sys.exit(1 if fout else 0)
