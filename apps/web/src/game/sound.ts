import type { Sound } from './ear.ts';

/** A note: its pitch in Hz, or one it slides to from another; when it starts and how long it rings, in seconds. */
interface Note {
  hz: number;
  from?: number;
  at?: number;
  rings: number;
  loud?: number;
  wave?: OscillatorType;
}

const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const C6 = 1046.5;
const E6 = 1318.5;
const G6 = 1568;

/** Every sound is made here, from a few notes like those of a small wooden xylophone. */
const SOUNDS: Record<Sound, readonly Note[]> = {
  road: [{ hz: 330, from: 420, rings: 0.07, loud: 0.5 }],
  build: [{ hz: 262, from: 180, rings: 0.12 }, { hz: 392, at: 0.07, rings: 0.18 }],
  demolish: [{ hz: 130, from: 300, rings: 0.16, loud: 0.8 }],
  choose: [{ hz: G5, rings: 0.12, loud: 0.6 }, { hz: C6, at: 0.06, rings: 0.18, loud: 0.6 }],
  refused: [{ hz: 196, rings: 0.12, wave: 'square', loud: 0.25 }, { hz: 165, at: 0.11, rings: 0.2, wave: 'square', loud: 0.25 }],
  altar: [{ hz: C5, rings: 0.4 }, { hz: E5, at: 0.1, rings: 0.4 }, { hz: G5, at: 0.2, rings: 0.4 }, { hz: C6, at: 0.3, rings: 0.8 }],
  win: [
    { hz: C5, rings: 0.3 }, { hz: C5, at: 0.18, rings: 0.3 }, { hz: G5, at: 0.36, rings: 0.4 }, { hz: E5, at: 0.6, rings: 0.4 }, { hz: G5, at: 0.8, rings: 0.4 },
    { hz: C6, at: 1.05, rings: 1.6 }, { hz: E6, at: 1.05, rings: 1.6, loud: 0.6 }, { hz: G6, at: 1.05, rings: 1.6, loud: 0.4 },
  ],
  ping: [{ hz: E6, rings: 0.25 }, { hz: E6, at: 0.14, rings: 0.35 }],
  message: [{ hz: G5, rings: 0.14, loud: 0.8 }, { hz: E6, at: 0.09, rings: 0.3, loud: 0.8 }],
  dawn: [{ hz: E5, rings: 0.6, loud: 0.25 }, { hz: G5, at: 0.2, rings: 0.9, loud: 0.25 }],
};

const VOLUME = 0.16;
/** The same sound isn't repeated faster than this: a drag lays many tiles. */
const AGAIN_MS = 45;
const KEY = 'groundhog.muted';

export const isMuted = () => localStorage.getItem(KEY) !== null;
export function setMuted(muted: boolean) {
  if (muted) localStorage.setItem(KEY, 'yes');
  else localStorage.removeItem(KEY);
}

let speaker: AudioContext | null = null;
const last = new Map<Sound, number>();

export function play(sound: Sound) {
  // Browsers let a page be heard only once the player has clicked or typed something.
  if (isMuted() || !navigator.userActivation?.hasBeenActive) return;
  const now = performance.now();
  if (now - (last.get(sound) ?? -Infinity) < AGAIN_MS) return;
  last.set(sound, now);
  speaker ??= new AudioContext();
  // A page that was in the background may have been silenced.
  if (speaker.state !== 'running') void speaker.resume();
  for (const note of SOUNDS[sound]) ring(speaker, note);
}

function ring(ctx: AudioContext, { hz, from, at = 0, rings, loud = 1, wave = 'triangle' }: Note) {
  const start = ctx.currentTime + at;
  const end = start + rings;
  const tone = new OscillatorNode(ctx, { type: wave, frequency: from ?? hz });
  if (from) tone.frequency.exponentialRampToValueAtTime(hz, end);
  // Struck, then dying away.
  const gain = new GainNode(ctx, { gain: 0 });
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(VOLUME * loud, start + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  tone.connect(gain).connect(ctx.destination);
  tone.start(start);
  tone.stop(end);
}
