"use client";

import { applyEdit, findNote, timeAt, toPlayback, type Edit, type Format, type Score } from "@music-sheet-creator/score";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { EditPanel } from "@/components/EditPanel";
import { Footer } from "@/components/Footer";
import { Heading } from "@/components/Heading";
import { Hero } from "@/components/Hero";
import { PasswordForm } from "@/components/PasswordForm";
import { PlayerBar } from "@/components/PlayerBar";
import { SheetView } from "@/components/SheetView";
import { SourceForm } from "@/components/SourceForm";
import { Tabs } from "@/components/Tabs";
import { WaitingSong } from "@/components/WaitingSong";
import { describe, editsAt, follow, type Place } from "@/lib/corrections";
import { begin, record, redo, undo, type History } from "@/lib/history";
import { useLanguage, useText } from "@/lib/language";
import { useListening, type Listening } from "@/lib/listening";
import { useMembership } from "@/lib/membership";
import { usePlayer, type Track } from "@/lib/player";
import { useRecording, type Recording } from "@/lib/recording";
import { samples, type SampleId } from "@/lib/sample";
import { useSheet } from "@/lib/sheet";
import { useShortcuts } from "@/lib/shortcuts";
import { pdfName } from "@/lib/text";

type Histories = Record<SampleId, History<Score>> & { recording?: History<Score> };

export default function Page() {
  const language = useLanguage();
  const text = useText();
  const membership = useMembership();
  const { recording, isBusy, problem, bring } = useRecording();
  /** What stands below the form. Nothing at first, and never both, because the samples say nothing about the own song. */
  const [view, setView] = useState<"recording" | "samples">();
  const [sample, setSample] = useState<SampleId>("song");
  const [histories, setHistories] = useState<Histories>({ song: begin(samples.song), solo: begin(samples.solo) });
  const { listening, listen } = useListening((score) => {
    setHistories((all) => ({ ...all, recording: begin(score) }));
  });

  useEffect(() => {
    if (language) document.documentElement.lang = language;
  }, [language]);

  // Waits for the browser's language, so nobody sees the page change its words.
  if (!language) return null;

  /** At once, so that a link to the sheet finds it. */
  const show = (next: typeof view) => flushSync(() => setView(next));

  const bringSong = async (source: string | File) => {
    const next = await bring(source);
    if (!next) return;
    setHistories((all) => ({ ...all, recording: undefined }));
    show("recording");
    document.getElementById("sheet")?.scrollIntoView();
    void listen(next);
  };

  const shown = view === "samples" ? sample : view;
  const recorded = view === "recording" ? recording : undefined;

  return (
    <div className="mx-3 flex min-h-dvh flex-col border-x border-line sm:mx-6 lg:mx-auto lg:max-w-280">
      <Hero onSamples={() => show("samples")}>
        {membership.isMember && (
          <SourceForm
            isBusy={isBusy}
            problem={problem}
            autoFocus={membership.hasJustEntered}
            onSource={(source) => void bringSong(source)}
          />
        )}
        {membership.isMember === false && (
          <PasswordForm
            isBusy={membership.isBusy}
            problem={membership.problem}
            onPassword={(password) => void membership.logIn(password)}
          />
        )}
      </Hero>
      {shown && (
        <main id="sheet" className="border-t border-line pt-14 pb-4 sm:pt-20">
          {view === "samples" && recording && (
            <a
              href="#sheet"
              onClick={() => show("recording")}
              className="mb-5 ml-5 inline-block text-sm font-medium underline decoration-line underline-offset-4 hover:decoration-ink sm:ml-10"
            >
              <span aria-hidden>‹</span> {text.recording.back}
            </a>
          )}
          <Heading {...text[view === "samples" ? "samples" : "sheet"].heading} />
          {/* Keeps the page still while a sheet is drawn. Without a sheet it would only be a hole. */}
          <div className={`mx-1 mt-8 sm:mx-4 sm:mt-12 ${histories[shown] ? "min-h-screen" : ""}`}>
            <div className="rounded-xl border border-line bg-card">
              {/* The format is only known in the browser, because it stands in the URL. */}
              <Suspense>
                <Song
                  key={recorded?.url ?? shown}
                  names={shown === "recording" ? { title: recording?.title ?? "", composer: "" } : text.samples.names[shown]}
                  history={histories[shown]}
                  // Corrections outlive the song on the screen, so they are still there after a look at another one.
                  onHistory={(history) => setHistories((all) => ({ ...all, [shown]: history }))}
                  recording={recorded}
                  listening={listening}
                  onRetry={() => recording && void listen(recording)}
                  songs={view === "samples" && <Tabs {...text.samples} active={sample} onSelect={setSample} />}
                />
              </Suspense>
            </div>
          </div>
        </main>
      )}
      <div className="mt-auto border-t border-line">
        <Footer />
      </div>
    </div>
  );
}

