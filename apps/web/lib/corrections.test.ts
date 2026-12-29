import { applyEdit, findNote, type Edit, type Score } from "@music-sheet-creator/score";
import { expect, test } from "vitest";
import { editsAt, follow, type Action, type Place } from "./corrections";
import { samples } from "./sample";

/** The first notes of the samples: D5 is the pickup of the song, and D3 starts the left hand of the canon. */
const firstOf = (score: Score, hand: Place["hand"]): Place => {
  const { melody, accompaniment } = score;
  const notes = hand === "left" && accompaniment.type === "recorded" ? accompaniment.left : melody;
  return { hand, id: notes[0].id, start: notes[0].start, end: notes[0].start + notes[0].duration };
};

/** Presses the buttons one after the other. */
function press(score: Score, place: Place, ...actions: Action[]) {
  return actions.reduce(
    (now, action) => {
      const edit = editsAt(now.score, now.place)[action];
      if (!edit) throw new Error(`${action} is not possible`);
      const after = applyEdit(now.score, edit);
      return { score: after, place: follow(after, now.place, edit) };
    },
    { score, place },
  );
}

const noteAt = ({ score, place }: { score: Score; place: Place }) => place.id && findNote(score, place.id);

test("every button has one that takes it back", () => {
  const place = firstOf(samples.song, "right");
  const pairs: Action[][] = [["higher", "lower"], ["octaveUp", "octaveDown"], ["shorter", "longer"], ["later", "earlier"]];
  for (const pair of pairs) expect(press(samples.song, place, ...pair), pair.join()).toEqual({ score: samples.song, place });
});

test("a note that is taken out leaves a place for a new one", () => {
  const second = samples.song.melody[1];
  const place: Place = { hand: "right", id: second.id, start: second.start, end: second.start + second.duration };
  const without = press(samples.song, place, "remove");
  expect(without.place).toEqual({ ...place, id: undefined });
  expect(Object.keys(editsAt(without.score, without.place)).sort()).toEqual(["add"]);
  const again = noteAt(press(without.score, without.place, "add"));
  expect(again).toMatchObject({ start: second.start, duration: second.duration, pitch: samples.song.melody[0].pitch });
});

test("a hand that was recorded takes more notes on a stem, one that comes from the chords takes none", () => {
  const both = press(samples.solo, firstOf(samples.solo, "left"), "add");
  // F#3 above D3, because the chord is D major.
  expect(noteAt(both)).toMatchObject({ start: 0, duration: 2, pitch: 54 });
  expect(editsAt(samples.song, firstOf(samples.song, "right")).add).toBeUndefined();
  expect(editsAt(samples.song, { hand: "left", start: 4, end: 6 })).toEqual({});
});

test("the first note of a bar cannot start one", () => {
  const { start, id, duration } = samples.song.melody[2];
  const actions = Object.keys(editsAt(samples.song, { hand: "right", start, id, end: start + duration }));
  expect(actions).toContain("startBar");
  expect(Object.keys(editsAt(samples.solo, firstOf(samples.solo, "right")))).not.toContain("startBar");
});

test("a chord that is set in the middle of a held note leaves the selection there", () => {
  const place: Place = { ...firstOf(samples.solo, "right"), start: 4 };
  const edit: Edit = { type: "setChord", start: 4, chord: null };
  expect(follow(applyEdit(samples.solo, edit), place, edit)).toEqual(place);
});
