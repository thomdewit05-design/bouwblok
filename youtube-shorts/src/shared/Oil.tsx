import React, {useMemo} from 'react';
import * as THREE from 'three';
import {clamp, lerp, type V3} from './math';
import {NOISE} from './noise.glsl';

export type OilLook = {
  age: number;      // 0 = goudkleurig en vers, 1 = bijna zwart
  flow: number;     // afgelegde weg van de stroom (niet de tijd, zodat de olie kan vertragen)
  amp?: number;     // hoe bobbelig het oppervlak is
  bump?: number; scale?: number; grime?: number; opacity?: number; along?: 'uv' | 'pos'; axis?: V3; glow?: number;
  color?: string;    // eigen kleur, bijvoorbeeld voor remvloeistof
  dull?: boolean;   // doffe, uitgewerkte olie zonder spiegeling
};
export const oilColor = (age: number) => {
  const a = new THREE.Color('#c4640a'), b = new THREE.Color('#5a2203'), c = new THREE.Color('#0d0603');
  return age < 0.5 ? a.lerp(b, age * 2) : b.lerp(c, age * 2 - 1);
};
/** Glanzende olie met doorschijnende randen; past op elke geometrie */
export const useOil = (o: OilLook) => {
  const mat = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({metalness: 0, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04, ior: 1.47, transparent: true});
    const u = {uFlow: {value: 0}, uAmp: {value: 0}, uBump: {value: 0}, uScale: {value: 1}, uGrime: {value: 0}, uGlow: {value: new THREE.Color()}, uAxis: {value: new THREE.Vector3()}, uUv: {value: 1}};
    m.userData.u = u;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${NOISE}\nuniform float uFlow,uAmp,uScale,uUv; uniform vec3 uAxis; varying vec3 vOil;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vOil = uUv>.5 ? vec3(uv.x*uScale*6.-uFlow, normal.y*.8+uv.y*0., normal.z*.8) : position*uScale-uAxis*uFlow;
          transformed += normal*(n_fbm(vOil)-.5)*uAmp;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}\nuniform float uBump,uGrime; uniform vec3 uGlow; varying vec3 vOil;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { float h=n_fbm(vOil*1.7)*uBump; vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal), r2=cross(normal,sx);
            float det=dot(sx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); normal=normalize(abs(det)*normal-g); }`)
        .replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal = normal;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { float nv=abs(dot(normalize(vViewPosition),normal)); float th=n_fbm(vOil*.9+4.); 
            totalEmissiveRadiance += uGlow*(.12+1.5*pow(1.-nv,2.2)+.75*smoothstep(.45,.8,th));
            float sp=smoothstep(.66,.72,n_v(vOil*7.+11.))*uGrime; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.006,.004,.003),sp); totalEmissiveRadiance*=1.-sp; }`);
    };
    return m;
  }, []);
  const c = o.color ? new THREE.Color(o.color) : oilColor(o.age), u = mat.userData.u;
  mat.color.copy(c); mat.clearcoat = o.dull ? 0.12 : lerp(1, 0.55, o.age); mat.specularIntensity = o.dull ? 0.25 : 1; mat.roughness = lerp(0.06, 0.38, o.age); mat.opacity = o.opacity ?? 1; mat.envMapIntensity = lerp(1.5, 0.45, o.age ** 2);
  u.uFlow.value = o.flow; u.uAmp.value = o.amp ?? 0.05; u.uBump.value = o.bump ?? 0.05; u.uScale.value = o.scale ?? 1; u.uGrime.value = o.grime ?? 0;
  u.uGlow.value.copy(c).multiplyScalar((o.glow ?? 1) * lerp(0.75, 0.05, clamp(o.age * 1.3)));
  u.uAxis.value.set(...(o.axis ?? [0, -1, 0])); u.uUv.value = o.along === 'pos' ? 0 : 1;
  return mat;
};
/** Straal olie langs een lijn door punten */
export const Stream: React.FC<{points: V3[]; radius: number; look: OilLook; taper?: (u: number) => number; seg?: number}> = ({points, radius, look, taper, seg = 90}) => {
  const mat = useOil(look);
  const key = JSON.stringify(points) + radius + (taper ? [0, 0.25, 0.5, 0.75, 1].map(taper).join() : '');
  const geo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const g = new THREE.TubeGeometry(curve, seg, radius, 18, false);
    if (taper) {
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
      for (let i = 0; i < P.count; i++) { const k = (taper(U.getX(i)) - 1) * radius; P.setXYZ(i, P.getX(i) + N.getX(i) * k, P.getY(i) + N.getY(i) * k, P.getZ(i) + N.getZ(i) * k); }
    }
    return g;
  // eslint-disable-next-line
  }, [key]);
  React.useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={mat} castShadow frustumCulled={false} />;
};
