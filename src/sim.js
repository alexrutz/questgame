// Game rules only: no rendering, sound or input devices. Runs in Node for tests.
import { Vector3 } from 'three';
import { TUNING as T, waveSpec } from './tuning.js';

const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const UP = new Vector3(0, 1, 0);

/** Distance from point p to the segment s-e. */
export function segmentDistance(p, s, e) {
  a.subVectors(e, s);
  const len2 = a.lengthSq();
  const t = len2 ? Math.min(1, Math.max(0, b.subVectors(p, s).dot(a) / len2)) : 0;
  return b.copy(s).addScaledVector(a, t).distanceTo(p);
}

export class Sim {
  constructor({ emit = () => {}, random = Math.random } = {}) {
    this.emit = emit;
    this.random = random;
    this.head = new Vector3(0, 1.6, 0);
    this.origin = new Vector3(0, 1.6, 0);
    this.yaw = 0;
    this.blade = { base: new Vector3(), tip: new Vector3(), speed: 0, ready: false };
    this.prev = { base: new Vector3(), tip: new Vector3() };
    this.enemies = [];
    this.bolts = [];
    this.embers = [];
    this.nextId = 1;
    this.toMenu();
  }

  get multiplier() {
    return Math.min(T.maxMultiplier, 1 + Math.floor(this.streak / T.streakPerMultiplier));
  }

  /** World position `distance` ahead of the player, `angle` radians to the left. */
  ahead(distance, angle, y, out = new Vector3()) {
    const h = this.yaw + angle;
    return out.set(
      this.origin.x - Math.sin(h) * distance, y, this.origin.z - Math.cos(h) * distance,
    );
  }

  /** Make the player's current position and heading "forward". */
  place(head, yaw) {
    this.origin.copy(head);
    this.head.copy(head);
    this.yaw = yaw;
    this.positionLantern();
  }

  positionLantern() {
    const lantern = this.enemies.find((e) => e.kind === 'lantern');
    if (lantern) this.ahead(1.45, 0, this.head.y - 0.3, lantern.pos);
  }

  toMenu() {
    this.state = 'menu';
    this.time = 0;
    this.cooldown = 0;
    this.enemies.length = this.bolts.length = this.embers.length = 0;
    this.queue = [];
    this.enemies.push({
      id: this.nextId++, kind: 'lantern', radius: 0.2, pos: new Vector3(),
      vel: new Vector3(), age: 0, dead: false,
    });
    this.positionLantern();
    this.score ??= 0;
    this.wave ??= 0;
    this.streak ??= 0;
    this.lives ??= T.lives;
  }

  start() {
    this.state = 'playing';
    this.enemies.length = this.bolts.length = this.embers.length = 0;
    this.score = this.streak = this.bestStreak = this.wave = 0;
    this.lives = T.lives;
    this.queue = [];
    this.pause = 1.5;
    this.waveActive = false;
    this.emit('start');
  }

