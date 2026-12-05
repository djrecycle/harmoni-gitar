"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Mic, MicOff, Volume2 } from "lucide-react";
import { micErrorMessage, useMicPitch, type MicReading } from "@/components/audio/use-mic-pitch";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/misc";
import { playPluck, unlockAudio } from "@/lib/audio";
import { freqToMidi, median, midiToFreq, noteName } from "@/lib/pitch";
import { CHROMATIC, TUNINGS } from "@/lib/tunings";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";

const STORE = "hg-tuner";
const CIRCLED = ["⑥", "⑤", "④", "③", "②", "①"];
/** Within this many cents a string counts as in tune. */
const IN_TUNE = 4;
/** Needle colours on the rosewood panel (fixed: the panel is dark in both themes). */
const TUNER_OK = "#3fae73";
const TUNER_OFF = "#f07167";

type Saved = { tuning: string; a4: number };

function load(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? "{}") as Partial<Saved>;
    return { tuning: typeof v.tuning === "string" ? v.tuning : "standard", a4: typeof v.a4 === "number" && v.a4 >= 415 && v.a4 <= 466 ? v.a4 : 440 };
  } catch {
    return { tuning: "standard", a4: 440 };
  }
}

/**
 * Guitar tuner: the microphone hears a string, the needle shows how many cents it is off. Pick a tuning (or
 * chromatic); the string is found automatically, or tap one to tune just that string. Each string can play a
 * reference tone.
 */
