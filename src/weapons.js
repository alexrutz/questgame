import {
  AdditiveBlending, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, DoubleSide,
  Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, TorusGeometry, Vector3,
} from 'three';
import { merge, tint } from './geometry.js';
import { TUNING } from './tuning.js';

const BRASS = 0xc4923f;
const WOOD = 0x5a3428;
const DARK = 0x2d3445;
const lit = () => new MeshLambertMaterial({ vertexColors: true });
const along = (g) => g.rotateX(-Math.PI / 2); // point +Y geometry down -Z, the aiming direction

export function buildGun() {
  const group = new Group();
  group.add(new Mesh(merge([
    tint(along(new CylinderGeometry(0.02, 0.024, 0.2, 8)).translate(0, 0, -0.1), BRASS),
    tint(along(new CylinderGeometry(0.036, 0.022, 0.05, 8)).translate(0, 0, -0.2), BRASS),
    tint(along(new CylinderGeometry(0.03, 0.03, 0.09, 8)).translate(0, 0, 0), DARK),
    tint(new CylinderGeometry(0.018, 0.022, 0.13, 6).rotateX(0.5).translate(0, -0.07, 0.045), WOOD),
    tint(new ConeGeometry(0.006, 0.02, 4).translate(0, 0.035, -0.19), DARK),
  ]), lit()));
  const flash = new Mesh(new IcosahedronGeometry(0.06, 0), new MeshBasicMaterial({ color: 0xffe9a0 }));
  flash.position.z = -0.25;
  flash.visible = false;
  // A faint line shows where the pistol points.
  const sight = new Mesh(
    along(new CylinderGeometry(0.0015, 0.003, 6, 4)).translate(0, 0, -3.25),
    new MeshBasicMaterial({
      color: 0xffe1a0, transparent: true, opacity: 0.22, depthWrite: false, fog: false,
    }),
  );
  group.add(flash, sight);
  const muzzle = new Vector3(0, 0, -0.24);
  let timer = 0;
  return {
    group,
    muzzle,
    kick() { timer = 0.06; },
    update(dt) {
      timer = Math.max(0, timer - dt);
      flash.visible = timer > 0;
      group.children[0].position.z = timer * 0.6;
    },
  };
}

export function buildBlade() {
  const group = new Group();
  const { length } = TUNING.blade;
  group.add(
    new Mesh(merge([
      tint(along(new CylinderGeometry(0.017, 0.02, 0.17, 8)).translate(0, 0, 0.03), WOOD),
      tint(along(new CylinderGeometry(0.026, 0.02, 0.03, 8)).translate(0, 0, 0.12), BRASS),
      tint(new TorusGeometry(0.045, 0.011, 5, 12).translate(0, 0, -0.06), BRASS),
    ]), lit()),
    new Mesh(
      along(new ConeGeometry(0.024, length - 0.07, 4)).scale(0.4, 1, 1)
        .translate(0, 0, -0.07 - (length - 0.07) / 2),
      new MeshBasicMaterial({ color: 0xcafff0, fog: false }),
    ),
  );
  return { group, base: new Vector3(0, 0, -0.07), tip: new Vector3(0, 0, -length) };
}

/** A ribbon that follows the blade through the air. */
export class Trail {
  constructor(scene, length = 12) {
    this.length = length;
    this.points = [];
    const g = new BufferGeometry();
    this.position = new BufferAttribute(new Float32Array(length * 6), 3);
    this.color = new BufferAttribute(new Float32Array(length * 6), 3);
    g.setAttribute('position', this.position);
    g.setAttribute('color', this.color);
    const index = [];
    for (let i = 0; i < length - 1; i++) {
      const n = i * 2;
      index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
    g.setIndex(index);
    this.mesh = new Mesh(g, new MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.55, blending: AdditiveBlending,
      depthWrite: false, side: DoubleSide, fog: false,
    }));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  update(blade) {
    this.mesh.visible = blade.ready;
    if (!blade.ready) { this.points.length = 0; return; }
    this.points.unshift({
      base: blade.base.clone().lerp(blade.tip, 0.35), tip: blade.tip.clone(),
      glow: Math.min(1, Math.max(0, (blade.speed - 1) / 5)),
    });
    this.points.length = Math.min(this.points.length, this.length);
    for (let i = 0; i < this.length; i++) {
      const p = this.points[Math.min(i, this.points.length - 1)];
      const fade = p.glow * (1 - i / (this.length - 1));
      this.position.setXYZ(i * 2, p.base.x, p.base.y, p.base.z);
      this.position.setXYZ(i * 2 + 1, p.tip.x, p.tip.y, p.tip.z);
      this.color.setXYZ(i * 2, 0, 0, 0);
      this.color.setXYZ(i * 2 + 1, fade * 0.55, fade, fade * 0.85);
    }
    this.position.needsUpdate = this.color.needsUpdate = true;
  }
}
