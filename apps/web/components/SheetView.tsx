import type { RefObject } from "react";
import { useText } from "@/lib/language";

type SheetViewProps = {
  title: string;
  composer: string;
  /** The place for the drawing. */
  container: RefObject<HTMLDivElement | null>;
  isEditing: boolean;
  onClick: (target: Element, y: number) => void;
};

export function SheetView({ title, composer, container, isEditing, onClick }: SheetViewProps) {
  const text = useText();
  return (
    <article className="rounded-lg border border-line bg-white px-2 pt-8 pb-10 sm:px-10 sm:pt-12 sm:pb-14">
      <h3 className="px-2 text-center font-serif text-2xl leading-9 text-balance wrap-anywhere sm:text-[32px] sm:leading-11">{title}</h3>
      <p className="mt-1 min-h-6 px-2 text-right font-serif text-sm leading-6 sm:px-0 sm:text-base">{composer}</p>
      <div className="mt-3 min-h-96">
        <div
          ref={container}
          role="img"
          aria-label={text.sheet.label(title)}
          className={`sheet font-serif ${isEditing ? "editing" : ""}`}
          onClick={(event) => onClick(event.target as Element, event.clientY)}
        />
      </div>
    </article>
  );
}
