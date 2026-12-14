"use client";

import { useActionState, useState } from "react";
import { Pencil, Send, Trash2 } from "lucide-react";
import { deleteLibraryItem, setLibraryShares, updateLibraryItem } from "@/app/actions/library";
import { ActionButton } from "@/components/action-button";
import { FormMessage } from "@/components/form-message";
import { Field, Input, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import type { ActionResult } from "@/lib/action-result";
import { useT } from "@/i18n/client";

/** Choose which students a file is sent to, then save. Students newly chosen get a notification. */
export function SharePanel({ itemId, students, sharedIds }: { itemId: string; students: { id: string; name: string }[]; sharedIds: string[] }) {
  const t = useT();
  const [chosen, setChosen] = useState(() => new Set(sharedIds));
  const toggle = (id: string) =>
    setChosen((c) => {
      const n = new Set(c);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const changed = chosen.size !== sharedIds.length || sharedIds.some((s) => !chosen.has(s));

  if (!students.length) return <p className="text-sm text-muted-foreground">{t("You have no active students yet.")}</p>;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
        <button type="button" className="text-primary hover:underline" onClick={() => setChosen(new Set(students.map((s) => s.id)))}>
          {t("All students")}
        </button>
        <button type="button" className="text-muted-foreground hover:underline" onClick={() => setChosen(new Set())}>
          {t("None")}
        </button>
      </div>
      <ul className="grid gap-1 sm:grid-cols-2">
        {students.map((s) => (
          <li key={s.id}>
            <label className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2 hover:bg-muted">
              <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={chosen.has(s.id)} onChange={() => toggle(s.id)} />
              <span className="truncate text-sm">{s.name}</span>
            </label>
          </li>
        ))}
      </ul>
      <div>
        <ActionButton size="sm" disabled={!changed} action={() => setLibraryShares(itemId, [...chosen])}>
          <Send /> {t("Save who gets this file")}
        </ActionButton>
      </div>
    </div>
  );
}

/** Rename a file and change its description. */
export function EditDetails({ itemId, title, description }: { itemId: string; title: string; description: string }) {
  const t = useT();
  const [state, action] = useActionState<ActionResult, FormData>(updateLibraryItem.bind(null, itemId), { ok: false });
  return (
    <form action={action} className="grid gap-3">
      <Field label={t("Title")} htmlFor={`title-${itemId}`}>
        <Input id={`title-${itemId}`} name="title" defaultValue={title} required maxLength={120} />
      </Field>
      <Field label={t("Description (optional)")} htmlFor={`desc-${itemId}`}>
        <Textarea id={`desc-${itemId}`} name="description" defaultValue={description} rows={2} maxLength={600} className="min-h-0" />
      </Field>
      <FormMessage state={state} />
      <div>
        <SubmitButton size="sm" variant="outline">
          <Pencil /> {t("Save")}
        </SubmitButton>
      </div>
    </form>
  );
}

export function DeleteItemButton({ itemId, title }: { itemId: string; title: string }) {
  const t = useT();
  return (
    <ActionButton size="sm" variant="danger-soft" confirm={t("Delete “{0}” from the library? Students it was sent to will lose it.", title)} action={() => deleteLibraryItem(itemId)}>
      <Trash2 /> {t("Delete")}
    </ActionButton>
  );
}

