export function createAudio() {
  let ctx = null;

  function context() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function tone(freq, duration, type, gainValue, delay = 0) {
    const ac = context();
    if (!ac) return;
    const t = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(gainValue, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  return {
    unlock() {
      try {
        context();
      } catch {
        /* autoplay or a missing device is fine */
      }
    },
    play(event) {
      try {
        if (event === "seal") tone(540, 0.045, "sine", 0.03);
        else if (event === "ember") {
          tone(196, 0.12, "sawtooth", 0.03);
          tone(392, 0.16, "triangle", 0.04, 0.04);
        } else if (event === "storm") {
          tone(880, 0.05, "square", 0.02);
          tone(1320, 0.07, "square", 0.02, 0.05);
          tone(660, 0.1, "triangle", 0.03, 0.08);
        } else if (event === "aegis") tone(330, 0.22, "sine", 0.05);
        else if (event === "gale") {
          tone(240, 0.16, "sine", 0.04);
          tone(180, 0.18, "triangle", 0.03, 0.06);
        } else if (event === "hit") tone(210, 0.06, "sine", 0.03);
        else if (event === "defeat") tone(620, 0.09, "triangle", 0.04);
        else if (event === "block") tone(480, 0.12, "sine", 0.04);
        else if (event === "life") tone(150, 0.18, "sine", 0.05);
        else if (event === "gameover") {
          tone(392, 0.14, "triangle", 0.05);
          tone(196, 0.28, "triangle", 0.05, 0.12);
        }
      } catch {
        /* ignore */
      }
    },
  };
}
