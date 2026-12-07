import type { Metadata } from "next";
import Link from "next/link";
import { Award, CalendarCheck, Clock, Ear, Flag, Flame, Footprints, Lock, Mic, Music, Star, TrendingUp, Trophy } from "lucide-react";
import { PlayButton } from "@/components/recording/play-button";
import { CHALLENGE, XP, getAchievements, praiseStickers, type BadgeKey } from "@/lib/achievements";
import { getUnitMap } from "@/lib/curriculum";
import { formatDay, formatDayShort } from "@/lib/dates";
import { requireStudent } from "@/lib/session";
import { cn, formatSeconds } from "@/lib/utils";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Achievements") };
}

/** How each badge looks: name, what earns it, icon and colours (bg + ring), as in the design. */
const BADGES: Record<BadgeKey, { name: string; note: string; Icon: React.ComponentType<{ className?: string }>; bg: string; ring: string }> = {
  "first-lesson": { name: "First Step", note: "Lesson 1 done", Icon: Footprints, bg: "#0f766e", ring: "#bfe4de" },
  "tempo-up": { name: "Tempo Up", note: "First +4 bpm", Icon: TrendingUp, bg: "#c2410c", ring: "#f6cdb6" },
  "note-reader": { name: "Note Reader", note: "Reading notation lesson", Icon: Music, bg: "#7c3aed", ring: "#dccbfb" },
  "streak-7": { name: "7-Day Fire", note: "7 days in a row", Icon: Flame, bg: "#e08a12", ring: "#f9dfae" },
  "unit-1": { name: "Unit 1 Complete", note: "Unit 2 opened", Icon: Award, bg: "#0f766e", ring: "#bfe4de" },
  "first-recording": { name: "First Recording", note: "Send a recording", Icon: Mic, bg: "#be185d", ring: "#f9c9dc" },
  "busy-week": { name: "Busy Week", note: "Weekly challenge done", Icon: CalendarCheck, bg: "#2a7d52", ring: "#c4e6d2" },
  "first-piece": { name: "First Piece", note: "A piece at stage 3", Icon: Trophy, bg: "#c84b17", ring: "#fbd3bf" },
  "sharp-ear": { name: "Sharp Ear", note: "Pitch check 90+", Icon: Ear, bg: "#1d4ed8", ring: "#c7d7fb" },
  "ten-hours": { name: "10 Hours", note: "600 minutes of practice", Icon: Clock, bg: "#7c3aed", ring: "#dccbfb" },
  "streak-30": { name: "30-Day Fire", note: "30 days in a row", Icon: Flame, bg: "#b45309", ring: "#f9dfae" },
  "unit-2": { name: "Unit 2 Complete", note: "Unit 3 opened", Icon: Star, bg: "#c2410c", ring: "#f6cdb6" },
};

