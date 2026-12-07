"use client";

import { midiAt, noteName } from "@/lib/score/pitch";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";

const OPEN = ["e", "B", "G", "D", "A", "E"];
const CIRCLED = ["①", "②", "③", "④", "⑤", "⑥"];

/** Sounding pitch name of string s (1–6) at fret f, e.g. open string 1 = "E4". */
export const pitchName = (s: number, f: number, flats: boolean) => noteName(midiAt(s, f), flats);

/**
 * Where the notes are played on the guitar, to check the positions (notes are written on the staff, the piano or
 * the keyboard, not here). The selected beat's notes are filled in; the selected note's other places at the same
 * pitch are outlined and can be tapped to move it there; the note under the mouse on the staff is shown dashed.
 */
export function Fretboard({
  frets,
  notes,
  current,
  alternatives,
  preview,
  flats,
  onSelect,
  onMove,
}: {
  frets: number;
  /** Notes of the selected beat: string -> fret. */
  notes: Map<number, number>;
  /** String of the selected note (of a chord). */
  current: number | null;
  /** Other places for the selected note: string -> fret. */
  alternatives: Map<number, number>;
  /** Places of the pitch under the mouse on the staff: string -> fret. */
  preview: Map<number, number>;
  flats: boolean;
  onSelect: (string: number) => void;
  onMove: (string: number) => void;
}) {
  const t = useT();
  return (
    <div className="overflow-x-auto overscroll-x-contain" role="group" aria-label={t("Fretboard")}>
      <table className="border-separate border-spacing-0.5 text-xs">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-card" />
            {Array.from({ length: frets + 1 }, (_, f) => (
              <th key={f} className={cn("h-4 font-semibold text-muted-foreground", [3, 5, 7, 9, 12].includes(f) && "text-foreground")}>
                {f}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {OPEN.map((name, i) => {
            const s = i + 1;
            return (
              <tr key={s}>
                <th className={cn("sticky left-0 z-10 h-8 w-10 bg-card pr-0.5 text-left text-[0.7rem] font-bold", current === s ? "text-primary" : "text-muted-foreground")} title={t("String {0}", s)}>
                  <span className="pl-1">{CIRCLED[i]}</span> {name}
                </th>
                {Array.from({ length: frets + 1 }, (_, f) => {
                  const on = notes.get(s) === f;
                  const alt = alternatives.get(s) === f;
                  const hover = preview.get(s) === f;
                  const label = `${t("String {0}", s)}, ${t("fret {0}", f)} (${pitchName(s, f, flats)})`;
                  const cell = cn(
                    "flex h-8 w-10 flex-col items-center justify-center rounded-md border leading-none",
                    on
                      ? cn("border-sky-600 bg-sky-600 text-white", current === s && notes.size > 1 && "ring-2 ring-sky-300 ring-offset-1 ring-offset-card")
                      : alt
                        ? "border-2 border-dashed border-sky-600 bg-sky-50 text-sky-800 hover:bg-sky-100 dark:bg-sky-950 dark:text-sky-200"
                        : hover
                          ? "border-2 border-dashed border-primary bg-primary-soft text-primary"
                          : cn("bg-card text-foreground/70", f === 0 && "border-dashed"),
                  );
                  const content = (
                    <>
                      <span className="font-bold">{f}</span>
                      <span className={cn("text-[0.6rem]", on ? "text-white/85" : "opacity-70")}>{pitchName(s, f, flats)}</span>
                    </>
                  );
                  return (
                    <td key={f} className="p-0">
                      {on || alt ? (
                        <button type="button" onClick={() => (on ? onSelect(s) : onMove(s))} aria-pressed={on} aria-label={on ? label : `${t("Move the note here")}: ${label}`} title={alt ? t("Move the note here") : undefined} className={cell}>
                          {content}
                        </button>
                      ) : (
                        <div aria-label={label} className={cell}>
                          {content}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
