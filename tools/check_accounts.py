"""Controleert of elke dienst bereikbaar is. Drukt nooit een sleutel af."""
import json, os, urllib.request, urllib.error, urllib.parse

results = []

def call(url, headers=None, data=None, method=None):
    req = urllib.request.Request(url, data=data, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()
    except Exception as e:  # netwerkfout
        return 0, str(e).encode()

def check(name, ok, detail=""):
    results.append((name, ok))
    print(f"{'OK  ' if ok else 'FOUT'} | {name} {('- ' + detail) if detail else ''}")

def present(var):
    v = os.environ.get(var, "")
    if not v:
        check(var, False, "secret ontbreekt of is leeg")
    return v

# Supabase
url = os.environ["SUPABASE_URL"]
pub = os.environ["SUPABASE_PUBLISHABLE_KEY"]
s, _ = call(f"{url}/auth/v1/settings", {"apikey": pub})
check("Supabase project + publishable key", s == 200, f"HTTP {s}")
sec = present("SUPABASE_SECRET_KEY")
if sec:
    s1, _ = call(f"{url}/rest/v1/", {"apikey": sec})
    s2, _ = call(f"{url}/auth/v1/admin/users?per_page=1", {"apikey": sec})
    s3, _ = call(f"{url}/rest/v1/", {"apikey": pub})
    s4, b4 = call(f"{url}/rest/v1/bestaat_niet?select=*", {"apikey": sec, "User-Agent": "kraakdekluis-check"})
    print(f"     test tabel met secret key: HTTP {s4} {b4[:120]!r}")
    print(f"     ter vergelijking: rest met publishable key HTTP {s3}; sleutel enkel letters/cijfers/_: {all(c.isascii() and (c.isalnum() or c in '_-') for c in sec)}")
    print(f"     sleutel begint met sb_secret_: {sec.startswith('sb_secret_')}, lengte {len(sec)}, spaties aan begin/einde: {sec != sec.strip()}")
    check("Supabase secret key", 200 in (s1, s2), f"rest HTTP {s1}, admin HTTP {s2}")

# EODHD: zoek elk product op ISIN (6 opvragingen) en haal 1 koers op
eod = present("EODHD_API_KEY")
if eod:
    isins = {
        "IWDA": "IE00B4L5Y983", "IMIE (SPDR ACWI IMI)": "IE00B3YLTY66",
        "IMAE": "IE00B4K48X80", "Nasdaq 100": "IE00B53SZB19",
        "SGLD": "IE00B579F325", "Obligaties ESG EUR Hedged": "IE000APK27S2",
    }
    any_ok = False
    for label, isin in isins.items():
        s, body = call(f"https://eodhd.com/api/search/{isin}?api_token={urllib.parse.quote(eod)}&fmt=json")
        if s == 200:
            any_ok = True
            try:
                hits = json.loads(body)
                euro = [f"{h.get('Code')}.{h.get('Exchange')} ({h.get('Currency')})" for h in hits][:8]
                print(f"     {label}: {', '.join(euro) or 'geen noteringen gevonden'}")
            except Exception:
                print(f"     {label}: antwoord onleesbaar")
        else:
            print(f"     {label}: HTTP {s}")
    s, body = call(f"https://eodhd.com/api/eod/IWDA.AS?api_token={urllib.parse.quote(eod)}&fmt=json&order=d&from=2026-12-01")
    ok = s == 200
    detail = f"HTTP {s}"
    if ok:
        try:
            rows = json.loads(body)
            detail = f"laatste slotkoers IWDA: {rows[0]['date']} €{rows[0]['close']}" if rows else "geen koersen"
        except Exception:
            detail = "antwoord onleesbaar"
    check("EODHD API-sleutel", ok and any_ok, detail)

# CoinGecko
cg = present("COINGECKO_API_KEY")
if cg:
    s, body = call("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=eur",
                   {"x-cg-demo-api-key": cg, "accept": "application/json"})
    detail = f"HTTP {s}"
    if s == 200:
        detail = f"bitcoin nu €{json.loads(body)['bitcoin']['eur']:,}".replace(",", ".")
    check("CoinGecko API-sleutel", s == 200, detail)

# Azure: maak twee stemvoorbeelden
key = present("AZURE_SPEECH_KEY").strip(); region = present("AZURE_SPEECH_REGION").strip().lower().replace(" ", "")
if key:
    print(f"     regio-secret is 'northeurope': {region == 'northeurope'}; lengte sleutel {len(key)}")
    for reg in ["northeurope", "westeurope", region]:
        s, _ = call(f"https://{reg}.api.cognitive.microsoft.com/sts/v1.0/issueToken", {"Ocp-Apim-Subscription-Key": key, "Content-Length": "0"}, data=b"", method="POST")
        print(f"     sleutel werkt in {'de ingestelde regio' if reg == region else reg}: HTTP {s}")
if key and region:
    os.makedirs("voorbeelden", exist_ok=True)
    tekst = "Hoi! Ik ben je professor. Vandaag leren we waarom je geld op de spaarrekening langzaam minder waard wordt."
    for voice, fname in [("nl-BE-DenaNeural", "professor_vrouw_dena.mp3"), ("nl-BE-ArnaudNeural", "professor_man_arnaud.mp3")]:
        ssml = f"<speak version='1.0' xml:lang='nl-BE'><voice name='{voice}'>{tekst}</voice></speak>".encode()
        s, body = call(f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1",
                       {"Ocp-Apim-Subscription-Key": key, "Content-Type": "application/ssml+xml",
                        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3", "User-Agent": "kraakdekluis"},
                       data=ssml, method="POST")
        if s == 200:
            open(f"voorbeelden/{fname}", "wb").write(body)
        check(f"Azure stem {voice}", s == 200, f"HTTP {s}, regio {region}")

print()
fails = [n for n, ok in results if not ok]
print("ALLES IN ORDE" if not fails else f"{len(fails)} probleem/problemen: {', '.join(fails)}")
