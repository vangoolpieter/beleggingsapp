"""Leest de lesteksten, de vragenbank en de kraakteksten uit de export van het document (markdown)
en zet ze om naar een ruwe structuur per level. Gebruikt door maak_levels.py."""
import re

def _blokken(md, kop):
    """Splitst een stuk markdown op koppen van een bepaald niveau ('## ', '### ')."""
    delen, huidig, titel = [], [], None
    for regel in md.split('\n'):
        if regel.startswith(kop) and not regel.startswith(kop + '#'):
            if titel is not None: delen.append((titel, '\n'.join(huidig)))
            titel, huidig = regel[len(kop):].strip(), []
        else:
            huidig.append(regel)
    if titel is not None: delen.append((titel, '\n'.join(huidig)))
    return delen

def _paragrafen(tekst):
    return [p.strip() for p in re.split(r'\n\s*\n', tekst) if p.strip()]

LABEL = re.compile(r'^\*\*([^*]+?):?\*\*:?\s*(.*)$', re.S)

def _ontmd(t):
    t = re.sub(r'\*\*([^*]+)\*\*', r'\1', t)
    t = re.sub(r'(?<![\w*])\*([^*]+)\*(?![\w*])', r'\1', t)
    return t.replace('\\', '').strip()

def _codes(t):
    return re.findall(r'\b([BV]\d+)\b', t)

def lees_lesteksten(md):
    start = md.index('\n# Lesteksten')
    eind = md.index('\n## Bonus', start)
    levels = {}
    for titel, inhoud in _blokken(md[start:eind], '## '):
        m = re.match(r'Level (\d+) · (.+)', titel)
        if not m: continue
        n = int(m.group(1))
        L = {'level': n, 'titel': m.group(2).strip(), 'blokjes': [], 'sim': None}
        kopstuk = inhoud.split('\n### ')[0]
        dm = re.search(r'ongeveer (\d+) minuten \(basis\), (\d+) minuten', kopstuk)
        L['duur'] = {'basis': int(dm.group(1)), 'verdieping': int(dm.group(2))} if dm else {'basis': 14, 'verdieping': 17}
        lm = re.search(r'\*\*Leerdoel:\*\*\s*(.+?)\s\*\*Duur', kopstuk, re.S)
        L['leerdoel'] = _ontmd(lm.group(1)) if lm else ''
        L['geenSimInBasis'] = 'geen simulatie' in kopstuk
        for sub, tekst in _blokken(inhoud, '### '):
            paras = _paragrafen(tekst)
            if sub.startswith('Start'):
                L['start'] = {'scherm': '', 'coach': ''}
                for p in paras:
                    lm = LABEL.match(p)
                    if not lm: continue
                    if lm.group(1) == 'Scherm': L['start']['scherm'] = _ontmd(lm.group(2))
                    if lm.group(1) == 'Coach': L['start']['coach'] = _ontmd(lm.group(2))
            elif sub.startswith('Terugblik'):
                for p in paras:
                    lm = LABEL.match(p)
                    if lm and lm.group(1) == 'Coach': L['terugblik'] = _ontmd(lm.group(2))
            elif sub.startswith('Blokje'):
                bm = re.match(r'Blokje (\d+) · (.+?)\s*\((.*?)\)\s*$', sub)
                B = {'titel': bm.group(2) if bm else sub, 'enkelVerdieping': bool(bm and 'enkel verdieping' in bm.group(3)),
                     'kaarten': [], 'vragen': [], 'extra': []}
                for p in paras:
                    lm = LABEL.match(p)
                    if not lm: continue
                    lab, rest = lm.group(1).strip(), lm.group(2)
                    if lab == 'Scherm':
                        B['kaarten'].append({'scherm': _ontmd(rest), 'coach': []})
                    elif lab in ('Coach', 'Verdieping') or lab.startswith('Coach'):
                        if not B['kaarten']: B['kaarten'].append({'scherm': '', 'coach': []})
                        B['kaarten'][-1]['coach'].append({'tekst': _ontmd(rest), 'verdieping': lab == 'Verdieping' or B['enkelVerdieping']})
                    elif lab == 'Vragen':
                        volledig = rest
                        # Alles na 'Verdieping' (vet of niet) of 'in de verdieping' zijn extra vragen.
                        sp = re.split(r'\*\*Verdieping:\*\*|Verdieping:', volledig, maxsplit=1)
                        basis, extra = sp[0], (sp[1] if len(sp) > 1 else '')
                        for c in _codes(basis):
                            (B['extra'] if c.startswith('V') else B['vragen']).append(c)
                        B['extra'] += _codes(extra)
                L['blokjes'].append(B)
            elif sub.startswith('Simulatie'):
                sm = re.match(r'Simulatie · (.+?)\s*\((.*?)\)\s*$', sub)
                S = {'titel': sm.group(1) if sm else sub, 'enkelVerdieping': bool(sm and 'enkel verdieping' in sm.group(2)), 'scherm': [], 'regels': []}
                for p in paras:
                    lm = LABEL.match(p)
                    if not lm: continue
                    lab, rest = lm.group(1).strip(), _ontmd(lm.group(2))
                    if lab == 'Scherm': S['scherm'].append(rest)
                    else: S['regels'].append({'label': lab, 'tekst': rest})
                L['sim'] = S
            elif sub.startswith('Afsluiting'):
                for p in paras:
                    lm = LABEL.match(p)
                    if not lm: continue
                    if lm.group(1) == 'Scherm':
                        bm = re.search(r'badge \*([^*]+)\*', lm.group(2))
                        L['badge'] = bm.group(1) if bm else ''
                        L['afsluitingScherm'] = _ontmd(lm.group(2))
                    if lm.group(1) == 'Coach': L['afsluiting'] = _ontmd(lm.group(2))
        levels[n] = L
    return levels

