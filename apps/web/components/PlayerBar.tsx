import type { CSSProperties, ReactNode } from "react";
import { useText } from "@/lib/language";
import { formatTime } from "@/lib/text";
import { Button } from "./Button";
import { Spinner } from "./Spinner";

type PlayerBarProps = {
  status: "stopped" | "loading" | "playing" | "failed";
  /** In seconds, like `length`. */
  position: number;
  length: number;
  /** What the first button plays. */
  playLabel: string;
  error: string | undefined;
  onPlay: () => void;
  onPause: () => void;
  onSeek: (position: number) => void;
  /** Only a sheet can be printed and corrected. */
  sheet?: { isMakingPdf: boolean; onPdf: () => void; isEditing: boolean; onEditing: () => void };
  /** The choice between the sheet and the recording. */
  sources?: ReactNode;
  /** The tools for corrections. */
  children?: ReactNode;
};

/** Stays at the bottom of the window as long as the song is on the screen. */
export function PlayerBar(props: PlayerBarProps) {
  const { status, position, length, playLabel, error, onPlay, onPause, onSeek, sheet, sources, children } = props;
  const text = useText();
  const isPlaying = status === "playing";
  return (
    <div className="sticky bottom-0 z-10 rounded-b-xl border-t border-line bg-card px-3 py-3 sm:px-5">
      {error && (
        <p role="alert" className="pb-2.5 text-sm leading-5 text-danger">
          {error}
        </p>
      )}
      {children}
      <div className={`flex flex-wrap items-center gap-x-2 gap-y-2 *:max-sm:px-3 sm:gap-x-5 ${sheet?.isEditing ? "pt-3" : ""}`}>
        <Button
          disabled={status === "loading"}
          aria-busy={status === "loading"}
          onClick={isPlaying ? onPause : onPlay}
          className="order-1 flex-1 sm:order-0 sm:min-w-37 sm:flex-none"
        >
          {status === "loading" ? <Spinner /> : <Icon path={isPlaying ? "M3 2h3v10H3zM8 2h3v10H8z" : "M3 1.5v11l9-5.5z"} />}
          {status === "loading" ? text.player.loading : isPlaying ? text.player.pause : playLabel}
        </Button>
        {sources && <div className="w-full *:max-sm:w-full sm:w-auto">{sources}</div>}
        {/* On a phone the tools take this room, and the selected note says where the song goes on. */}
        <div
          className={`flex w-full items-center gap-3 text-sm tabular-nums *:max-sm:px-0 sm:w-auto sm:flex-1 ${sheet?.isEditing ? "max-sm:hidden" : ""}`}
        >
          <span>{formatTime(position)}</span>
          <input
            type="range"
            min={0}
            max={length}
            step="any"
            value={position}
            onChange={(event) => onSeek(event.target.valueAsNumber)}
            aria-label={text.player.position}
            aria-valuetext={text.player.positionOf(formatTime(position), formatTime(length))}
            className="slider min-w-0 flex-1"
            style={{ "--done": `${(100 * position) / length}%` } as CSSProperties}
          />
          <span className="text-muted">{formatTime(length)}</span>
        </div>
        {sheet && (
          <>
            <Button onClick={sheet.onEditing} className="order-1 sm:order-0">
              {sheet.isEditing ? text.edit.close : text.edit.open}
            </Button>
            <Button
              primary
              disabled={sheet.isMakingPdf}
              aria-busy={sheet.isMakingPdf}
              onClick={sheet.onPdf}
              className="order-2 flex-1 sm:order-0 sm:min-w-32 sm:flex-none"
            >
              {sheet.isMakingPdf ? text.pdf.making : text.pdf.download}{" "}
              {sheet.isMakingPdf ? <Spinner /> : <span aria-hidden>›</span>}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function Icon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 14 14" fill="currentColor" aria-hidden className="size-3.5">
      <path d={path} />
    </svg>
  );
}
