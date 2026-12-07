"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import type * as AlphaTabTypes from "@coderline/alphatab";
import { docToMusicXml, type ScoreDoc } from "@/lib/score/doc";
import { ScoreError } from "@/lib/score/musicxml";
import { HIGHEST, LOWEST, noteName, staffStepToMidi } from "@/lib/score/pitch";
import { useT } from "@/i18n/client";
import { ALPHATAB_BASE, loadAlphaTab, prepareScore, type Api, type Score } from "../alphatab";
import type { Cursor } from "./edit";

type Rect = { x: number; y: number; w: number; h: number };

/** The note that a click on the staff would write: drawn under the mouse like MuseScore's note-input cursor. */
type Ghost = { x: number; y: number; step: number; steps: number; top: number; midi: number; cursor: Cursor };

/** alphaTab's renderer internals used to find the staff lines (only with useWorkers: false). */
type LineRenderer = { getScoreY(steps: number): number; getScoreHeight(steps: number): number };
type Layout = { getRendererForBar(key: string, bar: unknown): LineRenderer | null };

export type CanvasHandle = {
  api: Api | null;
  score: Score | null;
  playerReady: boolean;
};

/**
 * The editor's score: the doc drawn by alphaTab (notation + tab), redrawn after every change, with the cursor
 * shown as a blue box like in MuseScore. Over the staff the mouse becomes a note at the pitch under it, and a
 * click writes it there (like MuseScore's note input); a click on a note head, or on the tab, selects it.
 */