def lees_vragen(md):
    start = md.index('\n# Vragenbank')
    eind = md.index('\n## Eindtoets', start)
    uit = {}
    for titel, inhoud in _blokken(md[start:eind], '## '):
        m = re.match(r'Level (\d+):', titel)
        if not m: continue
        n = int(m.group(1)); V = {}
        stukken = re.split(r'\n(?=\*\*[BV]\d+\.\*\*)', inhoud)
        for s in stukken:
            vm = re.match(r'\*\*([BV]\d+)\.\*\*\s*(.+?)\n', s.strip() + '\n')
            if not vm: continue
            code, vraag = vm.group(1), _ontmd(vm.group(2))
            opties, juist = [], None
            for regel in s.split('\n'):
                if regel.startswith('- '):
                    t = regel[2:].strip()
                    if t.startswith('**') and t.endswith('**'): juist = len(opties); t = t[2:-2]
                    opties.append(_ontmd(t))
            um = re.search(r'\nUitleg:\s*(.+)', s)
            uitleg = _ontmd(um.group(1)) if um else ''
            uitleg = uitleg[:1].upper() + uitleg[1:]
            V[code] = {'vraag': vraag, 'opties': opties, 'juist': juist, 'uitleg': uitleg}
        uit[n] = V
    return uit

def lees_kraken(md):
    start = md.index('## Teksten bij het kraken')
    uit = {}
    for regel in md[start:].split('\n'):
        m = re.match(r'\|\s*(\d+)\s*\|(.+)\|(.+)\|(.+)\|\s*$', regel)
        if not m: continue
        n = int(m.group(1)); geeft = m.group(2).strip()
        voor, _, na = geeft.partition('**N**')
        na = re.sub(r'^[.\s]+', '', na).strip()
        uit[n] = {'voorGetal': _ontmd(voor).strip(), 'naGetal': _ontmd(na), 'titel': _ontmd(m.group(3)), 'naKlik': _ontmd(m.group(4))}
    return uit

def lees_eindtoets(md):
    """Leest de vragenpool van de eindtoets: per thema de basis- en verdiepingsvragen."""
    start = md.index('\n## Eindtoets: vragenpool')
    eind = md.index('\n## ', start + 5)
    themas = []
    for titel, inhoud in _blokken(md[start:eind], '### '):
        m = re.match(r'Thema (\d+):\s*(.+)', titel)
        if not m: continue
        T = {'nr': int(m.group(1)), 'naam': m.group(2).strip(), 'basis': [], 'verdieping': []}
        deel = None
        for stuk in re.split(r'\n(?=\*\*(?:Basis|Verdieping)\*\*\s*\n)', inhoud):
            kop = stuk.strip().split('\n')[0].strip()
            if kop == '**Basis**': deel = 'basis'
            elif kop == '**Verdieping**': deel = 'verdieping'
            else: continue
            for s in re.split(r'\n(?=\*\*[BV]\d+\.\*\*)', stuk):
                vm = re.match(r'\*\*([BV]\d+)\.\*\*\s*(.+?)\n', s.strip() + '\n')
                if not vm: continue
                opties, juist = [], None
                for regel in s.split('\n'):
                    if regel.startswith('- '):
                        t = regel[2:].strip()
                        if t.startswith('**') and t.endswith('**'): juist = len(opties); t = t[2:-2]
                        opties.append(_ontmd(t))
                um = re.search(r'\nUitleg:\s*(.+)', s)
                uitleg = _ontmd(um.group(1)) if um else ''
                T[deel].append({'code': f"T{T['nr']}-{vm.group(1)}", 'vraag': _ontmd(vm.group(2)), 'opties': opties, 'juist': juist,
                                'uitleg': uitleg[:1].upper() + uitleg[1:]})
        themas.append(T)
    return themas
