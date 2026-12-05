import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { ArrowLeft, ArrowRight, CircleCheck, Clock, Lock, Timer } from "lucide-react";
import { LessonBlocks } from "@/components/lesson/blocks";
import { CompleteLessonButton } from "@/components/lesson/complete-button";
import { SelfCheck } from "@/components/lesson/self-check";
import { Button } from "@/components/ui/button";
import { Alert, Badge, EmptyState } from "@/components/ui/misc";
import { db, schema } from "@/db";
import { EXTRA_SEGMENT, checklistStates, getExtraLessons, getUnitCheck, getUnitMap, markLessonOpened, type MapLesson, type MapUnit } from "@/lib/curriculum";
import { LESSON_KIND_LABEL } from "@/lib/labels";
import { getAvailablePieces } from "@/lib/pieces";
import { requireStudent } from "@/lib/session";
import { cn, formatDate } from "@/lib/utils";
import { getT } from "@/i18n/server";

type Props = { params: Promise<{ unit: string; pelajaran: string }> };

type Found = { map: MapUnit[]; extras: MapLesson[]; unit: MapUnit | null; lesson: MapLesson; prev?: MapLesson; next?: MapLesson };

/** The lesson in a unit, or (unit segment "tambahan") extra material given to this student. */
async function find(studentId: string, unitSlug: string, lessonSlug: string): Promise<Found | null> {
  const [map, extras] = await Promise.all([getUnitMap(studentId), getExtraLessons(studentId)]);
  if (unitSlug === EXTRA_SEGMENT) {
    const lesson = extras.find((l) => l.slug === lessonSlug);
    return lesson ? { map, extras, unit: null, lesson } : null;
  }
  const unit = map.find((u) => u.slug === unitSlug);
  const idx = unit?.lessons.findIndex((l) => l.slug === lessonSlug) ?? -1;
  if (!unit || idx < 0) return null;
  return { map, extras, unit, lesson: unit.lessons[idx], prev: unit.lessons[idx - 1], next: unit.lessons[idx + 1] };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const student = await requireStudent();
  const { unit, pelajaran } = await params;
  const f = await find(student.id, unit, pelajaran);
  return { title: f?.lesson.title ?? "-" };
}

