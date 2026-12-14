import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Download, FileText, Library, Users } from "lucide-react";
import { DeleteItemButton, EditDetails, SharePanel } from "@/components/library/item-controls";
import { LibraryUploadForm } from "@/components/library/upload-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { formatDay, wibDate } from "@/lib/dates";
import { LIBRARY_MAX_MB, formatSize, listLibrary } from "@/lib/library";
import { requireTeacher } from "@/lib/session";
import { listStudents } from "@/lib/students";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Library") };
}

export default async function LibraryPage() {
  const teacher = await requireTeacher();
  const t = await getT();
  const [items, students] = await Promise.all([listLibrary(teacher.id), listStudents(teacher.id)]);
  const active = students.filter((s) => s.status === "active").map((s) => ({ id: s.id, name: s.name }));

  return (
    <>
      <Link href="/guru/materi" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {t("Materials")}
      </Link>
      <PageHeader title={t("Library")} description={t("PDF files for your students, such as the printed module. Add a file, then choose who it is sent to.")} />
      <div className="grid gap-6 lg:grid-cols-[22rem_1fr] lg:items-start">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{t("Add a file")}</CardTitle>
          </CardHeader>
          <CardContent>
            <LibraryUploadForm maxMb={LIBRARY_MAX_MB} />
          </CardContent>
        </Card>

        <section className="grid gap-3">
          {!items.length ? (
            <EmptyState icon={<Library />} title={t("The library is empty")}>
              {t("Add the printed module as a PDF. Nobody sees it until you send it to them.")}
            </EmptyState>
          ) : (
            items.map((item) => (
              <Card key={item.id}>
                <CardContent className="grid gap-3 pt-5">
                  <div className="flex items-start gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                      <FileText className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-bold leading-snug">{item.title}</h2>
                      {item.description && <p className="mt-0.5 text-sm text-muted-foreground">{item.description}</p>}
                      <p className="mt-1 text-xs text-muted-foreground">
                        PDF · {formatSize(item.sizeBytes)} · {formatDay(wibDate(item.createdAt))}
                      </p>
                    </div>
                    <Badge tone={item.sharedWith.length ? "success" : "neutral"} className="shrink-0">
                      <Users className="size-3" /> {item.sharedWith.length ? t("Sent to {0}", item.sharedWith.length) : t("Not sent")}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="outline">
                      <a href={`/api/files/${item.fileKey}?dl=${encodeURIComponent(item.fileName)}`}>
                        <Download /> {t("Download")}
                      </a>
                    </Button>
                    <DeleteItemButton itemId={item.id} title={item.title} />
                  </div>
                  <details className="group rounded-xl border p-3" open={!item.sharedWith.length}>
                    <summary className="cursor-pointer list-none text-sm font-bold">{t("Send to students")}</summary>
                    <div className="mt-3">
                      <SharePanel itemId={item.id} students={active} sharedIds={item.sharedWith.map((s) => s.id)} />
                    </div>
                  </details>
                  <details className="rounded-xl border p-3">
                    <summary className="cursor-pointer list-none text-sm font-bold">{t("Change title and description")}</summary>
                    <div className="mt-3">
                      <EditDetails itemId={item.id} title={item.title} description={item.description ?? ""} />
                    </div>
                  </details>
                </CardContent>
              </Card>
            ))
          )}
        </section>
      </div>
    </>
  );
}
