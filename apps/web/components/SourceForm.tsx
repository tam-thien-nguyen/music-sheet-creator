import { useText } from "@/lib/language";
import type { SourceProblem } from "@/lib/recording";
import { Button } from "./Button";
import { Spinner } from "./Spinner";

type SourceFormProps = {
  isBusy: boolean;
  problem: SourceProblem | undefined;
  /** The password field was here a moment ago, so the cursor stays. */
  autoFocus: boolean;
  /** A link or a file. */
  onSource: (source: string | File) => void;
};

export function SourceForm({ isBusy, problem, autoFocus, onSource }: SourceFormProps) {
  const text = useText().source;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSource(String(new FormData(event.currentTarget).get("link")));
      }}
    >
      <div className="flex gap-2 max-sm:flex-col">
        <input
          name="link"
          required
          autoFocus={autoFocus}
          readOnly={isBusy}
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder={text.link}
          aria-label={text.link}
          aria-invalid={problem === "link"}
          className="h-11 min-w-0 flex-1 rounded-md border border-line bg-white px-3.5 placeholder:text-muted max-sm:flex-none"
        />
        <Button primary type="submit" disabled={isBusy} aria-busy={isBusy} className="sm:min-w-36">
          {isBusy ? text.getting : text.get} {isBusy ? <Spinner /> : <span aria-hidden>›</span>}
        </Button>
      </div>
      {problem && (
        <p role="alert" className="mt-3 text-sm leading-5 text-danger">
          {text.problems[problem]}
        </p>
      )}
      <p className="mt-3 text-sm leading-6 text-muted">
        <label
          className={`font-medium text-ink underline decoration-line underline-offset-4 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${
            isBusy ? "opacity-60" : "cursor-pointer hover:decoration-ink"
          }`}
        >
          {text.file}
          <input
            type="file"
            accept="audio/*,video/*"
            disabled={isBusy}
            className="sr-only"
            onChange={(event) => {
              const [file] = event.target.files ?? [];
              // The same file can be chosen again.
              event.target.value = "";
              if (file) onSource(file);
            }}
          />
        </label>{" "}
        {text.rights}
      </p>
    </form>
  );
}
