// Everything that moves in the sim, drawn from a pool so play never allocates meshes.
import {
  AdditiveBlending, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide,
  Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, Object3D, OctahedronGeometry, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { merge, tint } from './geometry.js';

const lit = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });

function wingGeometry(points, color) {
  const g = new BufferGeometry();
  const vertices = [];
  for (let i = 1; i < points.length - 1; i++) vertices.push(points[0], points[i], points[i + 1]);
  g.setAttribute('position', new Float32BufferAttribute(vertices.flat(), 3));
  g.computeVertexNormals();
  g.setAttribute('uv', new Float32BufferAttribute(new Array(vertices.length * 2).fill(0), 2));
  return tint(g, color);
}
const mothWing = (scale, front, rear) => merge([
  wingGeometry([[0, 0, 0.02], [0.5, 0.03, 0.26], [0.62, 0.05, 0.06], [0.34, 0, -0.06]]
    .map((p) => p.map((n) => n * scale)), front),
  wingGeometry([[0, 0, 0], [0.34, 0, -0.06], [0.36, 0.02, -0.3], [0.12, 0, -0.26]]
    .map((p) => p.map((n) => n * scale)), rear),
]).rotateX(-1.05); // tip the wings up, so they are seen face-on as a moth flies in
const ball = (r, x, y, z, color, sz = 1) =>
  tint(new IcosahedronGeometry(r, 1).scale(1, 1, sz).translate(x, y, z), color);

// Models face +Z, which lookAt() turns towards the player.
const eyes = (x, y, z, color) => [ball(0.035, x, y, z, color), ball(0.035, -x, y, z, color)];
const MODELS = {
  moth: {
    body: merge([
      ball(0.1, 0, 0, 0, 0xc4923f, 1.3), ball(0.075, 0, 0.01, 0.15, 0xe8d6b5),
      ball(0.08, 0, -0.02, -0.18, 0x8f6930, 1.6), ...eyes(0.05, 0.03, 0.2, 0x1c2436),
    ]),
    wing: mothWing(1, 0xf6ead2, 0xe3b873),
    flap: 17,
  },
  spitter: {
    body: merge([
      ball(0.12, 0, 0.03, 0, 0x5b1f33, 1.2), ball(0.09, 0, 0.06, 0.17, 0x7c2c3f),
      ...eyes(0.06, 0.1, 0.23, 0xffd27a),
    ]),
    wing: mothWing(1.25, 0xa9394a, 0x5b1f33),
    flap: 10,
    glow: true,
  },
  beetle: {
    body: merge([
      ball(0.17, 0, 0, 0, 0x26343f, 1.2), ball(0.11, 0, 0, 0.22, 0x3b505c),
      tint(new SphereGeometry(0.24, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2)
        .scale(1, 0.85, 1.2).translate(0, 0.02, -0.03), 0x3f8f86),
      tint(new TorusGeometry(0.235, 0.025, 5, 10).scale(1, 1.2, 1).rotateX(Math.PI / 2)
        .translate(0, 0.02, -0.03), 0xc4923f),
      tint(new ConeGeometry(0.04, 0.26, 5).rotateX(1.1).translate(0, 0.12, 0.38), 0xd8c9a8),
      ...eyes(0.07, 0.03, 0.31, 0xa8ffe8),
    ]),
    wing: mothWing(0.7, 0x9fd8cd, 0x6bb0a7),
    flap: 32,
  },
  lantern: {
    body: merge([
      tint(new CylinderGeometry(0.11, 0.13, 0.05, 6).translate(0, -0.17, 0), 0xb98a3c),
      tint(new ConeGeometry(0.15, 0.13, 6).translate(0, 0.2, 0), 0xb98a3c),
      tint(new TorusGeometry(0.05, 0.012, 5, 12).translate(0, 0.3, 0), 0xb98a3c),
    ]),
  },
};
const glowGeometry = new IcosahedronGeometry(0.1, 1);
const flameGeometry = new CylinderGeometry(0.09, 0.09, 0.28, 6);

function buildEnemy(kind) {
  const model = MODELS[kind];
  const group = new Group();
  group.add(new Mesh(model.body, lit));
  const view = { group, kind, model };
  if (model.wing) {
    view.right = new Mesh(model.wing, lit);
    view.left = new Mesh(model.wing, lit);
    view.left.scale.x = -1;
    group.add(view.right, view.left);
  }
  if (model.glow) {
    view.glow = new Mesh(glowGeometry, new MeshBasicMaterial({ color: 0xff7a2e }));
    view.glow.position.set(0, -0.06, -0.08);
    group.add(view.glow);
  }
  if (kind === 'lantern') {
    view.flame = new Mesh(flameGeometry, new MeshBasicMaterial({ color: 0xffc766 }));
    group.add(view.flame);
  }
  return view;
}

const PARTICLES = 240;

