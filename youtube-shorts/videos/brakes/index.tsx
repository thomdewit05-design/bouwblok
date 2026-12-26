import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame} from 'remotion';
import {FONT, SAFE, Subtitles} from '../../src/shared/Subtitles';
import type {SceneTiming} from '../../src/shared/timing';
import timing from './timing.json';
import script from './script.json';
import {Hook} from './scenes/1-Hook';
import {Pads} from './scenes/2-Pads';
import {Wear} from './scenes/3-Wear';
import {Steel} from './scenes/4-Steel';
import {Boil} from './scenes/5-Boil';
import {Floor} from './scenes/6-Floor';

export type SceneProps = {t: SceneTiming};
const SCENES: Record<string, React.FC<SceneProps>> = {hook: Hook, pads: Pads, wear: Wear, steel: Steel, boil: Boil, floor: Floor};
const Title: React.FC<{text: string}> = ({text}) => {
  const f = useCurrentFrame(), s = 1 + 0.12 * Math.exp(-f / 2.2);
  return <div style={{position: 'absolute', top: 225, left: SAFE.left, width: SAFE.width, textAlign: 'center', transform: `scale(${s})`}}><span style={{fontFamily: FONT, fontSize: 172, lineHeight: 1, color: '#fff', background: '#d3200f', padding: '14px 40px 20px', display: 'inline-block', whiteSpace: 'nowrap', boxShadow: '0 18px 60px rgba(0,0,0,.6)'}}>{text}</span></div>;
};
export const Brakes: React.FC = () => (
  <AbsoluteFill style={{backgroundColor: '#050608'}}>
    {timing.scenes.map((t, i) => { const Scene = SCENES[t.id], text = (script.scenes[i] as {tekstInBeeld?: string}).tekstInBeeld;
      return <Sequence key={t.id} name={t.id} from={t.from} durationInFrames={t.frames}><Scene t={t} />{text && <Title text={text} />}</Sequence>; })}
    <Subtitles scenes={timing.scenes} fps={timing.fps} />
    <Audio src={staticFile('brakes/mix.wav')} />
  </AbsoluteFill>
);
