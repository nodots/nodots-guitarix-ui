const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"] as const;

export interface Note {
  name: string;
  octave: number;
  cents: number;
}

/**
 * The engine's `tuner_changed` notification carries [frequency Hz, semitones from A4].
 * A4 is 9 semitones above C4.
 */
export function noteFromSemitones(semitones: number): Note {
  const nearest = Math.round(semitones);
  const fromC4 = nearest + 9;
  const index = ((fromC4 % 12) + 12) % 12;
  return {
    name: NAMES[index] ?? "?",
    octave: 4 + Math.floor(fromC4 / 12),
    cents: Math.round((semitones - nearest) * 100) + 0,
  };
}
