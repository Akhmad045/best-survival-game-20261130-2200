// The clock: one day is DAY_LENGTH seconds long, split into dawn, day, dusk and night.
// Pure arithmetic over elapsed seconds, so node tests can drive it with no browser.
import { DAY_LENGTH } from './config.js';

export const PHASE_DAWN = 'dawn';
export const PHASE_DAY = 'day';
export const PHASE_DUSK = 'dusk';
export const PHASE_NIGHT = 'night';

/** Seconds each phase lasts, in day order. */
const PHASES = [
  { phase: PHASE_DAWN, seconds: 15 },
  { phase: PHASE_DAY, seconds: 75 },
  { phase: PHASE_DUSK, seconds: 15 },
  { phase: PHASE_NIGHT, seconds: 45 },
];

/**
 * The clock for `elapsed` seconds of play: day number (1-based), phase, how far into
 * the phase (0..1), and daylight (1 at noon, 0 in deep night) for the renderer.
 */
export function clockAt(elapsed) {
  const day = Math.floor(elapsed / DAY_LENGTH) + 1;
  let t = elapsed % DAY_LENGTH;
  for (const entry of PHASES) {
    if (t < entry.seconds) {
      const into = t / entry.seconds;
      let daylight;
      if (entry.phase === PHASE_DAWN) daylight = 0.25 + 0.75 * into;
      else if (entry.phase === PHASE_DAY) daylight = 1;
      else if (entry.phase === PHASE_DUSK) daylight = 1 - 0.9 * into;
      else daylight = 0.1 - 0.1 * Math.min(1, into * 2);
      return { day, phase: entry.phase, into, daylight };
    }
    t -= entry.seconds;
  }
  return { day, phase: PHASE_NIGHT, into: 1, daylight: 0 };
}

/** True while the sun is up (dawn, day or dusk). */
export function isDaytime(elapsed) {
  return clockAt(elapsed).phase !== PHASE_NIGHT;
}
