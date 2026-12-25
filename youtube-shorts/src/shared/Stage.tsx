import {ThreeCanvas} from '@remotion/three';
import {useFrame, useThree} from '@react-three/fiber';
import React, {useMemo, useRef} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import type {V3} from './math';

export type Shot = {pos: V3; target: V3; fov?: number; roll?: number};
export type Fx = {
  focus?: number;      // scherpstelafstand; standaard het richtpunt van de camera
  aperture?: number;   // sterkte van de onscherpte
  bloom?: number; exposure?: number;
  shock?: number;      // straal van de schokgolf (0 = uit), 0..1.5
  shockAmp?: number;
  rewind?: number;     // terugspoeleffect 0..1
  flash?: number; vignette?: number; aberration?: number; saturation?: number;
};
type Lights = {key?: number; rim?: number; env?: number; keyPos?: V3; rimColor?: string};

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const BRIGHT = `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx;
void main(){ vec3 s=vec3(0.); for(int x=-1;x<=2;x++)for(int y=-1;y<=2;y++) s+=min(texture2D(tSrc,vUv+(vec2(x,y)-.5)*uPx).rgb,vec3(12.));
 s/=16.; float l=max(s.r,max(s.g,s.b)); gl_FragColor=vec4(s*smoothstep(.9,1.9,l),1.); }`;
const BLUR = `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uDir;
void main(){ vec3 s=vec3(0.); float w=0.; for(int i=-10;i<=10;i++){ float g=exp(-float(i*i)/38.); s+=texture2D(tSrc,vUv+uDir*float(i)).rgb*g; w+=g; } gl_FragColor=vec4(s/w,1.); }`;
const FINAL = `varying vec2 vUv; uniform sampler2D tSrc,tDepth,tBloom,tBloom2; uniform vec2 uRes; uniform float uNear,uFar,uFocus,uAp,uBloom,uExp,uShock,uShockAmp,uRewind,uFlash,uVig,uAb,uSat,uFrame;
float hash(vec2 p){ p=fract(p*vec2(443.897,441.423)); p+=dot(p,p.yx+19.19); return fract((p.x+p.y)*p.x); }
float lin(vec2 uv){ float d=texture2D(tDepth,uv).x; return uNear*uFar/(uFar-d*(uFar-uNear)); }
float coc(vec2 uv){ float z=lin(uv); return clamp(abs(z-uFocus)/z*uAp,0.,1.); }
// Te felle spikkels temperen zonder de kleur te verschuiven
vec3 tame(vec3 c){ return c*min(1.,3.2/max(.001,max(c.r,max(c.g,c.b)))); }
vec3 dof(vec2 uv){ float R=uRes.x*.013; float c0=coc(uv); float a0=hash(uv*uRes)*6.283; vec3 s=tame(texture2D(tSrc,uv).rgb); float w=1.;
 if(uAp>0.) for(int i=1;i<=22;i++){ float f=sqrt(float(i)/22.); float a=float(i)*2.39996+a0*.35; vec2 o=vec2(cos(a),sin(a))*f; 
  vec2 p=uv+o*R*c0/uRes; float cs=coc(p); float k=mix(cs/max(c0,.02),1.,step(c0,cs)); k=clamp(k,.05,1.); s+=tame(texture2D(tSrc,p).rgb)*k; w+=k; }
 return s/w; }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec2 uv=vUv; vec2 asp=vec2(uRes.x/uRes.y,1.); vec2 d=(uv-vec2(.5,.52))*asp; float r=length(d);
 float ring=0.; if(uShock>0.){ ring=exp(-pow((r-uShock)/.055,2.))*uShockAmp; uv-=normalize(d+1e-5)/asp*ring*.075; }
 float band=0.; if(uRewind>0.){ float ln=floor(uv.y*uRes.y/6.); float t=uFrame; band=smoothstep(.06,.0,abs(fract(uv.y*1.3+t*.13)-.5))+smoothstep(.03,.0,abs(fract(uv.y*2.1-t*.19)-.5));
  uv.x+=uRewind*((hash(vec2(ln,t))-.5)*.012+band*(hash(vec2(ln*.37,t+3.))-.3)*.14); }
 uv=clamp(uv,vec2(.001),vec2(.999));
 vec3 c=dof(uv); float ab=uAb+ring*1.6+uRewind*1.5; if(ab>0.001){ vec2 o=(uv-.5)*.012*ab; c.r=mix(c.r,texture2D(tSrc,uv+o).r,.85); c.b=mix(c.b,texture2D(tSrc,uv-o).b,.85); }
 c+=(texture2D(tBloom,uv).rgb*.6+texture2D(tBloom2,uv).rgb*.55)*uBloom; c+=ring*vec3(1.,.55,.25)*.5;
 c=aces(c*uExp); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,uSat);
 c=mix(c,c*vec3(.93,.98,1.07),(1.-l)*.5);
 c*=1.-uVig*smoothstep(.35,1.05,length((vUv-.5)*vec2(1.05,1.)*1.45));
 c+=uRewind*band*.14*hash(vec2(floor(vUv.x*220.),floor(vUv.y*uRes.y/3.)+uFrame)); c*=1.-uRewind*.12*step(.5,fract(vUv.y*uRes.y/6.));
 c=mix(c,vec3(1.,.93,.84),uFlash);
 c=pow(max(c,0.),vec3(1./2.2)); c+=(hash(vUv*uRes*.5+uFrame*1.37)-.5)*.028;
 gl_FragColor=vec4(c,1.); }`;

