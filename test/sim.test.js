import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Sim } from '../src/sim.js';
import { TUNING as T, waveSpec } from '../src/tuning.js';

const DT = 1 / 90;
const HEAD = new Vector3(0, 1.6, 0);
const v = (x, y, z) => new Vector3(x, y, z);

function make() {
  let seed = 7;
  const events = [];
  const sim = new Sim({
    random: () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    emit: (type, data) => events.push({ type, ...data }),
  });
  return { sim, events, count: (t) => events.filter((e) => e.type === t).length };
}
const run = (sim, seconds, blade = null, head = HEAD) => {
  for (let t = 0; t < seconds; t += DT) sim.step(DT, { head, blade });
};
/** Playing, with natural spawning switched off. */
function arena() {
  const g = make();
  g.sim.start();
  g.sim.pause = Infinity;
  g.sim.spec = waveSpec(1);
  return g;
}
/** Sweep the blade horizontally across the space in front of the player. */
function swing(sim, seconds = 0.2, head = HEAD) {
  for (let t = 0; t <= seconds; t += DT) {
    const x = -0.8 + (1.6 * t) / seconds;
    sim.step(DT, { head, blade: { base: v(x * 0.3, 1.5, -0.3), tip: v(x, 1.5, -1.15) } });
  }
}

describe('starting', () => {
  it('begins when the lantern is shot, after a grace period', () => {
    const { sim } = make();
    const lantern = sim.enemies[0];
    const aim = () => sim.fire(HEAD, lantern.pos.clone().sub(HEAD));
    aim(); run(sim, 0.3);
    expect(sim.state).toBe('menu');
    run(sim, 1); aim(); run(sim, 0.3);
    expect(sim.state).toBe('playing');
  });
  it('begins when the lantern is slashed', () => {
    const { sim } = make();
    run(sim, 1.1);
    sim.enemies[0].pos.set(0, 1.5, -1);
    swing(sim);
    expect(sim.state).toBe('playing');
  });
  it('faces the direction the player is looking', () => {
    const { sim } = make();
    sim.place(HEAD, Math.PI / 2);
    expect(sim.enemies[0].pos.x).toBeLessThan(-1);
  });
});

describe('combat', () => {
  it('shots kill moths and score', () => {
    const { sim } = arena();
    const e = sim.spawn('moth'); e.pos.set(0, 1.6, -10);
    sim.fire(HEAD, v(0, 0, -1)); run(sim, 0.5);
    expect(sim.score).toBe(100);
  });
  it('fast bolts do not tunnel through targets at low frame rates', () => {
    const { sim } = arena();
    sim.spawn('moth').pos.set(0, 1.6, -10);
    sim.fire(HEAD, v(0, 0, -1));
    for (let i = 0; i < 10; i++) sim.step(0.05, { head: HEAD, blade: null });
    expect(sim.score).toBe(100);
  });
  it('beetles deflect shots but can be slashed', () => {
    const { sim, count } = arena();
    const e = sim.spawn('beetle'); e.pos.set(0, 1.6, -5);
    sim.fire(HEAD, v(0, 0, -1)); run(sim, 0.2);
    expect(count('deflect')).toBe(1);
    expect(e.dead).toBe(false);
    e.pos.set(0, 1.5, -1); swing(sim);
    expect(e.dead).toBe(true);
    expect(sim.score).toBe(300);
  });
  it('a blade held still does nothing', () => {
    const { sim } = arena();
    const e = sim.spawn('beetle'); e.pos.set(0, 1.5, -1);
    run(sim, 0.1, { base: v(0, 1.5, -0.3), tip: v(0, 1.5, -1.2) });
    expect(e.dead).toBe(false);
  });
  it('spitters fire embers that hurt a player who stands still', () => {
    const { sim, count } = arena();
    sim.spawn('spitter'); run(sim, 9);
    expect(count('windup')).toBeGreaterThan(0);
    expect(sim.lives).toBeLessThan(T.lives);
  });
  it('embers can be dodged by leaning', () => {
    const { sim } = arena();
    const e = sim.spawn('spitter'); e.pos.set(0, 1.8, -9);
    sim.spit(e); e.dead = true;
    run(sim, 3, null, v(0.45, 1.6, 0));
    expect(sim.lives).toBe(T.lives);
  });
  it('a parried ember flies back and kills its owner', () => {
    const { sim, count } = arena();
    const e = sim.spawn('spitter'); e.pos.set(0, 1.8, -9); e.timer = 99;
    sim.spit(e); sim.embers[0].pos.set(0, 1.5, -1);
    swing(sim); run(sim, 1.5);
    expect(count('parry')).toBe(1);
    expect(e.dead).toBe(true);
    expect(sim.score).toBe(T.parryPoints + T.returnPoints);
  });
  it('raises the multiplier with a streak and resets it on damage', () => {
    const { sim } = arena();
    for (let i = 0; i < T.streakPerMultiplier; i++) sim.award(0);
    expect(sim.multiplier).toBe(2);
    sim.damage(HEAD);
    expect(sim.multiplier).toBe(1);
  });
});

describe('a run', () => {
  it('ends when the lanterns are out, keeping the final score', () => {
    const { sim, count } = make();
    sim.start(); run(sim, 60);
    expect(count('over')).toBe(1);
    expect(sim.state).toBe('menu');
    expect(sim.enemies.map((e) => e.kind)).toEqual(['lantern']);
    sim.start();
    expect(sim.lives).toBe(T.lives);
  });
  it('advances through waves when everything is defeated', () => {
    const { sim, events } = make();
    sim.start();
    for (let t = 0; t < 240; t += DT) {
      for (const e of sim.enemies) if (e.pos.distanceTo(HEAD) < 12) sim.hit(e, 'shot');
      sim.step(DT, { head: HEAD, blade: null });
    }
    expect(sim.wave).toBeGreaterThan(5);
    expect(sim.lives).toBe(T.lives);
    expect(events.filter((e) => e.type === 'spawn').map((e) => e.kind)).toContain('beetle');
  });
});
