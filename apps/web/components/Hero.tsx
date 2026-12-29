import { ButtonLink } from "./Button";
import { StaffLines } from "./StaffLines";

export function Hero() {
  return (
    <header className="relative overflow-hidden px-5 pt-6 pb-14 sm:px-10 sm:pb-20">
      <StaffLines className="absolute -top-3 right-0 w-full max-w-160 sm:top-0" />
      <div className="relative">
        <p className="font-serif text-xl font-medium">Sheet piano</p>
        <p className="mt-28 inline-flex items-center gap-2 border border-line bg-white py-1 pr-1 pl-2.5 text-[13px] leading-5 font-medium sm:mt-32">
          Bản thử <span className="bg-tint px-2 py-0.5 text-accent">Bài mẫu</span>
        </p>
        <h1 className="mt-5 max-w-136 font-serif text-[40px] leading-12 font-medium tracking-tight text-balance sm:text-[56px] sm:leading-16">
          Từ bài nhạc ra sheet piano
        </h1>
        <p className="mt-5 max-w-110 text-lg leading-7 text-muted">
          Xem sheet, nghe lại từng nốt, rồi tải PDF để tập.
        </p>
        <ButtonLink primary href="#sheet" className="mt-8">
          Xem bài mẫu <span aria-hidden>›</span>
        </ButtonLink>
        <p className="mt-6 text-sm text-balance text-muted">
          Bản này chạy với bài mẫu. Link YouTube và file nhạc sẽ có ở bước sau.
        </p>
      </div>
    </header>
  );
}
