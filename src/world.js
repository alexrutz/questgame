import {
  AdditiveBlending, BackSide, BufferGeometry, CircleGeometry, ConeGeometry, CylinderGeometry,
  DirectionalLight, DoubleSide, Float32BufferAttribute, Fog, Group, HemisphereLight,
  IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D,
  Points, PointsMaterial, ShaderMaterial, SphereGeometry, TorusGeometry,
} from 'three';
import { merge, tint } from './geometry.js';
import { TUNING } from './tuning.js';

const HORIZON = 0xe79a78;
const RAIL_RADIUS = 2.3;

function sky() {
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    vertexShader: /* glsl */`
      varying vec3 dir;
      void main() {
        dir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 dir;
      float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec3 d = normalize(dir);
        vec3 low = vec3(0.905, 0.604, 0.470);
        vec3 mid = vec3(0.420, 0.390, 0.530);
        vec3 top = vec3(0.060, 0.115, 0.215);
        vec3 col = mix(low, mid, smoothstep(0.0, 0.26, d.y));
        col = mix(col, top, smoothstep(0.16, 0.75, d.y));
        float sun = max(dot(d, normalize(vec3(-0.45, 0.03, -1.0))), 0.0);
        col += vec3(1.0, 0.55, 0.25) * pow(sun, 24.0) * 0.4;
        col += (grain(gl_FragCoord.xy) - 0.5) / 128.0; // hides colour banding
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  return new Mesh(new SphereGeometry(300, 32, 20), material);
}

function stars() {
  const points = [];
  for (let i = 0; i < 500; i++) {
    const y = 0.35 + Math.random() * 0.65;
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(1 - y * y);
    points.push(Math.cos(a) * r * 280, y * 280, Math.sin(a) * r * 280);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(points, 3));
  return new Points(g, new PointsMaterial({
    color: 0xfff1d8, size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.7,
  }));
}

function clouds() {
  const count = 230;
  const mesh = new InstancedMesh(
    new IcosahedronGeometry(1, 1),
    new MeshLambertMaterial({ color: 0xb9a9bd, flatShading: true }),
    count,
  );
  const o = new Object3D();
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 12 + Math.sqrt(Math.random()) * 125;
    const s = 6 + Math.random() * 9 + r * 0.05;
    o.position.set(Math.cos(a) * r, -17 + Math.random() * 3, Math.sin(a) * r);
    o.scale.set(s, s * (0.3 + Math.random() * 0.2), s);
    o.rotation.y = Math.random() * Math.PI;
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  }
  mesh.frustumCulled = false;
  return mesh;
}

function spires() {
  const parts = [];
  for (const [angle, distance, height, width] of [
    [-0.75, 70, 34, 9], [-0.55, 95, 48, 12], [0.6, 80, 42, 10], [0.95, 62, 27, 8],
    [2.2, 85, 45, 12], [-2.4, 75, 38, 10], [3.1, 100, 55, 14],
  ]) {
    parts.push(tint(new ConeGeometry(width, height, 6, 3)
      .rotateY(angle * 7)
      .translate(-Math.sin(angle) * distance, height / 2 - 20, -Math.cos(angle) * distance), 0x4b4560));
  }
  return new Mesh(merge(parts), new MeshLambertMaterial({ vertexColors: true }));
}

function tower() {
  const stone = 0x6d6475;
  const brass = 0xb98a3c;
  const dark = 0x2d3445;
  const parts = [
    tint(new CylinderGeometry(2.6, 2.6, 0.18, 24).translate(0, -0.09, 0), stone),
    tint(new CylinderGeometry(2.1, 3.2, 20, 16, 1, true).translate(0, -10.1, 0), 0xcfc0b4),
    tint(new CylinderGeometry(2.75, 2.45, 0.22, 24).translate(0, -0.29, 0), dark),
    tint(new TorusGeometry(RAIL_RADIUS, 0.035, 6, 40).rotateX(Math.PI / 2).translate(0, 0.85, 0), brass),
    tint(new TorusGeometry(RAIL_RADIUS, 0.018, 4, 40).rotateX(Math.PI / 2).translate(0, 0.45, 0), brass),
    // Inlaid rings mark the middle of the platform.
    tint(new TorusGeometry(0.6, 0.015, 4, 32).rotateX(Math.PI / 2), brass),
    tint(new TorusGeometry(1.6, 0.012, 4, 40).rotateX(Math.PI / 2), brass),
    // Lamp room roof, held up behind the player so nothing blocks the view.
    tint(new ConeGeometry(1.5, 0.9, 12).translate(0, 5.6, 0), dark),
    tint(new CylinderGeometry(1.1, 1.1, 0.12, 16).translate(0, 4.0, 0), brass),
  ];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    parts.push(tint(new CylinderGeometry(0.02, 0.02, 0.85, 5)
      .translate(Math.sin(a) * RAIL_RADIUS, 0.425, Math.cos(a) * RAIL_RADIUS), brass));
  }
  for (const a of [-0.7, 0.7]) {
    parts.push(tint(new CylinderGeometry(0.07, 0.09, 5.2, 8)
      .rotateX(-0.22)
      .translate(0, 2.6, 1.55)
      .rotateY(a), dark));
  }
  return new Mesh(merge(parts), new MeshLambertMaterial({ vertexColors: true }));
}

function beams() {
  const group = new Group();
  const g = new ConeGeometry(5, 75, 20, 1, true).translate(0, -37.5, 0).rotateX(Math.PI / 2 + 0.05);
  // Fade from the lamp to nothing at the far end.
  const position = g.attributes.position;
  const colors = [];
  for (let i = 0; i < position.count; i++) {
    const near = Math.max(0, 1 - Math.hypot(position.getX(i), position.getZ(i)) / 72);
    colors.push(near, near * 0.82, near * 0.5);
  }
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const material = new MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.24, blending: AdditiveBlending,
    depthWrite: false, side: DoubleSide, fog: false,
  });
  const other = new Mesh(g, material);
  other.rotation.y = Math.PI;
  group.add(new Mesh(g, material), other);
  group.position.y = 4.7;
  return group;
}

function railLanterns(parent) {
  const frame = new MeshLambertMaterial({ color: 0x8b682f, flatShading: true });
  const frameGeometry = merge([
    tint(new CylinderGeometry(0.06, 0.07, 0.03, 6).translate(0, 0.015, 0), 0xffffff),
    tint(new ConeGeometry(0.08, 0.07, 6).translate(0, 0.215, 0), 0xffffff),
  ]);
  const glass = new CylinderGeometry(0.045, 0.045, 0.15, 6).translate(0, 0.105, 0);
  return Array.from({ length: TUNING.lives }, (_, i) => {
    const angle = (i - (TUNING.lives - 1) / 2) * 0.2;
    const light = new Mesh(glass, new MeshBasicMaterial({ color: 0xffc766 }));
    const lantern = new Group();
    lantern.add(new Mesh(frameGeometry, frame), light);
    lantern.position.set(-Math.sin(angle) * RAIL_RADIUS, 0.88, -Math.cos(angle) * RAIL_RADIUS);
    parent.add(lantern);
    return light;
  }).reverse();
}

export class World {
  constructor(scene) {
    scene.fog = new Fog(HORIZON, 45, 150);
    this.root = new Group();
    this.clouds = clouds();
    this.beams = beams();
    this.lamp = new Mesh(
      new IcosahedronGeometry(0.5, 1), new MeshBasicMaterial({ color: 0xffe6ad, fog: false }),
    );
    this.lamp.position.y = 4.7;
    const sun = new DirectionalLight(0xffc093, 2.2);
    sun.position.set(-6, 4, -8);
    const fill = new DirectionalLight(0xffdfb0, 1.1);
    fill.position.set(2, 6, 7); // lights the side of the enemies that faces the player
    const mat = new Mesh(
      new CircleGeometry(0.58, 32).rotateX(-Math.PI / 2).translate(0, 0.006, 0),
      new MeshLambertMaterial({ color: 0x4a4458 }),
    );
    this.root.add(
      sky(), stars(), this.clouds, spires(), tower(), this.beams, this.lamp, mat,
      sun, sun.target, fill, fill.target, new HemisphereLight(0x9fb4dd, 0x9a6a66, 1.6),
    );
    this.lanterns = railLanterns(this.root);
    scene.add(this.root);
  }

  setLives(lives) {
    this.lanterns.forEach((l, i) => l.material.color.setHex(i < lives ? 0xffc766 : 0x2a2733));
  }

  update(dt) {
    this.beams.rotation.y += dt * 0.35;
    this.clouds.rotation.y += dt * 0.004;
  }
}
