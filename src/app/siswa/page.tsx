import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, gte, isNotNull } from "drizzle-orm";
import { BookOpen, Check, ChevronRight, ClipboardList, Flame, Music, PartyPopper, Play, Trophy } from "lucide-react";
import { PasswordChangedNotice } from "@/components/password-changed-notice";
import { Rosette } from "@/components/rosette";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, Badge } from "@/components/ui/misc";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { StudentMenu } from "@/components/nav-links";
import { NotificationBell } from "@/components/notifications/bell";
import { ThemeToggle } from "@/components/theme-toggle";
import { XP, getAchievements } from "@/lib/achievements";
import { db, schema } from "@/db";
import { listStudentAssignments } from "@/lib/assignments";
import { getUnitMap, nextLesson } from "@/lib/curriculum";
import { getAvailablePieces, nextTargetBpm } from "@/lib/pieces";
import { formatDay, formatDayShort } from "@/lib/dates";
import { getPracticeStats } from "@/lib/practice";
import { ROUTINE_KEYS, type RoutineKey } from "@/lib/routine";
import { requireStudent } from "@/lib/session";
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
  const [user, t, sp] = await Promise.all([requireStudent(), getT(), searchParams]);
  const now = today();
  const M = schema.meeting;
  const P = schema.practiceSession;
  const [map, stats, { routine }, [lastNote], assignments, todaySessions] = await Promise.all([
    getUnitMap(user.id),
    getPracticeStats(user.id),
    routineFor(user.id),
    db
      .select({ date: M.date, teacherNote: M.teacherNote, teacherName: schema.user.name })
      .from(M)
      .innerJoin(schema.user, eq(schema.user.id, M.teacherId))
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
  const achievements = await getAchievements(user.id, map);
  const { level, challenge } = achievements;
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
  // The avatar takes the colour of the unit the student is in.
  const avatarColor = current?.color ?? "var(--success)";
  const challengeLabel = {
    days: t("Practise {0} days", challenge.items[0].total),
    minutes: t("Practise {0} minutes in total", challenge.items[1].total),
    tempo: t("Raise the tempo of a piece"),
  };
  const openChallenge = challenge.items.find((i) => i.done < i.total);
  const initials = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("");

  return (
    <>
      <PasswordChangedNotice show={sp.sandi === "diganti"} />
      {sp.baru === "1" && (
        <Alert kind="success" title={t("Your account is ready!")} className="mb-6">
          {t("Start with the first lesson, then practise with the timer every day.")}
        </Alert>
      )}
      {/* Header as in the design: avatar (opens the menu on phones), greeting, streak, bell. */}
      <header className="mb-3 flex items-center gap-3 md:mb-6">
        <div className="md:hidden">
          <StudentMenu name={user.name} color={avatarColor}>
            <LocaleSwitcher />
            <ThemeToggle />
          </StudentMenu>
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[1.3rem] leading-tight font-extrabold md:text-3xl">{t("Hello, {0}!", user.name.split(" ")[0])}</h1>
          <p className="mt-0.5 text-[0.8rem] text-muted-foreground md:text-sm">{t("Ready to play guitar today?")}</p>
        </div>
        <Link
          href="/siswa/prestasi"
          aria-label={t("{0} days in a row", stats.streak)}
          className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-accent px-3 text-[0.95rem] font-extrabold text-accent-foreground"
        >
          <Flame className="size-[1.1rem] fill-primary text-primary" /> {stats.streak}
        </Link>
        <NotificationBell user={user} className="size-11 shrink-0 rounded-full border bg-card text-foreground md:hidden" />
      </header>

      <div className="grid gap-3 lg:grid-cols-2 lg:gap-4">
        <section
          aria-labelledby="latihan-hari-ini"
          className="flex items-center gap-3.5 rounded-[1.5rem] bg-rosewood p-4 text-rosewood-foreground shadow-[0_10px_24px_-12px_rgba(74,36,22,0.6)] sm:gap-6 sm:p-6 lg:col-span-2"
        >
          <Rosette
            done={practisedToday}
            total={goal}
            sub={t("of {0}′", goal)}
            label={t("Today's practice: {0} of {1} minutes", practisedToday, goal)}
            className="size-[7.4rem] sm:size-40"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:gap-3">
            <div>
              <h2 id="latihan-hari-ini" className="text-xs font-bold uppercase tracking-[0.08em] text-rosewood-muted">
                {t("Today's practice")}
              </h2>
              <p className="mt-0.5 hidden text-sm text-rosewood-muted sm:block">
                {practisedToday ? t("You practised {0} minutes today. Nice!", practisedToday) : t("You have not practised today yet.")}
              </p>
            </div>
            <ul className="grid gap-1 text-[0.8rem] font-semibold sm:grid-cols-3 sm:gap-2 sm:text-sm">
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
            <Button asChild size="lg" className="h-11 w-full rounded-[0.9rem] px-2 font-extrabold sm:w-fit sm:rounded-2xl sm:px-6">
              <Link href="/siswa/latihan">
                <Play className="fill-current" /> {practisedToday ? t("Continue practising") : t("Start practising")}
              </Link>
            </Button>
          </div>
        </section>

        <Link href="/siswa/prestasi" className="flex items-center gap-3 rounded-[1.1rem] border bg-card px-3.5 py-3 transition-colors hover:border-xp/50">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-xp font-display font-extrabold text-white">{level.n}</span>
          <span className="min-w-0 flex-1">
            <span className="flex justify-between gap-2 text-[0.8rem] font-bold">
              <span className="truncate">
                {t("Level {0}", level.n)} · {t(level.name)}
              </span>
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {achievements.xp}/{level.to} XP
              </span>
            </span>
            <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-border dark:bg-input" aria-hidden="true">
              <span
                className="block h-full rounded-full bg-xp"
                style={{ width: `${Math.round(Math.min(1, (achievements.xp - level.from) / (level.to - level.from)) * 100)}%` }}
              />
            </span>
          </span>
        </Link>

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

        <Link href="/siswa/prestasi" className="flex items-center gap-3 rounded-[1.1rem] bg-warning-soft px-3.5 py-3">
          <Trophy className="size-9 shrink-0 text-[#9e3a10] dark:text-accent" strokeWidth={1.8} />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold text-[#9e3a10] dark:text-accent">{t("This week's challenge")}</span>
            <span className="mt-0.5 block text-sm leading-snug font-bold">
              {openChallenge ? `${challengeLabel[openChallenge.key]} (${openChallenge.done}/${openChallenge.total})` : t("Done! +{0} XP this week", XP.perChallengeWeek)}
            </span>
          </span>
          <span className="shrink-0 text-center">
            <span className="flex gap-1" role="img" aria-label={t("{0} of {1} done", challenge.items.filter((i) => i.done >= i.total).length, challenge.items.length)}>
              {challenge.items.map((i) => (
                <span key={i.key} className={cn("size-3 rounded-full border-2 border-success", i.done >= i.total && "bg-success")} />
              ))}
            </span>
            <span className="mt-1 block text-[0.7rem] font-extrabold">+{XP.perChallengeWeek} XP</span>
          </span>
        </Link>

        {lastNote?.teacherNote && (
          <div className="flex items-start gap-2.5">
            <span className="grid size-[2.1rem] shrink-0 place-items-center rounded-full bg-rosewood text-[0.8rem] font-extrabold text-rosewood-foreground" aria-hidden="true">
              {initials(lastNote.teacherName)}
            </span>
            <div className="min-w-0 flex-1 rounded-[0.25rem_1rem_1rem_1rem] border bg-card px-3 py-2.5">
              <p className="text-[0.8rem] leading-relaxed whitespace-pre-line">
                <b>{lastNote.teacherName}:</b> {lastNote.teacherNote}
              </p>
              <p className="mt-1 text-[0.7rem] text-muted-foreground">{formatDay(lastNote.date)}</p>
            </div>
          </div>
        )}

        {openAssignments.length > 0 && (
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
        )}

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

      </div>
    </>
  );
}