type SongProps = {
  names: { title: string; composer: string };
  /** Missing as long as there is no sheet. */
  history: History<Score> | undefined;
  onHistory: (history: History<Score>) => void;
  /** Samples have none. */
  recording: Recording | undefined;
  listening: Listening | undefined;
  onRetry: () => void;
  /** The choice between the samples. */
  songs: ReactNode;
};

const SILENCE: Track = { notes: [], length: 0 };

/** Plays the sheet or the recording. Both count the same seconds, so the music goes on where it was. */
function Song({ history, recording, listening, onRetry, ...props }: SongProps) {
  const text = useText();
  const format: Format = useSearchParams().get("format") === "piano" ? "piano" : "lead";
  const [source, setSource] = useState<"sheet" | "original">("sheet");
  const score = history?.present;
  // Two memos, so that a correction does not interrupt the recording.
  const written = useMemo((): Track | undefined => {
    return score && { notes: toPlayback(score, format), length: timeAt(score, score.length) };
  }, [score, format]);
  const original = useMemo((): Track | undefined => {
    return recording && { recording: recording.url, length: recording.length };
  }, [recording]);
  const track = (source === "original" && original) || written || original || SILENCE;
  const player = usePlayer(track);

  if (history) {
    return (
      <WrittenSong
        {...props}
        history={history}
        format={format}
        player={player}
        length={track.length}
        playsOriginal={track === original}
        sources={recording && <Tabs {...text.recording.sources} active={source} onSelect={setSource} />}
      />
    );
  }
  return (
    <>
      <div className="p-2 sm:p-5">
        <WaitingSong title={props.names.title} listening={listening} onRetry={onRetry} />
      </div>
      <PlayerBar
        status={player.status}
        position={player.position}
        length={track.length}
        playLabel={text.recording.play}
        error={player.status === "failed" ? text.errors.recording : undefined}
        onPlay={() => {
          // When the sheet comes, the recording goes on.
          setSource("original");
          void player.play();
        }}
        onPause={player.pause}
        onSeek={player.seek}
      />
    </>
  );
}

type WrittenSongProps = Pick<SongProps, "names" | "onHistory" | "songs"> & {
  history: History<Score>;
  format: Format;
  player: ReturnType<typeof usePlayer>;
  length: number;
  playsOriginal: boolean;
  sources: ReactNode;
};

