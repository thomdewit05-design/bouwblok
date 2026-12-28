import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame} from 'remotion';
import {FONT, SAFE, Subtitles} from '../../src/shared/Subtitles';
import type {SceneTiming} from '../../src/shared/timing';
import timing from './timing.json';
import script from './script.json';
import * as S from './scenes/Scenes';

export type SceneProps = {t: SceneTiming};
const SCENES: Record<string, React.FC<SceneProps>> = {hook: S.Hook, free: S.Free, trap: S.Trap, nice: S.Nice, walk: S.Walk, okay: S.Okay, alone: S.Alone, what: S.What, press: S.Press, did: S.Did, no: S.No, rain: S.Rain, fair: S.Fair, again: S.Again};
// Elke spreker heeft een eigen kleur in de ondertitels
const COLOR = Object.fromEntries(script.scenes.map((s) => [s.id, s.stem.naam === 'am_eric' ? '#4dff9d' : '#ff8a1f']));
const Title: React.FC<{text: string}> = ({text}) => {
  const f = useCurrentFrame(), s = 1 + 0.12 * Math.exp(-f / 2.2);
  return <div style={{position: 'absolute', top: 225, left: SAFE.left, width: SAFE.width, textAlign: 'center', transform: `scale(${s})`}}><span style={{fontFamily: FONT, fontSize: 160, lineHeight: 1, color: '#fff', background: '#e0143c', padding: '14px 40px 20px', display: 'inline-block', whiteSpace: 'nowrap', boxShadow: '0 18px 60px rgba(0,0,0,.6)'}}>{text}</span></div>;
};
export const RedButton: React.FC = () => (
  <AbsoluteFill style={{backgroundColor: '#050608'}}>
    {timing.scenes.map((t, i) => { const Scene = SCENES[t.id], text = (script.scenes[i] as {tekstInBeeld?: string}).tekstInBeeld;
      return <Sequence key={t.id} name={t.id} from={t.from} durationInFrames={t.frames}><Scene t={t} />{text && <Title text={text} />}</Sequence>; })}
    <Subtitles scenes={timing.scenes} fps={timing.fps} highlight={COLOR} />
    <Audio src={staticFile('red-button/mix.wav')} />
  </AbsoluteFill>
);
