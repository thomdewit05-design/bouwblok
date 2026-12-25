import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame} from 'remotion';
import {SAFE, FONT, Subtitles} from '../../src/shared/Subtitles';
import type {SceneTiming} from '../../src/shared/timing';
import timing from './timing.json';
import script from './script.json';
import {Hook} from './scenes/1-Hook';
import {Fresh} from './scenes/2-Fresh';
import {Aging} from './scenes/3-Aging';
import {Sludge} from './scenes/4-Sludge';
import {Grind} from './scenes/5-Grind';
import {Seize} from './scenes/6-Seize';

export type SceneProps = {t: SceneTiming};
const SCENES: Record<string, React.FC<SceneProps>> = {hook: Hook, fresh: Fresh, aging: Aging, sludge: Sludge, grind: Grind, seize: Seize};

const Title: React.FC<{text: string}> = ({text}) => {
  const f = useCurrentFrame(), s = 1 + 0.13 * Math.exp(-f / 2.2);
  return (
    <div style={{position: 'absolute', top: 235, left: SAFE.left, width: SAFE.width, textAlign: 'center', transform: `scale(${s}) rotate(-2deg)`}}>
      <span style={{fontFamily: FONT, fontSize: 138, lineHeight: 1, color: '#0b0b0d', background: '#ff8a1f', padding: '14px 34px 18px', display: 'inline-block', whiteSpace: 'nowrap', boxShadow: '0 18px 60px rgba(0,0,0,.6)'}}>{text}</span>
    </div>
  );
};

export const EngineOil: React.FC = () => (
  <AbsoluteFill style={{backgroundColor: '#050608'}}>
    {timing.scenes.map((t, i) => {
      const Scene = SCENES[t.id], text = (script.scenes[i] as {tekstInBeeld?: string}).tekstInBeeld;
      return (
        <Sequence key={t.id} name={t.id} from={t.from} durationInFrames={t.frames}>
          <Scene t={t} />
          {text && <Title text={text} />}
        </Sequence>
      );
    })}
    <Subtitles scenes={timing.scenes} fps={timing.fps} />
    <Audio src={staticFile('engine-oil/mix.wav')} />
  </AbsoluteFill>
);
