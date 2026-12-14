import type { Metadata } from "next";
import { Download, FileText, Library } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { formatDay, wibDate } from "@/lib/dates";
import { formatSize, listLibraryForStudent } from "@/lib/library";
import { markReadByLink } from "@/lib/notifications";
import { requireStudent } from "@/lib/session";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Library") };
}

export default async function StudentLibraryPage() {
  const student = await requireStudent();
  const t = await getT();
  await markReadByLink(student.id, "/siswa/perpustakaan");
  const items = await listLibraryForStudent(student.id);

  return (
    <>
      <PageHeader title={t("Library")} description={t("Files your teacher sent you, such as the printed module.")} />
      {!items.length ? (
        <EmptyState icon={<Library />} title={t("Nothing here yet")}>
          {t("When your teacher sends you a file, it appears here.")}
        </EmptyState>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-3 rounded-xl border bg-card p-4 shadow-xs">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                <FileText className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold leading-snug">{item.title}</p>
                {item.description && <p className="mt-0.5 text-sm text-muted-foreground">{item.description}</p>}
                <p className="mt-1 text-xs text-muted-foreground">
                  PDF · {formatSize(item.sizeBytes)} · {formatDay(wibDate(item.sharedAt))}
                </p>
                <Button asChild size="sm" className="mt-3">
                  <a href={`/api/files/${item.fileKey}?dl=${encodeURIComponent(item.fileName)}`}>
                    <Download /> {t("Download")}
                  </a>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
