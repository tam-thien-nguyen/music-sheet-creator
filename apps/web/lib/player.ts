import type { PlayedNote } from "@music-sheet-creator/score";
import { useEffect, useState, useSyncExternalStore } from "react";

/** Notes sound on the piano. A recording is the address of a sound file. */
export type Track = { length: number } & ({ notes: PlayedNote[] } | { recording: string });

/** `position` is a second of the recording. */
type PlayerState = { status: "stopped" | "loading" | "playing" | "failed"; position: number };

const TICK_MS = 50;
/** A browser wakes a hidden tab only once a second, so the notes go to the sound card well before their time. */
const LOOK_AHEAD = 3;
/** While the slider is dragged every new place waits this long, so only the last one is heard. */
const START_DELAY = 0.1;
/** How fast a released string dies, as the time constant of the fade. */
const RELEASE = 0.15;
const STRIKE_SECONDS = 0.5;
const LEVELS: Record<PlayedNote["hand"], number> = { right: 1, left: 0.6 };

/** The nearest recorded key. Every third one was recorded, from the lowest A to the highest C. */
export function soundFor(pitch: number): { file: string; rate: number } {
  const recorded = 21 + 3 * Math.min(29, Math.max(0, Math.round((pitch - 21) / 3)));
  const name = ["C", "Ds", "Fs", "A"][(recorded % 12) / 3];
  return { file: `${name}${Math.floor(recorded / 12) - 1}.mp3`, rate: 2 ** ((pitch - recorded) / 12) };
}

/** Plays a track. Shaped for useSyncExternalStore. */
export function createPlayer() {
  let state: PlayerState = { status: "stopped", position: 0 };
  let track: Track = { notes: [], length: 0 };
  let element: HTMLAudioElement | undefined;
  let silence = () => {};
  /** Counts the starts. A slow download must not start the sound after somebody has clicked elsewhere. */
  let latest = 0;
  const listeners = new Set<() => void>();

  const update = (next: PlayerState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  const stopAt = (position: number) => {
    latest++;
    silence();
    update({ status: "stopped", position });
  };

  const play = async (position = state.position < track.length ? state.position : 0) => {
    const mine = ++latest;
    silence();
    update({ status: "loading", position });
    // Browsers only allow sound that starts in a click, so both ways begin before any waiting.
    try {
      if ("recording" in track) {
        const recording = (element ??= new Audio());
        silence = () => recording.pause();
        recording.currentTime = position;
        await recording.play();
        if (mine === latest) silence = follow(recording, update);
        return;
      }
      const { context, output } = openAudio();
      const files = [...new Set(track.notes.map((note) => soundFor(note.pitch).file))];
      const loaded = await Promise.all(files.map(async (file) => [file, await load(context, file)] as const));
      if (mine !== latest) return;
      silence = start(context, output, track, new Map(loaded), position, update);
    } catch {
      if (mine === latest) update({ status: "failed", position });
    }
  };

  /** One note alone, to hear what was clicked. */
  const strike = async (pitch: number) => {
    const { context, output } = openAudio();
    const { file, rate } = soundFor(pitch);
    try {
      const buffer = await load(context, file);
      const source = new AudioBufferSourceNode(context, { buffer, playbackRate: rate });
      const gain = new GainNode(context);
      gain.gain.setTargetAtTime(0, context.currentTime + STRIKE_SECONDS, RELEASE);
      source.connect(gain).connect(output);
      source.start();
      source.stop(context.currentTime + STRIKE_SECONDS + 7 * RELEASE);
    } catch {
      // The sheet can be corrected without sound, and the play button tells about the problem.
    }
  };

  const isOn = () => state.status === "playing" || state.status === "loading";

  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    play,
    strike,
    pause: () => stopAt(state.position),
    stop: () => stopAt(0),
    seek: (position: number) => (isOn() ? void play(position) : stopAt(position)),
    /** Goes on from the same second when it is playing. */
    setTrack: (next: Track) => {
      track = next;
      if ("recording" in next) {
        element ??= new Audio();
        element.src = next.recording;
      }
      if (isOn()) void play();
    },
  };
}

