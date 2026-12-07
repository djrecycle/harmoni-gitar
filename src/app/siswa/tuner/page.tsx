import type { Metadata } from "next";
import { Tuner } from "@/components/tuner/tuner";
import { requireStudent } from "@/lib/session";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Tuner") };
}

export default async function TunerPage() {
  await requireStudent();
  const t = await getT();
  return (
    <>
      <header className="mx-auto mb-3 max-w-xl md:mb-6">
        <h1 className="text-[1.75rem] leading-tight font-extrabold md:text-3xl">{t("Tuner")}</h1>
        <p className="mt-0.5 text-[0.8rem] text-muted-foreground">{t("Uses the microphone of your phone or laptop. Nothing is recorded or sent.")}</p>
      </header>
      <Tuner />
    </>
  );
}
