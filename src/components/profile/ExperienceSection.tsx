"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BulletList, type Bullet } from "./BulletList";
import { CollapsibleCard } from "./CollapsibleCard";
import { useResumeProfileId } from "./ResumeProfileContext";

export type ExperienceRow = {
  id: number;
  company: string;
  title: string;
  location: string | null;
  startDate: string;
  endDate: string | null;
  bullets: Bullet[];
  orderIndex: number;
};

function emptyForm(orderIndex: number): ExperienceRow {
  return {
    id: 0,
    company: "",
    title: "",
    location: "",
    startDate: "",
    endDate: "",
    bullets: [],
    orderIndex,
  };
}

function ExperienceForm({
  initial,
  onSaved,
  onCancel,
}: {
  initial: ExperienceRow;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<ExperienceRow>(initial);
  const [busy, setBusy] = useState(false);
  const resumeProfileId = useResumeProfileId();

  async function save() {
    if (!form.company.trim() || !form.title.trim() || !form.startDate.trim()) {
      alert("Company, title and start date are required.");
      return;
    }
    setBusy(true);
    try {
      const isNew = form.id === 0;
      const url = isNew ? "/api/experiences" : `/api/experiences/${form.id}`;
      const method = isNew ? "POST" : "PUT";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeProfileId,
          company: form.company,
          title: form.title,
          location: form.location || null,
          startDate: form.startDate,
          endDate: form.endDate || null,
          bullets: form.bullets,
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
          Job title
          <input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </label>
        <label className="text-xs text-zinc-600">
          Company
          <input
            value={form.company}
            onChange={(e) => setForm({ ...form, company: e.target.value })}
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
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-xs text-zinc-600">
            Start date
            <input
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              placeholder="May 2025"
              className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </label>
          <label className="text-xs text-zinc-600">
            End date (blank = present)
            <input
              value={form.endDate || ""}
              onChange={(e) => setForm({ ...form, endDate: e.target.value })}
              placeholder="Dec 2024"
              className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </label>
        </div>
      </div>
      <div>
        <div className="text-xs text-zinc-600 mb-1">Bullets</div>
        <BulletList bullets={form.bullets} onChange={(b) => setForm({ ...form, bullets: b })} />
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

function ExperienceCard({ exp, onChanged }: { exp: ExperienceRow; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  async function reorder(dir: -1 | 1) {
    setBusy(true);
    try {
      await fetch(`/api/experiences/${exp.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderIndex: exp.orderIndex + dir }),
      });
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function destroy() {
    if (!confirm(`Delete experience: ${exp.title} at ${exp.company}?`)) return;
    setBusy(true);
    try {
      await fetch(`/api/experiences/${exp.id}`, { method: "DELETE" });
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <ExperienceForm
        initial={exp}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          onChanged();
        }}
      />
    );
  }

  return (
    <div className="group">
      <div className="flex items-baseline justify-between">
        <div>
          <div className="font-medium">{exp.title}</div>
          <div className="text-sm text-zinc-600">
            {exp.company} {exp.location && `· ${exp.location}`}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-zinc-500">
            {exp.startDate} – {exp.endDate || "Present"}
          </span>
          <div className="flex gap-1 text-xs">
            <button
              onClick={() => setEditing(true)}
              className="text-accent hover:underline"
            >
              Edit
            </button>
            <button
              onClick={() => reorder(-1)}
              disabled={busy}
              className="text-zinc-400 hover:text-zinc-900"
              title="Move up"
            >
              ↑
            </button>
            <button
              onClick={() => reorder(1)}
              disabled={busy}
              className="text-zinc-400 hover:text-zinc-900"
              title="Move down"
            >
              ↓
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
      </div>
      <ul className="list-disc ml-5 mt-2 space-y-1 text-sm text-zinc-700">
        {exp.bullets.map((b, i) => (
          <li key={i}>{b.text}</li>
        ))}
      </ul>
    </div>
  );
}

export function ExperienceSection({ items }: { items: ExperienceRow[] }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);

  const onChanged = () => router.refresh();
  const nextOrder = items.length > 0 ? Math.max(...items.map((e) => e.orderIndex)) + 1 : 0;

  return (
    <CollapsibleCard
      title="Experience"
      action={
        !adding ? (
          <button
            onClick={() => setAdding(true)}
            className="text-xs text-accent hover:underline min-h-[44px] flex items-center"
          >
            + Add experience
          </button>
        ) : undefined
      }
    >
      <div className="space-y-5">
        {items.map((e) => (
          <ExperienceCard key={e.id} exp={e} onChanged={onChanged} />
        ))}
        {adding && (
          <ExperienceForm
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
