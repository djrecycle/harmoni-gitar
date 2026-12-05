import { cn } from "@/lib/utils";

const C = 2 * Math.PI * 56;

/**
 * Progress ring styled like the rosette around a classical guitar's sound hole (tema "Kayu & Senar").
 * Meant for dark rosewood cards (`bg-rosewood`); colours come from the `.rosette-*` classes in globals.css.
 */
export function Rosette({
  done,
  total,
  label,
  sub,
  className,
}: {
  done: number;
  total: number;
  /** Accessible description of the ring. */
  label: string;
  /** Small line under the number in the sound hole, e.g. "dari 35′". */
  sub?: string;
  className?: string;
}) {
  const progress = total > 0 ? Math.min(1, Math.max(0, done / total)) : 0;
  return (
    <svg viewBox="0 0 128 128" className={cn("size-32 shrink-0", className)} role="img" aria-label={label}>
      <circle cx="64" cy="64" r="56" strokeWidth="10" className="rosette-track" />
      {progress > 0 && (
        <circle
          cx="64"
          cy="64"
          r="56"
          strokeWidth="10"
          className="rosette-arc"
          strokeDasharray={`${C * progress} ${C}`}
          transform="rotate(-90 64 64)"
        />
      )}
      <circle cx="64" cy="64" r="44" strokeWidth="6" className="rosette-tiles" />
      <circle cx="64" cy="64" r="44" strokeWidth="6" className="rosette-tiles-alt" />
      <circle cx="64" cy="64" r="36" className="rosette-hole" />
      <text x="64" y={sub ? 66 : 73} textAnchor="middle" className="fill-rosewood-foreground font-display text-[26px] font-extrabold" aria-hidden="true">
        {done}′
      </text>
      {sub && (
        <text x="64" y="82" textAnchor="middle" className="fill-rosewood-muted text-[11px] font-semibold" aria-hidden="true">
          {sub}
        </text>
      )}
    </svg>
  );
}

const C_LG = 2 * Math.PI * 88;

/**
 * Large rosette with a clock in the sound hole, for the practice timer on a light card. The arc shows the time left
 * in the current segment (it shrinks as the segment runs).
 */
export function RosetteClock({
  left,
  time,
  caption,
  label,
  dim,
  className,
}: {
  /** Fraction of the segment still left, 0–1. */
  left: number;
  time: string;
  caption?: string;
  label: string;
  /** Paused or not started: the clock is drawn fainter. */
  dim?: boolean;
  className?: string;
}) {
  const f = Math.min(1, Math.max(0, left));
  return (
    <svg viewBox="0 0 200 200" className={cn("rosette-lg size-48 shrink-0 sm:size-56", className)} role="img" aria-label={label}>
      <circle cx="100" cy="100" r="88" strokeWidth="12" className="rosette-track" />
      {f > 0 && (
        <circle cx="100" cy="100" r="88" strokeWidth="12" className="rosette-arc" strokeDasharray={`${C_LG * f} ${C_LG}`} transform="rotate(-90 100 100)" />
      )}
      <circle cx="100" cy="100" r="72" strokeWidth="7" className="rosette-tiles" />
      <circle cx="100" cy="100" r="72" strokeWidth="7" className="rosette-tiles-alt" />
      <circle cx="100" cy="100" r="66" strokeWidth="1.5" className="rosette-ring" />
      <circle cx="100" cy="100" r="62" className="rosette-hole" />
      <text
        x="100"
        y={caption ? 106 : 113}
        textAnchor="middle"
        className={cn("font-display text-[38px] font-extrabold tabular-nums", dim ? "fill-rosewood-muted" : "fill-rosewood-foreground")}
        aria-hidden="true"
      >
        {time}
      </text>
      {caption && (
        <text x="100" y="128" textAnchor="middle" className="fill-rosewood-muted text-[12px] font-bold" aria-hidden="true">
          {caption}
        </text>
      )}
    </svg>
  );
}
