import type { ReactNode } from "react";
import { useText } from "@/lib/language";
import { LanguageSelect } from "./LanguageSelect";
import { StaffLines } from "./StaffLines";

/** `children` is the form for a new song, or the password that comes before it. */
export function Hero({ children, onSamples }: { children: ReactNode; onSamples: () => void }) {
  const text = useText().hero;
  return (
    <header className="relative overflow-hidden px-5 pt-6 pb-14 sm:px-10 sm:pb-20">
      <StaffLines className="absolute -top-3 right-0 w-full max-w-160 sm:top-0" />
      <div className="relative">
        <div className="flex items-center justify-between">
          <p className="font-serif text-xl font-medium">Sheet piano</p>
          <LanguageSelect />
        </div>
        <p className="mt-28 inline-flex items-center gap-2 border border-line bg-white py-1 pr-1 pl-2.5 text-[13px] leading-5 font-medium sm:mt-32">
          {text.version} <span className="bg-tint px-2 py-0.5 text-accent">{text.content}</span>
        </p>
        <h1 className="mt-5 max-w-136 font-serif text-[40px] leading-12 font-medium tracking-tight text-balance sm:text-[56px] sm:leading-16">
          {text.title}
        </h1>
        <p className="mt-5 max-w-110 text-lg leading-7 text-muted">{text.subtitle}</p>
        {/* As high as the form, so that nothing jumps when it comes. */}
        <div className="mt-8 min-h-20 max-w-136 max-sm:min-h-45">{children}</div>
        <p className="mt-8 max-w-136 border-t border-line pt-4 text-sm leading-6 text-muted">
          {text.note}{" "}
          <a
            href="#sheet"
            onClick={onSamples}
            className="font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-ink"
          >
            {text.open}
          </a>
        </p>
      </div>
    </header>
  );
}
