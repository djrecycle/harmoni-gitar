import { MAX_FRET, TUNING } from "./musicxml";

/*
 * Pitches for the score editor: notes are written by pitch (on the staff, the piano or the letter keys) and the
 * editor picks where on the guitar they are played. MIDI numbers are sounding pitch (guitar sounds an octave
 * below the written treble clef).
 */

/** Lowest and highest note of the guitar: open string 6 and string 1 at the last fret. */
export const LOWEST = TUNING[5];
export const HIGHEST = TUNING[0] + MAX_FRET;

const SHARP = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const FLAT = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
/** Letters (C = 0 … B = 6) that get a sharp / flat, in key-signature order. */
const SHARPS = [3, 0, 4, 1, 5, 2, 6];
const FLATS = [6, 2, 5, 1, 4, 0, 3];

/** Pitch name, e.g. 64 -> "E4". */
export function noteName(midi: number, flats: boolean) {
  return `${(flats ? FLAT : SHARP)[midi % 12]}${Math.floor(midi / 12) - 1}`;
}

export const midiAt = (string: number, fret: number) => TUNING[string - 1] + fret;

/**
 * MIDI pitch of a diatonic step (letter C = 0 … B = 6, plus 7 per octave; C4 = 28) with the key signature's
 * sharps or flats applied (key: −7 … 7).
 */
export function diatonicToMidi(step: number, key: number) {
  const letter = ((step % 7) + 7) % 7;
  const octave = Math.floor(step / 7);
  const alter = key > 0 && SHARPS.slice(0, key).includes(letter) ? 1 : key < 0 && FLATS.slice(0, -key).includes(letter) ? -1 : 0;
  return (octave + 1) * 12 + LETTER_PC[letter] + alter;
}

/**
 * Staff position (in steps from the top line, 2 steps per line, down = positive) -> sounding pitch, for the
 * guitar's treble clef with the 8 below. The top line is written F5 = sounding F4 (diatonic step 31).
 */
export const staffStepToMidi = (steps: number, key: number) => diatonicToMidi(31 - steps, key);

/** Every place on the guitar where a pitch can be played. */
export function positions(midi: number): { string: number; fret: number }[] {
  const out: { string: number; fret: number }[] = [];
  for (let s = 1; s <= 6; s++) {
    const f = midi - TUNING[s - 1];
    if (f >= 0 && f <= MAX_FRET) out.push({ string: s, fret: f });
  }
  return out;
}

/**
 * Where to play a pitch: near the hand position of the previous note. Below fret 5 (first position) the lowest
 * fret wins, so open strings are used as in the module's first lessons; higher up the fret closest to the
 * previous one wins and open strings are avoided. Strings in `avoid` (already used in the chord) are skipped.
 */
export function choosePosition(midi: number, prevFret: number | null, avoid: Set<number> = new Set()) {
  const cands = positions(midi).filter((p) => !avoid.has(p.string));
  if (!cands.length) return null;
  const high = prevFret !== null && prevFret >= 5;
  const cost = (p: { fret: number }) => (high ? (p.fret === 0 ? 100 : Math.abs(p.fret - prevFret)) : p.fret);
  return cands.reduce((a, b) => (cost(b) < cost(a) ? b : a));
}

/** The letter typed (a–g), in the octave closest to the previous note, inside the guitar's range. */
export function letterToMidi(letter: string, key: number, prevMidi: number | null) {
  const l = "cdefgab".indexOf(letter.toLowerCase());
  if (l < 0) return null;
  const near = prevMidi ?? 59;
  let best: number | null = null;
  for (let octave = 1; octave <= 6; octave++) {
    const m = diatonicToMidi(octave * 7 + l, key);
    if (m < LOWEST || m > HIGHEST) continue;
    if (best === null || Math.abs(m - near) < Math.abs(best - near)) best = m;
  }
  return best;
}
