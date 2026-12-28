import React from 'react';
import {Composition, continueRender, delayRender, staticFile} from 'remotion';
import {EngineOil} from '../videos/engine-oil';
import {Brakes} from '../videos/brakes';
import {RedButton} from '../videos/red-button';
import redButton from '../videos/red-button/timing.json';
import {EasyObby} from '../videos/easy-obby';
import easyObby from '../videos/easy-obby/timing.json';
import {VoidVideo} from '../videos/void';
import voidTiming from '../videos/void/timing.json';
import {RealPhysics} from '../videos/real-physics';
import realPhysics from '../videos/real-physics/timing.json';
import {Tires} from '../videos/tires';
import tires from '../videos/tires/timing.json';
import {Coolant} from '../videos/coolant';
import coolant from '../videos/coolant/timing.json';
import brakes from '../videos/brakes/timing.json';
import engineOil from '../videos/engine-oil/timing.json';
import {FONT} from './shared/Subtitles';

const wait = delayRender('Lettertype laden');
new FontFace(FONT, `url(${staticFile('fonts/anton.woff2')})`).load().then((f) => { document.fonts.add(f); continueRender(wait); });

// Nieuwe video? Voeg hier één regel toe: naam, component en tijden.
const VIDEOS = [{id: 'engine-oil', component: EngineOil, timing: engineOil}, {id: 'brakes', component: Brakes, timing: brakes}, {id: 'coolant', component: Coolant, timing: coolant}, {id: 'tires', component: Tires, timing: tires}, {id: 'real-physics', component: RealPhysics, timing: realPhysics}, {id: 'void', component: VoidVideo, timing: voidTiming}, {id: 'easy-obby', component: EasyObby, timing: easyObby}, {id: 'red-button', component: RedButton, timing: redButton}];

export const Root: React.FC = () => (
  <>{VIDEOS.map((v) => <Composition key={v.id} id={v.id} component={v.component} width={1080} height={1920} fps={v.timing.fps} durationInFrames={v.timing.totalFrames} />)}</>
);
