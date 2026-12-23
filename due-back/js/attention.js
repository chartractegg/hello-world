// One attention head, untrained, reading your steps.
//
// Every step taken so far is a (key, value) pair: the key is the few steps that led up to it, the value is the step itself.
// The query is the last few steps. Similar moments get more weight (softmax of negative squared distance), and the next step
// is drawn from the steps that followed those moments. Nothing is fitted and nothing leaves the phone.
const K = 3;                                                 // steps of context in a key
const W = { foot: 1.5, dt: 1.1, str: .8, lat: .9 };           // how much each feature counts toward similarity
const DECAY = [1, .72, .5];                                  // the latest step matters most

export class StepMemory {
  constructor() { this.h = []; this.mean = { dt: .46, str: 1 }; }
  // step: { foot: -1|1, str, lat, dt, owner, x, y, z, leap }
  push(s) { this.h.push(s); const a = .08; this.mean.dt += (Math.min(1.2, s.dt) - this.mean.dt) * a; this.mean.str += (s.str - this.mean.str) * a; }
  dist(a, b) { // squared distance between two steps
    const f = (a.foot !== b.foot ? 1 : 0) * W.foot, d = (a.dt - b.dt) / this.mean.dt * W.dt, s = (a.str - b.str) / this.mean.str * W.str, l = (a.lat - b.lat) / .3 * W.lat;
    return f * f + d * d + s * s + l * l;
  }
  // context: array of recent steps, newest last. Returns the weights over history and a sampled next step.
  attend(context, { limit = this.h.length, sharp = 1.6, rand = Math.random } = {}) {
    const n = Math.min(limit, this.h.length); if (n < K + 1 || context.length < K) return null;
    const w = new Float32Array(n); let max = -1e9;
    for (let i = K; i < n; i++) {
      if (this.h[i].leap || this.h[i].pause) { w[i] = -1e9; continue; }
      let s = 0; for (let k = 0; k < K; k++) s += DECAY[k] * this.dist(context[context.length - 1 - k], this.h[i - 1 - k]);
      w[i] = -s * sharp + i / n * .35;                       // a slight pull toward recent steps
      if (w[i] > max) max = w[i];
    }
    let sum = 0; for (let i = 0; i < n; i++) { w[i] = i < K || w[i] < -1e8 ? 0 : Math.exp(w[i] - max); sum += w[i]; }
    if (!(sum > 0)) return null;
    for (let i = 0; i < n; i++) w[i] /= sum;
    let r = rand(), j = K; for (let i = K; i < n; i++) { r -= w[i]; if (r <= 0) { j = i; break; } }
    let dt = 0, str = 0, lat = 0, m = 0; for (let i = K; i < n; i++) if (this.h[i].foot === this.h[j].foot) { dt += w[i] * this.h[i].dt; str += w[i] * this.h[i].str; lat += w[i] * this.h[i].lat; m += w[i]; }
    const v = this.h[j], q = .7;                             // mostly the drawn step, steadied by the average of its kind
    return { weights: w, pick: j, step: { foot: v.foot, dt: v.dt * q + dt / m * (1 - q), str: v.str * q + str / m * (1 - q), lat: v.lat * q + lat / m * (1 - q) } };
  }
  top(weights, n = 5) { const id = []; for (let i = 0; i < weights.length; i++) if (weights[i] > .004) id.push(i); return id.sort((a, b) => weights[b] - weights[a]).slice(0, n); }
}
