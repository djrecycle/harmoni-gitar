import type { Metadata } from "next";
import Link from "next/link";
import { Check, Clock, Gift, Lock, Play, PlayCircle, CircleCheck } from "lucide-react";
import { XP, lessonStars } from "@/lib/achievements";
import { EXTRA_SEGMENT, getExtraLessons, getUnitMap, nextLesson, type MapLesson, type MapUnit } from "@/lib/curriculum";
import { LESSON_KIND_LABEL } from "@/lib/labels";
import { requireStudent } from "@/lib/session";
import { cn } from "@/lib/utils";
import { getT } from "@/i18n/server";
import type { Translate } from "@/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Learn") };
}

/** Unit colour, or the theme's green when the unit has none. */
const unitColor = (u: MapUnit) => u.color ?? "var(--success)";

export default async function LearnMapPage({ searchParams }: { searchParams: Promise<{ unit?: string }> }) {
  const student = await requireStudent();
  const [t, sp] = await Promise.all([getT(), searchParams]);
  const [map, extras] = await Promise.all([getUnitMap(student.id), getExtraLessons(student.id)]);
  const next = nextLesson(map);
  // The unit shown: the one picked in the chips, else the one with the next lesson, else the last open one.
  const unit = map.find((u) => u.slug === sp.unit) ?? next?.unit ?? [...map].reverse().find((u) => u.unlocked) ?? map[0];
  const stars = await lessonStars(student.id, unit?.lessons.filter((l) => l.state === "done").map((l) => l.id) ?? []);

  return (
    <>
      <header className="mb-3 flex items-baseline justify-between gap-3 md:mb-6">
        <h1 className="text-[1.75rem] leading-tight font-extrabold md:text-3xl">{t("Learn")}</h1>
        <span className="text-[0.8rem] font-bold text-muted-foreground">{t("Your guitar journey")}</span>
      </header>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="grid gap-3">
          {map.length > 1 && (
            <nav aria-label={t("Units")} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
              {map.map((u) => {
                const on = u.id === unit?.id;
                return (
                  <Link
                    key={u.id}
                    href={`/siswa/belajar?unit=${u.slug}`}
                    scroll={false}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[0.8rem] whitespace-nowrap",
                      on ? "font-extrabold text-white" : "border-[1.5px] border-input bg-card font-bold text-muted-foreground hover:text-foreground",
                    )}
                    style={on ? { backgroundColor: unitColor(u) } : undefined}
                  >
                    {!u.unlocked && <Lock className="size-3.5" style={on ? undefined : { color: unitColor(u) }} aria-label={t("Locked")} />}
                    {t("Unit {0}", u.order)} · {u.title}
                  </Link>
                );
              })}
            </nav>
          )}

          {unit ? <UnitPath unit={unit} stars={stars} t={t} /> : <p className="text-sm text-muted-foreground">{t("No lessons yet.")}</p>}
        </div>

        {extras.length > 0 && (
          <section className="rounded-2xl border border-accent/40 bg-card p-4 shadow-xs sm:p-5">
            <div className="mb-3 flex items-start gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
                <Gift className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-extrabold">{t("Extra material")}</h2>
                <p className="text-sm text-muted-foreground">{t("Material your teacher gave you, outside the units. You can open it any time.")}</p>
              </div>
            </div>
            <ol className="grid gap-1.5">
              {extras.map((l) => (
                <li key={l.id}>
                  <Link href={`/siswa/belajar/${EXTRA_SEGMENT}/${l.slug}`} className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-muted">
                    <span
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold",
                        l.state === "done" ? "bg-success text-white" : "bg-accent/20 text-foreground",
                      )}
                    >
                      {l.state === "done" ? <CircleCheck className="size-5" /> : <PlayCircle className="size-4.5" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{l.title}</span>
                      <LessonMeta lesson={l} t={t} />
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </>
  );
}

function LessonMeta({ lesson, t, xp, className }: { lesson: MapLesson; t: Translate; /** Show the XP the lesson gives. */ xp?: boolean; className?: string }) {
  return (
    <span className={cn("flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground", className)}>
      {t(LESSON_KIND_LABEL[lesson.kind])}
      {lesson.estimatedMinutes && (
        <span className="inline-flex items-center gap-0.5">
          <Clock className="size-3" /> {lesson.estimatedMinutes}′
        </span>
      )}
      {xp && <span className="font-bold text-xp">+{XP.perLesson} XP</span>}
    </span>
  );
}

/** One unit: a summary card in the unit's colour, then its lessons as stops along a guitar neck. */
function UnitPath({ unit: u, stars, t }: { unit: MapUnit; stars: Map<string, number>; t: Translate }) {
  const color = unitColor(u);
  const currentIndex = u.lessons.findIndex((l) => l.state === "open");
  // Lessons after the current one, not counting the unit check at the end (it is named on its own).
  const check = u.lessons.find((l) => l.kind === "check");
  const after = currentIndex >= 0 ? u.lessons.slice(currentIndex + 1).filter((l) => l !== check).length : 0;

  return (
    <section aria-labelledby={`unit-${u.id}`} className="grid gap-3">
      <div className="flex items-center gap-3 rounded-[1.1rem] px-4 py-3 text-white" style={{ backgroundColor: color }}>
        <div className="min-w-0 flex-1">
          <h2 id={`unit-${u.id}`} className="text-lg font-extrabold">
            {t("Unit {0}", u.order)} · {u.title}
          </h2>
          {u.description && <p className="mt-0.5 text-xs leading-snug text-white/85">{u.description}</p>}
        </div>
        {u.unlocked && u.lessons.length > 0 ? (
          <div className="shrink-0 text-center">
            <p className="font-display text-2xl leading-none font-extrabold">
              {u.done}
              <span className="text-sm text-white/70">/{u.lessons.length}</span>
            </p>
            <p className="mt-0.5 text-[0.7rem] font-semibold text-white/85">{t("lessons")}</p>
          </div>
        ) : (
          !u.unlocked && <Lock className="size-6 shrink-0" />
        )}
      </div>

      {!u.unlocked ? (
        <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">{t("Locked. It opens after your teacher approves the unit check of the unit before.")}</p>
      ) : !u.lessons.length ? (
        <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">{t("The lessons of this unit are being prepared.")}</p>
      ) : (
        <div className="relative mx-auto w-full max-w-xl pb-2">
          {/* The neck: rosewood fingerboard with a bone nut and six strings; each lesson row ends in a fret. */}
          <div aria-hidden="true" className="fretboard absolute inset-y-0 left-1/2 w-[5.5rem] -translate-x-1/2">
            <div className="fretboard-nut absolute inset-x-[-3px] top-0 h-3 rounded-[3px]" />
            <div className="absolute inset-y-0 left-2.5 right-2.5 flex justify-between">
              {[2, 2, 2, 1.5, 1.5, 1].map((w, i) => (
                <span key={i} className={i < 3 ? "fretboard-string-wound" : "fretboard-string"} style={{ width: w }} />
              ))}
            </div>
          </div>

          <ol className="relative pt-6">
            {u.lessons.map((l, i) => (
              <LessonStop key={l.id} unit={u} lesson={l} index={i} color={color} stars={stars.get(l.id)} t={t} />
            ))}
          </ol>

          {currentIndex >= 0 && (after > 0 || (check && check !== u.lessons[currentIndex])) && (
            <p className="relative mx-auto mt-2 w-fit max-w-full rounded-full border bg-card px-3 py-1.5 text-center text-xs font-bold text-muted-foreground">
              {after > 0 && check
                ? t("{0} more lessons after this one, then {1}", after, check.title)
                : after > 0
                  ? t("{0} more lessons after this one", after)
                  : t("After this: {0}", check!.title)}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function LessonStop({ unit, lesson: l, index: i, color, stars, t }: { unit: MapUnit; lesson: MapLesson; index: number; color: string; stars?: number; t: Translate }) {
  const left = i % 2 === 0; // labels alternate sides of the neck
  const here = l.state === "open";
  const stateLabel = l.state === "done" ? t("done") : here ? t("You are here") : t("Locked");

  const node =
    l.state === "done" ? (
      <span className="grid size-10 place-items-center rounded-full bg-card" style={{ boxShadow: `0 0 0 4px ${color}`, color }}>
        <Check className="size-5" strokeWidth={3} />
      </span>
    ) : here ? (
      <span className="grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_0_0_5px_var(--background),0_0_0_9px_var(--accent),0_10px_22px_-6px_rgba(200,75,23,0.8)]">
        <Play className="ml-0.5 size-6 fill-current" />
      </span>
    ) : (
      <span className="grid size-10 place-items-center rounded-full border-2 border-dashed border-input bg-card text-[0.95rem] font-extrabold text-muted-foreground">
        {l.state === "locked" ? <Lock className="size-4" /> : i + 1}
      </span>
    );

  const label = here ? (
    <span className={cn("block rounded-[0.9rem] border-2 border-primary bg-card px-2.5 py-2", left ? "text-right" : "text-left")}>
      <span className="block text-[0.7rem] font-extrabold tracking-wide text-primary uppercase">{t("You are here")}</span>
      <span className="block text-sm leading-tight font-extrabold">{l.title}</span>
      <LessonMeta lesson={l} t={t} xp className={cn("mt-0.5", left && "justify-end")} />
    </span>
  ) : (
    <span className={cn("block", left ? "text-right" : "text-left")}>
      <span className="block text-[0.7rem] font-bold text-muted-foreground">{t("Lesson {0}", i + 1)}</span>
      <span className={cn("block text-sm leading-tight font-extrabold", l.state === "locked" && "text-muted-foreground")}>{l.title}</span>
      {l.state === "done" && stars ? (
        <span className="mt-0.5 block text-xs tracking-[2px] text-[#d08a12]" role="img" aria-label={t("{0} stars", stars)}>
          {"★".repeat(stars)}
          <span className="text-[#d8c4a6] dark:text-input">{"★".repeat(3 - stars)}</span>
        </span>
      ) : (
        <LessonMeta lesson={l} t={t} className={cn("mt-0.5", left && "justify-end")} />
      )}
    </span>
  );

  const row = (
    <>
      <span className="min-w-0 pr-1">{left && label}</span>
      <span className="relative grid place-items-center self-stretch">
        {node}
        <span aria-hidden="true" className="fretboard-fret absolute inset-x-0 bottom-0 h-1" />
      </span>
      <span className="min-w-0 pl-1">{!left && label}</span>
    </>
  );
  const rowClass = "grid min-h-[5.75rem] grid-cols-[minmax(0,1fr)_5.5rem_minmax(0,1fr)] items-center gap-2 sm:gap-3";
  const aria = `${t("Lesson {0}", i + 1)}, ${l.title}, ${stateLabel}`;

  return (
    <li>
      {l.state === "locked" ? (
        <div className={rowClass} aria-label={aria}>
          {row}
        </div>
      ) : (
        <Link href={`/siswa/belajar/${unit.slug}/${l.slug}`} aria-label={aria} className={cn(rowClass, "group rounded-xl")}>
          {row}
        </Link>
      )}
    </li>
  );
}
