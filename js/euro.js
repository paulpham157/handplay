// One Euro filter (Casiez, Roussel, Vogel 2012).
// Tuned in normalized 0–1 coordinates: minCutoff quiets a resting fingertip,
// beta opens the cutoff during a fast swipe so the blade does not lag.

function alpha(dt, cutoff) {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

class LowPass {
  constructor() {
    this.y = null;
  }

  filter(value, a) {
    this.y = this.y == null ? value : a * value + (1 - a) * this.y;
    return this.y;
  }

  reset() {
    this.y = null;
  }
}

export class OneEuroFilter {
  constructor({ minCutoff = 1.1, beta = 18, dCutoff = 1.0 } = {}) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.x = new LowPass();
    this.dx = new LowPass();
    this.lastTime = null;
    this.lastRaw = null;
  }

  reset() {
    this.x.reset();
    this.dx.reset();
    this.lastTime = null;
    this.lastRaw = null;
  }

  filter(value, tSeconds) {
    if (this.lastTime == null) {
      this.lastTime = tSeconds;
      this.lastRaw = value;
      this.dx.filter(0, 1);
      return this.x.filter(value, 1);
    }

    const dt = Math.max(1e-4, tSeconds - this.lastTime);
    this.lastTime = tSeconds;
    const derivative = (value - this.lastRaw) / dt;
    this.lastRaw = value;
    const edx = this.dx.filter(derivative, alpha(dt, this.dCutoff));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.x.filter(value, alpha(dt, cutoff));
  }
}
