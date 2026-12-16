// Render-studio: maakt van het ontwerp een realistisch plaatje met een
// path tracer (licht stuitert echt door de ruimte: zachte schaduwen, licht
// door ramen, reflecties). Draait in een eigen canvas naast de editor.
import * as THREE from 'three';
import { t, n_ } from '../i18n';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ProceduralEquirectTexture, WebGLPathTracer } from 'three-gpu-pathtracer';

export type PresetId = 'zon' | 'bewolkt' | 'avond' | 'studio' | 'maquette';

export interface Preset {
  id: PresetId;
  name: string;
  description: string;
  zenith: string;
  horizon: string;
  ground: string; // kleur van de grond (vloer onder alles)
  sun: string;
  sunIntensity: number;
  skyIntensity: number;
  exposure: number;
  /** Standaard zonhoogte (graden) voor deze sfeer. */
  elevation: number;
  /** Alles wit maken (maquette). */
  white?: boolean;
  /** Effen achtergrond in plaats van lucht. */
  plain?: boolean;
}

export const PRESETS: Preset[] = [
  {
    id: 'zon',
    name: n_('Zonnige dag'),
    description: n_('Blauwe lucht, scherpe zon'),
    zenith: '#3f7fd0',
    horizon: '#cfe3f5',
    ground: '#8b9a6e',
    sun: '#fff4e0',
    sunIntensity: 3.2,
    skyIntensity: 1,
    exposure: 1,
    elevation: 45,
  },
  {
    id: 'bewolkt',
    name: n_('Bewolkt'),
    description: n_('Zacht licht, geen harde schaduwen'),
    zenith: '#c9cfd6',
    horizon: '#e9ecef',
    ground: '#8e9488',
    sun: '#ffffff',
    sunIntensity: 0,
    skyIntensity: 1.25,
    exposure: 1.1,
    elevation: 60,
  },
  {
    id: 'avond',
    name: n_('Avondzon'),
    description: n_('Laag, warm licht en lange schaduwen'),
    zenith: '#36507e',
    horizon: '#f2a65e',
    ground: '#7f7a5e',
    sun: '#ffb46b',
    sunIntensity: 3,
    skyIntensity: 1,
    exposure: 1.1,
    elevation: 10,
  },
  {
    id: 'studio',
    name: n_('Studio'),
    description: n_('Witte achtergrond, zacht licht'),
    zenith: '#ffffff',
    horizon: '#f4f4f4',
    ground: '#f1f1f1',
    sun: '#ffffff',
    sunIntensity: 1.8,
    skyIntensity: 0.75,
    exposure: 1.05,
    elevation: 55,
    plain: true,
  },
  {
    id: 'maquette',
    name: n_('Witte maquette'),
    description: n_('Alles wit, zoals een kartonnen model'),
    zenith: '#ffffff',
    horizon: '#f4f4f4',
    ground: '#d9d9d6',
    sun: '#ffffff',
    sunIntensity: 3.2,
    skyIntensity: 0.3,
    exposure: 0.95,
    elevation: 40,
    plain: true,
    white: true,
  },
];

export interface StudioView {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface StudioStatus {
  phase: 'preparing' | 'rendering' | 'done';
  samples: number;
  maxSamples: number;
  prepare: number; // 0..1
}

const deg = THREE.MathUtils.degToRad;

export class RenderStudio {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  private scene = new THREE.Scene();
  private pt: WebGLPathTracer;
  private controls: OrbitControls;
  private sun = new THREE.DirectionalLight();
  private ground: THREE.Mesh;
  private sky = new ProceduralEquirectTexture(512, 256);
  private model: THREE.Group;
  private originals = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private whiteMat = new THREE.MeshStandardMaterial({ color: '#e4e1da', roughness: 0.9 });
  private raf = 0;
  private ready = false;
  private preset: Preset = PRESETS[0];
  private az = 35;
  private el = 45;
  maxSamples = 256;
  onStatus: (s: StudioStatus) => void = () => {};

