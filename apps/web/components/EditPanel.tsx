import { chordName, parseChord, type Chord, type Edit, type Key, type Meter } from "@music-sheet-creator/score";
import { useState, type ReactNode } from "react";
import type { Action, describe } from "@/lib/corrections";
import { useText } from "@/lib/language";
import { Tabs } from "./Tabs";

const METERS = ["2/4", "3/4", "4/4", "6/8", "12/8"];

const ICONS = {
  higher: "M7 2.5 12 9H2z",
  lower: "M7 11.5 12 5H2z",
  octaveUp: "M7 1.5 11 6H3zM7 7.5 11 12H3z",
  octaveDown: "M7 12.5 11 8H3zM7 6.5 11 2H3z",
  longer: "M6 2h2v4h4v2H8v4H6V8H2V6h4z",
  shorter: "M2 6h10v2H2z",
  earlier: "M9.5 2 4 7l5.5 5z",
  later: "M4.5 2 10 7l-5.5 5z",
  undo: "M5 1 1 5l4 4V6.2h4a2 2 0 0 1 0 4H5V12h4a3.8 3.8 0 0 0 0-7.6H5z",
  redo: "M9 1l4 4-4 4V6.2H5a2 2 0 0 0 0 4h4V12H5a3.8 3.8 0 0 1 0-7.6h4z",
};

type EditPanelProps = {
  /** What is selected, or nothing. */
  place: ReturnType<typeof describe> | undefined;
  /** Chords can only be corrected where they are seen or heard. */
  hasChords: boolean;
  songKey: Key;
  /** Undefined when the left hand was recorded. */
  pattern: "broken" | "block" | undefined;
  /** The buttons that would change something. */
  actions: Partial<Record<Action, Edit>>;
  onEdit: (edit: Edit) => void;
  onChord: (chord: Chord | undefined) => void;
  onMeter: (meter: Meter) => void;
  onUndo: (() => void) | undefined;
  onRedo: (() => void) | undefined;
};

