"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AudioLines, BookOpen, CalendarDays, ClipboardCheck, ClipboardList, Library, Music, Ellipsis, House, LayoutDashboard, LogOut, NotebookPen, Settings, Timer, Users, Waves, X } from "lucide-react";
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
    { href: "/siswa/tugas", label: "Assignments", Icon: ClipboardList },
    { href: "/siswa/karya", label: "Pieces", Icon: Music },
    { href: "/siswa/jurnal", label: "Journal", Icon: NotebookPen },
    { href: "/siswa/jadwal", label: "Schedule", Icon: CalendarDays },
    { href: "/siswa/metronom", label: "Metronome", Icon: Waves },
    { href: "/siswa/tuner", label: "Tuner", Icon: AudioLines },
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

/** Bottom navigation for phones: the main items + "Menu" holding the rest and Sign out. */
export function BottomNav({ role }: { role: "teacher" | "student" }) {
  const t = useT();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const all = NAV[role];
  // Students: the practice timer is the round button in the middle (tema "Kayu & Senar").
  const center = role === "student" ? all.find((i) => i.href === "/siswa/latihan") : undefined;
  const rest = all.filter((i) => i !== center);
  const main = rest.slice(0, BOTTOM_MAX - (center ? 1 : 0));
  const remaining = rest.slice(main.length);
  const remainingActive = remaining.some((i) => active(path, i));
  const half = Math.ceil(main.length / 2);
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
        style={{ gridTemplateColumns: `repeat(${main.length + (center ? 2 : 1)}, minmax(0, 1fr))` }}
      >
        {center ? (
          <>
            {main.slice(0, half).map(tab)}
            <Link
              href={center.href}
              aria-current={active(path, center) ? "page" : undefined}
              className={cn(
                "-mt-6 flex flex-col items-center gap-0.5 pb-2 text-[0.65rem] font-extrabold",
                active(path, center) ? "text-primary" : "text-muted-foreground",
              )}
            >
              <span className="grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_0_0_5px_var(--card),0_8px_18px_-6px_rgba(200,75,23,0.7)]">
                <center.Icon className="size-6" />
              </span>
              {t(center.label).split(" ")[0]}
            </Link>
            {main.slice(half).map(tab)}
          </>
        ) : (
          main.map(tab)
        )}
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
