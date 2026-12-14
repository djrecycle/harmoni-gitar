"use server";

import { and, eq, inArray } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { fail, succeed, type ActionResult } from "@/lib/action-result";
import { notify } from "@/lib/notifications";
import { requireTeacher } from "@/lib/session";
import { deleteFile } from "@/lib/storage";
import { getT } from "@/i18n/server";

/* The teacher's library (src/lib/library.ts). Every action checks that the item is the signed-in teacher's own. */

const I = schema.libraryItem;
const S = schema.libraryShare;

async function ownItem(teacherId: string, id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const [item] = await db.select().from(I).where(and(eq(I.id, id), eq(I.teacherId, teacherId))).limit(1);
  return item ?? null;
}

const detailsSchema = z.object({ title: z.string().trim().min(1).max(120), description: z.string().trim().max(600).optional() });

/** Change the title and description of a library item. */
export async function updateLibraryItem(id: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const t = await getT();
  const teacher = await requireTeacher();
  const item = await ownItem(teacher.id, id);
  if (!item) return fail(t("File not found."));
  const p = detailsSchema.safeParse({ title: fd.get("title"), description: fd.get("description") ?? undefined });
  if (!p.success) return fail(t("Give the file a title."), fd);
  await db.update(I).set({ title: p.data.title, description: p.data.description || null }).where(eq(I.id, item.id));
  refresh();
  return succeed(t("Saved."));
}

/**
 * Set which students a file is sent to. Students added get a notification; students removed lose access at once.
 * Only the teacher's own students can be chosen.
 */
export async function setLibraryShares(id: string, studentIds: string[]): Promise<ActionResult> {
  const t = await getT();
  const teacher = await requireTeacher();
  const item = await ownItem(teacher.id, id);
  if (!item) return fail(t("File not found."));
  const wanted = [...new Set(studentIds.filter((s) => typeof s === "string" && s.length > 0 && s.length <= 64))].slice(0, 200);
  if (wanted.length) {
    const own = await db
      .select({ id: schema.studentProfile.userId })
      .from(schema.studentProfile)
      .where(and(eq(schema.studentProfile.teacherId, teacher.id), inArray(schema.studentProfile.userId, wanted)));
    if (own.length !== wanted.length) return fail(t("Student not found."));
  }
  const current = (await db.select({ studentId: S.studentId }).from(S).where(eq(S.itemId, item.id))).map((r) => r.studentId);
  const added = wanted.filter((s) => !current.includes(s));
  const removed = current.filter((s) => !wanted.includes(s));
  await db.transaction(async (tx) => {
    if (removed.length) await tx.delete(S).where(and(eq(S.itemId, item.id), inArray(S.studentId, removed)));
    if (added.length) await tx.insert(S).values(added.map((studentId) => ({ itemId: item.id, studentId })));
  });
  if (added.length) await notify(added, { type: "library_new", body: item.title, link: "/siswa/perpustakaan" });
  refresh();
  if (!added.length && !removed.length) return succeed(t("Nothing changed."));
  return succeed(wanted.length ? t("Sent to {0} student(s).", wanted.length) : t("Not sent to any student."));
}

/** Remove a file from the library: the file itself and every share go with it. */
export async function deleteLibraryItem(id: string): Promise<ActionResult> {
  const t = await getT();
  const teacher = await requireTeacher();
  const item = await ownItem(teacher.id, id);
  if (!item) return fail(t("File not found."));
  await db.delete(I).where(eq(I.id, item.id));
  await deleteFile(item.fileKey);
  refresh();
  return succeed(t("File deleted."));
}
