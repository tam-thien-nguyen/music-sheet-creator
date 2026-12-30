import { barsOf, beatLength } from "./bars";
import { followPlayer } from "./follow";
import { dropSilence, layGrid } from "./grid";
import { parseHarte, simplestKey } from "./harmony";
import { interpolate, median } from "./numbers";
import { GHOST_VELOCITY, splitHands } from "./piano";
import { songMelody } from "./song";
import { tidyChanges, valueAt } from "./timeline";
import type { Change, Key, Note, Score, Transcription } from "./types";

const C_MAJOR: Key = { tonic: "C", mode: "major" };

/** Writes down what was heard. Throws "no-beat" when there is no pulse to write it on. */
export function fromTranscription(heard: Transcription, title: string): Score {
  const piano = heard.piano?.filter((note) => note.velocity >= GHOST_VELOCITY);
  const laid = layGrid(heard.beats, piano ?? heard.notes);
  // A voice slides into its notes, so only a piano tells exactly where the beats are.
  const followed = piano ? { ...laid, timing: followPlayer(laid.timing, piano) } : laid;
  const onsets = (piano ?? heard.notes).map((note) => note.start).map(clockOf(followed)).map(Math.round);
  const grid = dropSilence(followed, onsets.length ? Math.min(...onsets) : 0);
  const stepAt = clockOf(grid);
  const bars = barsOf(grid);

  const hands = piano && splitHands(piano, heard.notes, bars, stepAt);
  const melody = hands ? hands.melody : songMelody(heard.notes, bars, stepAt);
  const end = Math.max(...[melody, hands?.left ?? [], hands?.right ?? []].flat().map(endOf));
  const lastBar = bars.find((bar) => bar.start + bar.length >= end) ?? bars.at(-1)!;
  const length = lastBar.start + lastBar.length;
  const inScore = ({ start }: { start: number }) => start < length;

  const barStarts = bars.map((bar) => bar.start);
  const heardKeys = heard.keys.map(({ time, key }, i): Change<Key> => {
    return { start: i === 0 ? 0 : nearest(barStarts, stepAt(time)), value: simplestKey(key) };
  });
  const keys = tidyChanges(heardKeys.length ? heardKeys : [{ start: 0, value: C_MAJOR }]);

  const beats = bars.flatMap((bar) => {
    const beat = beatLength(bar.meter);
    const count = Math.ceil((bar.offset + bar.length) / beat);
    return Array.from({ length: count }, (_, i) => bar.start - bar.offset + i * beat).filter((at) => at >= bar.start);
  });
  const heardChords = heard.chords.map(({ time, chord }) => {
    const start = nearest(beats, stepAt(time));
    return { start, value: parseHarte(chord, valueAt(keys, start)!) };
  });

  const quarters = grid.timing.slice(1).map(({ start, time }, i) => {
    return (4 * (time - grid.timing[i].time)) / (start - grid.timing[i].start);
  });
  return {
    version: 1,
    title,
    composer: "",
    tempo: Math.round(60 / median(quarters)),
    length,
    // Two at least, because one alone gives no pace.
    timing: grid.timing.filter((beat, i) => i < 2 || inScore(beat)),
    meters: grid.meters.filter((meter, i) => i === 0 || inScore(meter)),
    keys: keys.filter(inScore),
    chords: tidyChanges([{ start: 0, value: null }, ...heardChords]).filter(inScore),
    melody,
    accompaniment: hands
      ? { type: "recorded", left: hands.left, right: hands.right }
      : { type: "arranged", pattern: "broken" },
  };
}

/** Tells at which sixteenth something was heard. */
function clockOf({ timing }: Pick<Score, "timing">): (time: number) => number {
  const starts = timing.map(({ start }) => start);
  const times = timing.map(({ time }) => time);
  return (time) => interpolate(times, starts, time);
}

const endOf = (note: Note) => note.start + note.duration;

/** The later one, when two are equally near. */
const nearest = (places: number[], at: number) =>
  places.reduce((best, place) => (Math.abs(place - at) <= Math.abs(best - at) ? place : best));
