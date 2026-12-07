"use client";

import { useEffect, useRef } from "react";
import { HIGHEST, LOWEST, noteName } from "@/lib/score/pitch";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";

const BLACK = new Set([1, 3, 6, 8, 10]);
const KEY_W = 26;

/** Piano keys over the guitar's range (E2 to the highest fret of string 1): tap a key to write that pitch. */
export function Piano({ notes, flats, onPick }: { notes: Set<number>; flats: boolean; onPick: (midi: number) => void }) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const keys = Array.from({ length: HIGHEST - LOWEST + 1 }, (_, i) => LOWEST + i);
  const whites = keys.filter((m) => !BLACK.has(m % 12));
  const whiteIndex = new Map(whites.map((m, i) => [m, i]));

  // Start scrolled to the middle of the range (around middle C), where most notes are.
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollLeft = (whiteIndex.get(57) ?? 0) * KEY_W - el.clientWidth / 2;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={box} className="overflow-x-auto overscroll-x-contain pb-1" role="group" aria-label={t("Piano")}>
      <div className="relative h-16" style={{ width: whites.length * KEY_W }}>
        {keys.map((m) => {
          const black = BLACK.has(m % 12);
          const on = notes.has(m);
          const left = black ? (whiteIndex.get(m - 1) ?? 0) * KEY_W + KEY_W * 0.68 : (whiteIndex.get(m) ?? 0) * KEY_W;
          return (
            <button
              key={m}
              type="button"
              onClick={() => onPick(m)}
              aria-label={noteName(m, flats)}
              aria-pressed={on}
              title={noteName(m, flats)}
              style={{ left, width: black ? KEY_W * 0.64 : KEY_W }}
              className={cn(
                "absolute top-0 flex items-end justify-center rounded-b-md border pb-1 text-[0.6rem] font-semibold transition-colors",
                black
                  ? cn("z-10 h-10 border-neutral-900", on ? "bg-sky-600" : "bg-neutral-800 hover:bg-neutral-600")
                  : cn("h-16 border-neutral-300", on ? "bg-sky-600 text-white" : "bg-white text-neutral-500 hover:bg-sky-50"),
              )}
            >
              {!black && m % 12 === 0 ? noteName(m, false) : ""}
            </button>
          );
        })}
      </div>
    </div>
  );
}
