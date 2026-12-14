"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AudioLines, Bell, BookOpen, CalendarDays, ClipboardCheck, ClipboardList, Library, Music, Ellipsis, House, LayoutDashboard, LogOut, NotebookPen, Settings, Timer, Trophy, Users, Waves, X } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";

type Item = { href: string; label: string; Icon: React.ComponentType<{ className?: string }>; exact?: boolean };

/*
 * Only pages that exist are listed. Later stages add their items here; anything behind a feature flag
 * (e.g. /guru/pembayaran) must only be added when isFeatureEnabled() is true (pass it in from AppShell).
 */
const NAV: Record<"teacher" | "student", Item[]> = {
  teacher: [
    { href: "/guru", label: "Dashboard", Icon: LayoutDashboard, exact: true },
    { href: "/guru/siswa", label: "Students", Icon: Users },
    { href: "/guru/tugas", label: "Assignments", Icon: ClipboardList },
    { href: "/guru/penilaian", label: "Reviews", Icon: ClipboardCheck },
    { href: "/guru/jadwal", label: "Schedule", Icon: CalendarDays },
    { href: "/guru/materi", label: "Materials", Icon: Library },
    { href: "/guru/tuner", label: "Tuner", Icon: AudioLines },
    { href: "/guru/pengaturan", label: "Settings", Icon: Settings },
  ],
  student: [
    { href: "/siswa", label: "Home", Icon: House, exact: true },
    { href: "/siswa/belajar", label: "Learn", Icon: BookOpen },
    { href: "/siswa/latihan", label: "Practice", Icon: Timer },
    { href: "/siswa/prestasi", label: "Achievements", Icon: Trophy },
    { href: "/siswa/tuner", label: "Tuner", Icon: AudioLines },
    { href: "/siswa/tugas", label: "Assignments", Icon: ClipboardList },
    { href: "/siswa/karya", label: "Pieces", Icon: Music },
    { href: "/siswa/perpustakaan", label: "Library", Icon: Library },
    { href: "/siswa/jurnal", label: "Journal", Icon: NotebookPen },
    { href: "/siswa/jadwal", label: "Schedule", Icon: CalendarDays },
    { href: "/siswa/metronom", label: "Metronome", Icon: Waves },
  ],
};

/** Bottom bar on phones: up to this many items, the rest go into "Menu". */
const BOTTOM_MAX = 4;

function active(path: string, i: Item) {
  return i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/");
}