function WrittenSong(props: WrittenSongProps) {
  const { names, history, onHistory, format, player, length, playsOriginal, sources, songs } = props;
  const text = useText();
  const [isEditing, setEditing] = useState(false);
  const [selected, setSelected] = useState<Place>();
  const [pdf, setPdf] = useState<"idle" | "busy" | "failed">("idle");
  const score = history.present;
  const { status, position, play, strike, pause, seek } = player;
  const isPlaying = status === "playing";
  // Next to a selected note, the place where the song stopped would only confuse.
  const marked = isEditing && !isPlaying ? undefined : position;
  const sheet = useSheet(score, format, { position: marked, isPlaying, selected });
  const actions = useMemo(() => (selected ? editsAt(score, selected) : {}), [score, selected]);

  const selectFormat = (id: Format) => {
    setSelected(undefined);
    const url = new URL(location.href);
    url.searchParams.set("format", id);
    window.history.replaceState(null, "", url);
  };

  /** Playing goes on from the selected place, and the note is heard at once. */
  const select = (place: Place, from: Score) => {
    setSelected(place);
    seek(timeAt(from, place.start));
    const note = place.id === undefined ? undefined : findNote(from, place.id);
    if (note && !isPlaying) void strike(note.pitch);
  };

  const change = (edit: Edit) => {
    const next = applyEdit(score, edit);
    if (next === score) return;
    onHistory(record(history, next));
    if (!selected) return;
    const place = follow(next, selected, edit);
    if (edit.type === "changeNote" || edit.type === "addNote") select(place, next);
    else setSelected(place);
  };

  const travel = (to: History<Score> | undefined) => {
    if (!to) return;
    onHistory(to);
    if (!selected) return;
    const place = follow(to.present, selected);
    setSelected(place);
    seek(timeAt(to.present, place.start));
  };

  const toggleEditing = () => {
    pause();
    setSelected(undefined);
    setEditing(!isEditing);
  };

  useShortcuts((shortcut) => {
    if (!isEditing) return false;
    if (shortcut === "undo" || shortcut === "redo") {
      travel(shortcut === "undo" ? undo(history) : redo(history));
      return true;
    }
    if (shortcut === "next" || shortcut === "before") {
      const place = sheet.beside(selected, shortcut === "next" ? 1 : -1);
      if (place) {
        pause();
        select(place, score);
      }
      return true;
    }
    if (!selected) return false;
    if (shortcut === "leave") setSelected(undefined);
    else if (actions[shortcut]) change(actions[shortcut]);
    return true;
  });

  const downloadPdf = async () => {
    setPdf("busy");
    try {
      // jsPDF is big, and many people only look.
      const { makePdf } = await import("@/lib/pdf");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await makePdf({ ...score, ...names }, format));
      link.download = pdfName(names.title, text.formats.tabs[format]);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      setPdf("idle");
    } catch {
      setPdf("failed");
    }
  };

  const silent = playsOriginal ? text.errors.recording : text.errors.sound;
  const error = status === "failed" ? silent : pdf === "failed" ? text.errors.pdf : undefined;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-2 *:max-sm:w-full sm:px-5 sm:pt-5">
        {songs}
        <Tabs {...text.formats} active={format} onSelect={selectFormat} />
      </div>
      {/* The tools have their own hint. */}
      <p className={`px-3 py-3 text-sm text-muted sm:px-6 ${isEditing ? "invisible" : ""}`}>{text.sheet.hint}</p>
      <div>
        <div className="px-2 pb-2 sm:px-5 sm:pb-5">
          <SheetView
            {...names}
            container={sheet.container}
            isEditing={isEditing}
            onClick={(target, y) => {
              const place = sheet.placeOf(target, y);
              if (isEditing) {
                pause();
                if (place) select(place, score);
                else setSelected(undefined);
              } else if (place) void play(timeAt(score, place.start));
            }}
          />
        </div>
        <PlayerBar
          status={status}
          position={position}
          length={length}
          playLabel={playsOriginal ? text.recording.play : text.player.play}
          sources={sources}
          error={error}
          onPlay={() => void play()}
          onPause={pause}
          onSeek={seek}
          sheet={{
            isMakingPdf: pdf === "busy",
            onPdf: () => void downloadPdf(),
            isEditing,
            onEditing: toggleEditing,
          }}
        >
          {isEditing && (
            <EditPanel
              place={selected && describe(score, selected)}
              hasChords={format === "lead" || score.accompaniment.type === "arranged"}
              songKey={score.keys[0].value}
              pattern={
                format === "piano" && score.accompaniment.type === "arranged" ? score.accompaniment.pattern : undefined
              }
              actions={actions}
              onEdit={change}
              onChord={(chord) => {
                if (!selected) return;
                const { start } = selected;
                change(chord ? { type: "setChord", start, chord } : { type: "removeChord", start });
              }}
              onMeter={(meter) => selected && change({ type: "setMeter", start: selected.start, meter })}
              onUndo={history.past.length ? () => travel(undo(history)) : undefined}
              onRedo={history.future.length ? () => travel(redo(history)) : undefined}
            />
          )}
        </PlayerBar>
      </div>
    </>
  );
}
