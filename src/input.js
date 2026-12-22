import { Quaternion, Raycaster, Vector2, Vector3 } from 'three';
import { buildBlade, buildGun } from './weapons.js';

/** Headset controllers: one hand holds the pistol, the other the blade. */
export class XRInput {
  constructor(renderer, scene, { onFire, canSwap }) {
    this.gun = buildGun();
    this.blade = buildBlade();
    this.gunHand = localStorage.getItem('lampkeeper.gunHand') ?? 'right';
    this.controllers = [0, 1].map((i) => {
      const c = renderer.xr.getController(i);
      scene.add(c);
      c.addEventListener('connected', ({ data }) => {
        // Hands and gaze also show up as inputs; the game needs held controllers.
        if (!data.gamepad || data.hand || !['left', 'right'].includes(data.handedness)) return;
        c.userData.source = data;
        this.assign();
      });
      c.addEventListener('disconnected', () => { c.userData.source = null; this.assign(); });
      c.addEventListener('selectstart', () => { if (c === this.gunController) onFire(); });
      c.addEventListener('squeezestart', () => {
        if (!canSwap()) return;
        this.gunHand = this.gunHand === 'right' ? 'left' : 'right';
        localStorage.setItem('lampkeeper.gunHand', this.gunHand);
        this.assign();
      });
      return c;
    });
  }

  assign() {
    this.gun.group.removeFromParent();
    this.blade.group.removeFromParent();
    const connected = this.controllers.filter((c) => c.userData.source);
    this.gunController = connected.find((c) => c.userData.source.handedness === this.gunHand);
    this.bladeController = connected.find((c) => c.userData.source.handedness !== this.gunHand);
    this.gunController?.add(this.gun.group);
    this.bladeController?.add(this.blade.group);
  }

  update(dt) {
    this.gun.update(dt);
    this.gunController?.updateMatrixWorld(true);
    this.bladeController?.updateMatrixWorld(true);
  }

  aim() {
    // three.js hides a controller while its tracking is lost.
    return this.gunController?.visible ? readAim(this.gun) : null;
  }

  bladePose() {
    return this.bladeController?.visible ? readBlade(this.blade) : null;
  }

  pulse(which, strength, ms) {
    const c = which === 'gun' ? this.gunController : this.bladeController;
    c?.userData.source?.gamepad?.hapticActuators?.[0]?.pulse?.(strength, ms);
  }
}

/** Mouse and keyboard, for trying the game without a headset. */
export class DesktopInput {
  constructor(renderer, camera, { onFire, enabled, targets }) {
    this.camera = camera;
    this.targets = targets;
    this.gun = buildGun();
    this.blade = buildBlade();
    this.gun.group.scale.setScalar(1.4);
    this.pointer = new Vector2();
    this.keys = new Set();
    this.swing = 1;
    this.lean = 0;
    this.ray = new Raycaster();
    camera.add(this.gun.group, this.blade.group);
    const canvas = renderer.domElement;
    addEventListener('pointermove', (e) => {
      this.pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    });
    const slash = () => { if (enabled() && this.swing >= 1) this.swing = 0; };
    canvas.addEventListener('pointerdown', (e) => {
      if (!enabled()) return;
      this.pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
      this.update(0);
      if (e.button === 2) slash(); else onFire();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', (e) => {
      if (enabled() && e.code === 'Space') { e.preventDefault(); slash(); }
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  setVisible(visible) {
    this.gun.group.visible = this.blade.group.visible = visible;
  }

  update(dt) {
    const { camera, pointer, keys } = this;
    const side = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0)
      - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    this.lean += (side * 0.55 - this.lean) * Math.min(1, dt * 9);
    camera.position.set(this.lean, 1.65, 0);
    camera.rotation.set(pointer.y * 0.2, -pointer.x * 0.5, 0, 'YXZ');
    camera.updateMatrixWorld(true);

    this.ray.setFromCamera(pointer, camera);
    // Aim at the depth of whatever is under the cursor. The pistol sits off to one side,
    // so a fixed depth would miss anything close.
    const { origin, direction } = this.ray.ray;
    let depth = 14;
    let nearest = 0.12;
    for (const { pos } of this.targets()) {
      const offset = pos.clone().sub(origin);
      const angle = offset.angleTo(direction);
      if (angle < nearest) { nearest = angle; depth = offset.length(); }
    }
    const target = this.ray.ray.at(depth, new Vector3());
    this.gun.group.position.set(0.24, -0.2, -0.45);
    this.gun.group.up.set(0, 1, 0);
    // Object3D.lookAt aims +Z; the pistol points down -Z, so look the opposite way.
    const from = this.gun.group.getWorldPosition(new Vector3());
    this.gun.group.lookAt(from.multiplyScalar(2).sub(target));
    this.gun.update(dt);

    this.swing = Math.min(1, this.swing + dt / 0.24);
    const swinging = this.swing < 1;
    const s = this.swing * 2 - 1;
    this.blade.group.position.set(swinging ? s * 0.25 : -0.32, swinging ? -0.12 : -0.3, -0.4);
    this.blade.group.rotation.set(swinging ? 0.1 : 0.9, swinging ? -s * 1.1 : 0.15, 0, 'YXZ');
    camera.updateMatrixWorld(true);
  }

  aim() { return readAim(this.gun); }
  bladePose() { return readBlade(this.blade); }
  pulse() {}
}

function readAim(gun) {
  gun.group.updateWorldMatrix(true, false);
  return {
    origin: gun.muzzle.clone().applyMatrix4(gun.group.matrixWorld),
    direction: new Vector3(0, 0, -1)
      .applyQuaternion(gun.group.getWorldQuaternion(new Quaternion())),
  };
}

function readBlade(blade) {
  blade.group.updateWorldMatrix(true, false);
  return {
    base: blade.base.clone().applyMatrix4(blade.group.matrixWorld),
    tip: blade.tip.clone().applyMatrix4(blade.group.matrixWorld),
  };
}
