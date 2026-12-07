"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n/client";

/**
 * "Step x of n" bars at the top of a lesson (tema "Kayu & Senar"): one bar per block of the lesson, filled up to the
 * block being read. Follows the page scroll; the blocks are the children of `[data-lesson-blocks]`.
 */
export function LessonSteps({ color }: { color: string }) {
  const t = useT();
  const [count, setCount] = useState(0);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    const root = document.querySelector("[data-lesson-blocks]");
    if (!root) return;
    const items = () => Array.from(root.children) as HTMLElement[];
    const update = () => {
      const list = items();
      setCount(list.length);
      const line = window.innerHeight * 0.45;
      let i = 0;
      list.forEach((el, n) => {
        if (el.getBoundingClientRect().top <= line) i = n;
      });
      // At the very bottom of the page the last block counts as read.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) i = list.length - 1;
      setCurrent(i);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  if (count < 2) return null;
  return (
    <div
      className="grid gap-1"
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={count}
      aria-valuenow={current + 1}
      aria-label={t("Step {0} of {1}", current + 1, count)}
    >
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={i < current ? "h-1.5 rounded-full" : i === current ? "h-1.5 rounded-full bg-accent" : "h-1.5 rounded-full bg-border dark:bg-input"}
          style={i < current ? { backgroundColor: color } : undefined}
        />
      ))}
    </div>
  );
}
