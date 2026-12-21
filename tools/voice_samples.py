"""Maakt stemvoorbeelden om te vergelijken. Drukt nooit een sleutel af."""
import os, urllib.request, urllib.error
key = os.environ["AZURE_SPEECH_KEY"].strip(); region = os.environ["AZURE_SPEECH_REGION"].strip().lower()
tekst = "Hoi! Ik ben je coach. Vandaag ontdekken we samen waarom geld op de spaarrekening langzaam minder waard wordt. Klaar? Let's go!"
samples = [
  ("01_dena_standaard", "nl-BE-DenaNeural", "nl-BE", None),
  ("02_dena_levendig", "nl-BE-DenaNeural", "nl-BE", ("+10%", "+6%")),
  ("03_arnaud_levendig", "nl-BE-ArnaudNeural", "nl-BE", ("+10%", "+4%")),
  ("04_fenna_nl", "nl-NL-FennaNeural", "nl-NL", ("+5%", "+0%")),
  ("05_maarten_nl", "nl-NL-MaartenNeural", "nl-NL", ("+5%", "+0%")),
  ("06_ava_meertalig", "en-US-AvaMultilingualNeural", "nl-NL", None),
  ("07_emma_meertalig", "en-US-EmmaMultilingualNeural", "nl-NL", None),
  ("08_andrew_meertalig", "en-US-AndrewMultilingualNeural", "nl-NL", None),
  ("09_florian_meertalig", "de-DE-FlorianMultilingualNeural", "nl-NL", None),
  ("10_seraphina_meertalig", "de-DE-SeraphinaMultilingualNeural", "nl-NL", None),
]
os.makedirs("voorbeelden", exist_ok=True)
for fname, voice, lang, pros in samples:
    inner = tekst if not pros else f"<prosody rate='{pros[0]}' pitch='{pros[1]}'>{tekst}</prosody>"
    if "Multilingual" in voice:
        inner = f"<lang xml:lang='{lang}'>{inner}</lang>"
    ssml = f"<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='{lang}'><voice name='{voice}'>{inner}</voice></speak>".encode()
    req = urllib.request.Request(f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1", data=ssml, method="POST",
        headers={"Ocp-Apim-Subscription-Key": key, "Content-Type": "application/ssml+xml",
                 "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3", "User-Agent": "kraakdekluis"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            open(f"voorbeelden/{fname}.mp3", "wb").write(r.read()); print("OK  ", fname)
    except urllib.error.HTTPError as e:
        print("FOUT", fname, e.code)
