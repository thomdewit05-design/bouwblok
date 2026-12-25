export type Word = {text: string; start: number; end: number};
export type SceneTiming = {id: string; from: number; frames: number; voiceStart: number; voiceEnd: number; words: Word[]};
export type Timing = {fps: number; totalFrames: number; scenes: SceneTiming[]};
/** Frame binnen de scène waarop een woord begint, zodat beeld en stem samenvallen */
export const wordFrame = (s: SceneTiming, word: string, nth = 0) => {
  const w = s.words.filter((x) => x.text.toLowerCase().replace(/[^a-z0-9']/g, '') === word)[nth];
  if (!w) throw new Error(`Woord "${word}" staat niet in scène "${s.id}"`);
  return Math.round(w.start * 30) - s.from;
};