  constructor(
    private canvas: HTMLCanvasElement,
    model: THREE.Group,
    view: StudioView,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setPixelRatio(1);

    this.camera = new THREE.PerspectiveCamera(view.fov, 16 / 9, 0.05, 5000);
    this.model = model;
    this.scene.add(model);

    this.ground = new THREE.Mesh(
      new THREE.CircleGeometry(1500, 96).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#8b9a6e', roughness: 1 }),
    );
    this.ground.position.y = -0.002;
    this.scene.add(this.ground);
    this.sun.castShadow = true;
    this.scene.add(this.sun, this.sun.target);

    this.prepareMaterials();

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = false;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.01;
    this.controls.addEventListener('change', () => this.ready && this.pt.updateCamera());
    this.setView(view);

    this.pt = new WebGLPathTracer(this.renderer);
    this.pt.tiles.set(2, 2);
    this.pt.minSamples = 1;
    this.pt.renderDelay = 0;
    this.pt.fadeDuration = 300;
    this.pt.filterGlossyFactor = 0.5;
    this.pt.dynamicLowRes = true;
    this.pt.lowResScale = 0.25;
    this.pt.bounces = 6;
    this.pt.synchronizeRenderSize = true;

    this.applyPreset(false);
  }

  /** Start: scène klaarmaken voor de path tracer, daarna renderen. */
  async start() {
    this.onStatus({ phase: 'preparing', samples: 0, maxSamples: this.maxSamples, prepare: 0 });
    // Eerst de interface even laten bijwerken, dan de scène (in één keer) voorbereiden
    await new Promise((r) => setTimeout(r, 30));
    this.pt.setScene(this.scene, this.camera);
    this.ready = true;
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      if (!this.ready) return;
      if (this.pt.samples < this.maxSamples) {
        this.pt.renderSample();
        this.onStatus({
          phase: this.pt.samples >= this.maxSamples ? 'done' : 'rendering',
          samples: Math.floor(this.pt.samples),
          maxSamples: this.maxSamples,
          prepare: 1,
        });
      }
    };
    loop();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.controls.dispose();
    this.pt.dispose();
    this.sky.dispose();
    this.renderer.dispose();
  }

  // ------------------------------------------------------------ instellingen

  setPreset(id: PresetId) {
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    this.preset = p;
    this.el = p.elevation;
    this.applyPreset(false);
    this.applyWhite();
    // Materialen en achtergrond veranderen: scène opnieuw inlezen (kost een paar ms)
    if (this.ready) this.pt.setScene(this.scene, this.camera);
  }

  /** Zonrichting (graden, 0 = vanaf de voorkant) en hoogte boven de horizon. */
  setSun(azimuth: number, elevation: number) {
    this.az = azimuth;
    this.el = elevation;
    this.applyPreset(true);
  }

  get sunAngles() {
    return { azimuth: this.az, elevation: this.el };
  }

  setQuality(samples: number) {
    this.maxSamples = samples;
    this.onStatus({ phase: this.pt.samples >= samples ? 'done' : 'rendering', samples: Math.floor(this.pt.samples), maxSamples: samples, prepare: 1 });
  }

