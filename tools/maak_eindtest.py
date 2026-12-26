"""Maakt app/content/eindtest.json uit de vragenpool van de eindtoets in de export van het document.
Gebruik: python3 tools/maak_eindtest.py /pad/naar/export.md"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import lees_document as ld

HIER = os.path.dirname(os.path.abspath(__file__))
# Kern per thema (uit de tabel in het leerplan) en de levels om te herhalen.
KERN = {
    1: ('Spaargeld verliest koopkracht als de rente onder de inflatie ligt; cash is een maatstaf.', [1]),
    2: ('Op lange termijn steeg de markt; vroeg beginnen en laten staan doet het werk.', [2, 5]),
    3: ('Een daling is pas verlies als je verkoopt; ook een brede ETF daalt mee; het verleden is geen garantie.', [5]),
    4: ('Veel bedrijven tegelijk via een ETF; snap je iets niet, beleg er dan niet in.', [6, 7]),
    5: ('Aandelen, obligaties, goud en bitcoin hebben elk een ander risico: de risicoladder.', [10, 11, 12, 16]),
    6: ('Kleine kosten worden over jaren groot; beurstaks bij elke aankoop en verkoop; roerende voorheffing op dividend.', [8, 15]),
    7: ('Actief beheer doet het op lange termijn meestal slechter dan de markt.', [9]),
    8: ('Veel kopen en verkopen loont niet; beginnen was historisch meestal beter dan wachten.', [14, 15]),
    9: ('Te mooi om waar te zijn is meestal oplichting; tips op sociale media zijn geen advies.', [13]),
    10: ('Niet in paniek verkopen, FOMO en de kudde herkennen, elke maand beleggen, verkopen als je het geld nodig hebt.', [14]),
}
TEKSTEN = {
    'intro': 'Dit is de eindtest: de sleutel van de kluis. Je krijgt 20 vragen over tien thema’s uit alle levels. Heb je er minstens 16 juist, dan gaat de kluis open. Lukt het niet, dan mag je opnieuw, zo vaak je wil.',
    'verdieping': 'Omdat je de verdieping volgt, tellen hier ook de verdiepingsvragen mee.',
    'herhalingTip': 'De extra vragen in de levels liepen niet altijd vlot. Kijk eerst even naar de tien thema’s, dan ben je er klaar voor.',
    'herhaling': 'Dit zijn de tien thema’s van de eindtest. Lees ze rustig door. Tik op een level als je het nog eens wil spelen.',
    'tijdens': 'Kies telkens het antwoord dat volgens jou klopt. Of het juist was, zie je op het einde.',
    'geslaagdVoor': 'Gelukt! Je had er',
    'geslaagdNa': 'van de 20 juist. De sleutel past. Tijd om de kluis te openen.',
    'nietVoor': 'Je had er',
    'nietNa': 'van de 20 juist, en je hebt er 16 nodig. Hieronder zie je wat er misliep, met de uitleg. Herhaal gerust een level en probeer daarna opnieuw.',
    'sleutel': 'Je hebt de sleutel verdiend. Sleep hem van het boek naar het sleutelgat.',
    'kluisOpen': 'De kluis is open! Je hebt de code gekraakt en de sleutel verdiend met je kennis. Wat je met dit bedrag kan doen, bekijk je binnenkort.',
}

def maak(md):
    themas = ld.lees_eindtoets(md)
    uit = {'stem': False, 'drempel': 16, 'aantal': 20,
           'teksten': {k: {'id': f'et-{k}', 'tekst': v} for k, v in TEKSTEN.items()},
           'themas': [{'nr': t['nr'], 'naam': t['naam'], 'kern': KERN[t['nr']][0], 'levels': KERN[t['nr']][1],
                       'basis': t['basis'], 'verdieping': t['verdieping']} for t in themas]}
    with open(os.path.join(HIER, '..', 'app', 'content', 'eindtest.json'), 'w', encoding='utf-8') as f:
        json.dump(uit, f, ensure_ascii=False, indent=1); f.write('\n')
    print(len(themas), 'thema’s,', sum(len(t['basis']) + len(t['verdieping']) for t in themas), 'vragen')

if __name__ == '__main__':
    maak(open(sys.argv[1] if len(sys.argv) > 1 else '/home/claude/doc2.md', encoding='utf-8').read())
