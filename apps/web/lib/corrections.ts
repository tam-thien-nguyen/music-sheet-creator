import {
  applyEdit,
  chordTones,
  findNote,
  noteName,
  pitchClass,
  valueAt,
  type Edit,
  type Note,
  type Score,
} from "@music-sheet-creator/score";

/** A note, or without `id` a rest or a note that comes from a chord. `start` and `end` count sixteenths. */
export type Place = { hand: "right" | "left"; start: number; end: number; id?: string };

export type Action =
  | "higher"
  | "lower"
  | "octaveUp"
  | "octaveDown"
  | "longer"
  | "shorter"
  | "earlier"
  | "later"
  | "add"
  | "remove"
  | "startBar";

/** The lengths that one sign can show. */
const LENGTHS = [1, 2, 3, 4, 6, 8, 12, 16];

/** What can be done at a place, one entry for each button that works. */
export function editsAt(score: Score, place: Place): Partial<Record<Action, Edit>> {
  const note = place.id === undefined ? undefined : findNote(score, place.id);
  const edits: Partial<Record<Action, Edit>> = {
    startBar: { type: "startBar", start: place.start },
    add: addAt(score, place, note),
    ...(note && changesOf(score, note)),
  };
  const isPossible = ([, edit]: [string, Edit]) => applyEdit(score, edit) !== score;
  return Object.fromEntries(Object.entries(edits).filter(isPossible));
}

function changesOf(score: Score, { id, start, duration, pitch }: Note): Partial<Record<Action, Edit>> {
  const change = (to: Partial<Note>): Edit => ({ type: "changeNote", id, ...to });
  // A note that reaches the next one keeps its end when it starts earlier or later.
  const isHeld = applyEdit(score, change({ duration: duration + 1 })) === score;
  const shorter = LENGTHS.findLast((length) => length < duration);
  return {
    higher: change({ pitch: pitch + 1 }),
    lower: change({ pitch: pitch - 1 }),
    octaveUp: change({ pitch: pitch + 12 }),
    octaveDown: change({ pitch: pitch - 12 }),
    longer: change({ duration: LENGTHS.find((length) => length > duration) ?? duration + 4 }),
    ...(shorter && { shorter: change({ duration: shorter }) }),
    earlier: change({ start: start - 1, duration: isHeld ? duration + 1 : duration }),
    later: change({ start: start + 1 }),
    remove: { type: "removeNote", id },
  };
}

/** Fills a rest with the last pitch of the hand, or puts another note of the chord on the stem. */
function addAt(score: Score, { hand, start, end }: Place, note?: Note): Edit {
  const { melody, accompaniment } = score;
  const left = accompaniment.type === "recorded" ? accompaniment.left : [];
  const before = (hand === "right" ? melody : left).findLast((other) => other.start < start);
  // The melody stays on top of the right hand.
  const away = hand === "right" ? -1 : 1;
  const chord = valueAt(score.chords, start);
  const tones = chord ? chordTones(chord).map(pitchClass) : [];
  const near = (from: number) => {
    const pitches = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((step) => from + away * step);
    return [...pitches.filter((pitch) => tones.includes(pitch % 12)), ...pitches];
  };
  const pitches = note ? near(note.pitch) : [before?.pitch ?? (hand === "right" ? 72 : 48)];
  let number = 1;
  while (findNote(score, `new${number}`)) number++;
  const edits = pitches.map((pitch): Edit => {
    return { type: "addNote", id: `new${number}`, hand, start, duration: end - start, pitch };
  });
  return edits.find((edit) => applyEdit(score, edit) !== score) ?? edits[0];
}

/** Where the selection is after a change. A note takes it along, and a note that went away leaves its place. */
export function follow(score: Score, place: Place, edit?: Edit): Place {
  const id = edit?.type === "addNote" ? edit.id : place.id;
  const note = id === undefined ? undefined : findNote(score, id);
  if (!note) return { ...place, id: undefined };
  // A held note may be written in several pieces, and a chord can stand on any of them.
  if (edit && edit.type !== "changeNote" && edit.type !== "addNote") return place;
  return { hand: place.hand, id, start: note.start, end: note.start + note.duration };
}

/** What the tools show for a place. `chord` is only there where one is written. */
export function describe(score: Score, { hand, id, start }: Place) {
  const note = id === undefined ? undefined : findNote(score, id);
  const isArranged = hand === "left" && score.accompaniment.type === "arranged";
  return {
    name: note && noteName(score, note.id),
    isFromChord: isArranged && Boolean(valueAt(score.chords, start)),
    chord: score.chords.find((chord) => chord.start === start)?.value,
    chordInEffect: valueAt(score.chords, start),
    meter: valueAt(score.meters, start) ?? score.meters[0].value,
  };
}
