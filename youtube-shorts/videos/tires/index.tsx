import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame} from 'remotion';
import {FONT, SAFE, Subtitles} from '../../src/shared/Subtitles';
import type {SceneTiming} from '../../src/shared/timing';
import timing from './timing.json';
import script from './script.json';
import {Hook} from './scenes/1-Hook';
import {Patch} from './scenes/2-Patch';
import {Low} from './scenes/3-Low';
import {Heat} from './scenes/4-Heat';
import {Peel} from './scenes/5-Peel';
import {Bump} from './scenes/6-Bump';

export type SceneProps = {t: SceneTiming};
const SCENES: Record<string, React.FC<SceneProps>> = {hook: Hook, patch: Patch, low: Low, heat: Heat, peel: Peel, bump: Bump};
const Title: React.FC<{text: string}> = ({text}) => {
  const f = useCurrentFrame(), s = 1 + 0.12 * Math.exp(-f / 2.2);
  return <div style={{position: 'absolute', top: 225, left: SAFE.left, width: SAFE.width, textAlign: 'center', transform: `scale(${s})`}}><span style={{fontFamily: FONT, fontSize: 184, lineHeight: 1, color: '#fff', background: '#5b2fd6', padding: '14px 40px 20px', display: 'inline-block', whiteSpace: 'nowrap', boxShadow: '0 18px 60px rgba(0,0,0,.6)'}}>{text}</span></div>;
};
export const Tires: React.FC = () => (
  <AbsoluteFill style={{backgroundColor: '#050608'}}>
    {timing.scenes.map((t, i) => { const Scene = SCENES[t.id], text = (script.scenes[i] as {tekstInBeeld?: string}).tekstInBeeld;
      return <Sequence key={t.id} name={t.id} from={t.from} durationInFrames={t.frames}><Scene t={t} />{text && <Title text={text} />}</Sequence>; })}
    <Subtitles scenes={timing.scenes} fps={timing.fps} />
    <Audio src={staticFile('tires/mix.wav')} />
  </AbsoluteFill>
);
