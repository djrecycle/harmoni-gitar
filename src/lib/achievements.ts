import { and, asc, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { MapUnit } from "./curriculum";
import { startOfWeek, wibDate } from "./dates";
import { addDays, today } from "./utils";

/*
 * Achievements (tema "Kayu & Senar", page Prestasi): level, XP, the weekly challenge, badges and the teacher's
 * latest praise. Nothing is stored: everything is computed from practice sessions, lesson progress, tempo, recordings
 * and reviews, so it can never drift from the real data. Rules are shown to the student on the page.
 */

export const XP = {
  /** Per full 10 minutes of practice (all sessions together). */
  per10Minutes: 10,
  perLesson: 20,
  /** Per +4 bpm reached on one piece (or the plain metronome). */
  perTempoStep: 15,
  /** Per week with the whole weekly challenge done. */
  perChallengeWeek: 100,
} as const;

/** XP needed to reach each level (index 0 = level 1). After the last one every level needs 500 more. */
const LEVEL_XP = [0, 50, 150, 300, 500, 750, 1050, 1400, 1800, 2250];
const LEVEL_NAMES = [
  "Beginner Plucker",
  "String Finder",
  "Beat Counter",
  "Young Plucker",
  "String Explorer",
  "Score Reader",
  "Etude Player",
  "Little Performer",
  "Young Guitarist",
  "Classical Guitarist",
] as const;

export type Level = { n: number; name: string; from: number; to: number; nextName: string };

export function levelFor(xp: number): Level {
  let n = 1;
  while (n < LEVEL_XP.length && xp >= LEVEL_XP[n]) n++;
  if (n === LEVEL_XP.length) n += Math.floor((xp - LEVEL_XP[n - 1]) / 500);
  const xpAt = (level: number) => (level <= LEVEL_XP.length ? LEVEL_XP[level - 1] : LEVEL_XP[LEVEL_XP.length - 1] + (level - LEVEL_XP.length) * 500);
  const name = (level: number) => LEVEL_NAMES[Math.min(level, LEVEL_NAMES.length) - 1];
  return { n, name: name(n), from: xpAt(n), to: xpAt(n + 1), nextName: name(n + 1) };
}

/** The weekly challenge: the same three goals every week (Monday–Sunday, WIB). */
export const CHALLENGE = { days: 6, minutes: 120 } as const;

export type ChallengeItem = { key: "days" | "minutes" | "tempo"; done: number; total: number };
export type Challenge = { weekEnd: string; items: ChallengeItem[]; complete: boolean };

export type BadgeKey =
  | "first-lesson"
  | "tempo-up"
  | "note-reader"
  | "streak-7"
  | "unit-1"
  | "first-recording"
  | "busy-week"
  | "first-piece"
  | "sharp-ear"
  | "ten-hours"
  | "streak-30"
  | "unit-2";

export type Badge = { key: BadgeKey; earned: boolean; /** Progress towards it, e.g. 4 of 7 days. */ progress?: { done: number; total: number } };

export type Praise = {
  recordingId: string;
  fileKey: string;
  durationSeconds: number | null;
  pieceTitle: string | null;
  comment: string | null;
  teacherName: string;
  date: string;
  scores: { posture: number; accuracy: number; rhythm: number; technique: number; expression: number };
};

export type Achievements = {
  xp: number;
  breakdown: { practice: number; lessons: number; tempo: number; challenges: number };
  level: Level;
  challenge: Challenge;
  badges: Badge[];
  praise: Praise | null;
};

const NOTE_READING_LESSON = "membaca-notasi-balok";

/** Longest run of consecutive days in a set of "YYYY-MM-DD" days. */
function longestRun(days: Set<string>): number {
  let best = 0;
  for (const d of days) {
    if (days.has(addDays(d, -1))) continue; // not the start of a run
    let n = 1;
    while (days.has(addDays(d, n))) n++;
    best = Math.max(best, n);
  }
  return best;
}

export async function getAchievements(studentId: string, map: MapUnit[]): Promise<Achievements> {
  const S = schema;
  const now = today();
  const [sessions, lessonsDone, recordings, pieceStages, [pitch], [latest]] = await Promise.all([
    db
      .select({ startedAt: S.practiceSession.startedAt, seconds: S.practiceSession.totalSeconds, maxBpm: S.practiceSession.maxBpm })
      .from(S.practiceSession)
      .where(eq(S.practiceSession.studentId, studentId))
      .orderBy(asc(S.practiceSession.startedAt)),
    db
      .select({ slug: S.lesson.slug })
      .from(S.lessonProgress)
      .innerJoin(S.lesson, eq(S.lesson.id, S.lessonProgress.lessonId))
      .where(and(eq(S.lessonProgress.studentId, studentId), eq(S.lessonProgress.status, "done"))),
    db.select({ n: sql<number>`count(*)::int` }).from(S.recording).where(eq(S.recording.studentId, studentId)),
    db.select({ stage: S.pieceProgress.stage }).from(S.pieceProgress).where(eq(S.pieceProgress.studentId, studentId)),
    db.select({ best: sql<number | null>`max(${S.pitchCheckRun.score})::int` }).from(S.pitchCheckRun).where(eq(S.pitchCheckRun.studentId, studentId)),
    db
      .select({
        recordingId: S.recording.id,
        fileKey: S.recording.fileKey,
        durationSeconds: S.recording.durationSeconds,
        pieceTitle: S.piece.title,
        comment: S.review.comment,
        teacherName: S.user.name,
        createdAt: S.review.createdAt,
        posture: S.review.posture,
        accuracy: S.review.accuracy,
        rhythm: S.review.rhythm,
        technique: S.review.technique,
        expression: S.review.expression,
      })
      .from(S.review)
      .innerJoin(S.recording, eq(S.recording.id, S.review.recordingId))
      .leftJoin(S.piece, eq(S.piece.id, S.recording.pieceId))
      .innerJoin(S.user, eq(S.user.id, S.review.teacherId))
      .where(eq(S.recording.studentId, studentId))
      .orderBy(desc(S.review.createdAt))
      .limit(1),
  ]);

  // One pass over the sessions: minutes and practice days per week, and tempo gains (a new best bpm on a piece
  // that already had one; the first bpm of a piece is its starting point).
  const best = new Map<string, number>();
  const start = new Map<string, number>();
  const weeks = new Map<string, { days: Set<string>; seconds: number; tempoUp: boolean }>();
  const days = new Set<string>();
  let seconds = 0;
  for (const s of sessions) {
    const day = wibDate(s.startedAt);
    const w = startOfWeek(day);
    const week = weeks.get(w) ?? { days: new Set<string>(), seconds: 0, tempoUp: false };
    weeks.set(w, week);
    week.seconds += s.seconds;
    seconds += s.seconds;
    if (s.seconds > 0) {
      week.days.add(day);
      days.add(day);
    }
    for (const [key, bpm] of Object.entries(s.maxBpm ?? {})) {
      if (!bpm) continue;
      const prev = best.get(key);
      if (prev === undefined) start.set(key, bpm);
      else if (bpm > prev) week.tempoUp = true;
      if (prev === undefined || bpm > prev) best.set(key, bpm);
    }
  }
  const tempoSteps = [...best].reduce((n, [key, b]) => n + Math.floor((b - (start.get(key) ?? b)) / 4), 0);
  const weekDone = (w: { days: Set<string>; seconds: number; tempoUp: boolean }) =>
    w.days.size >= CHALLENGE.days && w.seconds >= CHALLENGE.minutes * 60 && w.tempoUp;
  const challengeWeeks = [...weeks.values()].filter(weekDone).length;

  const thisWeek = weeks.get(startOfWeek(now)) ?? { days: new Set<string>(), seconds: 0, tempoUp: false };
  const challenge: Challenge = {
    weekEnd: addDays(startOfWeek(now), 6),
    items: [
      { key: "days", done: Math.min(thisWeek.days.size, CHALLENGE.days), total: CHALLENGE.days },
      { key: "minutes", done: Math.min(Math.floor(thisWeek.seconds / 60), CHALLENGE.minutes), total: CHALLENGE.minutes },
      { key: "tempo", done: thisWeek.tempoUp ? 1 : 0, total: 1 },
    ],
    complete: weekDone(thisWeek),
  };

  const totalMinutes = Math.floor(seconds / 60);
  const breakdown = {
    practice: Math.floor(totalMinutes / 10) * XP.per10Minutes,
    lessons: lessonsDone.length * XP.perLesson,
    tempo: tempoSteps * XP.perTempoStep,
    challenges: challengeWeeks * XP.perChallengeWeek,
  };
  const xp = breakdown.practice + breakdown.lessons + breakdown.tempo + breakdown.challenges;

  const streakBest = longestRun(days);
  const unitOpen = (order: number) => map.find((u) => u.order === order)?.unlocked ?? false;
  const badges: Badge[] = [
    { key: "first-lesson", earned: lessonsDone.length > 0 },
    { key: "tempo-up", earned: tempoSteps > 0 },
    { key: "note-reader", earned: lessonsDone.some((l) => l.slug === NOTE_READING_LESSON) },
    { key: "streak-7", earned: streakBest >= 7, progress: { done: Math.min(streakBest, 7), total: 7 } },
    { key: "unit-1", earned: unitOpen(2) },
    { key: "first-recording", earned: (recordings[0]?.n ?? 0) > 0 },
    { key: "busy-week", earned: challengeWeeks > 0 },
    { key: "first-piece", earned: pieceStages.some((p) => p.stage >= 3) },
    { key: "sharp-ear", earned: (pitch?.best ?? 0) >= 90 },
    { key: "ten-hours", earned: totalMinutes >= 600, progress: { done: Math.min(totalMinutes, 600), total: 600 } },
    { key: "streak-30", earned: streakBest >= 30, progress: { done: Math.min(streakBest, 30), total: 30 } },
    { key: "unit-2", earned: unitOpen(3) },
  ];

  return {
    xp,
    breakdown,
    level: levelFor(xp),
    challenge,
    badges,
    praise: latest
      ? {
          recordingId: latest.recordingId,
          fileKey: latest.fileKey,
          durationSeconds: latest.durationSeconds,
          pieceTitle: latest.pieceTitle,
          comment: latest.comment,
          teacherName: latest.teacherName,
          date: wibDate(latest.createdAt),
          scores: { posture: latest.posture, accuracy: latest.accuracy, rhythm: latest.rhythm, technique: latest.technique, expression: latest.expression },
        }
      : null,
  };
}

/** Short praise stickers from a review's rubric scores (1–4 per aspect): the strong points, at most three. */
export function praiseStickers(s: Praise["scores"]): string[] {
  const avg = (s.posture + s.accuracy + s.rhythm + s.technique + s.expression) / 5;
  const out: string[] = [];
  if (avg >= 3.5) out.push("Great job!");
  else if (avg >= 2.5) out.push("Good work!");
  if (s.rhythm >= 3) out.push("Steady tempo");
  if (s.accuracy >= 3) out.push("Right notes");
  if (s.technique >= 3) out.push("Neat plucking");
  if (s.posture >= 3) out.push("Good posture");
  if (s.expression >= 3) out.push("Expressive");
  return out.slice(0, 3);
}

/**
 * Stars (1–3) for each finished lesson: 1 for finishing it, then by how much of its "Can you do it?" checklists the
 * student ticked (half = 2, all = 3). A finished lesson without checklists gets 3.
 */
export async function lessonStars(studentId: string, lessonIds: string[]): Promise<Map<string, number>> {
  if (!lessonIds.length) return new Map();
  const S = schema;
  const rows = await db
    .select({ lessonId: S.lessonBlock.lessonId, data: S.lessonBlock.data, checked: S.checklistState.checkedItems })
    .from(S.lessonBlock)
    .leftJoin(S.checklistState, and(eq(S.checklistState.lessonBlockId, S.lessonBlock.id), eq(S.checklistState.studentId, studentId)))
    .where(and(inArray(S.lessonBlock.lessonId, lessonIds), eq(S.lessonBlock.type, "checklist"), isNotNull(S.lessonBlock.data)));
  const totals = new Map<string, { items: number; ticked: number }>();
  for (const r of rows) {
    const items = Array.isArray((r.data as { items?: unknown[] })?.items) ? (r.data as { items: unknown[] }).items.length : 0;
    const t = totals.get(r.lessonId) ?? { items: 0, ticked: 0 };
    t.items += items;
    t.ticked += Math.min(r.checked?.length ?? 0, items);
    totals.set(r.lessonId, t);
  }
  return new Map(
    lessonIds.map((id) => {
      const t = totals.get(id);
      if (!t || t.items === 0) return [id, 3];
      return [id, t.ticked >= t.items ? 3 : t.ticked * 2 >= t.items ? 2 : 1];
    }),
  );
}
