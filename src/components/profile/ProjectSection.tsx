"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BulletList, type Bullet } from "./BulletList";
import { CollapsibleCard } from "./CollapsibleCard";
import { useResumeProfileId } from "./ResumeProfileContext";

export type ProjectRow = {
  id: number;
  name: string;
  context: string | null;
  startDate: string | null;
  endDate: string | null;
  url: string | null;
  isPersonal: boolean;
  bullets: Bullet[];
  tags: string[];
  orderIndex: number;
};

function emptyForm(orderIndex: number): ProjectRow {
  return {
    id: 0,
    name: "",
    context: "",
    startDate: "",
    endDate: "",
    url: "",
    isPersonal: false,
    bullets: [],
    tags: [],
    orderIndex,
  };
}

function ProjectForm({
  initial,
  onSaved,
  onCancel,
}: {
  initial: ProjectRow;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<ProjectRow>(initial);
  const [busy, setBusy] = useState(false);
  const resumeProfileId = useResumeProfileId();

  async function save() {
    if (!form.name.trim()) {
      alert("Project name is required.");
      return;
    }
    setBusy(true);
    try {
      const isNew = form.id === 0;
      const url = isNew ? "/api/projects" : `/api/projects/${form.id}`;
      const method = isNew ? "POST" : "PUT";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeProfileId,
          name: form.name,
          context: form.context || null,
          startDate: form.startDate || null,
          endDate: form.endDate || null,
          url: form.url || null,
          isPersonal: form.isPersonal,
          bullets: form.bullets,
          tags: form.tags,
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
          Name
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </label>
        <label className="text-xs text-zinc-600">
          Context (stack / affiliation line)
          <input
            value={form.context || ""}
            onChange={(e) => setForm({ ...form, context: e.target.value })}
            placeholder="SwiftUI, Firebase, CoreLocation"
            className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </label>
        <label className="text-xs text-zinc-600">
          URL
          <input
            value={form.url || ""}
            onChange={(e) => setForm({ ...form, url: e.target.value })}
            placeholder="https://..."
            className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </label>
        <label className="text-xs text-zinc-600">
          Tags (comma-separated)
          <input
            value={form.tags.join(", ")}
            onChange={(e) =>
              setForm({
                ...form,
                tags: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
              })
            }
            placeholder="ios, ai, production"
            className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </label>
        <label className="text-xs text-zinc-600">
          Start date (optional)
          <input
            value={form.startDate || ""}
            onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </label>
        <label className="text-xs text-zinc-600">
          End date (optional)
          <input
            value={form.endDate || ""}
            onChange={(e) => setForm({ ...form, endDate: e.target.value })}
            className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </label>
      </div>
      <label className="flex items-center gap-2 text-xs text-zinc-600">
        <input
          type="checkbox"
          checked={form.isPersonal}
          onChange={(e) => setForm({ ...form, isPersonal: e.target.checked })}
        />
        Personal project (outside employment)
      </label>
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

function ProjectCard({ project, onChanged }: { project: ProjectRow; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  async function reorder(dir: -1 | 1) {
    setBusy(true);
    try {
      await fetch(`/api/projects/${project.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderIndex: project.orderIndex + dir }),
      });
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function destroy() {
    if (!confirm(`Delete project: ${project.name}?`)) return;
    setBusy(true);
    try {
      await fetch(`/api/projects/${project.id}`, { method: "DELETE" });
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <ProjectForm
        initial={project}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          onChanged();
        }}
      />
    );
  }

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <div className="font-medium">
          {project.url ? (
            <a href={project.url} target="_blank" className="hover:underline">
              {project.name}
            </a>
          ) : (
            project.name
          )}
          {project.context && (
            <span className="text-sm text-zinc-500 font-normal ml-2 italic">{project.context}</span>
          )}
        </div>
        <div className="flex gap-1 text-xs">
          <button onClick={() => setEditing(true)} className="text-accent hover:underline">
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
      <ul className="list-disc ml-5 mt-1 space-y-1 text-sm text-zinc-700">
        {project.bullets.map((b, i) => (
          <li key={i}>{b.text}</li>
        ))}
      </ul>
    </div>
  );
}

export function ProjectSection({ items }: { items: ProjectRow[] }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const onChanged = () => router.refresh();
  const nextOrder = items.length > 0 ? Math.max(...items.map((p) => p.orderIndex)) + 1 : 0;

  return (
    <CollapsibleCard
      title="Projects"
      action={
        !adding ? (
          <button
            onClick={() => setAdding(true)}
            className="text-xs text-accent hover:underline min-h-[44px] flex items-center"
          >
            + Add project
          </button>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {items.map((p) => (
          <ProjectCard key={p.id} project={p} onChanged={onChanged} />
        ))}
        {adding && (
          <ProjectForm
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
