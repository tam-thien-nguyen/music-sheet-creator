type HeadingProps = { first: string; second: string };

/** Two sentences in two tones, with a green mark on the edge of the column. */
export function Heading({ first, second }: HeadingProps) {
  return (
    <h2 className="relative px-5 text-2xl leading-8 font-medium text-balance tracking-tight before:absolute before:top-1 before:-left-px before:h-6 before:w-0.5 before:bg-accent sm:px-10 sm:text-4xl sm:leading-11 sm:before:top-2 sm:before:h-7">
      {first} <span className="text-muted sm:block">{second}</span>
    </h2>
  );
}