export default async function LessonPage({ params }: Props) {
  const student = await requireStudent();
  const t = await getT();
  const { unit: unitSlug, pelajaran } = await params;
  const f = await find(student.id, unitSlug, pelajaran);
  if (!f) notFound();
  const { unit, lesson, prev, next } = f;

  if (lesson.state === "locked") {
    return (
      <EmptyState
        icon={<Lock />}
        title={t("This lesson is still locked")}
        action={
          <Button asChild variant="outline">
            <Link href="/siswa/belajar">{t("Back to the learning map")}</Link>
          </Button>
        }
      >
        {unit?.unlocked ? t("Finish the lesson before it first.") : t("This unit opens after your teacher approves the unit check of the unit before.")}
      </EmptyState>
    );
  }

  await markLessonOpened(student.id, lesson.id);
  const blocks = await db.select().from(schema.lessonBlock).where(eq(schema.lessonBlock.lessonId, lesson.id)).orderBy(asc(schema.lessonBlock.order));
  const checklists = await checklistStates(
    student.id,
    blocks.filter((b) => b.type === "checklist").map((b) => b.id),
  );
  const checkItems = lesson.kind === "check" && unit ? await getUnitCheck(student.id, unit.id) : [];
  const pieces = blocks.some((b) => b.type === "score") ? new Map((await getAvailablePieces(student.id, f.map, f.extras)).map((p) => [p.slug, p])) : new Map();
  const nextUnit = unit && f.map.find((u) => u.order > unit.order);

  const color = unit?.color ?? "var(--success)";
  const index = unit ? unit.lessons.findIndex((l) => l.id === lesson.id) : -1;
  const backHref = unit ? `/siswa/belajar?unit=${unit.slug}` : "/siswa/belajar";

  return (
    <article className="mx-auto max-w-3xl">
      <div className="mb-3 flex items-center gap-3">
        <Link
          href={backHref}
          aria-label={t("Back to the learning map")}
          className="grid size-11 shrink-0 place-items-center rounded-full border bg-card transition-colors hover:bg-muted"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <p className="min-w-0 flex-1 truncate text-center text-[0.8rem] font-bold text-muted-foreground">
          {unit ? `${t("Unit {0}", unit.order)} · ${t("Lesson {0} of {1}", index + 1, unit.lessons.length)}` : t("Extra material")}
        </p>
        {/* Keeps the line centred; shows the minutes on the right like the design's chip. */}
        <span className="flex h-8 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full border bg-card px-2.5 text-xs font-extrabold">
          <Clock className="size-3.5" /> {lesson.estimatedMinutes ?? "–"}′
        </span>
      </div>
      {unit && unit.lessons.length > 1 && (
        <div
          className="mb-5 grid gap-1"
          style={{ gridTemplateColumns: `repeat(${unit.lessons.length}, minmax(0, 1fr))` }}
          role="img"
          aria-label={t("Lesson {0} of {1}", index + 1, unit.lessons.length)}
        >
          {unit.lessons.map((l) => (
            <span
              key={l.id}
              className={cn("h-1.5 rounded-full", l.id === lesson.id ? "bg-accent" : l.state === "done" ? "" : "bg-border dark:bg-input")}
              style={l.state === "done" && l.id !== lesson.id ? { backgroundColor: color } : undefined}
            />
          ))}
        </div>
      )}

      <header className="mb-6">
        <h1 className="text-[1.9rem] leading-[1.05] font-extrabold sm:text-4xl">{lesson.title}</h1>
        {lesson.summary && <p className="mt-2 text-[0.95rem] leading-relaxed text-muted-foreground">{lesson.summary}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span
            className="rounded-full px-2.5 py-1 text-xs font-bold text-white"
            style={{ backgroundColor: color }}
          >
            {t(LESSON_KIND_LABEL[lesson.kind])}
          </span>
          {lesson.estimatedMinutes && (
            <span className="rounded-full border bg-card px-2.5 py-1 text-xs font-bold">
              {lesson.estimatedMinutes} {t("min")}
            </span>
          )}
          {lesson.state === "done" && (
            <Badge tone="success" className="py-1 font-bold">
              <CircleCheck className="size-3.5" /> {t("Done {0}", formatDate(lesson.doneAt))}
            </Badge>
          )}
        </div>
      </header>

      <LessonBlocks blocks={blocks} checklists={checklists} pieces={pieces} />

      {lesson.kind === "check" && unit && (
        <section className="mt-6 grid gap-3">
          <h2 className="text-lg font-extrabold">{t("How ready are you?")}</h2>
          <p className="text-sm text-muted-foreground">{t("Be honest: pick Not yet, Almost, or Got it for each skill. Your teacher checks it with you and then opens the next unit.")}</p>
          <SelfCheck items={checkItems} />
          {lesson.state === "done" && nextUnit && !nextUnit.unlocked && <Alert kind="info">{t("Sent! Your teacher will check it with you and open {0}.", nextUnit.title)}</Alert>}
        </section>
      )}

      {lesson.state !== "done" && (
        <Button asChild variant="outline" size="lg" className="mt-6 w-full rounded-[0.9rem] border-[1.5px] border-rosewood font-extrabold text-rosewood sm:w-fit dark:border-rosewood-muted dark:text-rosewood-foreground">
          <Link href="/siswa/latihan">
            <Timer /> {t("Practise now")}
          </Link>
        </Button>
      )}

      <nav aria-label={t("Lessons")} className="mt-6 flex justify-between gap-3 text-sm font-semibold">
        {prev && unit ? (
          <Link href={`/siswa/belajar/${unit.slug}/${prev.slug}`} className="inline-flex min-w-0 items-center gap-1 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4 shrink-0" /> <span className="truncate">{prev.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {next && unit && next.state !== "locked" && (
          <Link href={`/siswa/belajar/${unit.slug}/${next.slug}`} className="inline-flex min-w-0 items-center gap-1 text-right text-primary hover:underline">
            <span className="truncate">{next.title}</span> <ArrowRight className="size-4 shrink-0" />
          </Link>
        )}
      </nav>

      {/* One main action that stays at the bottom of the screen while reading (above the phone's bottom menu). */}
      <footer className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 mt-4 rounded-2xl border bg-card/95 p-2.5 shadow-lg backdrop-blur md:bottom-4">
        {lesson.state === "done" ? (
          <Button asChild size="lg" className="h-12 w-full rounded-[0.9rem] text-base font-extrabold">
            <Link href="/siswa/latihan">
              <Timer /> {t("Practise now")}
            </Link>
          </Button>
        ) : (
          <CompleteLessonButton lessonId={lesson.id} done={false} className="h-12 w-full rounded-[0.9rem] text-base font-extrabold" />
        )}
      </footer>
    </article>
  );
}
