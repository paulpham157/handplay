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
        /* autoplay or missing audio is fine */
      }
    },
    play(event) {
      try {
        if (event === "slice") tone(920, 0.07, "triangle", 0.04);
        else if (event === "bomb") tone(70, 0.28, "sine", 0.1);
        else if (event === "drop") tone(320, 0.06, "sine", 0.03);
        else if (event === "life") tone(180, 0.16, "sine", 0.05);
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