export function SidebarNav({ role }: { role: "teacher" | "student" }) {
  const t = useT();
  const path = usePathname();
  // On the rosewood side menu: icon + short label stacked on tablets (md), a row on laptops (lg).
  return (
    <nav aria-label={t("Main menu")} className="flex flex-col gap-1">
      {NAV[role].map((i) => {
        const on = active(path, i);
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "flex flex-col items-center gap-1 rounded-2xl px-1 py-2.5 text-[0.7rem] font-bold transition-colors lg:flex-row lg:gap-3 lg:rounded-xl lg:px-3 lg:text-sm",
              on ? "bg-rosewood-foreground text-rosewood shadow-sm" : "text-rosewood-muted hover:bg-rosewood-soft hover:text-rosewood-foreground",
            )}
          >
            <i.Icon className="size-5 lg:size-[1.1rem]" />
            <span className="max-w-full truncate lg:hidden">{t(i.label).split(" ")[0]}</span>
            <span className="hidden lg:inline">{t(i.label)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** The guitar pick on the round practice button (tema "Kayu & Senar"). */
function PickIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 2.5c4.6 0 8 1.8 8 5.4 0 4.5-4.6 11.2-8 13.6C8.6 19.1 4 12.4 4 7.9 4 4.3 7.4 2.5 12 2.5z" />
    </svg>
  );
}

/** Student pages shown full screen on phones, without the bottom bar: the practice session and a lesson. */
const FOCUS_PAGES = [/^\/siswa\/latihan$/, /^\/siswa\/belajar\/[^/]+\/[^/]+$/];

/**
 * Students on phones: Home, Learn, the round Practice button, Achievements, Tuner (as in the design). The other
 * pages are in the menu behind the avatar on Home (StudentMenu).
 */
function StudentBottomNav() {
  const t = useT();
  const path = usePathname();
  if (FOCUS_PAGES.some((r) => r.test(path))) return null;
  const items = NAV.student;
  const pick = (href: string) => items.find((i) => i.href === href)!;
  const tab = (i: Item) => (
    <Link
      key={i.href}
      href={i.href}
      aria-current={active(path, i) ? "page" : undefined}
      className={cn("flex h-14 flex-col items-center justify-center gap-[3px] text-[0.7rem]", active(path, i) ? "font-extrabold text-primary" : "font-semibold text-muted-foreground")}
    >
      <i.Icon className="size-6" />
      {t(i.label).split(" ")[0]}
    </Link>
  );
  const practice = pick("/siswa/latihan");
  const on = active(path, practice);
  return (
    <nav
      aria-label={t("Bottom menu")}
      className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 items-start border-t bg-card px-2.5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden"
    >
      {tab(pick("/siswa"))}
      {tab(pick("/siswa/belajar"))}
      <Link
        href={practice.href}
        aria-label={t("Start practising")}
        aria-current={on ? "page" : undefined}
        className={cn("-mt-[1.6rem] flex flex-col items-center gap-[3px] text-[0.7rem] font-extrabold", on ? "text-primary" : "text-muted-foreground")}
      >
        <span className="grid size-[3.75rem] place-items-center rounded-full bg-primary text-white shadow-[0_0_0_5px_var(--card),0_8px_18px_-6px_rgba(200,75,23,0.7)]">
          <PickIcon className="size-[1.6rem]" />
        </span>
        {t(practice.label)}
      </Link>
      {tab(pick("/siswa/prestasi"))}
      {tab(pick("/siswa/tuner"))}
    </nav>
  );
}

/** Links that are not in the students' bottom bar, for the avatar menu on Home. */
export const STUDENT_MENU_HREFS = ["/siswa/tugas", "/siswa/karya", "/siswa/perpustakaan", "/siswa/jurnal", "/siswa/jadwal", "/siswa/metronom", "/siswa/notifikasi"] as const;

/**
 * The student's avatar on Home (unit colour, gold ring). Tapping it opens the menu with the pages that are not in the
 * bottom bar, language, theme and Sign out. `children` = the language and theme controls.
 */
export function StudentMenu({ name, color, children }: { name: string; color: string; children?: React.ReactNode }) {
  const t = useT();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const extra: Item[] = [
    ...NAV.student.filter((i) => (STUDENT_MENU_HREFS as readonly string[]).includes(i.href)),
    { href: "/siswa/notifikasi", label: "Notifications", Icon: Bell },
  ];
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("Open menu")}
        aria-haspopup="dialog"
        className="grid size-11 shrink-0 place-items-center rounded-full font-display text-lg font-extrabold text-white shadow-[0_0_0_3px_var(--background),0_0_0_5px_var(--accent)]"
        style={{ backgroundColor: color }}
      >
        {name.trim().slice(0, 1).toUpperCase()}
      </button>
      {open && (
        <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <div
            role="dialog"
            aria-label={t("More menu")}
            className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-[1.5rem] border-t bg-card p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-xl md:inset-x-auto md:top-0 md:right-0 md:bottom-0 md:w-80 md:rounded-none md:rounded-l-[1.5rem]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-full font-display font-extrabold text-white" style={{ backgroundColor: color }}>
                {name.trim().slice(0, 1).toUpperCase()}
              </span>
              <p className="min-w-0 flex-1 truncate font-extrabold">{name}</p>
              <button className="grid size-10 place-items-center rounded-full hover:bg-muted" onClick={() => setOpen(false)} aria-label={t("Close")}>
                <X className="size-5" />
              </button>
            </div>
            <div className="grid gap-1">
              {extra.map((i) => (
                <Link
                  key={i.href}
                  href={i.href}
                  onClick={() => setOpen(false)}
                  className={cn("flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-bold", active(path, i) ? "bg-primary-soft text-primary" : "hover:bg-muted")}
                >
                  <i.Icon className="size-5" />
                  {t(i.label)}
                </Link>
              ))}
            </div>
            {children && <div className="mt-3 flex items-center justify-between gap-2 border-t pt-3">{children}</div>}
            <form action={signOut} className="mt-2">
              <button className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-sm font-bold text-danger hover:bg-danger-soft">
                <LogOut className="size-5" /> {t("Sign out")}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

/** Bottom navigation for phones: the main items + "Menu" holding the rest and Sign out. */
export function BottomNav({ role }: { role: "teacher" | "student" }) {
  if (role === "student") return <StudentBottomNav />;
  return <TeacherBottomNav />;
}

function TeacherBottomNav() {
  const role = "teacher" as const;
  const t = useT();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const all = NAV[role];
  const main = all.slice(0, BOTTOM_MAX);
  const remaining = all.slice(main.length);
  const remainingActive = remaining.some((i) => active(path, i));
  const tab = (i: Item) => (
    <Link
      key={i.href}
      href={i.href}
      aria-current={active(path, i) ? "page" : undefined}
      className={cn("flex flex-col items-center gap-0.5 py-2 text-[0.65rem]", active(path, i) ? "font-extrabold text-primary" : "font-semibold text-muted-foreground")}
    >
      <i.Icon className="size-5" />
      {t(i.label).split(" ")[0]}
    </Link>
  );

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40 md:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <div
            role="dialog"
            aria-label={t("More menu")}
            className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t bg-card p-4 pb-24 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-bold">{t("More menu")}</p>
              <button className="grid size-9 place-items-center rounded-lg hover:bg-muted" onClick={() => setOpen(false)} aria-label={t("Close")}>
                <X className="size-5" />
              </button>
            </div>
            <div className="grid gap-1">
              {remaining.map((i) => (
                <Link
                  key={i.href}
                  href={i.href}
                  onClick={() => setOpen(false)}
                  className={cn("flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold", active(path, i) ? "bg-primary-soft text-primary" : "hover:bg-muted")}
                >
                  <i.Icon className="size-5" />
                  {t(i.label)}
                </Link>
              ))}
              <form action={signOut}>
                <button className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold text-danger hover:bg-danger-soft">
                  <LogOut className="size-5" /> {t("Sign out")}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
      <nav
        aria-label={t("Bottom menu")}
        className="fixed inset-x-0 bottom-0 z-50 grid border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        style={{ gridTemplateColumns: `repeat(${main.length + 1}, minmax(0, 1fr))` }}
      >
        {main.map(tab)}
        <button
          onClick={() => setOpen((b) => !b)}
          className={cn("flex flex-col items-center gap-0.5 py-2 text-[0.65rem]", remainingActive || open ? "font-extrabold text-primary" : "font-semibold text-muted-foreground")}
        >
          <Ellipsis className="size-5" />
          {t("Menu")}
        </button>
      </nav>
    </>
  );
}
