"use client";

import { timeAt, toPlayback, type Format } from "@music-sheet-creator/score";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { Footer } from "@/components/Footer";
import { Heading } from "@/components/Heading";
import { Hero } from "@/components/Hero";
import { PlayerBar } from "@/components/PlayerBar";
import { SheetView } from "@/components/SheetView";
import { Tabs } from "@/components/Tabs";
import { usePlayer } from "@/lib/player";
import { samples, type SampleId } from "@/lib/sample";
import { useSheet } from "@/lib/sheet";
import { FORMAT_NAMES, pdfName } from "@/lib/text";

const SAMPLE_NAMES: Record<SampleId, string> = { song: "Bài hát", solo: "Piano độc tấu" };

export default function Page() {
  return (
    <div className="mx-3 border-x border-line sm:mx-6 lg:mx-auto lg:max-w-280">
      <Hero />
      <main id="sheet" className="border-t border-line pt-14 pb-4 sm:pt-20">
        <Heading first="Xem và nghe sheet." second="Chỗ nào sai thì nghe ra ngay." />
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
  const format: Format = useSearchParams().get("format") === "piano" ? "piano" : "lead";
  const [sample, setSample] = useState<SampleId>("song");
  const [pdf, setPdf] = useState<"idle" | "busy" | "failed">("idle");
  const score = samples[sample];
  const track = useMemo(
    () => ({ notes: toPlayback(score, format), length: timeAt(score, score.length) }),
    [score, format],
  );
  const { status, position, play, pause, stop, seek } = usePlayer(track);
  const sheet = useSheet(score, format, position, status === "playing");

  const selectSample = (id: SampleId) => {
    stop();
    setSample(id);
  };

  const selectFormat = (id: Format) => {
    const url = new URL(location.href);
    url.searchParams.set("format", id);
    history.replaceState(null, "", url);
  };

  const downloadPdf = async () => {
    setPdf("busy");
    try {
      // jsPDF is big, and many people only look.
      const { makePdf } = await import("@/lib/pdf");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await makePdf(score, format));
      link.download = pdfName(score.title, format);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      setPdf("idle");
    } catch {
      setPdf("failed");
    }
  };

  const error =
    status === "failed"
      ? "Không tải được tiếng piano. Kiểm tra mạng rồi bấm lại."
      : pdf === "failed"
        ? "Không tạo được PDF. Bạn thử lại nhé."
        : undefined;

  return (
    <div className="rounded-xl border border-line bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-2 *:max-sm:w-full sm:px-5 sm:pt-5">
        <Tabs label="Bài mẫu" tabs={SAMPLE_NAMES} active={sample} onSelect={selectSample} />
        <Tabs label="Kiểu sheet" tabs={FORMAT_NAMES} active={format} onSelect={selectFormat} />
      </div>
      <p className="px-3 py-3 text-sm text-muted sm:px-6">Bấm vào một nốt để nghe từ đó.</p>
      <div>
        <div className="px-2 pb-2 sm:px-5 sm:pb-5">
          <SheetView
            title={score.title}
            composer={score.composer}
            container={sheet.container}
            onClick={(target) => {
              const second = sheet.secondOf(target);
              if (second !== undefined) void play(second);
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
        />
      </div>
    </div>
  );
}