export function Tuner() {
  const t = useT();
  const [saved, setSaved] = useState<Saved>({ tuning: "standard", a4: 440 });
  const [manual, setManual] = useState<number | null>(null);
  const [shown, setShown] = useState<{ midi: number; target: number; string: number | null; freq: number; at: number } | null>(null);
  const [now, setNow] = useState(0);
  const [tuned, setTuned] = useState<Set<number>>(new Set());
  const history = useRef<number[]>([]);
  const inTuneSince = useRef<{ string: number; at: number } | null>(null);

  useEffect(() => setSaved(load()), []);
  const save = (s: Saved) => {
    setSaved(s);
    setTuned(new Set());
    try {
      localStorage.setItem(STORE, JSON.stringify(s));
    } catch {
      /* private mode: settings are just not remembered */
    }
  };

  const tuning = TUNINGS.find((x) => x.id === saved.tuning) ?? null;
  const chromatic = saved.tuning === CHROMATIC;
  const flats = Boolean(tuning?.name.includes("♭"));

  const onReading = (r: MicReading) => {
    if (r.freq === null) return;
    const m = freqToMidi(r.freq, saved.a4);
    // A new note (jump of more than ~70 cents) starts the smoothing over.
    if (history.current.length && Math.abs(m - history.current[history.current.length - 1]) > 0.7) history.current = [];
    history.current = [...history.current.slice(-4), m];
    const midi = median(history.current);
    let string: number | null = null;
    let target = Math.round(midi);
    if (tuning && !chromatic) {
      string = manual ?? tuning.notes.reduce((best, n, i) => (Math.abs(midi - n) < Math.abs(midi - tuning.notes[best]) ? i : best), 0);
      target = tuning.notes[string];
    }
    const cents = (midi - target) * 100;
    if (string !== null && Math.abs(cents) <= IN_TUNE) {
      if (inTuneSince.current?.string !== string) inTuneSince.current = { string, at: r.at };
      else if (r.at - inTuneSince.current.at > 600) setTuned((s) => (s.has(string!) ? s : new Set(s).add(string!)));
    } else inTuneSince.current = null;
    setShown({ midi, target, string, freq: midiToFreq(midi, saved.a4), at: r.at });
  };

  const mic = useMicPitch({ onReading });

  // Fade the reading out a moment after the sound stops.
  useEffect(() => {
    if (mic.status !== "on") return;
    const id = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(id);
  }, [mic.status]);
  const fresh = shown && now - shown.at < 1500;
  const cents = shown ? (shown.midi - shown.target) * 100 : 0;
  const ok = fresh && Math.abs(cents) <= IN_TUNE;
  const close = fresh && Math.abs(cents) <= 15;
  const angle = Math.max(-50, Math.min(50, cents)) * 0.9;
  const needle = ok ? TUNER_OK : close ? "var(--accent)" : fresh ? TUNER_OFF : "var(--rosewood-muted)";

  const ticks = useMemo(() => Array.from({ length: 21 }, (_, i) => (i - 10) * 5), []);

  const reference = async (midi: number) => {
    await unlockAudio();
    playPluck(midiToFreq(midi, saved.a4));
  };

  return (
    <div className="mx-auto grid max-w-xl gap-4">
      <div className="grid gap-3 rounded-[1.25rem] border bg-card p-4 shadow-xs sm:grid-cols-[1fr_auto]">
        <label className="grid gap-1.5 text-sm font-semibold">
          {t("Tuning")}
          <select value={saved.tuning} onChange={(e) => save({ ...saved, tuning: e.target.value })} className="h-11 rounded-lg border border-input bg-card px-3 text-sm font-normal">
            {TUNINGS.map((x) => (
              <option key={x.id} value={x.id}>
                {t(x.name)}
              </option>
            ))}
            <option value={CHROMATIC}>{t("Chromatic (any note)")}</option>
          </select>
          {tuning?.hint && <span className="text-xs font-normal text-muted-foreground">{t(tuning.hint)}</span>}
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">
          {t("A4 reference")}
          <span className="flex items-center gap-1">
            <input
              type="number"
              min={415}
              max={466}
              value={saved.a4}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (v >= 415 && v <= 466) save({ ...saved, a4: v });
              }}
              className="h-11 w-20 rounded-lg border border-input bg-card px-2 text-center text-sm font-normal"
            />
            <span className="text-xs font-normal text-muted-foreground">Hz</span>
          </span>
        </label>
      </div>

      {/* The gauge sits on a rosewood panel in both themes, so its colours are fixed for that background. */}
      <section className="grid justify-items-center gap-1 rounded-[1.5rem] bg-rosewood px-4 pt-4 pb-5 text-center text-rosewood-foreground shadow-[0_10px_24px_-12px_rgba(74,36,22,0.6)]">
        {/* Gauge: -50 … +50 cents */}
        <svg viewBox="-110 -105 220 120" className="w-full max-w-sm" role="img" aria-label={fresh ? t("{0} cents", Math.round(cents)) : t("Waiting for a note")}>
          <path d="M -95 0 A 95 95 0 0 1 95 0" fill="none" className="stroke-rosewood-soft" strokeWidth="14" strokeLinecap="round" />
          <path d="M -14.8 -93.8 A 95 95 0 0 1 14.8 -93.8" fill="none" stroke={TUNER_OK} strokeWidth="14" />
          {ticks.map((c) => {
            const a = ((c * 0.9 - 90) * Math.PI) / 180;
            const r1 = c % 25 === 0 ? 74 : 80;
            // Rounded: the server and the browser compute the last decimals of cos/sin differently (hydration).
            const r = (v: number) => Math.round(v * 100) / 100;
            return (
              <line
                key={c}
                x1={r(Math.cos(a) * r1)}
                y1={r(Math.sin(a) * r1)}
                x2={r(Math.cos(a) * 86)}
                y2={r(Math.sin(a) * 86)}
                className="stroke-rosewood-muted"
                strokeOpacity={c === 0 ? 1 : 0.55}
                strokeWidth={c % 25 === 0 ? 2 : 1}
                strokeLinecap="round"
              />
            );
          })}
          <text x="-92" y="14" fontSize="9" fontWeight="700" textAnchor="middle" className="fill-rosewood-muted">
            −50
          </text>
          <text x="92" y="14" fontSize="9" fontWeight="700" textAnchor="middle" className="fill-rosewood-muted">
            +50
          </text>
          <g style={{ transform: `rotate(${fresh ? angle : 0}deg)`, transition: "transform 90ms linear" }}>
            <line x1="0" y1="0" x2="0" y2="-88" strokeWidth="3.5" strokeLinecap="round" stroke={needle} />
          </g>
          <circle r="8" fill={needle} />
          <circle r="3.5" className="fill-rosewood" />
        </svg>
        <p className={cn("font-display -mt-1 text-6xl leading-none font-extrabold tabular-nums transition-opacity", !fresh && "opacity-30")}>
          {shown ? noteName(shown.target, flats).replace(/\d+$/, "") : "–"}
        </p>
        <p className="h-5 text-sm font-bold text-rosewood-muted tabular-nums">
          {fresh && shown ? `${noteName(shown.target, flats)} · ${shown.freq.toFixed(1)} Hz · ${cents > 0 ? "+" : ""}${Math.round(cents)} ${t("cents")}` : ""}
        </p>
        {mic.status === "on" ? (
          <Button variant="outline" onClick={mic.stop} className="mt-2 border-rosewood-muted/50 bg-rosewood-soft text-rosewood-foreground hover:bg-rosewood-soft/80">
            <MicOff /> {t("Stop listening")}
          </Button>
        ) : (
          <Button size="lg" onClick={mic.start} disabled={mic.status === "starting"} className="mt-2">
            <Mic /> {t("Start tuner")}
          </Button>
        )}
      </section>

      {/* Status line under the gauge: what to do with the string. */}
      {(fresh || mic.status === "on") && (
        <p
          role="status"
          className={cn(
            "flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-sm font-bold",
            ok ? "bg-success-soft" : fresh ? "bg-warning-soft" : "bg-muted text-muted-foreground",
          )}
        >
          <span aria-hidden="true" className="size-3 shrink-0 rounded-full" style={{ backgroundColor: fresh ? needle : "var(--input)" }} />
          {!fresh
            ? t("Pluck one string…")
            : ok
              ? shown?.string != null
                ? t("In tune! String {0} is right.", CIRCLED[shown.string])
                : t("In tune!")
              : cents < 0
                ? t("Too low: tighten the string")
                : t("Too high: loosen the string")}
        </p>
      )}

      {mic.status === "error" && (
        <Alert kind="error" title={t("The microphone could not start")}>
          {micErrorMessage(mic.error, t)}
        </Alert>
      )}

      {tuning && !chromatic && (
        <section className="grid gap-3 rounded-[1.25rem] border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold">{t("Strings")}</h2>
            <button
              type="button"
              onClick={() => setManual(null)}
              aria-pressed={manual === null}
              className={cn("h-9 rounded-full border-[1.5px] px-3.5 text-xs font-bold", manual === null ? "border-primary bg-primary-soft text-primary" : "border-input text-muted-foreground")}
            >
              {t("Automatic")}
            </button>
          </div>
          {/* Pegs around the headstock: ④⑤⑥ on the left (top to bottom), ③②① on the right. */}
          <div className="grid grid-cols-2 items-stretch gap-2 sm:grid-cols-[minmax(0,1fr)_6rem_minmax(0,1fr)]">
            {[[2, 1, 0], null, [3, 4, 5]].map((col, c) =>
              col === null ? (
                <svg key="head" viewBox="0 0 140 250" preserveAspectRatio="xMidYMid meet" className="hidden h-full w-full sm:block" aria-hidden="true">
                  <path d="M28 248 L22 40 C20 18 40 4 70 4 C100 4 120 18 118 40 L112 248Z" fill="#5e3020" />
                  <path d="M30 40 C30 24 48 14 70 14 C92 14 110 24 110 40" fill="none" stroke="#7a4230" strokeWidth="3" />
                  <rect x="38" y="52" width="18" height="168" rx="9" fill="#2c1209" />
                  <rect x="84" y="52" width="18" height="168" rx="9" fill="#2c1209" />
                  <rect x="28" y="84" width="84" height="6" rx="3" fill="#f1e6cf" />
                  <rect x="28" y="140" width="84" height="6" rx="3" fill="#f1e6cf" />
                  <rect x="28" y="196" width="84" height="6" rx="3" fill="#f1e6cf" />
                  <rect x="24" y="238" width="92" height="10" rx="2" fill="#f1e6cf" />
                </svg>
              ) : (
                <div key={c} className="grid gap-2">
                  {col.map((i) => {
                    const n = tuning.notes[i];
                    const active = fresh && shown?.string === i;
                    const name = noteName(n, flats);
                    return (
                      <div key={i} className={cn("flex items-center gap-1", c === 0 && "flex-row-reverse")}>
                        <button
                          type="button"
                          onClick={() => setManual(manual === i ? null : i)}
                          aria-pressed={manual === i}
                          aria-label={t("String {0}, {1}", CIRCLED[i], name)}
                          title={t("Tune only this string")}
                          className={cn(
                            "relative flex h-14 min-w-0 flex-1 items-center gap-2 rounded-[1.1rem] border-2 px-2.5 text-left transition-colors",
                            manual === i ? "border-primary bg-primary text-primary-foreground" : active ? "border-primary bg-primary-soft" : "border-border bg-card hover:bg-muted",
                          )}
                        >
                          {tuned.has(i) && <Check className="absolute top-1 right-1.5 size-3.5 text-success" aria-label={t("In tune")} />}
                          <span className="font-display w-5 text-2xl leading-none font-extrabold">{name.replace(/\d+$/, "")}</span>
                          <span className="min-w-0 text-[0.7rem] leading-tight font-bold">
                            {CIRCLED[i]}
                            <span className={cn("block truncate", manual === i ? "opacity-85" : "text-muted-foreground")}>{midiToFreq(n, saved.a4).toFixed(1)} Hz</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => reference(n)}
                          className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                          aria-label={t("Play {0}", name)}
                          title={t("Play the note")}
                        >
                          <Volume2 className="size-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ),
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {t("Automatic finds the string you play. Tap a string to tune only that one. The speaker button plays how the string should sound.")}
          </p>
        </section>
      )}

      <p className="text-center text-xs text-muted-foreground">{t("Tip: tune in a quiet room, pluck one string at a time and let it ring. Tune up to the note (from below) so the string stays in tune.")}</p>
    </div>
  );
}
