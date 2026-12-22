import '@fontsource/josefin-sans/latin-600.css';
import '@fontsource/josefin-sans/latin-700.css';
import './style.css';
import {
  DoubleSide, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, SphereGeometry, Vector3,
  WebGLRenderer,
} from 'three';
import { Actors } from './actors.js';
import { Sound } from './audio.js';
import { Hud } from './hud.js';
import { DesktopInput, XRInput } from './input.js';
import { Sim } from './sim.js';
import { Trail } from './weapons.js';
import { World } from './world.js';

// `npm run dev`, then open /?emulate for a simulated Quest 3 (development only).
const emulate = import.meta.env.DEV && new URLSearchParams(location.search).has('emulate');
if (emulate) {
  const { XRDevice, metaQuest3 } = await import('iwer');
  window.xrDevice = new XRDevice(metaQuest3);
  window.xrDevice.installRuntime({ forceInstall: true });
}
await Promise.all([600, 700].map((w) => document.fonts.load(`${w} 40px "Josefin Sans"`))).catch(() => {});

const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.body.prepend(renderer.domElement);

const scene = new Scene();
const camera = new PerspectiveCamera(70, 1, 0.05, 400);
camera.position.set(0, 1.65, 0);
scene.add(camera);

const world = new World(scene);
const actors = new Actors(scene);
const panels = new Group(); // raised or lowered to suit the player's eye level
world.root.add(panels);
const hud = new Hud(panels);
const trail = new Trail(scene);
const sound = new Sound();

const flash = new Mesh(new SphereGeometry(0.3, 12, 8), new MeshBasicMaterial({
  color: 0xb3261e, transparent: true, opacity: 0, depthTest: false, depthWrite: false,
  side: DoubleSide, fog: false,
}));
flash.renderOrder = 10;
camera.add(flash);

const ui = document.querySelector('#start');
const vrButton = document.querySelector('#vr');
const deskButton = document.querySelector('#desktop');
const status = document.querySelector('#status');

let mode = 'title'; // title | desktop | vr
let paused = false;
let placeIn = 0;
let result = null;
const readBest = () => Number(localStorage.getItem('lampkeeper.best')) || 0;

const handlers = {
  start() { hud.announce('Protect the lights'); world.setLives(sim.lives); },
  wave({ wave }) {
    const news = { 1: 'Shoot the moths', 2: 'Embers: dodge or parry', 3: 'Beetles: use the blade' };
    hud.announce(`Wave ${wave}`, news[wave]);
    sound.chord([5, 7]);
  },
  cleared({ healed }) {
    hud.announce('Sky clear', healed ? 'One lantern relit' : '');
    world.setLives(sim.lives);
    sound.chord([5, 7, 9, 10]);
  },
  fire({ pos }) { input().gun.kick(); input().pulse('gun', 0.5, 40); sound.fire(pos); },
  kill({ enemy, how }) {
    const colors = {
      moth: [0xf6ead2, 0xe3b873], spitter: [0xff7a2e, 0xa9394a],
      beetle: [0x5fc0b2, 0xc4923f], lantern: [0xffc766, 0xfff1c9],
    }[enemy.kind];
    actors.burst(enemy.pos, colors, how === 'slash' ? 22 : 14, how === 'slash' ? 4 : 3);
    sound.kill(enemy.pos, sim.multiplier);
    if (how === 'slash') input().pulse('blade', 0.8, 70);
  },
  deflect({ pos }) { actors.burst(pos, [0xffffff], 5, 2); sound.deflect(pos); },
  windup({ pos }) { sound.windup(pos); },
  spit({ pos }) { sound.spit(pos); },
  parry({ pos }) {
    actors.burst(pos, [0x8dffe0, 0xffffff], 16, 4);
    sound.parry(pos);
    input().pulse('blade', 1, 100);
  },
  hurt({ lives }) {
    world.setLives(lives);
    flash.material.opacity = 0.35;
    sound.hurt();
    input().pulse('gun', 1, 180);
    input().pulse('blade', 1, 180);
  },
  over({ score, wave, bestStreak }) {
    const best = readBest();
    if (score > best) localStorage.setItem('lampkeeper.best', score);
    result = {
      result: true, score: score.toLocaleString('en'), wave, streak: bestStreak,
      record: score > best, best: Math.max(best, score).toLocaleString('en'),
    };
    sound.chord([9, 7, 5, 2], 0.22);
    placeIn = 0.01; // bring the lantern back to wherever the player now faces
  },
};
const sim = new Sim({ emit: (type, data = {}) => handlers[type]?.(data) });

