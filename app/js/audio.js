// De stem van de begeleider. Eén audio-element dat telkens hergebruikt wordt:
// zo mag de telefoon na de eerste tik ook de volgende zinnen afspelen.
const el = new Audio();
el.preload = 'auto';
let huidige = null;

function bestand(stem, id) {
  return `audio/${stem}/${id}.mp3`;
}

export const speler = {
  stem: 'vrouw',
  get uit() { return localStorage.getItem('kdk-stil') === '1'; },
  set uit(v) { localStorage.setItem('kdk-stil', v ? '1' : '0'); if (v) this.stop(); },

  // Speelt één of meer zinnen na elkaar. Een ontbrekend bestand wordt stil overgeslagen.
  speel(ids, { start, einde } = {}) {
    this.stop();
    if (this.uit || !ids?.length) { einde?.(); return; }
    const sessie = { ids: [...ids], start, einde, gestart: false };
    huidige = sessie;
    const volgende = () => {
      if (huidige !== sessie) return;
      const id = sessie.ids.shift();
      if (!id) { huidige = null; einde?.(); return; }
      el.src = bestand(this.stem, id);
      el.onended = volgende;
      el.onerror = volgende;
      el.play().then(() => { if (!sessie.gestart) { sessie.gestart = true; start?.(); } }).catch(() => { huidige = null; einde?.(); });
    };
    volgende();
  },

  stop() {
    const oud = huidige;
    huidige = null;
    try { el.pause(); } catch { /* niets */ }
    el.onended = null; el.onerror = null;
    oud?.einde?.();
  },
};

// Een getal (10–99) als losse opname, voor de zin met het getal van de code.
export const getalId = (n) => `getal-${String(n).padStart(2, '0')}`;
