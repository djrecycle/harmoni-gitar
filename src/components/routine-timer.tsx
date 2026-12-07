"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, CircleCheck, Flag, Minus, Pause, Play, Plus, RotateCcw, SkipForward, X } from "lucide-react";
import { toast } from "sonner";
import { savePracticeSession } from "@/app/actions/practice";
import { Metronome } from "@/components/metronome";
import { ScorePlayer } from "@/components/score/score-player";
import { TempoLadder } from "@/components/tempo-ladder";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/input";
import { RosetteClock } from "@/components/rosette";
import { audioTime, scheduleChime, unlockAudio } from "@/lib/audio";
import { SEGMENT_LABEL, SEGMENT_SHORT_LABEL } from "@/lib/labels";
import { ROUTINE_KEYS, type RoutineKey, type RoutineSegments } from "@/lib/routine";
import { GENERAL_BPM_KEY } from "@/lib/practice-keys";
import { cn, shortLabel } from "@/lib/utils";
import { useT } from "@/i18n/client";

type Key = RoutineKey;

const SEGMENT_HINT: Record<Key, string> = {
  warmup: "Sit up straight, check your posture, then the technique exercise from your lesson: rest stroke / free stroke, block position, open strings.",
  etude: "The etude you are learning now. Slowly, two bars at a time.",
  piece: "The piece you are learning. Play it through without stopping.",
};

/** What the piece picker offers per segment, and what it says when the lessons have none of that kind yet. */
const PIECE_GROUPS: { key: Key | null; label: string; none?: string }[] = [
  { key: "warmup", label: "Technique exercises", none: "There is no technique exercise in your lessons yet. Practise with the metronome." },
  { key: "etude", label: "Etudes", none: "There is no etude in your lessons yet. Practise with the metronome, or pick another piece." },
  { key: "piece", label: "Songs", none: "There is no song in your lessons yet. Practise with the metronome." },
  { key: null, label: "Other" },
];

/** Timer state, saved in localStorage so a reload or a closed tab does not lose the session. */
type State = {
  v: 3;
  startedAt: string | null;
  index: number;
  /** Milliseconds spent per segment, not counting the current run. */
  spent: number[];
  /** Date.now() when the current run started, null while paused. */
  runningSince: number | null;
  finished: boolean;
  endedAt: string | null;
  /** Highest metronome tempo per piece id ("general" = no piece picked). */
  maxBpm: Record<string, number>;
  /** The piece picked next to the metronome. */
  pieceId: string;
  /** The segment whose piece was last chosen automatically (each segment starts with its own kind of piece). */
  autoIndex: number | null;
};

const fresh = (n: number, pieceId = GENERAL_BPM_KEY): State => ({
  v: 3,
  startedAt: null,
  index: 0,
  spent: Array(n).fill(0),
  runningSince: null,
  finished: false,
  endedAt: null,
  maxBpm: {},
  pieceId,
  autoIndex: null,
});

export type PracticePiece = {
  id: string;
  title: string;
  targetBpm: number;
  stage: number;
  /** Notation, so the score can be shown and played along with at the practice tempo. */
  fileUrl: string;
  defaultBpm: number;
  stageBpm: Record<"1" | "2" | "3", number>;
  /** The segment it is practised in (from the kind of its lesson); null = any. */
  segment: Key | null;
};

/** The piece for a segment: the first of its kind with stages still to reach, else the newest one. */
function pieceFor(pieces: PracticePiece[], key: Key): string | null {
  const of = pieces.filter((p) => p.segment === key);
  return (of.find((p) => p.stage < 3) ?? of.at(-1))?.id ?? null;
}

const mmss = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const MOODS = ["😫", "😕", "😐", "🙂", "😄"];

