"use client";

import { useState } from "react";
import { CircleCheck, CircleHelp, CircleX } from "lucide-react";
import { InlineMarkdown } from "@/components/markdown";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";

/** A small multiple-choice question with instant feedback (answers are not graded or stored). */
export function Quiz({ question, options, answer, explain }: { question: string; options: string[]; answer: number; explain?: string }) {
  const t = useT();
  const [picked, setPicked] = useState<number | null>(null);
  const right = picked === answer;
  return (
    <div className="rounded-[1.25rem] border bg-card p-4">
      <p className="mb-1 flex items-center gap-1.5 text-xs font-extrabold tracking-[0.06em] text-xp uppercase">
        <CircleHelp className="size-4" /> {t("Quick quiz")}
      </p>
      {/* The question is bold already: emphasis inside it shows in colour. */}
      <p className="font-display mb-3 text-lg leading-snug font-extrabold [&_strong]:text-primary">
        <InlineMarkdown>{question}</InlineMarkdown>
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o, i) => {
          const show = picked !== null && (i === picked || (right && i === answer));
          return (
            <button
              key={i}
              type="button"
              onClick={() => setPicked(i)}
              aria-pressed={picked === i}
              className={cn(
                "flex min-h-12 items-center gap-2 rounded-[0.9rem] border-2 px-3.5 py-2.5 text-left text-[0.95rem] font-bold transition-colors",
                show && i === answer && "border-success bg-success-soft",
                show && i !== answer && "border-danger bg-danger-soft",
                !show && "hover:bg-muted",
              )}
            >
              {show && (i === answer ? <CircleCheck className="size-4 shrink-0 text-success" /> : <CircleX className="size-4 shrink-0 text-danger" />)}
              <span>
                <InlineMarkdown>{o}</InlineMarkdown>
              </span>
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <p role="status" className={cn("mt-3 text-sm font-semibold", right ? "text-success" : "text-danger")}>
          {right ? t("Correct!") : t("Not quite. Try another answer.")}
          {right && explain && <span className="mt-1 block font-normal text-muted-foreground">
              <InlineMarkdown>{explain}</InlineMarkdown>
            </span>}
        </p>
      )}
    </div>
  );
}
