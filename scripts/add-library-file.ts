/**
 * Put a PDF into a teacher's library (e.g. the printed module), without sending it to any student.
 *
 *   npm run library:add -- docs/referensi/Modul_Latihan_Gitar_Klasik.pdf --title "Modul Latihan Gitar Klasik" \
 *     [--description "…"] [--teacher <username or email>]
 *
 * Without --teacher the only teacher is used. A file with the same title in that library is not added twice.
 * The teacher then picks the students in the app (Materi → Perpustakaan).
 */
import "./_env";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { parseArgs } from "node:util";

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { title: { type: "string" }, description: { type: "string" }, teacher: { type: "string" } },
  });
  const file = positionals[0];
  const title = (values.title ?? "").trim();
  if (!file || !title) {
    console.error('Pemakaian: npm run library:add -- <berkas.pdf> --title "Judul" [--description "…"] [--teacher <username/email>]');
    process.exit(1);
  }
  const { and, eq, or } = await import("drizzle-orm");
  const { db, schema, closeDb } = await import("../src/db");
  const { addLibraryFile, looksLikePdf, LIBRARY_MAX_MB } = await import("../src/lib/library");

  try {
    const data = readFileSync(file);
    if (!looksLikePdf(data)) throw new Error(`${file} bukan berkas PDF.`);
    if (data.length > LIBRARY_MAX_MB * 1024 * 1024) throw new Error(`${file} lebih besar dari ${LIBRARY_MAX_MB} MB.`);

    const U = schema.user;
    const teachers = await db
      .select({ id: U.id, name: U.name, username: U.username, email: U.email })
      .from(U)
      .where(values.teacher ? and(eq(U.role, "teacher"), or(eq(U.username, values.teacher), eq(U.email, values.teacher))) : eq(U.role, "teacher"));
    if (teachers.length !== 1) throw new Error(teachers.length ? "Ada lebih dari satu guru: pilih dengan --teacher <username atau email>." : "Guru tidak ditemukan.");
    const teacher = teachers[0];

    const [dup] = await db
      .select({ id: schema.libraryItem.id })
      .from(schema.libraryItem)
      .where(and(eq(schema.libraryItem.teacherId, teacher.id), eq(schema.libraryItem.title, title)))
      .limit(1);
    if (dup) {
      console.log(`Sudah ada di perpustakaan ${teacher.name}: "${title}" (tidak ditambah lagi).`);
      return;
    }
    await addLibraryFile({ teacherId: teacher.id, title, description: values.description, fileName: basename(file), data });
    console.log(`Ditambahkan ke perpustakaan ${teacher.name}: "${title}" (${(data.length / 1024 / 1024).toFixed(1)} MB). Belum dikirim ke siswa mana pun.`);
  } finally {
    await closeDb();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