export function RoutineTimer({
  userId,
  routine,
  learning,
  pieces = [],
}: {
  userId: string;
  routine: RoutineSegments;
  learning?: { title: string; href: string } | null;
  /** Pieces the student may practise, with the tempo of the next stage to reach. */
  pieces?: PracticePiece[];
}) {
  const t = useT();
  const { warmup, etude, piece } = routine;
  const segments = useMemo(() => {
    const r: RoutineSegments = { warmup, etude, piece };
    return ROUTINE_KEYS.filter((k) => r[k] > 0).map((k) => ({ key: k, ms: r[k] * 60_000 }));
  }, [warmup, etude, piece]);
  const storageKey = `hg-practice-${userId}`;
  // Before starting, show the piece of the first segment.
  const defaultPieceId = (segments[0] && pieceFor(pieces, segments[0].key)) ?? GENERAL_BPM_KEY;
  const [state, setState] = useState<State | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [savedMinutes, setSavedMinutes] = useState<number | null>(null);
  const chimes = useRef<(() => void)[]>([]);
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null);
  // The tempo of the picked piece: one number for the score player and the tempo ladder.
  const [pieceBpm, setPieceBpm] = useState<number | null>(null);
  const [scorePlaying, setScorePlaying] = useState(false);
  const pickedPiece = pieces.find((p) => p.id === state?.pieceId);
  useEffect(() => setPieceBpm(pickedPiece?.targetBpm ?? null), [pickedPiece?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Like the metronome: a tempo counts as played after 10 seconds of playing the score at it.
  useEffect(() => {
    if (!scorePlaying || !pickedPiece || !pieceBpm) return;
    const pid = pickedPiece.id;
    const id = setTimeout(() => setState((s) => (s ? { ...s, maxBpm: { ...s.maxBpm, [pid]: Math.max(s.maxBpm[pid] ?? 0, pieceBpm) } } : s)), 10_000);
    return () => clearTimeout(id);
  }, [scorePlaying, pieceBpm, pickedPiece?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Restore a session from this device (only if it is from the last 24 hours and the segments still match).
  useEffect(() => {
    let s = fresh(segments.length, defaultPieceId);
    try {
      const raw = localStorage.getItem(storageKey);
      const saved = raw ? (JSON.parse(raw) as State) : null;
      if (saved?.v === 3 && saved.spent?.length === segments.length && saved.startedAt && Date.now() - Date.parse(saved.startedAt) < 86_400_000) s = saved;
    } catch {
      /* storage unavailable */
    }
    // Read browser storage after mount (not during render) to avoid a hydration mismatch.
    setState(s);
  }, [storageKey, segments.length, defaultPieceId]);

  useEffect(() => {
    if (!state) return;
    try {
      if (state.startedAt) localStorage.setItem(storageKey, JSON.stringify(state));
      else localStorage.removeItem(storageKey);
    } catch {
      /* storage unavailable */
    }
  }, [state, storageKey]);

  const running = Boolean(state?.runningSince) && !state?.finished;

  // Every segment starts with its own kind of piece: technique exercise, etude, or song. The student can still pick
  // another one during the segment.
  const startedAt = state?.startedAt;
  const segIndex = state?.index;
  const autoIndex = state?.autoIndex;
  useEffect(() => {
    if (!startedAt || segIndex === undefined || autoIndex === segIndex) return;
    const key = segments[segIndex]?.key;
    if (!key) return;
    setState((s) => (s ? { ...s, autoIndex: s.index, pieceId: pieceFor(pieces, key) ?? GENERAL_BPM_KEY } : s));
  }, [startedAt, segIndex, autoIndex, segments, pieces]);

  // Keep the screen on while practising (where the browser supports it).
  useEffect(() => {
    if (!running) return;
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock
      ?.request("screen")
      .then((l) => (wakeLock.current = l))
      .catch(() => {});
    return () => {
      wakeLock.current?.release().catch(() => {});
      wakeLock.current = null;
    };
  }, [running]);

  const cancelChimes = () => {
    chimes.current.forEach((c) => c());
    chimes.current = [];
  };

  /** Schedule a chime at every remaining segment boundary on the audio clock, so it sounds even in a background tab. */
  const scheduleChimes = useCallback(
    (s: State, at: number) => {
      cancelChimes();
      let ahead = segments[s.index].ms - s.spent[s.index];
      const base = audioTime();
      for (let i = s.index; i < segments.length; i++) {
        if (i > s.index) ahead += segments[i].ms;
        chimes.current.push(scheduleChime(base + Math.max(0, ahead - (Date.now() - at)) / 1000, i === segments.length - 1));
      }
    },
    [segments],
  );

  useEffect(() => () => cancelChimes(), []);

  // Buzz the phone when a segment ends (the chime may be muted).
  const index = state?.index ?? 0;
  const finished = state?.finished ?? false;
  const prev = useRef({ index, finished });
  useEffect(() => {
    const p = prev.current;
    prev.current = { index, finished };
    if (finished && !p.finished) navigator.vibrate?.([200, 100, 200, 100, 400]);
    else if (index > p.index) navigator.vibrate?.(300);
  }, [index, finished]);

  // The clock: advance to the next segment when the current one is used up (carrying the extra time over).
  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const n = Date.now();
      setNow(n);
      setState((s) => {
        if (!s || !s.runningSince || s.finished) return s;
        const spent = [...s.spent];
        let index = s.index;
        let since = s.runningSince;
        let changed = false;
        while (index < segments.length && spent[index] + (n - since) >= segments[index].ms) {
          const used = segments[index].ms - spent[index];
          spent[index] = segments[index].ms;
          since += used;
          index++;
          changed = true;
        }
        if (!changed) return s;
        if (index >= segments.length) return { ...s, spent, index: segments.length - 1, runningSince: null, finished: true, endedAt: new Date(n).toISOString() };
        return { ...s, spent, index, runningSince: since };
      });
    };
    tick();
    const id = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [running, segments]);

  if (!segments.length) return <p className="text-sm text-muted-foreground">{t("Your practice timer has no minutes set. Ask your teacher.")}</p>;
  if (!state) return <div className="h-96 animate-pulse rounded-xl bg-muted" />;

  const selected = pieces.find((p) => p.id === state.pieceId);
  const current = (i: number) => state.spent[i] + (i === state.index && state.runningSince ? now - state.runningSince : 0);
  const seg = segments[state.index];
  const remaining = seg.ms - current(state.index);
  const totalMs = segments.reduce((n, _, i) => n + current(i), 0);
  const plannedMs = segments.reduce((n, s) => n + s.ms, 0);

  /** Time spent so far, with the current run added to its segment. */
  function stopClock(s: State, n: number): number[] {
    const spent = [...s.spent];
    if (s.runningSince) spent[s.index] += n - s.runningSince;
    return spent;
  }

  async function start() {
    if (!state) return;
    await unlockAudio();
    const n = Date.now();
    const next = { ...state, startedAt: state.startedAt ?? new Date(n).toISOString(), runningSince: n };
    setNow(n);
    setState(next);
    scheduleChimes(next, n);
  }

  function pause() {
    if (!state?.runningSince) return;
    cancelChimes();
    setState({ ...state, spent: stopClock(state, Date.now()), runningSince: null });
  }

  function finish() {
    if (!state) return;
    cancelChimes();
    const n = Date.now();
    setState({ ...state, spent: stopClock(state, n), runningSince: null, finished: true, endedAt: new Date(n).toISOString() });
  }

  function skip() {
    if (!state) return;
    if (state.index >= segments.length - 1) return finish();
    const n = Date.now();
    const next = { ...state, spent: stopClock(state, n), index: state.index + 1, runningSince: state.runningSince ? n : null };
    setState(next);
    if (next.runningSince) scheduleChimes(next, n);
  }

  function reset() {
    if (state?.startedAt && !window.confirm(t("Throw away this practice session?"))) return;
    cancelChimes();
    setState(fresh(segments.length, state?.pieceId));
  }

  if (savedMinutes !== null) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-8 text-center shadow-sm">
        <div className="grid size-16 place-items-center rounded-full bg-success-soft text-success">
          <CircleCheck className="size-9" />
        </div>
        <h2 className="text-2xl font-extrabold">{t("Great work!")}</h2>
        <p className="text-sm text-muted-foreground">{t("{0} minutes of practice were saved to your journal.", savedMinutes)}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Button asChild variant="secondary">
            <Link href="/siswa/jurnal">{t("Open journal")}</Link>
          </Button>
          <Button variant="outline" onClick={() => setSavedMinutes(null)}>
            {t("Practise again")}
          </Button>
        </div>
      </div>
    );
  }

  if (state.finished) {
    return (
      <SaveForm
        state={state}
        segments={segments.map((s) => s.key)}
        pieces={pieces}
        onSaved={(minutes) => {
          setState(fresh(segments.length, state.pieceId)); // also clears the copy in localStorage
          setSavedMinutes(minutes);
        }}
        onBack={() => setState({ ...state, finished: false, endedAt: null })}
      />
    );
  }

  const bpmMax = selected ? selected.defaultBpm * 2 : 220;
  const hasScore = Boolean(selected && pieceBpm);
  const setBpm = (n: number) => setPieceBpm(Math.max(20, Math.min(bpmMax, Math.round(n))));

  return (
    // On wide screens with a score: the score fills the left (like a music stand), the timer and tempo sit on the right.
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        {/* Header as in the design: close, title, practised / planned minutes. */}
        <header className="flex items-center gap-3 lg:col-span-2">
          <Link href="/siswa" aria-label={t("Close the session")} className="grid size-10 shrink-0 place-items-center rounded-full border bg-card hover:bg-muted">
            <X className="size-[1.1rem]" strokeWidth={2.4} />
          </Link>
          <h1 className="min-w-0 flex-1 truncate text-[1.4rem] leading-tight font-extrabold md:text-3xl">{t("Practice session")}</h1>
          <span className="flex h-8 shrink-0 items-center rounded-full bg-warning-soft px-3 text-[0.8rem] font-extrabold tabular-nums" aria-label={t("Total")}>
            {Math.floor(totalMs / 60_000)}′ / {Math.round(plannedMs / 60_000)}′
          </span>
        </header>
        <div className={cn("grid gap-4", hasScore && "lg:col-start-2 lg:row-start-2")}>
          <ol className="grid grid-cols-3 gap-1.5" aria-label={t("Segment {0} of {1}", state.index + 1, segments.length)}>
            {segments.map((s, i) => {
              const done = i < state.index;
              const now_ = i === state.index;
              return (
                <li
                  key={s.key}
                  aria-current={now_ ? "step" : undefined}
                  className={cn(
                    "relative overflow-hidden rounded-[0.9rem] border-2 bg-card px-1 py-2 text-center leading-tight",
                    now_ ? "border-primary text-primary" : done ? "border-accent bg-warning-soft" : "border-border",
                  )}
                >
                  <span className="block truncate text-[0.8rem] font-extrabold">{t(SEGMENT_SHORT_LABEL[s.key])}</span>
                  <span className={cn("block text-[0.7rem] font-bold tabular-nums", !now_ && "text-muted-foreground")}>
                    {done ? (
                      <span className="inline-flex items-center gap-0.5 text-foreground">
                        <Check className="size-3" /> {t("done")}
                      </span>
                    ) : now_ && state.startedAt ? (
                      `${mmss(current(i))} / ${Math.round(s.ms / 60_000)}′`
                    ) : (
                      `${Math.round(s.ms / 60_000)}′`
                    )}
                  </span>
                  {now_ && (
                    <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 bg-primary-soft">
                      <span className="block h-full bg-primary" style={{ width: `${Math.min(100, (current(i) / s.ms) * 100)}%` }} />
                    </span>
                  )}
                </li>
              );
            })}
          </ol>

          <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-5 text-center shadow-sm">
            <div>
              <p className="text-xs font-bold tracking-wider text-primary uppercase">
                {t("Segment {0} of {1}", state.index + 1, segments.length)}
              </p>
              <h2 className="mt-0.5 text-2xl font-extrabold">{t(SEGMENT_LABEL[seg.key])}</h2>
            </div>
            <RosetteClock
              left={remaining / seg.ms}
              time={mmss(remaining)}
              caption={t("time left")}
              label={t("Time left: {0}", mmss(remaining))}
              dim={!running}
            />
            <p className="max-w-md text-sm text-muted-foreground">{t(SEGMENT_HINT[seg.key])}</p>

            <div className="mt-1 flex items-start justify-center gap-5 sm:gap-7">
              <RoundControl label={t("Start over")} onClick={reset} disabled={!state.startedAt}>
                <RotateCcw className="size-5" />
              </RoundControl>
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={running ? pause : start}
                  aria-label={running ? t("Pause") : state.startedAt ? t("Continue") : t("Start practising")}
                  className="grid size-[4.5rem] place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_10px_20px_-8px_rgba(200,75,23,0.8)] transition-transform active:scale-95"
                >
                  {running ? <Pause className="size-7 fill-current" /> : <Play className="ml-1 size-7 fill-current" />}
                </button>
                <span className="text-xs font-extrabold" aria-hidden="true">
                  {running ? t("Pause") : state.startedAt ? t("Continue") : t("Start practising")}
                </span>
              </div>
              <RoundControl label={state.index >= segments.length - 1 ? t("Finish") : t("Next segment")} onClick={skip} disabled={!state.startedAt}>
                <SkipForward className="size-5 fill-current" />
              </RoundControl>
            </div>

            {learning && (
              <p className="text-sm">
                {t("Now learning:")}{" "}
                <Link href={learning.href} className="font-semibold text-primary hover:underline">
                  {learning.title}
                </Link>
              </p>
            )}
            {state.startedAt && (
              <Button variant="outline" onClick={finish} className="w-full rounded-xl border-[1.5px] font-extrabold">
                <Flag /> {t("Done for today")}
              </Button>
            )}
          </div>
        </div>

        <div className={cn("grid gap-3", hasScore && "lg:col-start-2 lg:row-start-3")}>
          {pieces.length > 0 && (
            <label className="grid gap-1.5 rounded-xl border bg-card p-3 text-sm font-semibold shadow-xs">
              {t("Piece you are practising")}
              <Select value={selected?.id ?? GENERAL_BPM_KEY} onChange={(e) => setState({ ...state, pieceId: e.target.value })}>
                <option value={GENERAL_BPM_KEY}>{t("No piece (metronome only)")}</option>
                {PIECE_GROUPS.map((g) => {
                  const of = pieces.filter((p) => p.segment === g.key);
                  return (
                    of.length > 0 && (
                      <optgroup key={g.key ?? "other"} label={t(g.label)}>
                        {of.map((p) => (
                          <option key={p.id} value={p.id}>
                            {shortLabel(p.title)}
                          </option>
                        ))}
                      </optgroup>
                    )
                  );
                })}
              </Select>
              {selected ? (
                <span className="text-xs font-normal text-muted-foreground">
                  {selected.stage >= 3 ? t("All 3 stages reached. Keep it at {0} bpm.", selected.targetBpm) : t("Next target: stage {0} at {1} bpm.", selected.stage + 1, selected.targetBpm)}
                </span>
              ) : (
                !pieces.some((p) => p.segment === seg.key) && (
                  <span className="text-xs font-normal text-muted-foreground">{t(PIECE_GROUPS.find((g) => g.key === seg.key)!.none!)}</span>
                )
              )}
              <span className="text-xs font-normal text-muted-foreground">{t("The piece changes by itself at every segment.")}</span>
            </label>
          )}
          {selected && pieceBpm ? (
            <div className="grid gap-3 rounded-xl border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-bold">{t("Tempo")}</h3>
                <span className="text-xs text-muted-foreground">{t("Same tempo as the score below")}</span>
              </div>
              <div className="flex items-center justify-center gap-3">
                <Button variant="outline" size="icon" aria-label={t("Slower")} onClick={() => setBpm(pieceBpm - 1)}>
                  <Minus />
                </Button>
                <div className="min-w-24 text-center">
                  <p className="text-5xl leading-none font-extrabold tabular-nums">{pieceBpm}</p>
                  <p className="mt-1 text-xs text-muted-foreground">bpm</p>
                </div>
                <Button variant="outline" size="icon" aria-label={t("Faster")} onClick={() => setBpm(pieceBpm + 1)}>
                  <Plus />
                </Button>
              </div>
              <TempoLadder bpm={pieceBpm} onBpm={setBpm} max={bpmMax} best={state.maxBpm[selected.id]} />
            </div>
          ) : (
            // key: a new piece starts the metronome at that piece's target tempo
            <Metronome
              key={selected?.id ?? GENERAL_BPM_KEY}
              compact
              initialBpm={selected?.targetBpm ?? 60}
              onMaxBpm={(b) =>
                setState((s) => (s ? { ...s, maxBpm: { ...s.maxBpm, [s.pieceId]: Math.max(s.maxBpm[s.pieceId] ?? 0, b) } } : s))
              }
            />
          )}
        </div>
      {selected && pieceBpm && (
        <section className="grid gap-3 rounded-[1.4rem] border bg-card p-3 shadow-[0_12px_28px_-18px_rgba(74,36,22,0.45)] sm:p-5 lg:col-start-1 lg:row-span-2 lg:row-start-2">
          <div>
            {selected.segment && (
              <p className="text-xs font-extrabold tracking-[0.06em] text-primary uppercase">{t(SEGMENT_SHORT_LABEL[selected.segment])}</p>
            )}
            <h2 className="text-2xl font-extrabold">{selected.title}</h2>
          </div>
          <ScorePlayer
            key={selected.id}
            practice
            pieceId={selected.id}
            fileUrl={selected.fileUrl}
            defaultBpm={selected.defaultBpm}
            stageBpm={selected.stageBpm}
            bpm={pieceBpm}
            onBpmChange={setBpm}
            onPlayingChange={setScorePlaying}
          />
        </section>
      )}
    </div>
  );
}

