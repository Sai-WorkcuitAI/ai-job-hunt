"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CollapsibleCard } from "./CollapsibleCard";
import { useResumeProfileId } from "./ResumeProfileContext";

export type EducationRow = {
  id: number;
  institution: string;
  location: string | null;
  degree: string;
  startDate: string;
  endDate: string | null;
  coursework: string[];
  orderIndex: number;
};

function emptyForm(orderIndex: number): EducationRow {
  return {
    id: 0,
    institution: "",
    location: "",
    degree: "",
    startDate: "",
    endDate: "",
    coursework: [],
    orderIndex,
  };
}

function EducationForm({
  initial,
  onSaved,
  onCancel,
}: {
  initial: EducationRow;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState({
    ...initial,
    coursework: initial.coursework.join(", "),
  });
  const [busy, setBusy] = useState(false);
  const resumeProfileId = useResumeProfileId();

  async function save() {
    if (!form.institution.trim() || !form.degree.trim() || !form.startDate.trim()) {
      alert("Institution, degree, and start date are required.");
      return;
    }
    setBusy(true);
    try {
      const isNew = initial.id === 0;
      const url = isNew ? "/api/educations" : `/api/educations/${initial.id}`;
      const method = isNew ? "POST" : "PUT";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeProfileId,
          institution: form.institution,
          location: form.location || null,
          degree: form.degree,
          startDate: form.startDate,
          endDate: form.endDate || null,
          coursework: form.coursework.split(",").map((s) => s.trim()).filter(Boolean),
          orderIndex: form.orderIndex,
        }),
      });
      if (res.ok) {
        onSaved();
      } else {
        alert(await res.text());
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bg-zinc-50 border border-zinc-200 rounded p-4 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-xs text-zinc-600">
          Institution
          <input
            value={form.institution}
            onChange={(e) => setForm({ ...form, institution: e.target.value })}
            className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </label>
        <label className="text-xs text-zinc-600">
          Location
          <input
            value={form.location || ""}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
            className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </label>
        <label className="text-xs text-zinc-600 col-span-2">
          Degree
          <input
            value={form.degree}
            onChange={(e) => setForm({ ...form, degree: e.target.value })}
            placeholder="Master of Science in Computer Science"
            className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </label>
        <label className="text-xs text-zinc-600">
          Start date
          <input
            value={form.startDate}
            onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            placeholder="Jan. 2023"
            className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </label>
        <label className="text-xs text-zinc-600">
          End date
          <input
            value={form.endDate || ""}
            onChange={(e) => setForm({ ...form, endDate: e.target.value })}
            placeholder="Dec. 2024"
            className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </label>
        <label className="text-xs text-zinc-600 col-span-2">
          Coursework (comma-separated, optional)
          <input
            value={form.coursework}
            onChange={(e) => setForm({ ...form, coursework: e.target.value })}
            className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </label>
      </div>
      <div className="flex gap-2">
        <button
          onClick={save}
          disabled={busy}
          className="px-3 py-1.5 rounded bg-accent text-white text-sm font-medium hover:bg-accent-hover disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save"}
        </button>
        <button
          onClick={onCancel}
          disabled={busy}
          className="px-3 py-1.5 rounded bg-zinc-200 text-zinc-700 text-sm font-medium hover:bg-zinc-300"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function EducationCard({ edu, onChanged }: { edu: EducationRow; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  async function destroy() {
    if (!confirm(`Delete: ${edu.degree} @ ${edu.institution}?`)) return;
    setBusy(true);
    try {
      await fetch(`/api/educations/${edu.id}`, { method: "DELETE" });
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <EducationForm
        initial={edu}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          onChanged();
        }}
      />
    );
  }

  return (
    <div className="flex items-baseline justify-between">
      <div>
        <div className="font-medium">{edu.institution}</div>
        <div className="text-sm text-zinc-700">{edu.degree}</div>
        <div className="text-xs text-zinc-500">
          {edu.startDate} – {edu.endDate || "Present"} {edu.location && `· ${edu.location}`}
        </div>
        {edu.coursework.length > 0 && (
          <div className="text-xs text-zinc-500 mt-1">
            <span className="font-medium">Coursework:</span> {edu.coursework.join(", ")}
          </div>
        )}
      </div>
      <div className="flex gap-2 text-xs">
        <button onClick={() => setEditing(true)} className="text-accent hover:underline">
          Edit
        </button>
        <button
          onClick={destroy}
          disabled={busy}
          className="text-rose-600 hover:underline"
        >
          Delete
        </button>
      </div>
    </div>
  );
}

export function EducationSection({ items }: { items: EducationRow[] }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const onChanged = () => router.refresh();
  const nextOrder = items.length > 0 ? Math.max(...items.map((e) => e.orderIndex)) + 1 : 0;

  return (
    <CollapsibleCard
      title="Education"
      action={
        !adding ? (
          <button
            onClick={() => setAdding(true)}
            className="text-xs text-accent hover:underline min-h-[44px] flex items-center"
          >
            + Add education
          </button>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {items.map((e) => (
          <EducationCard key={e.id} edu={e} onChanged={onChanged} />
        ))}
        {adding && (
          <EducationForm
            initial={emptyForm(nextOrder)}
            onCancel={() => setAdding(false)}
            onSaved={() => {
              setAdding(false);
              onChanged();
            }}
          />
        )}
      </div>
    </CollapsibleCard>
  );
}
