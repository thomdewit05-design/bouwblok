import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import type {SceneTiming, Word} from './timing';

/** Verdeelt een scène in groepjes van 2 tot 4 woorden, het liefst op leestekens */
export const chunkWords = (words: Word[]): Word[][] => {
  const phrases: Word[][] = [[]];
  words.forEach((w) => { phrases.at(-1)!.push(w); if (/[.,!?]$/.test(w.text)) phrases.push([]); });
  const parts = phrases.filter((p) => p.length), out: Word[][] = [];
  parts.forEach((p) => {
    if (p.length === 1 && out.length && out.at(-1)!.length < 4) { out.at(-1)!.push(p[0]); return; }
    const n = Math.ceil(p.length / (p.length === 4 ? 4 : 3)); let i = 0;
    for (let k = 0; k < n; k++) { const take = Math.ceil((p.length - i) / (n - k)); out.push(p.slice(i, i + take)); i += take; }
  });
  return out;
};
const OUTLINE = Array.from({length: 24}, (_, i) => { const a = (i / 24) * Math.PI * 2; return `${(Math.cos(a) * 9).toFixed(1)}px ${(Math.sin(a) * 9).toFixed(1)}px 0 #0a0a0c`; }).join(',') + ',0 14px 34px rgba(0,0,0,.85)';
export const FONT = 'Anton';
/** Veilige zone: links 5%, rechts 15% en onderaan 25% vrij */
export const SAFE = {left: 54, width: 864};

export const Subtitles: React.FC<{scenes: SceneTiming[]; fps: number; top?: number; highlight?: Record<string, string>}> = ({scenes, fps, top = 1050, highlight}) => {
  const frame = useCurrentFrame(), t = (frame + 0.5) / fps;
  for (const s of scenes) {
    const chunks = chunkWords(s.words);
    for (let c = 0; c < chunks.length; c++) {
      const ch = chunks[c], a = ch[0].start, next = chunks[c + 1]?.[0].start ?? Infinity, b = Math.min(ch.at(-1)!.end + 0.25, next, (s.from + s.frames) / fps);
      if (t < a || t >= b) continue;
      const age = (t - a) * fps, size = Math.min(108, SAFE.width / (ch.reduce((n, w) => n + w.text.length + 0.75, 0) * 0.47)), pop = 1 + 0.12 * Math.exp(-age / 1.6);
      return (
        <AbsoluteFill>
          <div style={{position: 'absolute', top, left: SAFE.left, width: SAFE.width, textAlign: 'center', transform: `scale(${pop})`, fontFamily: FONT, fontSize: size, whiteSpace: 'nowrap', lineHeight: 1.16, textTransform: 'uppercase', letterSpacing: 1, color: '#fff', textShadow: OUTLINE}}>
            {ch.map((w, i) => {
              const on = t >= w.start && (i === ch.length - 1 || t < ch[i + 1].start);
              return <React.Fragment key={i}>{i ? ' ' : ''}<span style={{color: on ? highlight?.[s.id] ?? '#ff8a1f' : '#fff', display: 'inline-block', margin: '0 7px'}}>{w.text.replace(/^\.+|[.,]+$/g, '')}</span></React.Fragment>;
            })}
          </div>
        </AbsoluteFill>
      );
    }
  }
  return null;
};