export function ScoreCanvas({
  doc,
  title,
  cursor,
  showTab,
  onSelect,
  onWrite,
  onHover,
  handle,
  onPlayer,
}: {
  doc: ScoreDoc;
  title: string;
  cursor: Cursor;
  showTab: boolean;
  onSelect: (c: Cursor, string: number | null) => void;
  /** Write a note of this pitch at that place. */
  onWrite: (c: Cursor, midi: number) => void;
  /** The pitch under the mouse on the staff (null when it leaves the staff). */
  onHover: (h: { midi: number; cursor: Cursor } | null) => void;
  handle: React.RefObject<CanvasHandle>;
  onPlayer: (s: { ready: boolean; playing: boolean }) => void;
}) {
  const t = useT();
  const host = useRef<HTMLDivElement>(null);
  const at = useRef<typeof AlphaTabTypes | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [box, setBox] = useState<{ beat: Rect | null; bar: Rect | null }>({ beat: null, bar: null });
  const cursorRef = useRef(cursor);
  cursorRef.current = cursor;
  const docRef = useRef(doc);
  docRef.current = doc;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onPlayerRef = useRef(onPlayer);
  onPlayerRef.current = onPlayer;
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const lastHover = useRef<string>("");

  /** Where the cursor is on the rendered score. */
  const place = () => {
    const a = handle.current.api;
    const score = handle.current.score;
    const lookup = a?.renderer.boundsLookup;
    if (!a || !score || !lookup) return setBox({ beat: null, bar: null });
    const c = cursorRef.current;
    const bar = score.tracks[c.part]?.staves[0]?.bars[c.measure];
    const voice = bar?.voices[c.voice];
    const beat = voice?.beats[c.index] ?? null;
    const bb = beat && !beat.isEmpty ? lookup.findBeat(beat) : null;
    if (bb) {
      const barR = bb.barBounds.visualBounds;
      const vb = bb.visualBounds;
      return setBox({ beat: { x: vb.x - 3, y: barR.y, w: Math.max(14, vb.w + 6), h: barR.h }, bar: { x: barR.x, y: barR.y, w: barR.w, h: barR.h } });
    }
    // No beat to point at (e.g. an empty voice 2): mark the whole bar.
    const mb = lookup.findMasterBarByIndex(c.measure);
    const sb = mb?.bars[c.part]?.visualBounds ?? mb?.visualBounds;
    setBox({ beat: null, bar: sb ? { x: sb.x, y: sb.y, w: sb.w, h: sb.h } : null });
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const lib = await loadAlphaTab();
      if (cancelled || !host.current) return;
      at.current = lib;
      const a = new lib.AlphaTabApi(host.current, {
        // No worker: the staff lines are read from the renderer's layout for writing notes with the mouse.
        core: { fontDirectory: `${ALPHATAB_BASE}/font/`, includeNoteBounds: true, useWorkers: false },
        display: { staveProfile: lib.StaveProfile.Default, scale: window.innerWidth < 640 ? 0.8 : 1 },
        player: {
          playerMode: lib.PlayerMode.EnabledSynthesizer,
          soundFont: `${ALPHATAB_BASE}/soundfont/sonivox.sf2`,
          enableCursor: true,
          enableUserInteraction: false,
          scrollMode: lib.ScrollMode.Off,
        },
      } as AlphaTabTypes.json.SettingsJson);
      handle.current.api = a;
      a.metronomeVolume = 0;
      a.countInVolume = 0;
      a.playerReady.on(() => {
        handle.current.playerReady = true;
        onPlayerRef.current({ ready: true, playing: false });
      });
      a.playerStateChanged.on((e) => onPlayerRef.current({ ready: true, playing: e.state === lib.synth.PlayerState.Playing }));
      // The bounds lookup is complete only after every renderFinished handler ran.
      a.postRenderFinished.on(() => {
        setReady(true);
        place();
      });
      setReady(false);
      draw();
    })();
    return () => {
      cancelled = true;
      handle.current.api?.destroy();
      handle.current.api = null;
      handle.current.score = null;
      handle.current.playerReady = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const draw = () => {
    const a = handle.current.api;
    const lib = at.current;
    if (!a || !lib) return;
    try {
      const xml = docToMusicXml(docRef.current, { title });
      const score = lib.importer.ScoreLoader.loadScoreFromBytes(new TextEncoder().encode(xml), a.settings);
      prepareScore(score, showTab);
      handle.current.score = score;
      setError(null);
      a.renderScore(score, score.tracks.map((tr) => tr.index));
    } catch (e) {
      console.error("[score-editor]", e);
      setError(e instanceof ScoreError ? e.message : t("The notation could not be drawn."));
    }
  };

  // Redraw shortly after the last change (typing several notes quickly redraws once).
  useEffect(() => {
    const id = setTimeout(draw, 60);
    return () => clearTimeout(id);
  }, [doc, title, showTab]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(place, [cursor]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The note a click at (x, y) would write, when the point is over a standard-notation staff. */
  const ghostAt = (x: number, y: number): Ghost | null => {
    const a = handle.current.api;
    const score = handle.current.score;
    const lookup = a?.renderer.boundsLookup;
    const layout = (a?.renderer as unknown as { instance?: { layout?: Layout } } | undefined)?.instance?.layout;
    if (!a || !score || !lookup || !layout) return null;
    const scale = a.settings.display.scale;
    for (const system of lookup.staffSystems) {
      const sb = system.realBounds;
      if (y < sb.y || y > sb.y + sb.h) continue;
      const mb = system.bars.find((b) => x >= b.realBounds.x && x < b.realBounds.x + b.realBounds.w);
      if (!mb) return null;
      for (let part = 0; part < score.tracks.length; part++) {
        const bar = score.tracks[part].staves[0]?.bars[mb.index];
        const notation = bar && layout.getRendererForBar("score", bar);
        if (!bar || !notation) continue;
        // The bar bounds of a track: notation first, then tab (sorted top-down).
        const bounds = mb.bars.filter((b) => b.bar === bar);
        if (!bounds.length) continue;
        const top = bounds[0].visualBounds.y + notation.getScoreY(0) * scale;
        const step = notation.getScoreHeight(1) * scale;
        const tab = bounds[1] ? bounds[1].visualBounds.y : Infinity;
        if (y < top - 11.5 * step || y > Math.min(top + 16.5 * step, tab)) continue;
        const steps = Math.round((y - top) / step);
        const midi = staffStepToMidi(steps, docRef.current.key);
        if (midi < LOWEST || midi > HIGHEST) return null;
        // Which beat of the voice being written: the one whose column holds x (a click after the last one
        // goes to the free space at the end of the bar).
        const c = cursorRef.current;
        const voice = bar.voices[c.voice];
        let index = 0;
        let gx = x;
        const beats = voice && !voice.isEmpty ? voice.beats : [];
        for (let i = 0; i < beats.length; i++) {
          const bb = lookup.findBeat(beats[i]);
          if (!bb) continue;
          if (x >= bb.realBounds.x) {
            index = i;
            gx = bb.onNotesX || bb.visualBounds.x + bb.visualBounds.w / 2;
          }
        }
        return { x: gx, y: top + steps * step, step, steps, top, midi, cursor: { part, voice: c.voice, measure: mb.index, index } };
      }
      return null;
    }
    return null;
  };

  const point = (e: React.MouseEvent) => {
    const r = host.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const hover = (e: React.MouseEvent) => {
    if (!host.current || !ready) return;
    const { x, y } = point(e);
    const g = ghostAt(x, y);
    // A note head under the mouse is selected by a click, not overwritten: no ghost there.
    const lookup = handle.current.api?.renderer.boundsLookup;
    const beat = g && lookup?.getBeatAtPos(x, y);
    const onHead = beat && lookup?.getNoteAtPos(beat, x, y);
    const next = onHead ? null : g;
    setGhost(next);
    const key = next ? `${next.midi} ${Object.values(next.cursor).join(" ")}` : "";
    if (key !== lastHover.current) {
      lastHover.current = key;
      onHover(next && { midi: next.midi, cursor: next.cursor });
    }
  };

  const leave = () => {
    setGhost(null);
    if (lastHover.current) {
      lastHover.current = "";
      onHover(null);
    }
  };

  const click = (e: React.MouseEvent) => {
    const a = handle.current.api;
    const lookup = a?.renderer.boundsLookup;
    if (!host.current || !lookup) return;
    const { x, y } = point(e);
    const beat = lookup.getBeatAtPos(x, y);
    const onHead = beat && lookup.getNoteAtPos(beat, x, y);
    if (!onHead) {
      const g = ghostAt(x, y);
      if (g) return onWrite(g.cursor, g.midi);
    }
    if (!beat) return;
    const voice = beat.voice.index;
    if (voice > 1) return;
    const note = lookup.getNoteAtPos(beat, x, y);
    const c: Cursor = { part: beat.voice.bar.staff.track.index, voice: voice as 0 | 1, measure: beat.voice.bar.index, index: beat.index };
    // alphaTab counts strings from the lowest (1 = low E); ours count from the highest (1 = high E).
    onSelectRef.current(c, note ? 7 - note.string : null);
  };

  return (
    // The notation is drawn black on white, also in the dark theme (like paper).
    <div className="relative isolate min-h-48 overflow-x-auto rounded-xl border bg-white p-1 text-black">
      <div className="relative">
        <div ref={host} onClick={click} onMouseMove={hover} onMouseLeave={leave} className={ghost ? "cursor-none" : "cursor-pointer"} />
        {ghost && <GhostNote g={ghost} flats={doc.key < 0} />}
        {box.bar && (
          <div
            className="pointer-events-none absolute rounded-sm bg-sky-500/5 ring-1 ring-sky-500/30"
            style={{ left: box.bar.x, top: box.bar.y, width: box.bar.w, height: box.bar.h }}
          />
        )}
        {box.beat && (
          <div
            className="pointer-events-none absolute rounded-sm bg-sky-500/20 ring-2 ring-sky-600"
            style={{ left: box.beat.x, top: box.beat.y, width: box.beat.w, height: box.beat.h }}
          />
        )}
      </div>
      {(!ready || error) && (
        <div className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-neutral-500">
          {error ?? <LoaderCircle className="size-6 animate-spin" />}
        </div>
      )}
    </div>
  );
}

/** The note under the mouse: a note head with ledger lines where needed and its pitch name. */
function GhostNote({ g, flats }: { g: Ghost; flats: boolean }) {
  const space = g.step * 2;
  const ledgers: number[] = [];
  for (let s = -2; s >= g.steps; s -= 2) ledgers.push(s);
  for (let s = 10; s <= g.steps; s += 2) ledgers.push(s);
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {ledgers.map((s) => (
        <div key={s} className="absolute h-px bg-sky-600" style={{ left: g.x - space * 0.95, width: space * 1.9, top: g.top + s * g.step }} />
      ))}
      <div
        className="absolute -rotate-[20deg] rounded-[50%] bg-sky-600/80"
        style={{ left: g.x - space * 0.6, top: g.y - space * 0.45, width: space * 1.2, height: space * 0.9 }}
      />
      <span
        className="absolute rounded bg-sky-600 px-1 text-[0.65rem] font-bold leading-4 text-white"
        style={{ left: g.x + space * 0.9, top: g.y - space * 1.6 }}
      >
        {noteName(g.midi, flats)}
      </span>
    </div>
  );
}
