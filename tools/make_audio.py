"""Spreekt alle zinnen van de begeleider in met Azure (één keer), voor de vrouwelijke en de mannelijke stem.

Leest de zinnen uit app/content/level*.json en de vaste zinnen hieronder.
Een bestand wordt enkel (opnieuw) gemaakt als het nog niet bestaat of als de tekst veranderde.
Drukt nooit een sleutel af.
"""
import glob, hashlib, json, os, sys, time, urllib.request, urllib.error
from xml.sax.saxutils import escape

STEMMEN = {"vrouw": "nl-BE-DenaNeural", "man": "nl-BE-ArnaudNeural"}
VAST = {
    "alg-stem-1": "Hoi! Ik help je om de kluis te kraken. Samen leren we stap voor stap hoe beleggen werkt.",
    "alg-kennis-1": "Ik ga je helpen om de kluis te kraken door je stap voor stap dingen bij te leren over beleggen. Elk level dat je afwerkt, kraakt een getal van de code.",
}
for n in range(0, 100):
    VAST[f"getal-{n:02d}"] = f"{n}."

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UIT = os.path.join(ROOT, "app", "audio")
LIJST = os.path.join(UIT, "teksten.json")  # welke tekst bij welk bestand hoort


def zinnen():
    alles = dict(VAST)

    def zoek(x):
        if isinstance(x, dict):
            if isinstance(x.get("id"), str) and isinstance(x.get("tekst"), str):
                alles[x["id"]] = x["tekst"]
            for v in x.values():
                zoek(v)
        elif isinstance(x, list):
            for v in x:
                zoek(v)

    for pad in sorted(glob.glob(os.path.join(ROOT, "app", "content", "level*.json"))):
        with open(pad, encoding="utf-8") as f:
            inhoud = json.load(f)
        # Levels met "stem": false krijgen (nog) geen opnames: die maken we pas als het level helemaal af is.
        if inhoud.get("stem") is False:
            continue
        zoek(inhoud)
    return alles


def spreek(key, regio, stem, tekst):
    ssml = (f"<speak version='1.0' xml:lang='nl-BE'><voice name='{stem}'>"
            f"<prosody rate='-4%'>{escape(tekst)}</prosody></voice></speak>").encode("utf-8")
    req = urllib.request.Request(
        f"https://{regio}.tts.speech.microsoft.com/cognitiveservices/v1", data=ssml, method="POST",
        headers={"Ocp-Apim-Subscription-Key": key, "Content-Type": "application/ssml+xml",
                 "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3", "User-Agent": "kraakdekluis"})
    for poging in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 503) and poging < 3:
                time.sleep(2 + poging * 3)
                continue
            raise RuntimeError(f"Azure gaf HTTP {e.code}") from None


def main():
    key = os.environ.get("AZURE_SPEECH_KEY", "").strip()
    regio = os.environ.get("AZURE_SPEECH_REGION", "").strip().lower().replace(" ", "")
    if not key or not regio:
        print("Geen Azure-sleutel of regio: stemmen worden overgeslagen.")
        return 0
    os.makedirs(UIT, exist_ok=True)
    oud = json.load(open(LIJST, encoding="utf-8")) if os.path.exists(LIJST) else {}
    alles = zinnen()
    nieuw, gemaakt = {}, 0
    for wie, stem in STEMMEN.items():
        os.makedirs(os.path.join(UIT, wie), exist_ok=True)
        for zid, tekst in alles.items():
            h = hashlib.sha1(f"{stem}|{tekst}".encode()).hexdigest()[:12]
            pad = os.path.join(UIT, wie, f"{zid}.mp3")
            nieuw[f"{wie}/{zid}"] = h
            if os.path.exists(pad) and oud.get(f"{wie}/{zid}") == h:
                continue
            with open(pad, "wb") as f:
                f.write(spreek(key, regio, stem, tekst))
            gemaakt += 1
    # Bestanden van zinnen die niet meer bestaan, opruimen
    for sleutel in set(oud) - set(nieuw):
        pad = os.path.join(UIT, sleutel + ".mp3")
        if os.path.exists(pad):
            os.remove(pad)
    with open(LIJST, "w", encoding="utf-8") as f:
        json.dump(nieuw, f, ensure_ascii=False, indent=0, sort_keys=True)
    print(f"Stemmen klaar: {gemaakt} nieuwe bestanden, {len(nieuw)} in totaal.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
