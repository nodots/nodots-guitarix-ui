/**
 * One update from the play-along coach (coach_server.py on the Pi, GET /coach/events):
 * the song's chord at the current position against the chord being played.
 */
export interface CoachSnapshot {
  title: string;
  /** Seconds into the track, or null when the track isn't playing (or isn't recognized). */
  position: number | null;
  song: string | null;
  next: { chord: string; in: number } | null;
  played: string;
  /** null when there is nothing to compare: no song position, or "N" on either side. */
  match: boolean | null;
  checked: number;
  matched: number;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function fail(what: string, v: unknown): never {
  throw new Error(`coach snapshot: ${what} is ${JSON.stringify(v)}`);
}

const numberOrNull = (v: unknown, what: string): number | null => (v === null || typeof v === "number" ? v : fail(what, v));
const stringOrNull = (v: unknown, what: string): string | null => (v === null || typeof v === "string" ? v : fail(what, v));

export function parseSnapshot(v: unknown): CoachSnapshot {
  if (!isRecord(v)) fail("the event", v);
  const { title, position, song, next, played, match, checked, matched } = v;
  if (typeof title !== "string") fail("title", title);
  if (typeof played !== "string") fail("played", played);
  if (match !== null && typeof match !== "boolean") fail("match", match);
  if (typeof checked !== "number") fail("checked", checked);
  if (typeof matched !== "number") fail("matched", matched);
  let parsedNext: CoachSnapshot["next"] = null;
  if (next !== null) {
    if (!isRecord(next) || typeof next.chord !== "string" || typeof next.in !== "number") fail("next", next);
    parsedNext = { chord: next.chord, in: next.in };
  }
  return {
    title,
    position: numberOrNull(position, "position"),
    song: stringOrNull(song, "song"),
    next: parsedNext,
    played,
    match,
    checked,
    matched,
  };
}

/** "N" (no chord) shows as a dash. */
export function chordLabel(name: string | null): string {
  return name === null || name === "N" ? "–" : name;
}

export function formatPosition(seconds: number): string {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