/** Round outline button with a caption under it (next to the big play button). */
function RoundControl({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("flex w-16 flex-col items-center gap-1.5 pt-3", disabled && "opacity-45")}>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        className="grid size-12 place-items-center rounded-full border bg-card text-foreground transition-colors enabled:hover:bg-muted enabled:active:scale-95"
      >
        {children}
      </button>
      <span className="text-center text-[0.7rem] leading-tight font-semibold text-muted-foreground" aria-hidden="true">
        {label}
      </span>
    </div>
  );
}

function SaveForm({ state, segments, pieces, onSaved, onBack }: { state: State; segments: Key[]; pieces: PracticePiece[]; onSaved: (minutes: number) => void; onBack: () => void }) {
  const t = useT();
  const [mood, setMood] = useState<number | null>(null);
  const [difficulty, setDifficulty] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);

  const seconds = Object.fromEntries(ROUTINE_KEYS.map((k) => [k, 0])) as Record<Key, number>;
  segments.forEach((k, i) => (seconds[k] = Math.round(state.spent[i] / 1000)));
  const total = Object.values(seconds).reduce((a, b) => a + b, 0);

  async function save() {
    setPending(true);
    const r = await savePracticeSession({
      startedAt: state.startedAt!,
      endedAt: state.endedAt ?? new Date().toISOString(),
      seconds,
      maxBpm: state.maxBpm,
      mood,
      difficulty,
      note,
    });
    setPending(false);
    if (!r.ok) return void toast.error(r.error);
    toast.success(r.message);
    onSaved(Math.round(total / 60));
  }

  return (
    <div className="mx-auto grid w-full max-w-xl gap-5 rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
      <div className="text-center">
        <h2 className="text-2xl font-extrabold">{t("Practice finished")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("You practised {0}.", mmss(total * 1000))}</p>
      </div>
      <ul className="grid gap-1 text-sm">
        {segments.map((k) => (
          <li key={k} className="flex justify-between rounded-lg bg-muted px-3 py-2">
            <span>{t(SEGMENT_LABEL[k])}</span>
            <span className="tabular-nums">{mmss(seconds[k] * 1000)}</span>
          </li>
        ))}
        {Object.entries(state.maxBpm).map(([id, bpm]) => (
          <li key={id} className="flex justify-between gap-2 rounded-lg bg-muted px-3 py-2">
            <span className="min-w-0 truncate">
              {t("Highest metronome tempo")}
              {id !== GENERAL_BPM_KEY && `: ${pieces.find((p) => p.id === id)?.title ?? ""}`}
            </span>
            <span className="shrink-0 tabular-nums">{bpm} bpm</span>
          </li>
        ))}
      </ul>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t("How did it feel?")}</legend>
        <div className="flex justify-between gap-1">
          {MOODS.map((m, i) => (
            <button
              key={m}
              type="button"
              onClick={() => setMood(mood === i + 1 ? null : i + 1)}
              aria-pressed={mood === i + 1}
              aria-label={t("Mood {0} of 5", i + 1)}
              className={cn("grid size-12 place-items-center rounded-xl border text-2xl transition", mood === i + 1 ? "border-primary bg-primary-soft scale-110" : "opacity-70 hover:opacity-100")}
            >
              {m}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t("How hard was the material?")}</legend>
        <div className="grid grid-cols-5 gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setDifficulty(difficulty === n ? null : n)}
              aria-pressed={difficulty === n}
              className={cn("h-11 rounded-lg border text-sm font-bold", difficulty === n ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
            >
              {n}
            </button>
          ))}
        </div>
        <p className="mt-1 flex justify-between text-xs text-muted-foreground">
          <span>{t("Easy")}</span>
          <span>{t("Very hard")}</span>
        </p>
      </fieldset>

      <label className="grid gap-1.5 text-sm font-semibold">
        {t("Notes (what was hard, what went well)")}
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder={t("E.g. string ② still buzzes at fret 1")} />
      </label>

      <div className="flex flex-wrap justify-between gap-2">
        <Button variant="ghost" onClick={onBack}>
          {t("Back to timer")}
        </Button>
        <Button size="lg" onClick={save} disabled={pending || total < 60}>
          {pending ? t("Saving…") : t("Save to journal")}
        </Button>
      </div>
      {total < 60 && <p className="text-center text-xs text-danger">{t("Practise at least 1 minute before saving.")}</p>}
    </div>
  );
}
