import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, gte, isNotNull } from "drizzle-orm";
import { BookOpen, CalendarDays, Check, ChevronRight, ClipboardList, Flame, MessageSquareQuote, Music, PartyPopper, Play } from "lucide-react";
import { PasswordChangedNotice } from "@/components/password-changed-notice";
import { WeekTracker } from "@/components/practice-summary";
import { Rosette } from "@/components/rosette";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/misc";
import { db, schema } from "@/db";
import { listStudentAssignments } from "@/lib/assignments";
import { getUnitMap, nextLesson } from "@/lib/curriculum";
import { getAvailablePieces, nextTargetBpm } from "@/lib/pieces";
import { dayName, formatDay, formatDayShort, isoDayOfWeek, shortTime } from "@/lib/dates";
import { getPracticeStats } from "@/lib/practice";
import { ROUTINE_KEYS, type RoutineKey } from "@/lib/routine";
import { studentMeetings } from "@/lib/schedule";
import { requireStudent } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { routineFor } from "@/lib/students";
import { LESSON_KIND_LABEL, SEGMENT_SHORT_LABEL } from "@/lib/labels";
import { ASSIGNMENT_STATUS_LABEL, ASSIGNMENT_STATUS_TONE } from "@/lib/rubric";
import { cn, shortLabel, today, plainText } from "@/lib/utils";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Home") };
}

