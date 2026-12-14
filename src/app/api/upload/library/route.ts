import { NextResponse } from "next/server";
import { LIBRARY_MAX_MB, addLibraryFile, looksLikePdf } from "@/lib/library";
import { getCurrentUser } from "@/lib/session";
import { getT } from "@/i18n/server";

export const runtime = "nodejs";

/**
 * Add a PDF to the teacher's library (form fields: file, title, description). It is not shared with anyone until the
 * teacher sends it to students. A route handler (not a server action) because the file is bigger than the action limit.
 */
export async function POST(req: Request) {
  const t = await getT();
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword) return NextResponse.json({ error: t("Please sign in first.") }, { status: 401 });
  if (user.role !== "teacher") return NextResponse.json({ error: t("Not allowed") }, { status: 403 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: t("Invalid data") }, { status: 400 });
  }
  const file = form.get("file");
  const title = String(form.get("title") ?? "").trim().slice(0, 120);
  const description = String(form.get("description") ?? "").trim().slice(0, 600);
  if (!(file instanceof File) || !file.size) return NextResponse.json({ error: t("Choose a PDF file.") }, { status: 400 });
  if (!title) return NextResponse.json({ error: t("Give the file a title.") }, { status: 400 });
  if (file.size > LIBRARY_MAX_MB * 1024 * 1024) return NextResponse.json({ error: t("The file is too big (max {0} MB).", LIBRARY_MAX_MB) }, { status: 413 });
  const data = Buffer.from(await file.arrayBuffer());
  if (!looksLikePdf(data)) return NextResponse.json({ error: t("This is not a PDF file.") }, { status: 415 });

  const id = await addLibraryFile({ teacherId: user.id, title, description, fileName: file.name, data });
  return NextResponse.json({ id });
}
