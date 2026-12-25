import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {clamp, lerp, smooth, wobble} from '../../../src/shared/math';
import {Stream, useOil} from '../../../src/shared/Oil';
import {metal} from '../../../src/shared/materials';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {CYL_X, cyl, Engine, Mesh} from './Engine';
import {once} from '../../../src/shared/materials';

/** Nokkenas onder een sproeibuis: de olie wordt donker, vuil en stroperig, precies op die woorden */
export const Aging: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), dark = wordFrame(t, 'dark'), dirty = wordFrame(t, 'dirty'), thick = wordFrame(t, 'thick');
  const age = (n: number) => 0.3 * smooth(10, dark - 8, n) + 0.45 * smooth(dark - 8, dark + 14, n) + 0.22 * smooth(dirty, thick + 10, n);
  const speed = (n: number) => lerp(1, 0.13, smooth(dark, thick + 12, n));
  let flow = 0, theta = 2; for (let n = 0; n < f; n++) { flow += speed(n) * 0.2; theta += lerp(0.2, 0.07, smooth(dark, thick + 12, n)); }
  const a = age(f), grime = smooth(dirty - 2, dirty + 10, f), slow = smooth(dark, thick + 12, f), u = f / t.frames;
  const look = {age: a, flow, amp: lerp(0.05, 0.13, slow), bump: lerp(0.05, 0.12, slow), scale: lerp(1.1, 1.1, slow), grime, glow: 1.4};
  const film = useOil({...look, along: 'pos', axis: [0, 0, 0], scale: 3, amp: 0.05, bump: 0.12});
  const pool = useOil({...look, along: 'pos', axis: [0.5, 0, 0], scale: 2, amp: 0.04, bump: 0.2});
  const pipe = once('sprayPipe', () => cyl(0.13, 9.4)), box = once('unitBox', () => cyl(0.5, 1));
  const cut = smooth(dirty - 5, dirty + 6, f);
  return (
    <Stage shot={{pos: [lerp(6.6, 4.9, u) - cut * 0.9 + wobble(f / 30, 1) * 0.05, lerp(7.6, 7.3, u) - cut * 0.5 + wobble(f / 30, 2) * 0.04, lerp(6.6, 5.6, u) - cut * 1.6], target: [lerp(1.7, 1.6, u), lerp(5.85, 5.75, u), 0], fov: 40, roll: 0.03 * wobble(f / 30, 6)}} fx={{aperture: 1.6, exposure: 1.12}} lights={{key: 1.1, keyPos: [6, 13, 9]}}>
      <Engine theta={theta} oil={look} oilAmount={0.6} />
      <CamFilm theta={theta} film={film} />
      <Mesh g={pipe} m={metal('steel')} p={[0, 7.25, 0.12]} />
      {CYL_X.flatMap((x) => [-0.38, 0.38].map((d) => x + d)).map((x, i) => (
        <React.Fragment key={x}>
          <Mesh g={box} m={metal('bronze')} p={[x, 7.12, 0.12]} s={[0.2, 0.22, 0.22]} r={[0, 0, Math.PI / 2]} />
          <Stream points={[[x, 7.05, 0.12], [x, 6.75, 0.12], [x, 6.3, 0.14], [x, 6.05, 0.29], [x + 0.02, 5.72, 0.3], [x + 0.02, 5.45, 0.24], [x + 0.03, 5.12, 0.22]]}
            radius={lerp(0.075, 0.1, slow)} look={{...look, flow: flow + i * 2.3}} taper={(q) => lerp(1, 0.55 + 0.75 * clamp(Math.abs(q - 0.25) * 2.2), slow > 0.5 ? 1 : Math.round(slow * 8) / 8) + (q > 0.85 ? (q - 0.85) * 5 : 0)} />
        </React.Fragment>
      ))}
      <mesh material={pool} position={[0, 5.12, -0.6]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><boxGeometry args={[9.6, 1.6, 0.1, 80, 14, 1]} /></mesh>
    </Stage>
  );
};
import {Camshaft} from './Engine';
import type * as THREE from 'three';
const CamFilm: React.FC<{theta: number; film: THREE.Material}> = ({theta, film}) => <Camshaft theta={theta} valves={false} film={film} />;
