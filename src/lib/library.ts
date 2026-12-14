import { randomUUID } from "node:crypto";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { saveFile } from "@/lib/storage";

/*
 * The teacher's library: PDF files (the printed module, a score book…) that the teacher can send to students.
 * Files are stored under library/<uuid>.pdf and are never public: only the teacher who added a file and the
 * students it is shared with can read it (src/app/api/files/[...key]/route.ts).
 */

export const LIBRARY_MAX_MB = 30;

/** A safe download name: letters, digits, dots, dashes and underscores, always ending in .pdf. */
export function safeFileName(name: string) {
  const base = name.replace(/\.pdf$/i, "").normalize("NFKD").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^[._-]+|[._-]+$/g, "").slice(0, 80);
  return `${base || "dokumen"}.pdf`;
}

/** A real PDF starts with "%PDF-" (the extension and the browser's type are not trusted). */
export function looksLikePdf(data: Buffer) {
  return data.subarray(0, 5).toString("latin1") === "%PDF-";
}

/** Store a PDF and add it to a teacher's library. */
export async function addLibraryFile(input: { teacherId: string; title: string; description?: string | null; fileName: string; data: Buffer }) {
  const fileKey = `library/${randomUUID()}.pdf`;
  await saveFile(fileKey, input.data, "application/pdf");
  const [row] = await db
    .insert(schema.libraryItem)
    .values({
      teacherId: input.teacherId,
      title: input.title,
      description: input.description || null,
      fileKey,
      fileName: safeFileName(input.fileName),
      sizeBytes: input.data.length,
    })
    .returning({ id: schema.libraryItem.id });
  return row.id;
}

export type LibraryItem = typeof schema.libraryItem.$inferSelect & { sharedWith: { id: string; name: string }[] };

/** A teacher's library, newest first, with the students each item is shared with. */
export async function listLibrary(teacherId: string): Promise<LibraryItem[]> {
  const items = await db.select().from(schema.libraryItem).where(eq(schema.libraryItem.teacherId, teacherId)).orderBy(desc(schema.libraryItem.createdAt));
  if (!items.length) return [];
  const shares = await db
    .select({ itemId: schema.libraryShare.itemId, id: schema.user.id, name: schema.user.name })
    .from(schema.libraryShare)
    .innerJoin(schema.user, eq(schema.user.id, schema.libraryShare.studentId))
    .where(inArray(schema.libraryShare.itemId, items.map((i) => i.id)))
    .orderBy(asc(schema.user.name));
  return items.map((i) => ({ ...i, sharedWith: shares.filter((s) => s.itemId === i.id).map(({ id, name }) => ({ id, name })) }));
}

/** What a student has been sent, newest first. */
export async function listLibraryForStudent(studentId: string) {
  const I = schema.libraryItem;
  return db
    .select({ id: I.id, title: I.title, description: I.description, fileKey: I.fileKey, fileName: I.fileName, sizeBytes: I.sizeBytes, sharedAt: schema.libraryShare.createdAt })
    .from(schema.libraryShare)
    .innerJoin(I, eq(I.id, schema.libraryShare.itemId))
    .where(eq(schema.libraryShare.studentId, studentId))
    .orderBy(desc(schema.libraryShare.createdAt));
}

/** "8.0 MB", "420 KB". */
export function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