export default async function StudentHome({ searchParams }: { searchParams: Promise<{ sandi?: string; baru?: string }> }) {
  const [user, { studioName }, t, sp] = await Promise.all([requireStudent(), getSettings(), getT(), searchParams]);
  const now = today();
  const M = schema.meeting;
  const P = schema.practiceSession;
  const [map, stats, { routine }, [nextMeeting], [lastNote], assignments, todaySessions] = await Promise.all([
    getUnitMap(user.id),
    getPracticeStats(user.id),
    routineFor(user.id),
    studentMeetings(user.id, { from: now, limit: 1 }),
    db
      .select({ date: M.date, teacherNote: M.teacherNote })
      .from(M)
      .where(and(eq(M.studentId, user.id), isNotNull(M.teacherNote)))
      .orderBy(desc(M.date))
      .limit(1),
    listStudentAssignments(user.id),
    db
      .select({ segments: P.segments })
      .from(P)
      .where(and(eq(P.studentId, user.id), gte(P.startedAt, new Date(`${now}T00:00:00+07:00`)))),
  ]);
  const openAssignments = assignments.filter((a) => a.status !== "done");
  // Pieces still being worked on (not all three stages reached), for the "Pieces you are practising" row.
  const practising = (await getAvailablePieces(user.id, map)).filter((p) => p.progress.stage < 3).slice(0, 3);
  const goal = ROUTINE_KEYS.reduce((n, k) => n + routine[k], 0);
  const practisedToday = stats.week.find((d) => d.date === now)?.minutes ?? 0;
  // Minutes per segment practised today (sessions store them with one decimal).
  const segToday = Object.fromEntries(
    ROUTINE_KEYS.map((k) => [k, Math.floor(todaySessions.reduce((n, s) => n + (s.segments[k] ?? 0), 0))]),
  ) as Record<RoutineKey, number>;
  const next = nextLesson(map);
  const current = next?.unit ?? [...map].reverse().find((u) => u.unlocked);

  return (
    <>
      <PasswordChangedNotice show={sp.sandi === "diganti"} />
      {sp.baru === "1" && (
        <Alert kind="success" title={t("Your account is ready!")} className="mb-6">
          {t("Start with the first lesson, then practise with the timer every day.")}
        </Alert>
      )}
      <PageHeader
        title={t("Hello, {0}!", user.name.split(" ")[0])}
        description={t("Welcome to {0}.", studioName)}
        action={
          <Link
            href="/siswa/jurnal"
            aria-label={t("{0} days in a row", stats.streak)}
            className="flex h-10 items-center gap-1.5 rounded-full bg-accent px-3.5 text-base font-extrabold text-accent-foreground shadow-sm"
          >
            <Flame className="size-5 fill-primary text-primary" /> {stats.streak}
          </Link>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <section
          aria-labelledby="latihan-hari-ini"
          className="flex flex-col gap-4 rounded-[1.5rem] bg-rosewood p-4 text-rosewood-foreground shadow-[0_10px_24px_-12px_rgba(74,36,22,0.6)] sm:flex-row sm:items-center sm:gap-6 sm:p-6 lg:col-span-2"
        >
          <Rosette
            done={practisedToday}
            total={goal}
            sub={t("of {0}′", goal)}
            label={t("Today's practice: {0} of {1} minutes", practisedToday, goal)}
            className="self-center sm:size-40"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div>
              <h2 id="latihan-hari-ini" className="text-xs font-bold uppercase tracking-[0.08em] text-rosewood-muted">
                {t("Today's practice")}
              </h2>
              <p className="mt-0.5 text-sm text-rosewood-muted">
                {practisedToday ? t("You practised {0} minutes today. Nice!", practisedToday) : t("You have not practised today yet.")}
              </p>
            </div>
            <ul className="grid gap-1.5 text-sm font-semibold sm:grid-cols-3 sm:gap-2">
              {ROUTINE_KEYS.filter((k) => routine[k] > 0).map((k) => {
                const done = segToday[k];
                const full = done >= routine[k];
                return (
                  <li
                    key={k}
                    className={cn(
                      "flex items-center gap-2 sm:flex-col sm:items-start sm:gap-1.5 sm:rounded-[0.9rem] sm:bg-rosewood-soft sm:p-2.5",
                      done > 0 && !full && "sm:shadow-[inset_0_0_0_2px_var(--primary)]",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn("size-2.5 shrink-0 rounded-full", full ? "bg-accent" : done > 0 ? "bg-primary" : "border-2 border-rosewood-muted/60")}
                    />
                    <span className="min-w-0 truncate">
                      {t(SEGMENT_SHORT_LABEL[k])} {routine[k]}′
                    </span>
                    <span className="ml-auto shrink-0 text-xs sm:ml-0">
                      {full ? (
                        <Check className="size-4 text-accent" aria-label={t("Done")} />
                      ) : done > 0 ? (
                        <span className="text-rosewood-muted">
                          {done}/{routine[k]}
                        </span>
                      ) : null}
                    </span>
                  </li>
                );
              })}
            </ul>
            <Button asChild size="lg" className="w-full sm:w-fit sm:rounded-2xl sm:px-6">
              <Link href="/siswa/latihan">
                <Play className="fill-current" /> {practisedToday ? t("Continue practising") : t("Start practising")}
              </Link>
            </Button>
          </div>
        </section>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="size-4.5 text-primary" /> {t("Assignments")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            {openAssignments.length ? (
              <ul className="grid gap-1.5">
                {openAssignments.slice(0, 3).map((a) => (
                  <li key={a.id}>
                    <Link href={`/siswa/tugas/${a.id}`} className="flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-sm hover:bg-primary-soft">
                      <span className="min-w-0 truncate font-semibold">{a.pieceTitle ?? a.lesson?.title ?? shortLabel(plainText(a.instructions ?? ""), 50)}</span>
                      <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                        {a.dueDate && formatDayShort(a.dueDate)}
                        <Badge tone={ASSIGNMENT_STATUS_TONE[a.status]}>{t(ASSIGNMENT_STATUS_LABEL[a.status])}</Badge>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t("No open assignments.")}</p>
            )}
            <Link href="/siswa/tugas" className="text-sm font-semibold text-primary hover:underline">
              {t("All assignments")}
            </Link>
          </CardContent>
        </Card>

        {next ? (
          <Link
            href={`/siswa/belajar/${next.unit.slug}/${next.lesson.slug}`}
            className="group flex flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground shadow-xs transition-colors hover:border-primary/40 sm:p-5"
          >
            <div className="flex items-center gap-2">
              <span
                className="min-w-0 truncate rounded-full bg-success px-2.5 py-0.5 text-[0.7rem] font-extrabold uppercase tracking-wide text-white"
                style={next.unit.color ? { backgroundColor: next.unit.color } : undefined}
              >
                {t("Unit {0}", next.unit.order)} · {next.unit.title}
              </span>
              <span className="ml-auto shrink-0 text-xs font-semibold text-muted-foreground">
                {t("{0} of {1}", next.unit.done, next.unit.lessons.length)}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <BookOpen className="size-3.5" /> {t("Continue learning")}
                </p>
                <h3 className="mt-0.5 text-lg font-extrabold leading-tight">{next.lesson.title}</h3>
              </div>
              <span
                className="grid size-10 shrink-0 place-items-center rounded-full bg-success text-white transition-transform group-hover:translate-x-0.5"
                style={next.unit.color ? { backgroundColor: next.unit.color } : undefined}
                aria-hidden="true"
              >
                <ChevronRight className="size-5" />
              </span>
            </div>
            <div
              className="grid gap-[3px]"
              style={{ gridTemplateColumns: `repeat(${next.unit.lessons.length}, minmax(0, 1fr))` }}
              role="img"
              aria-label={t("Unit progress")}
            >
              {next.unit.lessons.map((l) => (
                <span
                  key={l.id}
                  className={cn("h-1.5 rounded-full", l.state === "done" ? "bg-success" : l.id === next.lesson.id ? "bg-accent" : "bg-border dark:bg-input")}
                  style={l.state === "done" && next.unit.color ? { backgroundColor: next.unit.color } : undefined}
                />
              ))}
            </div>
          </Link>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="size-4.5 text-primary" /> {t("Continue learning")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-start gap-3">
                <PartyPopper className="size-6 shrink-0 text-accent" />
                <p className="text-sm">
                  {!current
                    ? t("No lessons yet.")
                    : current.lessons.length === 0
                      ? t("{0} is open. Its lessons are being prepared by your teacher.", current.title)
                      : t("You finished every open lesson of {0}. Your teacher will check your unit check and open the next unit.", current.title)}
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="size-4.5 text-primary" /> {t("Next lesson with your teacher")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {nextMeeting ? (
              <p className="text-lg font-bold">
                {nextMeeting.date === now ? t("Today") : t(dayName(isoDayOfWeek(nextMeeting.date)))}, {formatDay(nextMeeting.date)} · {shortTime(nextMeeting.startTime)}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">{t("No meeting scheduled yet.")}</p>
            )}
            <Link href="/siswa/jadwal" className="mt-2 inline-block text-sm font-semibold text-primary hover:underline">
              {t("See schedule")}
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageSquareQuote className="size-4.5 text-primary" /> {t("Latest note from your teacher")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {lastNote?.teacherNote ? (
              <>
                <p className="whitespace-pre-line rounded-[0.25rem_1rem_1rem_1rem] bg-muted px-3.5 py-2.5 text-sm leading-relaxed">{lastNote.teacherNote}</p>
                <p className="mt-2 text-xs text-muted-foreground">{formatDay(lastNote.date)}</p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{t("No notes yet.")}</p>
            )}
          </CardContent>
        </Card>

        {practising.length > 0 && (
          <section className="grid gap-2.5 lg:col-span-2" aria-labelledby="karya-dilatih">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="karya-dilatih" className="text-lg font-extrabold">
                {t("Pieces you are practising")}
              </h2>
              <Link href="/siswa/karya" className="text-sm font-bold text-primary hover:underline">
                {t("All pieces")}
              </Link>
            </div>
            <ul className="grid gap-3 sm:grid-cols-3">
              {practising.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/siswa/karya/${p.slug}`}
                    className="flex h-full flex-col gap-2 rounded-[1.1rem] border bg-card p-3.5 transition-colors hover:border-primary/40"
                  >
                    <div className="flex items-start gap-2">
                      <Music className="mt-0.5 size-4 shrink-0 text-primary" />
                      <div className="min-w-0">
                        <p className="truncate font-extrabold">{p.title}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {[p.lesson ? t(LESSON_KIND_LABEL[p.lesson.kind]) : null, p.lesson?.unitOrder ? t("Unit {0}", p.lesson.unitOrder) : null, p.composer]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1" role="img" aria-label={t("Stage {0}", p.progress.stage)}>
                      {[1, 2, 3].map((n) => (
                        <span
                          key={n}
                          className={cn("h-1.5 rounded-full", n <= p.progress.stage ? "bg-success" : n === p.progress.stage + 1 ? "bg-primary" : "bg-border dark:bg-input")}
                        />
                      ))}
                    </div>
                    <p className="text-xs font-bold text-[#8a3410] dark:text-accent">
                      {t("Next target: stage {0} at {1} bpm.", p.progress.stage + 1, nextTargetBpm(p, p.progress.stage))}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="lg:col-span-2">
          <WeekTracker stats={stats} goalMinutes={goal} />
        </div>
      </div>
    </>
  );
}