/** The tools for the selected place, or for the whole song while nothing is selected. */
export function EditPanel(props: EditPanelProps) {
  const { place, hasChords, songKey, pattern, actions, onEdit, onChord, onMeter, onUndo, onRedo } = props;
  const text = useText().edit;
  const tool = (action: Exclude<Action, "add" | "remove" | "startBar">) => {
    const edit = actions[action];
    return <Tool label={text[action]} icon={ICONS[action]} onClick={edit && (() => onEdit(edit))} />;
  };
  const addOrRemove = (["remove", "add"] as const).filter((action) => actions[action]);
  return (
    <div className="border-b border-line pb-3">
      <div className="flex h-10 items-center gap-1.5 text-sm">
        {place ? (
          <>
            <p aria-live="polite" className="mr-1 truncate font-medium">
              {place.name ?? (place.isFromChord ? text.chordNote : text.rest)}
            </p>
            {addOrRemove.map((action) => (
              <button
                key={action}
                type="button"
                onClick={() => onEdit(actions[action]!)}
                className="h-8 cursor-pointer rounded px-2 whitespace-nowrap text-muted underline decoration-line underline-offset-4 hover:text-ink"
              >
                {text[action]}
              </button>
            ))}
          </>
        ) : (
          <p className="text-muted">{text.hint}</p>
        )}
        <div className="ml-auto flex">
          <Tool label={text.undo} icon={ICONS.undo} onClick={onUndo} isBare />
          <Tool label={text.redo} icon={ICONS.redo} onClick={onRedo} isBare />
        </div>
      </div>
      {place ? (
        <div className="flex flex-wrap items-end gap-x-2.5 gap-y-2 sm:gap-x-5">
          <Group label={text.pitch}>
            {tool("octaveDown")}
            {tool("lower")}
            {tool("higher")}
            {tool("octaveUp")}
          </Group>
          <Group label={text.length}>
            {tool("shorter")}
            {tool("longer")}
          </Group>
          <Group label={text.position}>
            {tool("earlier")}
            {tool("later")}
          </Group>
          {hasChords && (
            // A new place starts with a new field.
            <ChordField
              key={`${place.name} ${place.chord && chordName(place.chord)} ${place.chordInEffect && chordName(place.chordInEffect)}`}
              chord={place.chord}
              chordInEffect={place.chordInEffect}
              onChord={onChord}
            />
          )}
          <label className="text-xs leading-5 text-muted">
            {text.meter}
            <MeterSelect meter={place.meter} onMeter={onMeter} />
          </label>
          <button
            type="button"
            disabled={!actions.startBar}
            onClick={() => actions.startBar && onEdit(actions.startBar)}
            className="h-10 cursor-pointer rounded-md border border-line bg-white px-3 whitespace-nowrap hover:not-disabled:border-muted disabled:cursor-default disabled:text-muted/60"
          >
            {text.startBar}
          </button>
        </div>
      ) : (
        <div className="flex min-h-32 flex-wrap items-start gap-x-5 gap-y-2 sm:min-h-0">
          <Group label={text.key}>
            <Tool label={text.keyDown} icon={ICONS.shorter} onClick={() => onEdit({ type: "transpose", semitones: -1 })} />
            <span className="grid w-12 place-items-center border-r border-line text-[15px] font-medium text-ink">
              {songKey.tonic + (songKey.mode === "minor" ? "m" : "")}
            </span>
            <Tool label={text.keyUp} icon={ICONS.longer} onClick={() => onEdit({ type: "transpose", semitones: 1 })} />
          </Group>
          {pattern && (
            <div className="text-xs leading-5 text-muted">
              {text.leftHand}
              <div className="text-[15px]">
                <Tabs
                  label={text.leftHand}
                  tabs={text.patterns}
                  active={pattern}
                  onSelect={(id) => onEdit({ type: "setPattern", pattern: id })}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="text-xs leading-5 text-muted">
      {label}
      <div className="flex h-10 overflow-hidden rounded-md border border-line bg-white *:last:border-r-0">{children}</div>
    </div>
  );
}

type ToolProps = { label: string; icon: string; onClick: (() => void) | undefined; isBare?: boolean };

function Tool({ label, icon, onClick, isBare }: ToolProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={!onClick}
      onClick={onClick}
      className={`grid w-9 cursor-pointer place-items-center text-ink hover:not-disabled:bg-tint disabled:cursor-default disabled:text-line sm:w-10 ${isBare ? "h-10 rounded" : "border-r border-line"}`}
    >
      <svg viewBox="0 0 14 14" fill="currentColor" aria-hidden className="size-3.5">
        <path d={icon} />
      </svg>
    </button>
  );
}

type ChordFieldProps = {
  chord: Chord | null | undefined;
  chordInEffect: Chord | null | undefined;
  onChord: (chord: Chord | undefined) => void;
};

/** Shows the chord that is written at this place. An empty field lets the one before go on. */
function ChordField({ chord, chordInEffect, onChord }: ChordFieldProps) {
  const text = useText().edit;
  const written = chord ? chordName(chord) : "";
  const [typed, setTyped] = useState(written);
  const isUnknown = typed.trim() !== "" && !parseChord(typed);
  const apply = () => {
    if (typed.trim() !== written && !isUnknown) onChord(parseChord(typed));
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
    >
      <label className="text-xs leading-5 text-muted">
        <span className={isUnknown ? "text-danger" : ""}>{isUnknown ? text.unknownChord : text.chord}</span>
        <input
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onBlur={apply}
          placeholder={chordInEffect ? chordName(chordInEffect) : "Am7"}
          aria-invalid={isUnknown}
          autoCapitalize="off"
          autoComplete="off"
          spellCheck={false}
          className="block h-10 w-22 rounded-md border border-line bg-white px-2.5 text-base text-ink placeholder:text-muted/60 aria-invalid:border-danger"
        />
      </label>
    </form>
  );
}

function MeterSelect({ meter, onMeter }: { meter: Meter; onMeter: (meter: Meter) => void }) {
  const current = `${meter.beats}/${meter.unit}`;
  return (
    <select
      value={current}
      onChange={(event) => {
        const [beats, unit] = event.target.value.split("/").map(Number);
        onMeter({ beats, unit: unit as Meter["unit"] });
      }}
      className="block h-10 cursor-pointer rounded-md border border-line bg-white px-2 text-base text-ink hover:border-muted"
    >
      {[...new Set([...METERS, current])].map((name) => (
        <option key={name}>{name}</option>
      ))}
    </select>
  );
}
