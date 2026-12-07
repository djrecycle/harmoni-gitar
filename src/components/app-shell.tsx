import { LogOut } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { Brand } from "@/components/brand";
import { BottomNav, SidebarNav } from "@/components/nav-links";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { NotificationBell } from "@/components/notifications/bell";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/misc";
import { dashboardPathFor, type CurrentUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { getT } from "@/i18n/server";

export async function AppShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  const t = await getT();
  const initial = user.name.trim().slice(0, 1).toUpperCase();
  const home = dashboardPathFor(user.role);
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[6rem_1fr] lg:grid-cols-[16.5rem_1fr]">
      {/* Side menu on rosewood: an icon rail on tablets (md), the full menu on laptops (lg). */}
      <aside className="no-print sticky top-0 hidden h-dvh flex-col gap-5 bg-rosewood p-3 text-rosewood-foreground md:flex lg:gap-6 lg:p-4">
        <div className="flex items-center justify-center gap-2 pt-2 lg:justify-between lg:px-2">
          <Brand href={home} className="lg:hidden" kecil />
          <Brand href={home} className="hidden lg:inline-flex" />
          <NotificationBell user={user} className="hidden text-rosewood-muted hover:bg-rosewood-soft hover:text-rosewood-foreground lg:grid" />
        </div>
        <div className="flex-1 overflow-y-auto [scrollbar-width:none]">
          <SidebarNav role={user.role} />
        </div>
        <div className="hidden rounded-2xl bg-rosewood-soft p-3 lg:block">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary to-accent font-bold text-primary-foreground shadow-[0_0_0_2px_var(--rosewood-soft),0_0_0_4px_var(--accent)]">
              {initial}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{user.name}</p>
              <Badge tone="warning" className="mt-0.5">
                {user.role === "teacher" ? t("Teacher") : t("Student")}
              </Badge>
            </div>
          </div>
          <LocaleSwitcher className="mt-3 w-full justify-center" />
          <div className="mt-2 flex items-center gap-1">
            <form action={signOut} className="flex-1">
              <button className="flex h-9 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold text-rosewood-muted hover:bg-rosewood hover:text-rosewood-foreground">
                <LogOut className="size-4" /> {t("Sign out")}
              </button>
            </form>
            <ThemeToggle className="size-9 text-rosewood-muted hover:bg-rosewood hover:text-rosewood-foreground" />
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        {/* Top bar on phones and tablets. Students on phones have none (each page has its own header, as in the
            design); their bell, language, theme and menu are in the header of Home. */}
        <header
          className={cn(
            "no-print sticky top-0 z-30 items-center justify-between border-b bg-card/90 px-4 py-2.5 backdrop-blur md:justify-end lg:hidden",
            user.role === "student" ? "hidden md:flex" : "flex",
          )}
        >
          <Brand href={home} className="md:hidden" />
          <div className="flex min-w-0 items-center gap-1">
            <span className="min-w-0 truncate text-sm font-semibold">{user.name.split(" ")[0]}</span>
            <NotificationBell user={user} className="shrink-0" />
            <LocaleSwitcher className="shrink-0" />
            <ThemeToggle className="shrink-0" />
          </div>
        </header>
        <main className={cn("mx-auto w-full max-w-6xl px-4 pb-28 sm:px-6 md:py-6 md:pb-10 lg:px-8 lg:py-8", user.role === "student" ? "pt-4" : "pt-6")}>{children}</main>
      </div>
      <BottomNav role={user.role} />
    </div>
  );
}
