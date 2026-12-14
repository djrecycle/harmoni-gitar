"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { useT } from "@/i18n/client";

/** Add a PDF to the library (it goes to /api/upload/library: the file is bigger than a server action may carry). */
export function LibraryUploadForm({ maxMb }: { maxMb: number }) {
  const t = useT();
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/upload/library", { method: "POST", body: new FormData(e.currentTarget) });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) return void toast.error(json.error ?? t("Something went wrong. Try again."));
      toast.success(t("File added to the library."));
      form.current?.reset();
      setTitle("");
      router.refresh();
    } catch {
      toast.error(t("Something went wrong. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form ref={form} onSubmit={submit} className="grid gap-3">
      <Field label={t("PDF file")} htmlFor="library-file" hint={t("Max {0} MB. It is not sent to any student until you choose who gets it.", maxMb)}>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed p-3 hover:bg-muted">
          <FileUp className="size-5 shrink-0 text-primary" />
          <input
            id="library-file"
            name="file"
            type="file"
            accept="application/pdf,.pdf"
            required
            onChange={(e) => {
              const name = e.target.files?.[0]?.name;
              if (name && !title) setTitle(name.replace(/\.pdf$/i, "").replace(/[_]+/g, " "));
            }}
            className="min-w-0 flex-1 text-sm"
          />
        </label>
      </Field>
      <Field label={t("Title")} htmlFor="library-title">
        <Input id="library-title" name="title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} />
      </Field>
      <Field label={t("Description (optional)")} htmlFor="library-description">
        <Textarea id="library-description" name="description" rows={2} maxLength={600} className="min-h-0" />
      </Field>
      <div>
        <Button type="submit" disabled={busy}>
          {busy ? <LoaderCircle className="animate-spin" /> : <FileUp />} {busy ? t("Uploading…") : t("Add to the library")}
        </Button>
      </div>
    </form>
  );
}