const makeEnv = (gl: THREE.WebGLRenderer, rim: string) => {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0.012, 0.014, 0.018);
  const box = (color: string, power: number, w: number, h: number, p: V3) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide}));
    m.position.set(...p); m.lookAt(0, 0, 0); s.add(m);
  };
  box('#ffffff', 9, 7, 3.5, [1, 9, 4]);
  box('#dfe9ff', 5, 1.6, 9, [-8, 2, 6]);
  box('#dfe9ff', 2.6, 1, 8, [5, 1, 9]);
  box('#e8eefc', 0.75, 9, 6, [-1, 4.5, 9]); // groot, zacht vlak vóór het onderwerp: licht de snijvlakken op
  box(rim, 7, 1.4, 9, [8, 2, -5]);
  box(rim, 5, 1.4, 8, [-8, 0, -6]);
  box(rim, 1.6, 9, 2, [0, -8, 3]);
  const p = new THREE.PMREMGenerator(gl), t = p.fromScene(s, 0.02).texture;
  p.dispose();
  return t;
};

const Rig: React.FC<{shot: Shot; fx: Fx; lights: Lights; frame: number}> = ({shot, fx, lights, frame}) => {
  const {gl, scene} = useThree();
  const env = useMemo(() => makeEnv(gl, lights.rimColor ?? '#ff6a14'), [gl, lights.rimColor]);
  const pipe = useMemo(() => {
    const mat = (f: string, u: Record<string, unknown>) => new THREE.ShaderMaterial({vertexShader: VERT, fragmentShader: f, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: Object.fromEntries(Object.entries(u).map(([k, value]) => [k, {value}]))});
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
    return {quad, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
      bright: mat(BRIGHT, {tSrc: null, uPx: new THREE.Vector2()}), blur: mat(BLUR, {tSrc: null, uDir: new THREE.Vector2()}),
      final: mat(FINAL, {tSrc: null, tDepth: null, tBloom: null, tBloom2: null, uRes: new THREE.Vector2(), uNear: 0, uFar: 0, uFocus: 0, uAp: 0, uBloom: 0, uExp: 1, uShock: 0, uShockAmp: 0, uRewind: 0, uFlash: 0, uVig: 0, uAb: 0, uSat: 1, uFrame: 0}),
      rt: null as null | {main: THREE.WebGLRenderTarget; b: THREE.WebGLRenderTarget[]}};
  }, []);
  scene.environment = env;
  scene.environmentIntensity = lights.env ?? 1;
  scene.background = useMemo(() => new THREE.Color('#050608'), []);
  const latest = useRef({shot, fx, frame});
  latest.current = {shot, fx, frame};

  // Geen klok: dit tekent alleen het huidige frame, met de camera uit de props.
  useFrame(({camera}) => {
    const {shot: s, fx: f, frame: fr} = latest.current;
    const cam = camera as THREE.PerspectiveCamera;
    cam.position.set(...s.pos); cam.up.set(0, 1, 0); cam.lookAt(...s.target); cam.rotateZ(s.roll ?? 0);
    cam.fov = s.fov ?? 32; cam.near = 0.05; cam.far = 80; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const size = gl.getDrawingBufferSize(new THREE.Vector2());
    if (!pipe.rt || pipe.rt.main.width !== size.x || pipe.rt.main.height !== size.y) {
      const o = {type: THREE.HalfFloatType, depthBuffer: false};
      const main = new THREE.WebGLRenderTarget(size.x, size.y, {type: THREE.HalfFloatType, samples: 4});
      main.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType);
      const q = (k: number) => new THREE.WebGLRenderTarget(Math.ceil(size.x / k), Math.ceil(size.y / k), o);
      pipe.rt = {main, b: [q(4), q(4), q(12), q(12)]};
    }
    const {main, b} = pipe.rt;
    gl.toneMapping = THREE.NoToneMapping;
    gl.setRenderTarget(main); gl.clear(); gl.render(scene, cam);
    const pass = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, src?: THREE.Texture) => {
      if (src) m.uniforms.tSrc.value = src;
      pipe.quad.material = m; gl.setRenderTarget(to); gl.render(pipe.quad, pipe.cam);
    };
    pipe.bright.uniforms.uPx.value.set(1 / size.x, 1 / size.y);
    pass(pipe.bright, b[0], main.texture);
    const blur = (from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, x: number, y: number) => { pipe.blur.uniforms.uDir.value.set(x / from.width, y / from.height); pass(pipe.blur, to, from.texture); };
    blur(b[0], b[1], 1, 0); blur(b[1], b[0], 0, 1); blur(b[0], b[2], 3, 0); blur(b[2], b[3], 0, 1);
    const u = pipe.final.uniforms;
    u.tDepth.value = main.depthTexture; u.tBloom.value = b[0].texture; u.tBloom2.value = b[3].texture; u.uRes.value.copy(size);
    u.uNear.value = cam.near; u.uFar.value = cam.far;
    u.uFocus.value = f.focus ?? new THREE.Vector3(...s.pos).distanceTo(new THREE.Vector3(...s.target));
    u.uAp.value = f.aperture ?? 1; u.uBloom.value = f.bloom ?? 0.55; u.uExp.value = f.exposure ?? 1; u.uShock.value = f.shock ?? 0; u.uShockAmp.value = f.shockAmp ?? 1;
    u.uRewind.value = f.rewind ?? 0; u.uFlash.value = f.flash ?? 0; u.uVig.value = f.vignette ?? 0.6; u.uAb.value = f.aberration ?? 0.12; u.uSat.value = f.saturation ?? 1.08; u.uFrame.value = fr % 997;
    pass(pipe.final, null, main.texture);
  }, 1);

  const rim = lights.rim ?? 1, kp = lights.keyPos ?? [5, 10, 8];
  return (
    <>
      <spotLight position={kp} intensity={420 * (lights.key ?? 1)} angle={0.7} penumbra={0.8} decay={2} color="#fff3e4" castShadow
        shadow-mapSize={[1536, 1536]} shadow-bias={-0.0006} shadow-normalBias={0.03} shadow-camera-near={2} shadow-camera-far={40} />
      <directionalLight position={[-7, 2.5, -8]} intensity={1.3 * rim} color={lights.rimColor ?? '#ff6a14'} />
      <directionalLight position={[9, 1.5, -5]} intensity={1.6 * rim} color={lights.rimColor ?? '#ff6a14'} />
    </>
  );
};

/** Donkere studio met oranje randlicht, omgevingsreflecties, scherptediepte en gloed */
export const Stage: React.FC<{shot: Shot; fx?: Fx; lights?: Lights; children: React.ReactNode}> = ({shot, fx = {}, lights = {}, children}) => {
  const {width, height} = useVideoConfig();
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{backgroundColor: '#050608'}}>
      <ThreeCanvas width={width} height={height} dpr={typeof window === 'undefined' ? 1 : window.devicePixelRatio} shadows gl={{antialias: false}}>
        <Rig shot={shot} fx={fx} lights={lights} frame={frame} />
        {children}
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
