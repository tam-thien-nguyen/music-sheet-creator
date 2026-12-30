import { useText } from "@/lib/language";
import type { PasswordProblem } from "@/lib/membership";
import { Button } from "./Button";
import { Spinner } from "./Spinner";

type PasswordFormProps = {
  isBusy: boolean;
  problem: PasswordProblem | undefined;
  onPassword: (password: string) => void;
};

/** Stands where the form for a new song comes afterwards. */
export function PasswordForm({ isBusy, problem, onPassword }: PasswordFormProps) {
  const text = useText().password;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onPassword(String(new FormData(event.currentTarget).get("password")));
      }}
    >
      <div className="flex gap-2 max-sm:flex-col">
        <input
          name="password"
          type="password"
          required
          readOnly={isBusy}
          autoComplete="current-password"
          placeholder={text.label}
          aria-label={text.label}
          aria-invalid={problem === "wrong-password"}
          className="h-11 min-w-0 flex-1 rounded-md border border-line bg-white px-3.5 placeholder:text-muted max-sm:flex-none"
        />
        <Button primary type="submit" disabled={isBusy} aria-busy={isBusy} className="sm:min-w-36">
          {text.enter} {isBusy ? <Spinner /> : <span aria-hidden>›</span>}
        </Button>
      </div>
      {problem && (
        <p role="alert" className="mt-3 text-sm leading-5 text-danger">
          {text.problems[problem]}
        </p>
      )}
      <p className="mt-3 text-sm leading-6 text-muted">{text.why}</p>
    </form>
  );
}