export function usePlayer(track: Track) {
  const [player] = useState(createPlayer);
  const state = useSyncExternalStore(player.subscribe, player.getState, player.getState);
  useEffect(() => player.setTrack(track), [player, track]);
  useEffect(() => player.pause, [player]);
  return { ...player, ...state };
}

/** One output for the whole page, because browsers allow only a few. */
let audio: { context: AudioContext; output: AudioNode } | undefined;
const sounds = new Map<string, Promise<AudioBuffer>>();

function openAudio() {
  audio ??= createAudio();
  void audio.context.resume();
  return audio;
}

function createAudio() {
  const context = new AudioContext();
  // Full chords add up to more than the loudest sound a computer can play. The browser makes up for the lost volume, so
  // the last step takes a little away again.
  const output = new DynamicsCompressorNode(context, { threshold: -12, knee: 12, ratio: 8, attack: 0.003 });
  output.connect(new GainNode(context, { gain: 0.85 })).connect(context.destination);
  return { context, output };
}

function load(context: AudioContext, file: string): Promise<AudioBuffer> {
  const known = sounds.get(file);
  if (known) return known;
  const sound = fetchSound(context, file);
  sounds.set(file, sound);
  // The next click tries again.
  sound.catch(() => sounds.delete(file));
  return sound;
}

async function fetchSound(context: AudioContext, file: string): Promise<AudioBuffer> {
  const response = await fetch(`/assets/${file}`);
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  return context.decodeAudioData(await response.arrayBuffer());
}

/** Tells where a recording is that already plays, and returns what silences it. */
function follow(element: HTMLAudioElement, update: (state: PlayerState) => void): () => void {
  const tick = () => {
    if (!element.paused) return update({ status: "playing", position: element.currentTime });
    // It has come to its end, or something else stopped it, such as a phone call.
    clearInterval(timer);
    update({ status: "stopped", position: element.ended ? 0 : element.currentTime });
  };
  const timer = setInterval(tick, TICK_MS);
  tick();
  return () => {
    clearInterval(timer);
    element.pause();
  };
}

/** Plays notes from `from` until the end, and returns what silences them. */
function start(
  context: AudioContext,
  output: AudioNode,
  { notes, length }: { notes: PlayedNote[]; length: number },
  sounds: Map<string, AudioBuffer>,
  from: number,
  update: (state: PlayerState) => void,
): () => void {
  const begin = context.currentTime + START_DELAY;
  const volume = new GainNode(context);
  volume.connect(output);
  const waiting = notes.filter((note) => note.end > from);
  const sources = new Set<AudioBufferSourceNode>();
  let next = 0;

  const schedule = ({ start, end, pitch, hand }: PlayedNote) => {
    const { file, rate } = soundFor(pitch);
    const missed = Math.max(0, from - start);
    const at = begin + start + missed - from;
    const release = begin + end - from;
    const source = new AudioBufferSourceNode(context, { buffer: sounds.get(file), playbackRate: rate });
    const gain = new GainNode(context, { gain: 0 });
    // A note that already sounds comes in softly, because without its beginning it would click.
    gain.gain.setValueAtTime(missed ? 0 : LEVELS[hand], at);
    gain.gain.linearRampToValueAtTime(LEVELS[hand], at + 0.01);
    gain.gain.setTargetAtTime(0, release, RELEASE);
    source.connect(gain).connect(volume);
    source.start(at, missed * rate);
    source.stop(release + 7 * RELEASE);
    sources.add(source);
    source.onended = () => sources.delete(source);
  };

  const tick = () => {
    const position = from + Math.max(0, context.currentTime - begin);
    if (position >= length) {
      clearInterval(timer);
      update({ status: "stopped", position: 0 });
      return;
    }
    while (next < waiting.length && waiting[next].start < position + LOOK_AHEAD) schedule(waiting[next++]);
    update({ status: "playing", position });
  };
  const timer = setInterval(tick, TICK_MS);
  tick();

  return () => {
    clearInterval(timer);
    volume.gain.setTargetAtTime(0, context.currentTime, 0.03);
    for (const source of sources) source.stop(context.currentTime + 0.3);
  };
}
