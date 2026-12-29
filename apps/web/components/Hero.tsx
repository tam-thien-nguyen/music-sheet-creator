import { useText } from "@/lib/language";
import { ButtonLink } from "./Button";
import { LanguageSelect } from "./LanguageSelect";
import { StaffLines } from "./StaffLines";

export function Hero() {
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
        <ButtonLink primary href="#sheet" className="mt-8">
          {text.open} <span aria-hidden>›</span>
        </ButtonLink>
        <p className="mt-6 text-sm text-balance text-muted">{text.note}</p>
      </div>
    </header>
  );
}