  beginWave() {
    this.wave++;
    const spec = waveSpec(this.wave);
    this.queue = [];
    for (const kind of ['moth', 'spitter', 'beetle']) {
      for (let i = 0; i < spec[kind]; i++) this.queue.push(kind);
    }
    for (let i = this.queue.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]];
    }
    this.spec = spec;
    this.spawnTimer = 0;
    this.waveActive = true;
    this.emit('wave', { wave: this.wave });
  }

  spawn(kind) {
    const def = T.enemies[kind];
    const r = () => this.random() * 2 - 1;
    const e = {
      id: this.nextId++, kind, radius: def.radius, age: 0, dead: false,
      pos: this.ahead(T.spawnDistance, r() * T.spawnArc, this.head.y + 1.5 + r() * 3),
      vel: new Vector3(),
      phase: this.random() * Math.PI * 2,
      hoverAngle: r() * 0.6,
      hoverY: 0.3 + this.random() * 1.8,
      timer: T.enemies.spitter.every * 0.4,
      windup: 0,
    };
    this.enemies.push(e);
    this.emit('spawn', e);
    return e;
  }

  fire(origin, direction) {
    if (this.cooldown > 0) return false;
    this.cooldown = T.bolt.cooldown;
    const dir = direction.clone().normalize();
    // Gentle aim assist: bend towards a target the player is nearly pointing at.
    let best = T.bolt.assistAngle;
    let aim = null;
    for (const e of this.enemies) {
      const time = e.pos.distanceTo(origin) / T.bolt.speed;
      c.copy(e.pos).addScaledVector(e.vel, time).sub(origin).normalize();
      const angle = c.angleTo(dir);
      if (angle < best) { best = angle; aim = c.clone(); }
    }
    if (aim) dir.copy(aim);
    this.bolts.push({
      id: this.nextId++, pos: origin.clone(), vel: dir.multiplyScalar(T.bolt.speed),
      life: T.bolt.life, dead: false,
    });
    this.emit('fire', { pos: origin });
    return true;
  }

  step(dt, { head, blade }) {
    this.time += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.head.copy(head);
    this.updateBlade(dt, blade);
    if (this.state === 'playing') this.updateWaves(dt);
    for (const e of this.enemies) this.updateEnemy(e, dt);
    this.updateBolts(dt);
    this.updateEmbers(dt);
    this.slash();
    this.enemies = this.enemies.filter((x) => !x.dead);
    this.bolts = this.bolts.filter((x) => !x.dead);
    this.embers = this.embers.filter((x) => !x.dead);
    if (this.startPending) {
      this.startPending = false;
      this.start();
    } else if (this.state === 'playing' && this.lives <= 0) {
      this.toMenu();
      this.emit('over', { score: this.score, wave: this.wave, bestStreak: this.bestStreak });
    }
  }

  updateBlade(dt, blade) {
    const s = this.blade;
    if (!blade) { s.ready = false; s.speed = 0; return; }
    if (!s.ready) { s.base.copy(blade.base); s.tip.copy(blade.tip); }
    this.prev.base.copy(s.base);
    this.prev.tip.copy(s.tip);
    s.base.copy(blade.base);
    s.tip.copy(blade.tip);
    s.speed = dt > 0 ? s.tip.distanceTo(this.prev.tip) / dt : 0;
    s.ready = true;
  }

  /** Did the blade pass within `radius` of `pos` at any point this frame? */
  bladeTouches(pos, radius) {
    if (!this.blade.ready) return false;
    const steps = Math.max(1, Math.ceil(this.blade.tip.distanceTo(this.prev.tip) / 0.08));
    const base = new Vector3();
    const tip = new Vector3();
    for (let i = 0; i <= steps; i++) {
      base.lerpVectors(this.prev.base, this.blade.base, i / steps);
      tip.lerpVectors(this.prev.tip, this.blade.tip, i / steps);
      if (segmentDistance(pos, base, tip) < radius + T.blade.reach) return true;
    }
    return false;
  }

  slash() {
    if (this.blade.speed < T.blade.slashSpeed) return;
    for (const e of this.enemies) {
      if (!e.dead && this.bladeTouches(e.pos, e.radius)) this.hit(e, 'slash');
    }
  }

  updateWaves(dt) {
    if (!this.waveActive) {
      this.pause -= dt;
      if (this.pause <= 0) this.beginWave();
      return;
    }
    this.spawnTimer -= dt;
    if (this.queue.length && this.spawnTimer <= 0 && this.enemies.length < T.maxAlive) {
      this.spawn(this.queue.pop());
      this.spawnTimer = this.spec.interval;
    }
    if (!this.queue.length && !this.enemies.length && !this.embers.length) {
      this.waveActive = false;
      this.pause = T.wavePause;
      const healed = this.wave % T.healEvery === 0 && this.lives < T.lives;
      if (healed) this.lives++;
      this.emit('cleared', { wave: this.wave, healed });
    }
  }

  updateEnemy(e, dt) {
    e.age += dt;
    if (e.kind === 'lantern' || e.dead) return;
    const def = T.enemies[e.kind];
    const speed = def.speed * this.spec.speed;

    if (e.kind === 'spitter') {
      this.ahead(def.hover, e.hoverAngle + Math.sin(e.age * 0.5 + e.phase) * 0.12,
        this.head.y + e.hoverY + Math.sin(e.age * 1.3) * 0.25, c);
      e.vel.subVectors(c, e.pos);
      const distance = e.vel.length();
      e.vel.clampLength(0, speed);
      e.pos.addScaledVector(e.vel, dt);
      if (distance > 1.5) return;
      e.timer -= dt;
      if (e.windup > 0) {
        e.windup -= dt;
        if (e.windup <= 0) { e.windup = 0; this.spit(e); }
      } else if (e.timer <= 0) {
        e.windup = T.ember.windup;
        e.timer = def.every;
        this.emit('windup', e);
      }
      return;
    }

    c.subVectors(this.head, e.pos);
    const distance = c.length();
    if (distance < T.touchRadius + def.radius * 0.5) {
      e.dead = true;
      this.damage(e.pos);
      return;
    }
    c.divideScalar(distance);
    const near = Math.min(1, distance / T.nearDistance);
    e.vel.copy(c).multiplyScalar(near < 1 ? Math.min(speed, T.nearSpeed) : speed);
    // Weave sideways and vertically, straightening out on the final approach.
    const sway = def.weave * near * near;
    a.crossVectors(c, UP).normalize();
    e.vel.addScaledVector(a, Math.sin(e.age * 2.1 + e.phase) * sway);
    e.vel.y += Math.cos(e.age * 2.9 + e.phase) * sway * 0.7;
    e.pos.addScaledVector(e.vel, dt);
  }

  spit(e) {
    const vel = new Vector3().subVectors(this.head, e.pos).setLength(T.ember.speed);
    const ember = {
      id: this.nextId++, pos: e.pos.clone(), vel, owner: e, returned: false,
      life: T.ember.life, dead: false,
    };
    this.embers.push(ember);
    this.emit('spit', ember);
  }

  updateBolts(dt) {
    const from = new Vector3();
    for (const bolt of this.bolts) {
      from.copy(bolt.pos);
      bolt.pos.addScaledVector(bolt.vel, dt);
      bolt.life -= dt;
      if (bolt.life <= 0) bolt.dead = true;
      let nearest = null;
      let nearestDistance = Infinity;
      for (const e of this.enemies) {
        if (e.dead || segmentDistance(e.pos, from, bolt.pos) > e.radius + 0.05) continue;
        const d = e.pos.distanceToSquared(from);
        if (d < nearestDistance) { nearest = e; nearestDistance = d; }
      }
      if (!nearest) continue;
      bolt.dead = true;
      if (nearest.kind === 'beetle') this.emit('deflect', { pos: nearest.pos.clone() });
      else this.hit(nearest, 'shot');
    }
  }

  updateEmbers(dt) {
    const from = new Vector3();
    for (const m of this.embers) {
      if (m.returned) {
        if (m.owner.dead) { m.dead = true; continue; }
        m.vel.subVectors(m.owner.pos, m.pos).setLength(T.ember.returnSpeed);
      }
      from.copy(m.pos);
      m.pos.addScaledVector(m.vel, dt);
      m.life -= dt;
      if (m.life <= 0) m.dead = true;
      if (m.returned) {
        if (segmentDistance(m.owner.pos, from, m.pos) < m.owner.radius) {
          m.dead = true;
          this.hit(m.owner, 'return');
        }
      } else if (this.blade.speed > T.blade.parrySpeed
        && this.bladeTouches(m.pos, T.ember.radius + 0.06)) {
        this.award(T.parryPoints);
        this.emit('parry', { pos: m.pos.clone() });
        if (m.owner.dead) m.dead = true;
        else { m.returned = true; m.life = 3; }
      } else if (segmentDistance(this.head, from, m.pos) < T.ember.radius + 0.14) {
        m.dead = true;
        this.damage(m.pos);
      }
    }
  }

  award(points) {
    this.streak++;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    this.score += points * this.multiplier;
  }

  hit(e, how) {
    if (e.dead) return;
    if (e.kind === 'lantern') {
      if (e.age < 1) return; // ignore the tail of the swing that ended the last run
      e.dead = true;
      this.emit('kill', { enemy: e, how });
      this.startPending = true;
      return;
    }
    e.dead = true;
    this.award(how === 'return' ? T.returnPoints
      : T.enemies[e.kind].points + (how === 'slash' ? T.slashBonus : 0));
    this.emit('kill', { enemy: e, how });
  }

  damage(pos) {
    if (this.state !== 'playing' || this.lives <= 0) return;
    this.lives--;
    this.streak = 0;
    this.emit('hurt', { pos: pos.clone(), lives: this.lives });
  }
}