export default async function AchievementsPage({ searchParams }: { searchParams: Promise<{ semua?: string }> }) {
  const [user, t, sp] = await Promise.all([requireStudent(), getT(), searchParams]);
  const map = await getUnitMap(user.id);
  const a = await getAchievements(user.id, map);
  const { level } = a;
  const inLevel = Math.min(1, (a.xp - level.from) / (level.to - level.from));
  const earned = a.badges.filter((b) => b.earned).length;
  // Earned badges first; the first six unless "see all" is open.
  const sorted = [...a.badges].sort((x, y) => Number(y.earned) - Number(x.earned));
  const showAll = sp.semua === "1";
  const badges = showAll ? sorted : sorted.slice(0, 6);
  const challengeLabel = {
    days: t("Practise {0} days", CHALLENGE.days),
    minutes: t("Practise {0} minutes in total", CHALLENGE.minutes),
    tempo: t("Raise the tempo of a piece"),
  };

  return (
    <div className="mx-auto grid max-w-3xl gap-3.5">
      <header>
        <h1 className="text-[1.75rem] leading-tight font-extrabold">{t("Achievements")}</h1>
        <p className="mt-0.5 text-[0.8rem] text-muted-foreground">{t("Every minute of practice counts.")}</p>
      </header>

      <div className="grid gap-3.5 lg:grid-cols-2 lg:items-start">
        {/* Level on rosewood: a rosette badge with the level number, the XP bar and how XP is earned. */}
        <section aria-labelledby="level" className="flex flex-col gap-3 rounded-[1.5rem] bg-rosewood p-4 text-rosewood-foreground">
          <div className="flex items-center gap-3.5">
            <svg viewBox="0 0 76 76" className="size-[4.75rem] shrink-0" role="img" aria-label={t("Level {0}", level.n)}>
              <circle cx="38" cy="38" r="35" fill="none" stroke="#c89157" strokeWidth="5" strokeDasharray="3 2.2" />
              <circle cx="38" cy="38" r="35" fill="none" stroke="#2a7d52" strokeWidth="5" strokeDasharray="1.3 3.9" strokeDashoffset="-0.9" />
              <circle cx="38" cy="38" r="29" fill="#7c3aed" />
              <text x="38" y="47" textAnchor="middle" className="fill-white font-display text-[28px] font-extrabold">
                {level.n}
              </text>
            </svg>
            <div className="min-w-0 flex-1">
              <p id="level" className="text-xs font-bold tracking-[0.06em] text-rosewood-muted uppercase">
                {t("Level {0}", level.n)}
              </p>
              <p className="font-display text-2xl leading-tight font-extrabold">{t(level.name)}</p>
              <p className="mt-0.5 text-xs text-rosewood-muted">
                {t("{0} XP more to", level.to - a.xp)} <b className="text-rosewood-foreground">{t(level.nextName)}</b>
              </p>
            </div>
          </div>
          <div>
            <div
              className="h-3 overflow-hidden rounded-full bg-[#6b3a26]"
              role="progressbar"
              aria-valuemin={level.from}
              aria-valuemax={level.to}
              aria-valuenow={a.xp}
              aria-label={t("XP towards the next level")}
            >
              <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round(inLevel * 100)}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between text-xs font-bold text-rosewood-muted">
              <span>{a.xp} XP</span>
              <span>{level.to} XP</span>
            </div>
          </div>
          <ul className="grid grid-cols-3 gap-1.5 text-center text-[0.7rem] font-bold">
            <li className="rounded-[0.6rem] bg-rosewood-soft px-1 py-1.5">
              +{XP.per10Minutes} XP
              <span className="block font-semibold text-rosewood-muted">{t("per 10′ of practice")}</span>
            </li>
            <li className="rounded-[0.6rem] bg-rosewood-soft px-1 py-1.5">
              +{XP.perLesson} XP
              <span className="block font-semibold text-rosewood-muted">{t("per lesson")}</span>
            </li>
            <li className="rounded-[0.6rem] bg-rosewood-soft px-1 py-1.5">
              +4 bpm
              <span className="block font-semibold text-rosewood-muted">= +{XP.perTempoStep} XP</span>
            </li>
          </ul>
        </section>

        <section aria-labelledby="tantangan" className="flex flex-col gap-3 rounded-[1.25rem] border bg-card p-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-warning-soft text-[#9e3a10] dark:text-accent">
              <Flag className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="tantangan" className="text-[1.05rem] font-extrabold">
                {t("This week's challenge")}
              </h2>
              <p className="text-xs text-muted-foreground">{t("Ends Sunday, {0}", formatDayShort(a.challenge.weekEnd))}</p>
            </div>
          </div>
          <ul className="grid gap-2.5">
            {a.challenge.items.map((i) => (
              <li key={i.key}>
                <div className="flex justify-between gap-2 text-[0.8rem] font-bold">
                  <span>{challengeLabel[i.key]}</span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">
                    {i.done}/{i.total}
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-border dark:bg-input">
                  <div className="h-full rounded-full bg-success" style={{ width: `${Math.round((i.done / i.total) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
          <p className={cn("flex items-center gap-2 rounded-xl px-2.5 py-2 text-[0.8rem] font-bold", a.challenge.complete ? "bg-success-soft" : "bg-background")}>
            <Star className="size-4.5 shrink-0 fill-accent text-accent" />
            {a.challenge.complete ? (
              t("Done! +{0} XP this week", XP.perChallengeWeek)
            ) : (
              <span>
                {t("Reward: +{0} XP & the badge", XP.perChallengeWeek)} <span className="text-[#b0420f] dark:text-accent">{t(BADGES["busy-week"].name)}</span>
              </span>
            )}
          </p>
        </section>
      </div>

      <section aria-labelledby="lencana" className="grid gap-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="lencana" className="text-[1.2rem] font-extrabold">
            {t("Badges")}
          </h2>
          <Link href={showAll ? "/siswa/prestasi" : "/siswa/prestasi?semua=1"} scroll={false} className="text-[0.8rem] font-extrabold text-primary hover:underline">
            {t("{0} of {1}", earned, a.badges.length)} · {showAll ? t("Show fewer") : t("See all")}
          </Link>
        </div>
        <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
          {badges.map((b) => {
            const d = BADGES[b.key];
            const partial = !b.earned && b.progress && b.progress.done > 0;
            return (
              <li key={b.key} className="flex flex-col items-center gap-1.5 rounded-[1.1rem] border bg-card px-1.5 pt-3 pb-2.5 text-center">
                <span
                  className={cn("grid size-[3.6rem] place-items-center rounded-full text-white", !b.earned && "opacity-75")}
                  style={{ backgroundColor: b.earned ? d.bg : "#9c8a78", boxShadow: `0 0 0 4px ${b.earned ? d.ring : "var(--border)"}` }}
                >
                  {b.earned ? <d.Icon className="size-7" /> : <Lock className="size-6" />}
                </span>
                <p className="mt-1 text-xs leading-tight font-extrabold">{t(d.name)}</p>
                <p className={cn("text-[0.7rem] leading-tight font-semibold", partial ? "text-[#9e3a10] dark:text-accent" : "text-muted-foreground")}>
                  {b.earned ? t(d.note) : partial ? `${b.progress!.done}/${b.progress!.total}` : t("Locked")}
                </p>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="pujian" className="flex flex-col gap-2.5 rounded-[1.25rem] border bg-card p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="pujian" className="text-[1.05rem] font-extrabold">
            {t("Praise from your teacher")}
          </h2>
          {a.praise && <span className="text-xs font-semibold text-muted-foreground">{formatDay(a.praise.date)}</span>}
        </div>
        {a.praise ? (
          <>
            <div className="flex items-center gap-2.5 rounded-[0.9rem] bg-background px-2.5 py-2">
              <PlayButton src={`/api/files/${a.praise.fileKey}`} label={t("Play your recording")} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.8rem] font-extrabold">
                  {t("Your recording")}
                  {a.praise.pieceTitle && ` · ${a.praise.pieceTitle}`}
                </p>
                <div aria-hidden="true" className="mt-1 flex h-[18px] items-center gap-0.5">
                  {[6, 12, 16, 10, 14, 8, 17, 12, 7, 13, 16, 9, 12, 6, 10].map((h, i) => (
                    <span key={i} className="w-[3px] rounded-sm bg-[#b39373]" style={{ height: h }} />
                  ))}
                </div>
              </div>
              {a.praise.durationSeconds ? <span className="text-xs font-bold text-muted-foreground tabular-nums">{formatSeconds(a.praise.durationSeconds)}</span> : null}
            </div>
            {praiseStickers(a.praise.scores).length > 0 && (
              <div className="flex flex-wrap gap-2">
                {praiseStickers(a.praise.scores).map((s, i) => (
                  <span
                    key={s}
                    className={cn(
                      "rounded-xl px-3 py-1.5 text-[0.8rem] font-extrabold",
                      ["-rotate-3 bg-accent text-accent-foreground shadow-[0_3px_0_#c9850d]", "rotate-2 bg-[#0f766e] text-white shadow-[0_3px_0_#0b5953]", "-rotate-1 bg-xp text-white shadow-[0_3px_0_#5b21b6]"][i],
                    )}
                  >
                    {t(s)}
                  </span>
                ))}
              </div>
            )}
            {a.praise.comment && (
              <p className="text-[0.8rem] leading-relaxed">
                <b>{a.praise.teacherName}:</b> {a.praise.comment}
              </p>
            )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{t("Send a recording from Assignments. When your teacher reviews it, their praise shows up here.")}</p>
        )}
      </section>
    </div>
  );
}