const fire = () => {
  const aim = !paused && input().aim();
  if (aim) sim.fire(aim.origin, aim.direction);
};
const xrInput = new XRInput(renderer, scene, {
  onFire: fire, canSwap: () => sim.state === 'menu',
});
const desktopInput = new DesktopInput(renderer, camera, {
  onFire: fire, enabled: () => mode === 'desktop' && !paused, targets: () => sim.enemies,
});
const input = () => (mode === 'vr' ? xrInput : desktopInput);

const heading = new Vector3();
function place() {
  camera.getWorldDirection(heading);
  const yaw = mode === 'vr' ? Math.atan2(-heading.x, -heading.z) : 0;
  const head = camera.getWorldPosition(new Vector3());
  if (mode !== 'vr') head.x = 0;
  sim.place(head, yaw);
  world.root.rotation.y = yaw;
  panels.position.y = head.y - 1.65;
}

function setMode(next) {
  mode = next;
  paused = false;
  result = null;
  sim.toMenu();
  ui.hidden = next !== 'title';
  desktopInput.setVisible(next === 'desktop');
  world.setLives(sim.lives = 5);
  placeIn = next === 'vr' ? 0.4 : 0.01; // head tracking needs a moment to settle
}

vrButton.addEventListener('click', async () => {
  sound.unlock();
  vrButton.disabled = true;
  try {
    const session = await navigator.xr.requestSession('immersive-vr', {
      requiredFeatures: ['local-floor'], optionalFeatures: ['layers'],
    });
    session.addEventListener('visibilitychange', () => {
      paused = session.visibilityState !== 'visible';
      sound.setPaused(paused);
    });
    session.addEventListener('end', () => {
      setMode('title');
      sound.setPaused(true);
      resize();
    });
    await renderer.xr.setSession(session);
    setMode('vr');
  } catch (error) {
    console.error(error);
    status.textContent = `VR could not start (${error.message}). Put the headset on and try again.`;
  }
  vrButton.disabled = false;
});
deskButton.addEventListener('click', () => { sound.unlock(); setMode('desktop'); });
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && mode === 'desktop') { setMode('title'); sound.setPaused(true); }
});
document.addEventListener('visibilitychange', () => {
  if (mode !== 'desktop') return;
  paused = document.hidden;
  sound.setPaused(paused);
});

const supported = await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false);
vrButton.hidden = !supported;
deskButton.classList.toggle('primary', !supported);
status.textContent = supported ? ''
  : isSecureContext ? 'For VR, open this page in the browser on your Quest.'
    : 'VR needs a secure page. Open it over https or through localhost.';

function resize() {
  if (renderer.xr.isPresenting) return;
  camera.fov = innerWidth < innerHeight ? 90 : 70;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
resize();
setMode('title');

const head = new Vector3();
const facing = new Vector3();
let last = 0;
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  world.update(dt);

  if (mode === 'title') {
    camera.position.set(0, 1.9, 0);
    camera.rotation.set(0.04, Math.sin(now / 9000) * 0.15, 0, 'YXZ');
    world.root.rotation.y = 0;
  } else if (!paused) {
    input().update(dt);
    camera.getWorldPosition(head);
    if (placeIn > 0 && (placeIn -= dt) <= 0) place();
    const wasSlow = sim.blade.speed < 4;
    sim.step(dt, { head, blade: input().bladePose() });
    if (wasSlow && sim.blade.speed >= 4) sound.swish();
    trail.update(sim.blade);
    sound.music(sim.state === 'playing', sim.wave);
    if (sound.ctx) {
      camera.getWorldDirection(facing);
      sound.ctx.listener.setPosition(head.x, head.y, head.z);
      sound.ctx.listener.setOrientation(facing.x, facing.y, facing.z, 0, 1, 0);
    }
  }
  flash.material.opacity = Math.max(0, flash.material.opacity - dt * 0.7);
  flash.visible = flash.material.opacity > 0;
  trail.mesh.visible &&= mode !== 'title';
  actors.update(mode === 'title' ? idle : sim, paused ? 0 : dt);
  hud.update(dt, sim, {
    ...(result ?? {
      hint: mode === 'vr' ? 'Squeeze a grip to swap hands' : 'Click: shoot   Space: slash   A / D: lean',
    }),
    strike: mode === 'vr' ? 'Shoot or slash' : 'Shoot',
    visible: mode !== 'title' && placeIn <= 0,
  });
  renderer.render(scene, camera);
});
const idle = { enemies: [], bolts: [], embers: [], time: 0, head: new Vector3() };

if (import.meta.env.DEV) window.game = { sim, renderer, camera, xrInput, scene };
