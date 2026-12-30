import { useEffect, useState } from "react";
import { useText } from "@/lib/language";
import type { Listening } from "@/lib/listening";
import { formatTime } from "@/lib/text";
import { Button } from "./Button";
import { Spinner } from "./Spinner";

type WaitingSongProps = { title: string; listening: Listening | undefined; onRetry: () => void };

/** Takes the place of the sheet while the AI writes it, and when it could not. */
export function WaitingSong({ title, listening, onRetry }: WaitingSongProps) {
  const text = useText().recording;
  return (
    <article className="rounded-lg border border-line bg-white px-4 py-14 text-center sm:px-10 sm:py-20">
      <h3 className="font-serif text-2xl leading-9 text-balance wrap-anywhere sm:text-[32px] sm:leading-11">{title}</h3>
      {listening?.step === "failed" ? (
        <>
          <p role="alert" className="mx-auto mt-8 max-w-110 leading-6 text-balance text-danger">
            {text.problems[listening.problem]}
          </p>
          <Button onClick={onRetry} className="mt-5">
            {text.again}
          </Button>
        </>
      ) : (
        <>
          <p className="mt-8 flex items-center justify-center gap-2.5 font-medium">
            <Spinner />
            <span role="status">{text.busy}</span>
            {listening && <Clock since={listening.since} />}
          </p>
          <p className="mx-auto mt-2 max-w-150 text-sm leading-6 text-balance text-muted">{text.wait}</p>
        </>
      )}
    </article>
  );
}

/** Shows that something still happens. Read aloud every second it would only disturb. */
function Clock({ since }: { since: number }) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <span aria-hidden className="min-w-10 text-left text-muted tabular-nums">
      {formatTime((now - since) / 1000)}
    </span>
  );
}
