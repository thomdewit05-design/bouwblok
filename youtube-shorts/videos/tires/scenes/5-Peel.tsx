import React, {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Stage} from '../../../src/shared/Stage';
import {hash, jitter, lerp, smooth} from '../../../src/shared/math';
import {Droplets, Smoke} from '../../../src/shared/Particles';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {NIGHT, SPEED} from './common';
import {Rim, Tire} from './Tire';

/** Boven op de band: het loopvlak komt los van de staalgordels en bolt op */
export const Peel: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), a = wordFrame(t, 'rubber'), go = wordFrame(t, 'go'), belts = wordFrame(t, 'steel'), u = f / t.frames;
  const open = 0.16 * smooth(a - 4, go, f) + 0.5 * smooth(go - 2, t.frames - 4, f), amp = Math.round((open + 0.02 * jitter(f, 9) * smooth(go, go + 8, f)) * 100) / 100, wide = lerp(0.35, 0.75, smooth(go, t.frames, f));
  const crumb = useMemo(() => new THREE.MeshStandardMaterial({color: '#1c1c21', roughness: 0.9}), []), k = 0.008 + 0.02 * smooth(go, t.frames, f), v = smooth(belts - 10, t.frames, f);
  return (
    <Stage shot={{pos: [lerp(-2.6, 2.9, smooth(0, 1, u)) + jitter(f, 1) * k, lerp(5.5, 5.35, v) + jitter(f, 2) * k, lerp(6.8, 6.0, u)], target: [0, lerp(3.1, 3.3, v), -0.2], fov: 42, roll: lerp(-0.05, 0.05, u)}} fx={{aperture: 1, bloom: 0.62}} lights={NIGHT}>
      <Rim roll={0} cut /><Tire H={99} roll={(f * SPEED * 0.35) / 4.3} cut capAt={Math.PI} heat={0.56} sep={(phi) => amp * Math.exp(-(((phi - Math.PI) / wide) ** 2))} sepKey={amp + wide * 10} />
      <pointLight position={[0, 4.35, 0.35]} intensity={5 * smooth(a, go + 10, f)} decay={2} color="#ff7a30" />
      <Droplets frame={f} origin={(s) => [(hash(s) - 0.5) * 2.4, 4.2 + 0.2 * open, 0.02]} dir={(s) => [(hash(s) - 0.5) * 1.2, 0.35 + hash(s + 1) * 0.6, 0.8]} material={crumb} speed={3.2 * smooth(a, go, f) + 0.01} rate={3} life={18} size={0.05 * smooth(a, go, f)} />
      <Smoke t={f / 30 + 2} sources={[[-0.8, 4.3, 0.1], [0.8, 4.3, 0.1]]} amount={0.5 * smooth(a, go + 10, f)} count={24} size={0.8} rise={1.1} life={1.3} color="#9a93a8" />
    </Stage>
  );
};