  /** Afmeting van het plaatje in pixels. */
  setSize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.ready) this.pt.updateCamera();
  }

  setView(v: StudioView) {
    this.camera.position.set(...v.pos);
    this.controls.target.set(...v.target);
    this.camera.fov = v.fov;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    if (this.ready) this.pt.updateCamera();
  }

  getView(): StudioView {
    const p = this.camera.position;
    const t = this.controls.target;
    return { pos: [p.x, p.y, p.z], target: [t.x, t.y, t.z], fov: this.camera.fov };
  }

  /** Camera op ooghoogte (1,6 m boven de grond of de vloer waar je naar kijkt). */
  eyeLevel(floorY = 0) {
    const t = this.controls.target;
    const dy = floorY + 1.6 - this.camera.position.y;
    this.camera.position.y += dy;
    t.y = floorY + 1.5;
    this.controls.update();
    if (this.ready) this.pt.updateCamera();
  }

  setFov(fov: number) {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    if (this.ready) this.pt.updateCamera();
  }

  toBlob(): Promise<Blob> {
    return new Promise((resolve, reject) =>
      this.canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(t('Het plaatje kon niet gemaakt worden.')))), 'image/png'),
    );
  }

  // ------------------------------------------------------------ intern

  private sunDir() {
    const a = deg(this.az);
    const e = deg(this.el);
    return new THREE.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
  }

  private applyPreset(update: boolean) {
    const p = this.preset;
    const dir = this.sunDir();
    const box = new THREE.Box3().setFromObject(this.model);
    const c = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
    this.sun.color.set(p.sun);
    this.sun.intensity = p.sunIntensity;
    this.sun.visible = p.sunIntensity > 0;
    this.sun.position.copy(c).addScaledVector(dir, 50);
    this.sun.target.position.copy(c);
    (this.ground.material as THREE.MeshStandardMaterial).color.set(p.ground);
    this.renderer.toneMappingExposure = p.exposure;

    const zenith = new THREE.Color(p.zenith);
    const horizon = new THREE.Color(p.horizon);
    const ground = new THREE.Color(p.ground).multiplyScalar(0.6);
    const sunCol = new THREE.Color(p.sun);
    const d = new THREE.Vector3();
    // Steeds een nieuwe textuur: de path tracer herkent een gewijzigde textuur niet altijd
    this.sky.dispose();
    this.sky = new ProceduralEquirectTexture(512, 256);
    this.sky.generationCallback = (polar, _uv, _coord, color) => {
      d.setFromSpherical(polar);
      if (d.y >= 0) {
        color.lerpColors(horizon, zenith, Math.pow(d.y, 0.55));
        // Gloed rond de zon (alleen in de lucht, het directe licht komt van de zon zelf)
        if (p.sunIntensity > 0 && !p.plain) {
          const glow = Math.pow(Math.max(0, d.dot(dir)), 32) * 0.9 + Math.pow(Math.max(0, d.dot(dir)), 600) * 6;
          color.r += sunCol.r * glow;
          color.g += sunCol.g * glow;
          color.b += sunCol.b * glow;
        }
      } else {
        color.lerpColors(horizon, ground, Math.min(1, -d.y * 6));
      }
      color.multiplyScalar(p.skyIntensity);
    };
    this.sky.update();
    this.scene.environment = this.sky;
    this.scene.background = p.plain ? new THREE.Color(p.horizon) : this.sky;
    if (update && this.ready) {
      this.pt.updateEnvironment();
      this.pt.updateLights();
      this.pt.updateMaterials();
    }
  }

  /** Glas echt doorzichtig maken en randlijnen weghalen (die horen alleen bij het tekenen). */
  private prepareMaterials() {
    const lines: THREE.Object3D[] = [];
    this.model.traverse((o) => {
      if (o instanceof THREE.Line || o instanceof THREE.Points) lines.push(o);
      if (o instanceof THREE.Mesh) {
        o.castShadow = o.receiveShadow = true;
        const m = o.material as THREE.MeshStandardMaterial;
        if (m.transparent && m.opacity <= 0.4) {
          o.material = new THREE.MeshPhysicalMaterial({
            color: '#ffffff',
            roughness: 0.02,
            metalness: 0,
            transmission: 1,
            ior: 1.5,
            thickness: 0.01,
          });
        } else if (m.transparent && m.opacity < 1 && m.opacity > 0.4) {
          // Doorschijnende hulpvlakken worden gewoon dicht
          o.material = m.clone();
          (o.material as THREE.Material).transparent = false;
          (o.material as THREE.Material).opacity = 1;
        }
        this.originals.set(o, o.material);
      }
    });
    lines.forEach((l) => l.removeFromParent());
  }

  private applyWhite() {
    for (const [mesh, mat] of this.originals) {
      const isGlass = mat instanceof THREE.MeshPhysicalMaterial && mat.transmission > 0;
      mesh.material = this.preset.white && !isGlass ? this.whiteMat : mat;
    }
  }
}
