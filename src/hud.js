import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';

const FONT = '"Josefin Sans", sans-serif';
const INK = '#fff3dc';
const GOLD = '#ffcf7d';

class Panel {
  constructor(parent, width, height, pixels, draw) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = pixels;
    this.canvas.height = Math.round((pixels * height) / width);
    this.c = this.canvas.getContext('2d');
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({
      map: this.texture, transparent: true, depthWrite: false, fog: false,
    }));
    this.draw = draw;
    parent.add(this.mesh);
  }

  /** Redraws only when the content changed: texture uploads are slow in a headset. */
  set(data) {
    const key = JSON.stringify(data);
    if (key === this.key) return;
    this.key = key;
    const { c, canvas } = this;
    c.clearRect(0, 0, canvas.width, canvas.height);
    this.draw((string, x, y, size, color = INK, align = 'center', weight = 700) => {
      c.font = `${weight} ${size}px ${FONT}`;
      c.fillStyle = color;
      c.textAlign = align;
      c.shadowColor = 'rgba(20, 18, 40, 0.75)';
      c.shadowBlur = size * 0.2;
      c.fillText(string, x, y);
    }, data);
    this.texture.needsUpdate = true;
  }
}

export class Hud {
  constructor(parent) {
    this.menu = new Panel(parent, 3.2, 1.8, 1024, (text, d) => {
      if (d.result) {
        text('Lights out', 512, 100, 92);
        text(d.score, 512, 260, 150, GOLD);
        text(d.record ? 'New best score' : `Best ${d.best}`, 512, 325, 42);
        text(`Wave ${d.wave}, longest streak ${d.streak}`, 512, 395, 42, INK, 'center', 600);
        text(`${d.strike} the lantern to try again`, 512, 515, 46);
        return;
      }
      text('Lampkeeper', 512, 130, 140);
      text('Shoot the moths', 512, 235, 46, INK, 'center', 600);
      text('Slash the beetles, shots bounce off', 512, 295, 46, INK, 'center', 600);
      text('Dodge the embers, or bat them back', 512, 355, 46, INK, 'center', 600);
      text(`${d.strike} the lantern to begin`, 512, 455, 50, GOLD);
      text(d.hint, 512, 530, 36, INK, 'center', 600);
    });
    this.menu.mesh.position.set(0, 2.75, -3.6);

    this.stats = new Panel(parent, 3.2, 0.62, 768, (text, d) => {
      text(d.score, 24, 88, 76, INK, 'left');
      text(`Wave ${d.wave}`, 384, 82, 44);
      text(`x${d.multiplier}`, 744, 88, 76, d.multiplier > 1 ? GOLD : INK, 'right');
    });
    this.stats.mesh.position.set(0, 3.45, -6);

    this.banner = new Panel(parent, 3, 0.75, 768, (text, d) => {
      text(d.title, 384, 95, 88);
      if (d.sub) text(d.sub, 384, 160, 40, GOLD);
    });
    this.banner.mesh.position.set(0, 2.35, -5);
    this.bannerTime = 0;
  }

  announce(title, sub = '') {
    this.banner.set({ title, sub });
    this.bannerTime = 2.6;
  }

  update(dt, sim, menu) {
    const playing = sim.state === 'playing';
    this.bannerTime = Math.max(0, this.bannerTime - dt);
    this.menu.mesh.visible = !playing && menu.visible;
    this.stats.mesh.visible = playing;
    this.banner.mesh.visible = playing && this.bannerTime > 0;
    this.banner.mesh.material.opacity = Math.min(1, this.bannerTime * 2);
    if (playing) {
      this.stats.set({
        score: sim.score.toLocaleString('en'), wave: Math.max(1, sim.wave), multiplier: sim.multiplier,
      });
    } else this.menu.set(menu);
  }
}
