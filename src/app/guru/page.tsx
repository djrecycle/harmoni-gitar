import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, CircleAlert, ClipboardCheck, Flame, MailPlus, Mic, Timer, Users } from "lucide-react";
import { PasswordChangedNotice } from "@/components/password-changed-notice";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { reviewQueue } from "@/lib/assignments";
import { getUnitMap } from "@/lib/curriculum";
import { shortTime } from "@/lib/dates";
import { daysSince, getPracticeStatsMany } from "@/lib/practice";
import { ensureMeetings, teacherMeetings } from "@/lib/schedule";
import { requireTeacher } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { listStudents } from "@/lib/students";
import { formatDateTime, shortLabel, today, plainText } from "@/lib/utils";
import { getT } from "@/i18n/server";
import { AttendanceButtons } from "./attendance-buttons";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Dashboard") };
}

export default async function TeacherDashboard({ searchParams }: { searchParams: Promise<{ sandi?: string }> }) {
  const [user, { studioName }, t, { sandi }] = await Promise.all([requireTeacher(), getSettings(), getT(), searchParams]);
  const now = today();
  await ensureMeetings(user.id);
  const [students, todays, toReview] = await Promise.all([listStudents(user.id), teacherMeetings(user.id, now, now), reviewQueue(user.id)]);
  const active = students.filter((s) => s.status === "active");
  const stats = await getPracticeStatsMany(active.map((s) => s.id));

  // Students who have not practised for 3+ days (or never), longest first.
  const idle = active
    .map((s) => ({ s, since: daysSince(stats.get(s.id)!.lastPractice) }))
    .filter((x) => x.since === null || x.since >= 3)
    .sort((a, b) => (b.since ?? 9999) - (a.since ?? 9999));

  // Unit checks waiting for approval: check lesson done, next unit still locked.
  const maps = await Promise.all(active.map(async (s) => ({ s, map: await getUnitMap(s.id) })));
  const waiting = maps.flatMap(({ s, map }) =>
    map
      .filter((u, i) => u.unlocked && u.lessons.some((l) => l.kind === "check" && l.state === "done") && map[i + 1] && !map[i + 1].unlocked)
      .map((u) => ({ s, unit: u })),
  );

  const weekTotal = active.reduce((n, s) => n + stats.get(s.id)!.weekMinutes, 0);
  // The next meeting today that has not been marked yet (attendance still "scheduled").
  const nextToday = todays.find((m) => m.status === "scheduled");

  return (
    <>
      <PasswordChangedNotice show={sandi === "diganti"} />
      <PageHeader title={t("Welcome, {0}!", user.name.split(" ")[0])} description={t("This is the dashboard of {0}.", studioName)} />

      {students.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title={t("No students yet")}
          action={
            <Button asChild>
              <Link href="/guru/siswa/undang">
                <MailPlus /> {t("Invite the first student")}
              </Link>
            </Button>
          }
        >
          {t("Send an invitation link over WhatsApp, or create an account with an initial password.")}
        </EmptyState>
      ) : (
        <div className="grid gap-6">
          {/* Today at a glance, on rosewood like the student's "Today's practice" card. */}
          <section
            aria-labelledby="hari-ini"
            className="grid gap-4 rounded-[1.5rem] bg-rosewood p-4 text-rosewood-foreground shadow-[0_10px_24px_-12px_rgba(74,36,22,0.6)] sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-center lg:gap-6"
          >
            <div className="grid gap-3">
              <div>
                <h2 id="hari-ini" className="text-xs font-bold tracking-[0.08em] text-rosewood-muted uppercase">
                  {t("Today")}
                </h2>
                <p className="font-display mt-1 text-2xl leading-tight font-extrabold sm:text-[1.7rem]">
                  {nextToday
                    ? t("Next: {0} with {1}", shortTime(nextToday.startTime), nextToday.studentName)
                    : todays.length
                      ? t("All of today's meetings are marked.")
                      : t("No meetings today.")}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild className="rounded-xl">
                  <Link href={nextToday ? `/guru/jadwal/${nextToday.id}` : "/guru/jadwal"}>
                    <CalendarDays /> {nextToday ? t("Open meeting") : t("See schedule")}
                  </Link>
                </Button>
                {toReview.length > 0 && (
                  <Button asChild variant="outline" className="rounded-xl border-rosewood-muted/50 bg-rosewood-soft text-rosewood-foreground hover:bg-rosewood-soft/80">
                    <Link href="/guru/penilaian">
                      <Mic /> {t("Reviews")} ({toReview.length})
                    </Link>
                  </Button>
                )}
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: t("Active students"), value: active.length, Icon: Users },
                { label: t("Meetings today"), value: todays.length, Icon: CalendarDays },
                { label: t("Recordings to review"), value: toReview.length, Icon: Mic },
                { label: t("Practice this week (all students)"), value: t("{0} min", weekTotal), Icon: Timer },
              ].map(({ label, value, Icon }) => (
                <div key={label} className="flex flex-col gap-1 rounded-[0.9rem] bg-rosewood-soft p-3">
                  <dt className="flex items-start gap-1.5 text-[0.7rem] leading-tight font-semibold text-rosewood-muted">
                    <Icon className="size-3.5 shrink-0 text-accent" /> {label}
                  </dt>
                  <dd className="font-display mt-auto text-2xl leading-none font-extrabold">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            {toReview.length > 0 && (
              <Card className="border-accent/50">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <ClipboardCheck className="size-4.5 text-accent" /> {t("Recordings waiting for review")}
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2">
                  <ul className="grid gap-1.5">
                    {toReview.slice(0, 5).map((q) => (
                      <li key={q.id}>
                        <Link href={`/guru/penilaian/${q.id}`} className="flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-sm hover:bg-primary-soft">
                          <span className="min-w-0 truncate font-semibold">
                            {q.studentName} · {q.pieceTitle ?? shortLabel(plainText(q.instructions ?? ""), 40)}
                          </span>
                          <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(q.createdAt)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <Link href="/guru/penilaian" className="text-sm font-semibold text-primary hover:underline">
                    {t("All reviews")}
                  </Link>
                </CardContent>
              </Card>
            )}
            <Card>
              <CardHeader>
                <CardTitle>{t("Today's meetings")}</CardTitle>
              </CardHeader>
              <CardContent>
                {todays.length ? (
                  <ul className="grid gap-2">
                    {todays.map((m) => (
                      <li key={m.id} className="grid gap-2 rounded-lg bg-muted p-3">
                        <Link href={`/guru/jadwal/${m.id}`} className="flex items-center justify-between gap-2 hover:underline">
                          <span className="font-semibold">
                            <span className="tabular-nums">{shortTime(m.startTime)}</span> {m.studentName}
                          </span>
                          <span className="text-xs text-muted-foreground">{t("Notes")} →</span>
                        </Link>
                        <AttendanceButtons id={m.id} status={m.status} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">{t("No meetings today.")}</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CircleAlert className="size-4.5 text-danger" /> {t("Not practising (3+ days)")}
                </CardTitle>
                <CardDescription>{t("Maybe send them a short reminder.")}</CardDescription>
              </CardHeader>
              <CardContent>
                {idle.length ? (
                  <ul className="grid gap-1.5">
                    {idle.map(({ s, since }) => (
                      <li key={s.id}>
                        <Link href={`/guru/siswa/${s.id}#latihan`} className="flex justify-between gap-2 rounded-lg px-3 py-2 text-sm odd:bg-muted hover:underline">
                          <span className="font-semibold">{s.name}</span>
                          <span className="text-muted-foreground">{since === null ? t("never") : t("{0} days", since)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-success">{t("Everyone practised in the last 3 days.")}</p>
                )}
              </CardContent>
            </Card>

            {waiting.length > 0 && (
              <Card className="border-primary/40">
                <CardHeader>
                  <CardTitle>{t("Unit checks to approve")}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="grid gap-1.5">
                    {waiting.map(({ s, unit }) => (
                      <li key={`${s.id}-${unit.id}`}>
                        <Link href={`/guru/siswa/${s.id}#kemajuan`} className="flex justify-between gap-2 rounded-lg bg-primary-soft px-3 py-2 text-sm hover:underline">
                          <span className="font-semibold">{s.name}</span>
                          <span>{unit.title}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle>{t("Practice this week")}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="grid gap-1.5">
                  {active.map((s) => {
                    const st = stats.get(s.id)!;
                    return (
                      <li key={s.id}>
                        <Link href={`/guru/siswa/${s.id}`} className="grid grid-cols-[1fr_auto] items-center gap-2 rounded-lg px-3 py-2 text-sm odd:bg-muted hover:underline">
                          <span className="truncate font-semibold">{s.name}</span>
                          <span className="text-muted-foreground tabular-nums">
                            {t("{0} min", st.weekMinutes)} · {st.daysThisWeek}/7 ·{" "}
                            <span className="inline-flex items-center gap-0.5 font-bold text-foreground">
                              <Flame className="size-3.5 fill-accent text-primary" aria-label={t("Streak")} />
                              {st.streak}
                            </span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
