// Meubelbibliotheek. Elk meubel is opgebouwd uit eenvoudige vormen en past
// zich aan zijn maat aan (breedte w, diepte d, hoogte h). De voorkant van een
// meubel wijst naar lokaal +z; de achterkant (-z) komt tegen een muur.
import * as THREE from 'three';
import { n_ } from '../i18n';

export interface FurnitureDef {
  id: string;
  name: string;
  group: FurnitureGroup;
  w: number;
  d: number;
  h: number;
  /** Tegen de muur zetten als je er dichtbij komt? */
  wall: boolean;
  build: (b: Builder, w: number, d: number, h: number) => void;
}

const WOOD = '#b08457';
const DARK = '#4a4a4d';
const WHITE = '#f1efea';
const FABRIC = '#7f8c99';
const STEEL = '#b9bcbf';

/** Hulp om meubels in elkaar te zetten. Maten in meters, y vanaf de vloer. */
export class Builder {
  parts: THREE.Mesh[] = [];
  private mats = new Map<string, THREE.MeshStandardMaterial>();

  mat(color: string, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
    const key = color + JSON.stringify(opts);
    let m = this.mats.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...opts });
      this.mats.set(key, m);
    }
    return m;
  }

  /** Blok met middelpunt-onder op (x, y, z). */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, opts = {}) {
    if (w <= 0 || h <= 0 || d <= 0) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.mat(color, opts));
    m.position.set(x, y + h / 2, z);
    this.parts.push(m);
  }

  /** Staande cilinder met middelpunt-onder op (x, y, z). */
  cyl(x: number, y: number, z: number, r: number, h: number, color: string, r2 = r, opts = {}) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, 24), this.mat(color, opts));
    m.position.set(x, y + h / 2, z);
    this.parts.push(m);
  }

  /** Bol (of ellipsoïde) met middelpunt op (x, y, z). */
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: string) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), this.mat(color));
    m.position.set(x, y, z);
    m.scale.set(rx, ry, rz);
    this.parts.push(m);
  }

  /** Vier poten in de hoeken. */
  legs(w: number, d: number, h: number, t: number, color: string, inset = 0.03) {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) this.box(sx * (w / 2 - inset - t / 2), 0, sz * (d / 2 - inset - t / 2), t, h, t, color);
  }
}

