/** A staff that flows out of the page. Only decoration. */
export function StaffLines({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 640 360" fill="none" stroke="url(#staff)" strokeWidth="1.5" aria-hidden className={className}>
      <defs>
        <linearGradient id="staff">
          <stop offset="0" stopColor="#1fc08c" stopOpacity="0" />
          <stop offset="0.35" stopColor="#1fc08c" />
          <stop offset="1" stopColor="#a6e34b" />
        </linearGradient>
      </defs>
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          d={`M0 ${236 + 13 * i}C130 ${262 + 11 * i} 214 ${238 + 9 * i} 318 ${168 + 12 * i}S508 ${40 + 21 * i} 640 ${76 + 27 * i}`}
        />
      ))}
    </svg>
  );
}
