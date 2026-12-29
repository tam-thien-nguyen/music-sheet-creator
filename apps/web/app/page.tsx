"use client";

import { applyEdit, findNote, timeAt, toPlayback, type Edit, type Format, type Score } from "@music-sheet-creator/score";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { EditPanel } from "@/components/EditPanel";
import { Footer } from "@/components/Footer";
import { Heading } from "@/components/Heading";
import { Hero } from "@/components/Hero";
import { PlayerBar } from "@/components/PlayerBar";
import { SheetView } from "@/components/SheetView";
import { Tabs } from "@/components/Tabs";
import { describe, editsAt, follow, type Place } from "@/lib/corrections";
import { begin, record, redo, undo, type History } from "@/lib/history";
import { useLanguage, useText } from "@/lib/language";
import { usePlayer } from "@/lib/player";
import { samples, type SampleId } from "@/lib/sample";
import { useSheet } from "@/lib/sheet";
import { useShortcuts } from "@/lib/shortcuts";
import { pdfName } from "@/lib/text";

export default function Page() {
  const language = useLanguage();
  const text = useText();

  useEffect(() => {
    if (language) document.documentElement.lang = language;
  }, [language]);

  // Waits for the browser's language, so nobody sees the page change its words.
  if (!language) return null;

  return (
    <div className="mx-3 border-x border-line sm:mx-6 lg:mx-auto lg:max-w-280">
      <Hero />
      <main id="sheet" className="border-t border-line pt-14 pb-4 sm:pt-20">
        <Heading {...text.sheet.heading} />
        <div className="mx-1 mt-8 min-h-screen sm:mx-4 sm:mt-12">
          {/* The format is only known in the browser, because it stands in the URL. */}
          <Suspense>
            <Song />
          </Suspense>
        </div>
      </main>
      <div className="border-t border-line">
        <Footer />
      </div>
    </div>
  );
}

function Song() {
  const text = useText();
  const format: Format = useSearchParams().get("format") === "piano" ? "piano" : "lead";
  const [sample, setSample] = useState<SampleId>("song");
  const [histories, setHistories] = useState({ song: begin(samples.song), solo: begin(samples.solo) });
  const [isEditing, setEditing] = useState(false);
  const [selected, setSelected] = useState<Place>();
  const [pdf, setPdf] = useState<"idle" | "busy" | "failed">("idle");
  const history = histories[sample];
  const score = history.present;
  const names = text.samples.names[sample];
  const track = useMemo(
    () => ({ notes: toPlayback(score, format), length: timeAt(score, score.length) }),
    [score, format],
  );
  const { status, position, play, strike, pause, stop, seek } = usePlayer(track);
  const isPlaying = status === "playing";
  // Next to a selected note, the place where the song stopped would only confuse.
  const marked = isEditing && !isPlaying ? undefined : position;
  const sheet = useSheet(score, format, { position: marked, isPlaying, selected });
  const actions = useMemo(() => (selected ? editsAt(score, selected) : {}), [score, selected]);

  const selectSample = (id: SampleId) => {
    stop();
    setSelected(undefined);
    setSample(id);
  };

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
    setHistories({ ...histories, [sample]: record(history, next) });
    if (!selected) return;
    const place = follow(next, selected, edit);
    if (edit.type === "changeNote" || edit.type === "addNote") select(place, next);
    else setSelected(place);
  };

  const travel = (to: History<Score> | undefined) => {
    if (!to) return;
    setHistories({ ...histories, [sample]: to });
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

  const error = status === "failed" ? text.errors.sound : pdf === "failed" ? text.errors.pdf : undefined;

  return (
    <div className="rounded-xl border border-line bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-2 *:max-sm:w-full sm:px-5 sm:pt-5">
        <Tabs {...text.samples} active={sample} onSelect={selectSample} />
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
          length={track.length}
          isMakingPdf={pdf === "busy"}
          error={error}
          onPlay={() => void play()}
          onPause={pause}
          onSeek={seek}
          onPdf={() => void downloadPdf()}
          isEditing={isEditing}
          onEditing={toggleEditing}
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
    </div>
  );
}