export const FURNITURE: FurnitureDef[] = [
  // ------------------------------------------------------------ woonkamer
  {
    id: 'bank', name: n_('Bank (3-zits)'), group: 'Woonkamer', w: 2.1, d: 0.9, h: 0.82, wall: true,
    build(b, w, d, h) {
      const seat = h * 0.52;
      b.box(0, 0.06, 0, w, seat - 0.06, d, FABRIC);
      b.box(0, seat, -d / 2 + 0.11, w, h - seat, 0.22, FABRIC);
      for (const s of [-1, 1]) b.box((s * (w - 0.18)) / 2, seat, 0.02, 0.18, h * 0.25, d - 0.04, FABRIC);
      const n = Math.max(1, Math.round((w - 0.36) / 0.6));
      const cw = (w - 0.36) / n;
      for (let i = 0; i < n; i++) b.box(-w / 2 + 0.18 + cw * (i + 0.5), seat, 0.1, cw - 0.03, 0.08, d - 0.3, '#8d9aa7');
      b.legs(w, d, 0.06, 0.05, DARK);
    },
  },
  {
    id: 'fauteuil', name: n_('Fauteuil'), group: 'Woonkamer', w: 0.85, d: 0.85, h: 0.8, wall: false,
    build(b, w, d, h) {
      const seat = h * 0.5;
      b.box(0, 0.08, 0, w, seat - 0.08, d, '#a5704f');
      b.box(0, seat, -d / 2 + 0.1, w, h - seat, 0.2, '#a5704f');
      for (const s of [-1, 1]) b.box((s * (w - 0.16)) / 2, seat, 0.02, 0.16, h * 0.22, d - 0.04, '#a5704f');
      b.legs(w, d, 0.08, 0.04, DARK);
    },
  },
  {
    id: 'salontafel', name: n_('Salontafel'), group: 'Woonkamer', w: 1.1, d: 0.6, h: 0.4, wall: false,
    build(b, w, d, h) {
      b.box(0, h - 0.04, 0, w, 0.04, d, WOOD);
      b.box(0, 0.08, 0, w - 0.1, 0.02, d - 0.1, WOOD);
      b.legs(w, d, h - 0.04, 0.04, DARK);
    },
  },
  {
    id: 'tvmeubel', name: n_('Tv-meubel met tv'), group: 'Woonkamer', w: 1.8, d: 0.45, h: 1.25, wall: true,
    build(b, w, d, h) {
      const base = Math.min(0.5, h * 0.4);
      b.box(0, 0.05, 0, w, base - 0.05, d, WHITE);
      b.box(0, 0, 0, w - 0.1, 0.05, d - 0.1, DARK);
      const tw = Math.min(w * 0.75, 1.45);
      b.box(0, base, -d / 4, 0.3, 0.02, 0.2, DARK);
      b.box(0, base + 0.02, -d / 4, 0.05, 0.1, 0.05, DARK);
      b.box(0, base + 0.1, -d / 4, tw, h - base - 0.1, 0.04, '#111214', { roughness: 0.2 });
    },
  },
  {
    id: 'boekenkast', name: n_('Boekenkast'), group: 'Woonkamer', w: 1.0, d: 0.35, h: 2.0, wall: true,
    build(b, w, d, h) {
      const t = 0.02;
      for (const s of [-1, 1]) b.box((s * (w - t)) / 2, 0, 0, t, h, d, WHITE);
      b.box(0, 0, -d / 2 + 0.005, w, h, 0.01, WHITE);
      const n = Math.max(2, Math.round(h / 0.38));
      const colors = ['#8b3a3a', '#3a5a8b', '#c7a248', '#456b45', '#6b4a7a', '#d8d2c4'];
      for (let i = 0; i <= n; i++) {
        const y = (i * (h - t)) / n;
        b.box(0, y, 0, w - 2 * t, t, d, WHITE);
        if (i < n) {
          let x = -w / 2 + t + 0.02;
          let k = i * 3;
          while (x < w / 2 - t - 0.06 && x < w * 0.25) {
            const bw = 0.025 + ((k * 7) % 5) * 0.006;
            b.box(x + bw / 2, y + t, -0.02, bw, (h / n) * (0.55 + ((k * 3) % 4) * 0.08), d * 0.7, colors[k % colors.length]);
            x += bw + 0.003;
            k++;
          }
        }
      }
    },
  },
  {
    id: 'staande-lamp', name: n_('Staande lamp'), group: 'Woonkamer', w: 0.4, d: 0.4, h: 1.65, wall: false,
    build(b, w, d, h) {
      b.cyl(0, 0, 0, Math.min(w, d) * 0.4, 0.03, DARK);
      b.cyl(0, 0.03, 0, 0.012, h - 0.33, DARK);
      b.cyl(0, h - 0.3, 0, Math.min(w, d) / 2, 0.3, '#f3ead6', Math.min(w, d) * 0.35, { emissive: '#ffe9b8', emissiveIntensity: 0.25 });
    },
  },
  {
    id: 'plant', name: n_('Kamerplant'), group: 'Woonkamer', w: 0.5, d: 0.5, h: 1.2, wall: false,
    build(b, w, d, h) {
      const r = Math.min(w, d) / 2;
      b.cyl(0, 0, 0, r * 0.55, h * 0.3, '#c8b8a2', r * 0.7);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05;
        b.ball(Math.cos(a) * r * 0.45, h * (0.5 + (i % 3) * 0.12), Math.sin(a) * r * 0.45, r * 0.45, h * 0.18, r * 0.45, i % 2 ? '#4f7f3a' : '#5d9145');
      }
      b.ball(0, h * 0.82, 0, r * 0.55, h * 0.18, r * 0.55, '#4f7f3a');
    },
  },
  // ------------------------------------------------------------ eten en keuken
  {
    id: 'eettafel', name: n_('Eettafel'), group: 'Keuken', w: 1.6, d: 0.9, h: 0.75, wall: false,
    build(b, w, d, h) {
      b.box(0, h - 0.04, 0, w, 0.04, d, WOOD);
      b.legs(w, d, h - 0.04, 0.06, WOOD, 0.06);
    },
  },
  {
    id: 'stoel', name: n_('Stoel'), group: 'Keuken', w: 0.45, d: 0.5, h: 0.88, wall: false,
    build(b, w, d, h) {
      const seat = 0.45;
      b.box(0, seat - 0.04, 0, w, 0.04, d, WOOD);
      b.legs(w, d, seat - 0.04, 0.035, WOOD, 0.02);
      for (const s of [-1, 1]) b.box((s * (w - 0.035)) / 2 - (s * 0.02), seat, -d / 2 + 0.0375, 0.035, h - seat, 0.035, WOOD);
      b.box(0, h - 0.18, -d / 2 + 0.03, w - 0.04, 0.16, 0.02, WOOD);
    },
  },
  {
    id: 'keukenblok', name: n_('Keukenblok'), group: 'Keuken', w: 2.4, d: 0.62, h: 0.92, wall: true,
    build(b, w, d, h) {
      b.box(0, 0, 0.02, w - 0.02, 0.1, d - 0.08, DARK);
      b.box(0, 0.1, -0.01, w, h - 0.14, d - 0.02, WHITE);
      b.box(0, h - 0.04, 0, w, 0.04, d, '#3b3c3e', { roughness: 0.3 });
      const n = Math.max(1, Math.round(w / 0.6));
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + (w / n) * (i + 0.5);
        b.box(x, 0.12, d / 2 - 0.02, w / n - 0.01, h - 0.18, 0.02, '#e6e3dd');
        b.box(x, h - 0.16, d / 2, w / n * 0.5, 0.015, 0.02, STEEL, { metalness: 0.6, roughness: 0.3 });
      }
      // Spoelbak en kookplaat
      b.box(-w / 4, h - 0.005, 0, 0.5, 0.01, 0.4, STEEL, { metalness: 0.7, roughness: 0.25 });
      b.cyl(-w / 4, h, -d / 2 + 0.08, 0.02, 0.3, STEEL, 0.02, { metalness: 0.7, roughness: 0.25 });
      b.box(w / 4, h - 0.003, 0, 0.6, 0.01, 0.5, '#111', { roughness: 0.15 });
    },
  },
  {
    id: 'koelkast', name: n_('Koelkast'), group: 'Keuken', w: 0.6, d: 0.65, h: 1.8, wall: true,
    build(b, w, d, h) {
      b.box(0, 0, 0, w, h, d, WHITE, { roughness: 0.3 });
      b.box(0, h * 0.62, d / 2, w - 0.01, 0.005, 0.01, '#bbb');
      for (const y of [h * 0.45, h * 0.75]) b.box(w / 2 - 0.06, y, d / 2 + 0.015, 0.02, 0.25, 0.02, STEEL, { metalness: 0.6 });
    },
  },
  // ------------------------------------------------------------ slaapkamer
  {
    id: 'bed2', name: n_('Tweepersoonsbed'), group: 'Slaapkamer', w: 1.6, d: 2.1, h: 0.95, wall: true,
    build(b, w, d, h) {
      b.box(0, 0.1, 0.02, w, 0.25, d - 0.04, WOOD);
      b.legs(w, d, 0.1, 0.06, WOOD);
      b.box(0, 0.35, 0.03, w - 0.06, 0.2, d - 0.1, '#f4f2ee');
      b.box(0, 0.1, -d / 2 + 0.03, w, h - 0.1, 0.06, WOOD);
      b.box(0, 0.55, 0.25, w - 0.04, 0.05, d * 0.62, '#8aa3bf');
      const n = w > 1.2 ? 2 : 1;
      for (let i = 0; i < n; i++) b.box(-w / 2 + (w / n) * (i + 0.5), 0.55, -d / 2 + 0.3, w / n - 0.15, 0.12, 0.35, WHITE);
    },
  },
  {
    id: 'bed1', name: n_('Eenpersoonsbed'), group: 'Slaapkamer', w: 0.9, d: 2.1, h: 0.9, wall: true,
    build(b, w, d, h) {
      FURNITURE.find((f) => f.id === 'bed2')!.build(b, w, d, h);
    },
  },
  {
    id: 'nachtkastje', name: n_('Nachtkastje'), group: 'Slaapkamer', w: 0.45, d: 0.4, h: 0.5, wall: true,
    build(b, w, d, h) {
      b.box(0, 0.08, 0, w, h - 0.08, d, WOOD);
      b.legs(w, d, 0.08, 0.03, DARK);
      b.box(0, h * 0.6, d / 2, w * 0.3, 0.02, 0.02, DARK);
    },
  },
  {
    id: 'kledingkast', name: n_('Kledingkast'), group: 'Slaapkamer', w: 1.5, d: 0.6, h: 2.1, wall: true,
    build(b, w, d, h) {
      b.box(0, 0, 0, w, h, d - 0.02, WHITE);
      const n = Math.max(2, Math.round(w / 0.5));
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + (w / n) * (i + 0.5);
        b.box(x, 0.02, d / 2 - 0.02, w / n - 0.008, h - 0.04, 0.02, '#ebe8e2');
        b.box(x + (i % 2 ? -1 : 1) * (w / n / 2 - 0.05), h * 0.45, d / 2, 0.015, 0.3, 0.02, STEEL, { metalness: 0.6 });
      }
    },
  },
  // ------------------------------------------------------------ werkplek
  {
    id: 'bureau', name: n_('Bureau'), group: 'Werkplek', w: 1.4, d: 0.7, h: 0.75, wall: true,
    build(b, w, d, h) {
      b.box(0, h - 0.03, 0, w, 0.03, d, WHITE);
      for (const s of [-1, 1]) b.box((s * (w - 0.04)) / 2, 0, 0, 0.04, h - 0.03, d - 0.04, DARK);
      b.box(0, h, -d / 4, 0.6, 0.38, 0.03, '#111214', { roughness: 0.2 });
      b.box(0, h, -d / 4 + 0.04, 0.2, 0.01, 0.15, DARK);
      b.box(0, h, d / 6, 0.45, 0.015, 0.15, '#2b2b2b');
    },
  },
  {
    id: 'bureaustoel', name: n_('Bureaustoel'), group: 'Werkplek', w: 0.6, d: 0.6, h: 1.05, wall: false,
    build(b, w, d, h) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        b.box(Math.cos(a) * w * 0.22, 0.03, Math.sin(a) * d * 0.22, 0.05, 0.03, 0.05, DARK);
      }
      b.cyl(0, 0.05, 0, 0.025, 0.4, STEEL);
      b.box(0, 0.45, 0, w * 0.8, 0.07, d * 0.8, '#2f3136');
      b.box(0, 0.55, -d * 0.38, w * 0.75, h - 0.55, 0.06, '#2f3136');
    },
  },
  // ------------------------------------------------------------ badkamer
  {
    id: 'toilet', name: n_('Toilet'), group: 'Badkamer', w: 0.38, d: 0.65, h: 0.8, wall: true,
    build(b, w, d, h) {
      b.box(0, 0, -d / 2 + 0.09, w, h, 0.18, WHITE, { roughness: 0.2 });
      b.cyl(0, 0, 0.08, w * 0.35, 0.38, WHITE, w * 0.48, { roughness: 0.2 });
      b.box(0, 0.38, 0.08, w * 0.95, 0.03, d - 0.2, WHITE, { roughness: 0.2 });
    },
  },
  {
    id: 'wastafel', name: n_('Wastafel'), group: 'Badkamer', w: 0.6, d: 0.45, h: 0.85, wall: true,
    build(b, w, d, h) {
      b.box(0, h * 0.4, 0, w, h * 0.45, d, WOOD);
      b.box(0, h * 0.85, 0, w, h * 0.15, d, WHITE, { roughness: 0.15 });
      b.box(0, h - 0.005, 0.02, w * 0.7, 0.01, d * 0.6, '#dfe6ea', { roughness: 0.1 });
      b.cyl(0, h, -d / 2 + 0.06, 0.015, 0.18, STEEL, 0.015, { metalness: 0.8, roughness: 0.2 });
      b.box(0, h + 0.5, -d / 2 + 0.01, w * 0.9, 0.7, 0.02, '#cfe3ee', { metalness: 0.9, roughness: 0.05 });
    },
  },
  {
    id: 'bad', name: n_('Bad'), group: 'Badkamer', w: 1.7, d: 0.75, h: 0.6, wall: true,
    build(b, w, d, h) {
      b.box(0, 0, 0, w, h - 0.02, d, WHITE, { roughness: 0.15 });
      b.box(0, h - 0.02, 0, w, 0.02, 0.06, WHITE);
      for (const s of [-1, 1]) {
        b.box(0, h - 0.02, (s * (d - 0.06)) / 2, w, 0.02, 0.06, WHITE, { roughness: 0.15 });
        b.box((s * (w - 0.06)) / 2, h - 0.02, 0, 0.06, 0.02, d, WHITE, { roughness: 0.15 });
      }
      b.box(0, h - 0.1, 0, w - 0.12, 0.08, d - 0.12, '#a8cde0', { roughness: 0.05, transparent: true, opacity: 0.7 });
    },
  },
  {
    id: 'douche', name: n_('Douche'), group: 'Badkamer', w: 0.9, d: 0.9, h: 2.0, wall: true,
    build(b, w, d, h) {
      b.box(0, 0, 0, w, 0.05, d, WHITE, { roughness: 0.2 });
      b.box(0, 0.05, d / 2 - 0.01, w, h - 0.05, 0.01, '#cfe6f2', { transparent: true, opacity: 0.3, roughness: 0.05 });
      b.box((w - 0.01) / 2, 0.05, 0, 0.01, h - 0.05, d, '#cfe6f2', { transparent: true, opacity: 0.3, roughness: 0.05 });
      b.cyl(-w / 4, 0.05, -d / 2 + 0.04, 0.012, h - 0.1, STEEL, 0.012, { metalness: 0.8 });
      b.cyl(-w / 4, h - 0.1, -d / 2 + 0.12, 0.1, 0.02, STEEL, 0.1, { metalness: 0.8 });
    },
  },
  // ------------------------------------------------------------ buiten
  {
    id: 'boom', name: n_('Boom'), group: 'Buiten', w: 3, d: 3, h: 6, wall: false,
    build(b, w, d, h) {
      const r = Math.min(w, d) / 2;
      b.cyl(0, 0, 0, r * 0.09, h * 0.45, '#6b4f36', r * 0.07);
      b.ball(0, h * 0.62, 0, r * 0.85, h * 0.3, r * 0.85, '#4b7a39');
      b.ball(r * 0.35, h * 0.75, r * 0.2, r * 0.55, h * 0.2, r * 0.55, '#558a40');
      b.ball(-r * 0.3, h * 0.8, -r * 0.25, r * 0.5, h * 0.18, r * 0.5, '#447034');
    },
  },
  {
    id: 'struik', name: n_('Struik'), group: 'Buiten', w: 1.2, d: 1.2, h: 0.9, wall: false,
    build(b, w, d, h) {
      b.ball(0, h * 0.45, 0, w * 0.5, h * 0.5, d * 0.5, '#507f3c');
      b.ball(w * 0.2, h * 0.55, d * 0.1, w * 0.3, h * 0.4, d * 0.3, '#5b8f45');
    },
  },
  {
    id: 'tuinset', name: n_('Tuintafel'), group: 'Buiten', w: 1.4, d: 0.8, h: 0.74, wall: false,
    build(b, w, d, h) {
      const slats = 6;
      for (let i = 0; i < slats; i++) b.box(0, h - 0.03, -d / 2 + (d / slats) * (i + 0.5), w, 0.03, d / slats - 0.015, '#9a7651');
      b.legs(w, d, h - 0.03, 0.05, '#7d5e3f', 0.08);
    },
  },
  {
    id: 'auto', name: n_('Auto'), group: 'Buiten', w: 4.3, d: 1.8, h: 1.5, wall: false,
    build(b, w, d, h) {
      b.box(0, 0.25, 0, w, h * 0.38, d, '#2f5d8a', { roughness: 0.3, metalness: 0.3 });
      b.box(-w * 0.05, 0.25 + h * 0.38, 0, w * 0.55, h * 0.45, d * 0.9, '#2f5d8a', { roughness: 0.3, metalness: 0.3 });
      b.box(-w * 0.05, 0.3 + h * 0.38, 0, w * 0.56, h * 0.36, d * 0.92, '#1b2632', { roughness: 0.1 });
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const m = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 20).rotateX(Math.PI / 2), b.mat('#1a1a1a'));
          m.position.set(sx * w * 0.32, 0.32, sz * (d / 2 - 0.1));
          b.parts.push(m);
        }
    },
  },
  {
    id: 'persoon', name: n_('Persoon (1,75 m)'), group: 'Buiten', w: 0.5, d: 0.3, h: 1.75, wall: false,
    build(b, w, d, h) {
      const s = h / 1.75;
      for (const x of [-0.09, 0.09]) b.box(x * s * (w / 0.5), 0, 0, 0.13 * s, 0.85 * s, 0.16 * s, '#3b4a63');
      b.box(0, 0.85 * s, 0, 0.4 * s * (w / 0.5), 0.6 * s, 0.24 * s * (d / 0.3), '#c4553b');
      for (const x of [-0.24, 0.24]) b.box(x * s * (w / 0.5), 0.8 * s, 0, 0.09 * s, 0.6 * s, 0.11 * s, '#c4553b');
      b.ball(0, 1.6 * s, 0, 0.11 * s, 0.13 * s, 0.11 * s, '#e0b48f');
    },
  },
];

export type FurnitureGroup = 'Woonkamer' | 'Slaapkamer' | 'Keuken' | 'Badkamer' | 'Werkplek' | 'Buiten';

// Groepsnamen zijn ook sleutels: toon ze met t(g).
export const FURNITURE_GROUPS = [
  n_('Woonkamer'), n_('Keuken'), n_('Slaapkamer'), n_('Werkplek'), n_('Badkamer'), n_('Buiten'),
] as FurnitureGroup[];

export function findFurniture(id: string | undefined) {
  return id ? FURNITURE.find((f) => f.id === id) : undefined;
}

/** De onderdelen van een meubel, met de vloer op y = 0 en het midden op x = z = 0. */
export function buildFurniture(id: string, w: number, d: number, h: number): THREE.Mesh[] {
  const def = findFurniture(id);
  const b = new Builder();
  if (def) def.build(b, w, d, h);
  else b.box(0, 0, 0, w, h, d, '#c8c2b6');
  for (const m of b.parts) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  return b.parts;
}