export class Actors {
  constructor(scene) {
    this.scene = scene;
    this.active = new Map(); // sim id -> view
    this.pool = { moth: [], spitter: [], beetle: [], lantern: [] };
    this.o = new Object3D();

    this.bolts = this.instanced(new OctahedronGeometry(0.05).scale(0.7, 0.7, 7), 0xfff0b8, 24);
    this.embers = this.instanced(new IcosahedronGeometry(0.13, 1), 0xffffff, 32);
    this.halos = this.instanced(new IcosahedronGeometry(0.21, 1), 0xffffff, 32, {
      transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false,
    });
    this.sparks = this.instanced(new OctahedronGeometry(0.045), 0xffffff, PARTICLES);
    this.sparks.count = PARTICLES;
    this.particles = Array.from({ length: PARTICLES }, () => ({
      pos: new Vector3(), vel: new Vector3(), life: 0, span: 1,
    }));
    this.nextParticle = 0;
    this.tint = new Color();
    for (let i = 0; i < PARTICLES; i++) this.sparks.setColorAt(i, this.tint);
  }

  instanced(geometry, color, count, options = {}) {
    const mesh = new InstancedMesh(
      geometry, new MeshBasicMaterial({ color, fog: false, ...options }), count,
    );
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.scene.add(mesh);
    return mesh;
  }

  burst(pos, colors, count = 14, speed = 3) {
    for (let i = 0; i < count; i++) {
      const index = this.nextParticle;
      this.nextParticle = (index + 1) % PARTICLES;
      const p = this.particles[index];
      p.pos.copy(pos);
      p.vel.randomDirection().multiplyScalar(speed * (0.3 + Math.random()));
      p.life = p.span = 0.35 + Math.random() * 0.4;
      this.sparks.setColorAt(index, this.tint.setHex(colors[i % colors.length]));
    }
    this.sparks.instanceColor.needsUpdate = true;
  }

  update(sim, dt) {
    const seen = new Set();
    for (const e of sim.enemies) {
      seen.add(e.id);
      let view = this.active.get(e.id);
      if (!view) {
        view = this.pool[e.kind].pop() ?? buildEnemy(e.kind);
        this.active.set(e.id, view);
        this.scene.add(view.group);
      }
      this.pose(view, e, sim);
    }
    for (const [id, view] of this.active) {
      if (seen.has(id)) continue;
      this.scene.remove(view.group);
      this.pool[view.kind].push(view);
      this.active.delete(id);
    }

    this.place(this.bolts, sim.bolts, (o, b) => o.lookAt(this.look.copy(b.pos).add(b.vel)));
    const color = (mesh) => (o, m, i) => {
      o.scale.setScalar(1 + Math.sin(sim.time * 22 + i) * 0.12);
      mesh.setColorAt(i, this.tint.setHex(m.returned ? 0x8dffe0 : 0xff5a1f));
    };
    this.place(this.embers, sim.embers, color(this.embers));
    this.place(this.halos, sim.embers, color(this.halos));
    this.updateParticles(dt);
  }

  look = new Vector3();

  pose(view, e, sim) {
    const { group } = view;
    group.position.copy(e.pos);
    if (e.kind === 'lantern') {
      group.position.y += Math.sin(e.age * 1.6) * 0.02;
      group.rotation.y = e.age * 0.4;
      group.scale.setScalar(Math.min(1, 0.01 + e.age * 2));
      view.flame.material.color.setHex(0xffb84d).multiplyScalar(0.92 + Math.sin(e.age * 9) * 0.08);
      return;
    }
    group.lookAt(sim.head);
    group.scale.setScalar(Math.min(1, 0.05 + e.age * 2) * 1.15);
    const flap = Math.sin(e.age * view.model.flap) * 0.75 + 0.15;
    view.right.rotation.y = flap;
    view.left.rotation.y = -flap;
    if (view.glow) {
      const charge = e.windup > 0 ? 1 - e.windup / 0.8 : 0;
      view.glow.scale.setScalar(0.8 + charge * 1.6);
      view.glow.material.color.setHex(charge ? 0xffc04a : 0xff6a2b);
    }
  }

  place(mesh, items, fn) {
    mesh.count = Math.min(items.length, mesh.instanceMatrix.count);
    for (let i = 0; i < mesh.count; i++) {
      this.o.position.copy(items[i].pos);
      this.o.rotation.set(0, 0, 0);
      this.o.scale.setScalar(1);
      fn(this.o, items[i], i);
      this.o.updateMatrix();
      mesh.setMatrixAt(i, this.o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  updateParticles(dt) {
    const { o } = this;
    o.rotation.set(0, 0, 0);
    this.particles.forEach((p, i) => {
      if (p.life > 0) {
        p.life -= dt;
        p.vel.multiplyScalar(1 - 2.2 * dt);
        p.vel.y -= 4 * dt;
        p.pos.addScaledVector(p.vel, dt);
      }
      o.position.copy(p.pos);
      o.scale.setScalar(Math.max(0, p.life / p.span));
      o.updateMatrix();
      this.sparks.setMatrixAt(i, o.matrix);
    });
    this.sparks.instanceMatrix.needsUpdate = true;
  }
}
