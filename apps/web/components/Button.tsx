import type { ComponentProps } from "react";

type Look = { primary?: boolean };

const look = ({ primary }: Look) =>
  `inline-flex h-11 cursor-pointer items-center justify-center gap-2.5 rounded-md border px-4 font-medium whitespace-nowrap transition-colors disabled:cursor-default disabled:opacity-60 ${
    primary
      ? "border-ink bg-ink text-white hover:not-disabled:bg-ink/85"
      : "border-line bg-white hover:not-disabled:border-muted"
  }`;

export function Button({ primary, className = "", ...props }: Look & ComponentProps<"button">) {
  return <button type="button" className={`${look({ primary })} ${className}`} {...props} />;
}

export function ButtonLink({ primary, className = "", ...props }: Look & ComponentProps<"a">) {
  return <a className={`${look({ primary })} ${className}`} {...props} />;
}
