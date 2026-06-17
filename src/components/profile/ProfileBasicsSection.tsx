"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Profile = {
  id: number;
  fullName: string;
  phone: string | null;
  email: string;
  city: string | null;
  state: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  portfolioUrl: string | null;
  summaryBase: string;
  visaStatus: string | null;
};

const Input = ({
  label,
  value,
  onChange,
  className = "",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  className?: string;
}) => (
  <label className={`text-xs text-zinc-600 ${className}`}>
    {label}
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
    />
  </label>
);

export function ProfileBasicsSection({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    fullName: profile.fullName,
    phone: profile.phone || "",
    email: profile.email,
    city: profile.city || "",
    state: profile.state || "",
    linkedinUrl: profile.linkedinUrl || "",
    githubUrl: profile.githubUrl || "",
    portfolioUrl: profile.portfolioUrl || "",
    summaryBase: profile.summaryBase,
    visaStatus: profile.visaStatus || "",
  });

  async function save() {
    setBusy(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: form.fullName,
          phone: form.phone || null,
          email: form.email,
          city: form.city || null,
          state: form.state || null,
          linkedinUrl: form.linkedinUrl || null,
          githubUrl: form.githubUrl || null,
          portfolioUrl: form.portfolioUrl || null,
          summaryBase: form.summaryBase,
          visaStatus: form.visaStatus || null,
        }),
      });
      if (res.ok) {
        setEditing(false);
        router.refresh();
      } else {
        alert(await res.text());
      }
    } finally {
      setBusy(false);
    }
  }

  if (!editing) {
    return (
      <section className="bg-white border border-zinc-200 rounded-lg p-4 sm:p-6 relative">
        <button
          onClick={() => setEditing(true)}
          className="absolute top-4 right-4 text-xs text-accent hover:underline"
        >
          Edit
        </button>
        <h2 className="font-semibold mb-2">{profile.fullName}</h2>
        <div className="text-sm text-zinc-600 flex flex-wrap gap-3 mb-4">
          {profile.phone && <span>{profile.phone}</span>}
          <span>{profile.email}</span>
          {profile.city && profile.state && (
            <span>
              {profile.city}, {profile.state}
            </span>
          )}
          {profile.linkedinUrl && (
            <a href={profile.linkedinUrl} target="_blank" className="text-accent hover:underline">
              LinkedIn
            </a>
          )}
          {profile.portfolioUrl && (
            <a href={profile.portfolioUrl} target="_blank" className="text-accent hover:underline">
              Portfolio
            </a>
          )}
          {profile.githubUrl && (
            <a href={profile.githubUrl} target="_blank" className="text-accent hover:underline">
              GitHub
            </a>
          )}
        </div>
        <p className="text-sm text-zinc-700 leading-relaxed whitespace-pre-wrap">
          {profile.summaryBase}
        </p>
        {profile.visaStatus && (
          <div className="mt-4 text-xs text-zinc-600 bg-zinc-50 rounded p-3 border border-zinc-200">
            <strong>Visa:</strong> {profile.visaStatus}
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="bg-white border border-zinc-200 rounded-lg p-4 sm:p-6 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input label="Full name" value={form.fullName} onChange={(v) => setForm({ ...form, fullName: v })} />
        <Input label="Email" value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
        <Input label="Phone" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
        <Input label="City" value={form.city} onChange={(v) => setForm({ ...form, city: v })} />
        <Input label="State" value={form.state} onChange={(v) => setForm({ ...form, state: v })} />
        <Input label="LinkedIn URL" value={form.linkedinUrl} onChange={(v) => setForm({ ...form, linkedinUrl: v })} />
        <Input label="Portfolio URL" value={form.portfolioUrl} onChange={(v) => setForm({ ...form, portfolioUrl: v })} />
        <Input label="GitHub URL" value={form.githubUrl} onChange={(v) => setForm({ ...form, githubUrl: v })} />
      </div>
      <label className="block text-xs text-zinc-600">
        Base summary (LLM uses this as the seed; per-job rewrites happen during tailoring)
        <textarea
          value={form.summaryBase}
          onChange={(e) => setForm({ ...form, summaryBase: e.target.value })}
          rows={5}
          className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
        />
      </label>
      <label className="block text-xs text-zinc-600">
        Visa status (used as scoring context)
        <input
          value={form.visaStatus}
          onChange={(e) => setForm({ ...form, visaStatus: e.target.value })}
          className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
        />
      </label>
      <div className="flex gap-2 pt-2">
        <button
          onClick={save}
          disabled={busy}
          className="px-3 py-1.5 rounded bg-accent text-white text-sm font-medium hover:bg-accent-hover disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save"}
        </button>
        <button
          onClick={() => setEditing(false)}
          disabled={busy}
          className="px-3 py-1.5 rounded bg-zinc-200 text-zinc-700 text-sm font-medium hover:bg-zinc-300"
        >
          Cancel
        </button>
      </div>
    </section>
  );
}
