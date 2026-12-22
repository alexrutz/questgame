// All sound is synthesised, so there are no audio files to load.
const SCALE = [0, 3, 5, 7, 10];
const note = (step, root = 220) =>
  root * 2 ** ((SCALE[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)) / 12);

export class Sound {
  /** Must be called from a click, or browsers keep audio muted. */
  unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.out = this.ctx.createDynamicsCompressor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.out).connect(this.ctx.destination);
      const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;
      this.nextBeat = this.ctx.currentTime + 0.1;
      this.beat = 0;
    }
    this.ctx.resume();
  }

  setPaused(paused) {
    if (paused) this.ctx?.suspend();
    else this.ctx?.resume();
  }

  output(pos) {
    if (!pos) return this.master;
    const p = new PannerNode(this.ctx, {
      panningModel: 'HRTF', refDistance: 3, rolloffFactor: 0.6,
      positionX: pos.x, positionY: pos.y, positionZ: pos.z,
    });
    p.connect(this.master);
    return p;
  }

  envelope(volume, duration, at, pos) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    g.connect(this.output(pos));
    return g;
  }

  tone({ from, to = from, duration, volume = 0.3, type = 'triangle', pos, delay = 0, at }) {
    if (!this.ctx) return;
    const t = at ?? this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + duration);
    o.connect(this.envelope(volume, duration, t, pos));
    o.start(t);
    o.stop(t + duration);
  }

  noise({ frequency, duration, volume = 0.3, pos, q = 1 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = frequency;
    f.Q.value = q;
    n.connect(f).connect(this.envelope(volume, duration, t, pos));
    n.start(t, Math.random() * 0.5, duration);
  }

  fire(pos) {
    this.noise({ frequency: 1800, duration: 0.09, volume: 0.5, pos });
    this.tone({ from: 520, to: 130, duration: 0.12, volume: 0.35, pos });
  }
  kill(pos, multiplier) {
    this.noise({ frequency: 900, duration: 0.2, volume: 0.6, pos });
    this.tone({ from: note(4 + multiplier), duration: 0.35, volume: 0.35, pos });
    this.tone({ from: note(6 + multiplier), duration: 0.45, volume: 0.25, pos, delay: 0.06 });
  }
  swish() { this.noise({ frequency: 2600, duration: 0.14, volume: 0.16, q: 0.7 }); }
  deflect(pos) { this.tone({ from: 1900, to: 1500, duration: 0.25, volume: 0.35, type: 'square', pos }); }
  windup(pos) { this.tone({ from: 180, to: 620, duration: 0.8, volume: 0.3, type: 'sawtooth', pos }); }
  spit(pos) { this.noise({ frequency: 500, duration: 0.35, volume: 0.9, pos }); }
  parry(pos) {
    this.tone({ from: 1320, duration: 0.5, volume: 0.45, pos });
    this.tone({ from: 1980, duration: 0.6, volume: 0.3, pos });
  }
  hurt() {
    this.tone({ from: 150, to: 45, duration: 0.5, volume: 0.8, type: 'sawtooth' });
    this.noise({ frequency: 300, duration: 0.4, volume: 0.6 });
  }
  chord(steps, gap = 0.12) {
    steps.forEach((s, i) => this.tone({ from: note(s), duration: 0.9, volume: 0.22, delay: i * gap }));
  }

  /** A sparse pulse that gains layers and speed as the waves go up. */
  music(playing, wave) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.nextBeat < now - 0.5) this.nextBeat = now;
    while (this.nextBeat < now + 0.15) {
      const t = this.nextBeat;
      const n = this.beat++;
      const root = [0, 0, -2, 1][Math.floor(n / 16) % 4];
      if (n % 8 === 0) this.tone({ from: note(root, 55), duration: 1.6, volume: 0.32, at: t });
      if (playing) {
        if (n % 4 === 0) this.tone({ from: 95, to: 42, duration: 0.16, volume: 0.4, type: 'sine', at: t });
        if (n % 2) this.tone({ from: note(root + ((n * 3) % 7), 220), duration: 0.16, volume: 0.07, at: t });
        if (wave > 3) this.tone({ from: note(root + ((n * 5) % 9), 440), duration: 0.1, volume: 0.04, at: t });
      } else if (n % 8 === 4) {
        this.tone({ from: note(root + 7, 220), duration: 1.2, volume: 0.06, at: t });
      }
      this.nextBeat += playing ? Math.max(0.13, 0.2 - wave * 0.006) : 0.24;
    }
  }
}
