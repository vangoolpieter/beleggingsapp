"""Dagstanden van MSCI World in euro (netto) rond corona, per week, met de top en de laagste dag erbij.
Gebruikt door maak_koersen.py (de reeks in de app) en maak_levels.py (waar het rode bolletje staat)."""
import json, os

PAD = os.path.join(os.path.dirname(__file__), 'data', 'msci_world_eur_netr_dag_2019_2021.json')


def reeks():
    dagen = json.load(open(PAD, encoding='utf-8'))['reeks']
    top = max((p for p in dagen if p['datum'] < '20200301'), key=lambda p: p['stand'])
    dal = min(dagen, key=lambda p: p['stand'])
    gekozen = [p for i, p in enumerate(dagen) if i % 5 == 0 or p in (top, dal) or i == len(dagen) - 1]
    return gekozen, gekozen.index(top), gekozen.index(dal)
