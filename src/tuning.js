// Every number that changes how the game feels. Distances in metres, times in seconds.
export const TUNING = {
  lives: 5,
  spawnDistance: 24,
  spawnArc: 0.85, // radians either side of straight ahead
  maxAlive: 14,
  wavePause: 3.5,
  healEvery: 3, // relight one lantern after every Nth wave
  nearDistance: 3, // enemies slow down inside this, so they can be slashed
  nearSpeed: 2.1,
  touchRadius: 0.32, // how close to your head counts as a hit

  bolt: { speed: 42, life: 1.2, cooldown: 0.17, assistAngle: 0.045 },
  blade: { length: 0.9, slashSpeed: 1.4, parrySpeed: 0.5, reach: 0.06 },
  ember: { speed: 4.6, returnSpeed: 16, radius: 0.13, life: 9, windup: 0.8 },

  enemies: {
    moth: { radius: 0.3, speed: 3.6, weave: 1.1, points: 100 },
    spitter: { radius: 0.38, speed: 5, weave: 0.6, points: 200, hover: 9, every: 3.4 },
    beetle: { radius: 0.36, speed: 2.7, weave: 0.2, points: 250 },
  },
  slashBonus: 50,
  parryPoints: 50,
  returnPoints: 400,
  streakPerMultiplier: 8,
  maxMultiplier: 8,
};

export function waveSpec(n) {
  return {
    moth: Math.min(4 + n * 2, 26),
    spitter: n < 2 ? 0 : Math.min(n - 1, 9),
    beetle: n < 3 ? 0 : Math.min(n - 2, 9),
    interval: Math.max(0.5, 1.7 - n * 0.1),
    speed: Math.min(1.7, 1 + (n - 1) * 0.06),
  };
}
