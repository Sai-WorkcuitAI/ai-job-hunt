"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Company = {
  id: number;
  name: string;
  atsProvider: string;
  atsSlug: string;
  sponsorsH1b: string;
  enabled: boolean;
  url: string | null;
  notes: string | null;
  lastFetchedAt: Date | null;
  _jobCount: number;
};

export function CompanyRow({ company }: { company: Company }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    atsProvider: company.atsProvider,
    atsSlug: company.atsSlug,
    sponsorsH1b: company.sponsorsH1b,
    enabled: company.enabled,
    url: company.url || "",
    notes: company.notes || "",
  });

  async function save() {
    setBusy(true);
    try {
      const res = await fetch(`/api/companies/${company.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          atsProvider: form.atsProvider,
          atsSlug: form.atsSlug,
          sponsorsH1b: form.sponsorsH1b,
          enabled: form.enabled,
          url: form.url || null,
          notes: form.notes || null,
        }),
      });
      if (res.ok) {
        setEditing(false);
        router.refresh();
      } else {
        const t = await res.text();
        alert(t);
      }
    } finally {
      setBusy(false);
    }
  }

  async function toggleEnabled() {
    setBusy(true);
    try {
      await fetch(`/api/companies/${company.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !company.enabled }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <tr className="border-t border-zinc-100 bg-zinc-50">
        <td className="px-3 py-2 text-zinc-700 font-medium">{company.name}</td>
        <td className="px-3 py-2" colSpan={5}>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs">
              ATS Provider
              <select
                value={form.atsProvider}
                onChange={(e) => setForm({ ...form, atsProvider: e.target.value })}
                className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm"
              >
                <option value="greenhouse">greenhouse</option>
                <option value="ashby">ashby</option>
                <option value="lever">lever</option>
                <option value="workday">workday</option>
                <option value="other">other</option>
              </select>
            </label>
            <label className="text-xs">
              Slug
              <input
                value={form.atsSlug}
                onChange={(e) => setForm({ ...form, atsSlug: e.target.value })}
                className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm font-mono"
              />
            </label>
            <label className="text-xs">
              Sponsors H1B
              <select
                value={form.sponsorsH1b}
                onChange={(e) => setForm({ ...form, sponsorsH1b: e.target.value })}
                className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm"
              >
                <option value="yes">yes</option>
                <option value="no">no</option>
                <option value="unknown">unknown</option>
              </select>
            </label>
            <label className="text-xs">
              Careers URL
              <input
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm"
              />
            </label>
            <label className="text-xs col-span-2">
              Notes
              <textarea
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm"
                rows={2}
              />
            </label>
            <label className="flex items-center gap-2 text-xs col-span-2">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
              />
              Enabled (included in jobs:fetch)
            </label>
          </div>
          <div className="flex gap-2 mt-3">
            <button
              onClick={save}
              disabled={busy}
              className="px-3 py-1 rounded bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              Save
            </button>
            <button
              onClick={() => setEditing(false)}
              disabled={busy}
              className="px-3 py-1 rounded bg-zinc-200 text-zinc-700 text-xs font-medium hover:bg-zinc-300"
            >
              Cancel
            </button>
          </div>
        </td>
      </tr>
    );
  }

  return (
    <tr className={`border-t border-zinc-100 hover:bg-zinc-50 ${!company.enabled ? "opacity-50" : ""}`}>
      <td className="px-3 py-2 text-zinc-900 font-medium">
        {company.name}
        {!company.enabled && (
          <span className="ml-2 text-xs text-zinc-400">(disabled)</span>
        )}
      </td>
      <td className="px-3 py-2 text-zinc-600 text-xs">{company.atsProvider}</td>
      <td className="px-3 py-2 text-zinc-600 text-xs font-mono">{company.atsSlug}</td>
      <td className="px-3 py-2 text-xs">
        <span
          className={`px-2 py-0.5 rounded font-medium ${
            company.sponsorsH1b === "yes"
              ? "bg-emerald-100 text-emerald-800"
              : company.sponsorsH1b === "no"
                ? "bg-rose-100 text-rose-800"
                : "bg-zinc-100 text-zinc-600"
          }`}
        >
          {company.sponsorsH1b}
        </span>
      </td>
      <td className="px-3 py-2 text-zinc-600 text-xs">{company._jobCount}</td>
      <td className="px-3 py-2 text-right">
        <button
          onClick={() => setEditing(true)}
          className="text-xs text-blue-600 hover:underline mr-3"
        >
          Edit
        </button>
        <button
          onClick={toggleEnabled}
          disabled={busy}
          className="text-xs text-zinc-500 hover:text-zinc-900 hover:underline"
        >
          {company.enabled ? "Disable" : "Enable"}
        </button>
      </td>
    </tr>
  );
}
