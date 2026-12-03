"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { JobSkillRequirements, ProfileMatch } from "@/lib/profile-match";

type Step = "paste" | "confirm" | "creating";

type ResumeProfileOption = { id: number; name: string; isDefault: boolean };

export default function NewThreadPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("paste");
  const [jdText, setJdText] = useState("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [url, setUrl] = useState("");
  const [location, setLocation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<ResumeProfileOption[]>([]);
  const [profileId, setProfileId] = useState<string>("");
  const [profileMatch, setProfileMatch] = useState<ProfileMatch | null>(null);
  const [requirements, setRequirements] = useState<JobSkillRequirements>();

  // Resume profiles for the manual override. Automatic matching is the default.
  useEffect(() => {
    fetch("/api/resume-profiles")
      .then((r) => r.json())
      .then((d) => {
        const list: ResumeProfileOption[] = d.profiles || [];
        setProfiles(list);
      })
      .catch(() => {});
  }, []);

  async function extractAndContinue() {
    setError(null);
    const hasJd = jdText.trim().length >= 20;
    const hasUrl = url.trim().length > 0;
    if (!hasJd && !hasUrl) {
      setError("Paste a job posting link, or the full job description.");
      return;
    }
    setBusy(true);
    try {
      // Server fetches the URL (when given) and runs the same extraction.
      const res = await fetch("/api/threads/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jdText, url }),
      });
      const data = await res.json();
      if (!res.ok) {
        // URL fetch failed (JS-walled / blocked site). Stay so the user can paste.
        setError(data.error || "Couldn't read that link — paste the job description instead.");
        return;
      }
      // Populate the JD textarea from the fetched page, then the confirm fields.
      if (data.jdText && !hasJd) setJdText(data.jdText);
      if (!company) setCompany(data.company || "");
      if (!role) setRole(data.role || "");
      if (!location) setLocation(data.location || "");
      setProfileMatch(data.profileMatch ?? null);
      setRequirements(data.requirements);
      setStep("confirm");
    } catch {
      // Couldn't reach our own API — let the user proceed and fill in manually.
      setStep("confirm");
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    setError(null);
    if (!role.trim() || !company.trim()) {
      setError("Company and role are required.");
      return;
    }
    setBusy(true);
    setStep("creating");
    try {
      const res = await fetch("/api/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jdText,
          company,
          role,
          url,
          location,
          resumeProfileId: profileId ? Number(profileId) : null,
          requirements,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create thread.");
        setStep("confirm");
        setBusy(false);
        return;
      }
      const qs = data.logName ? `?tailoring=${encodeURIComponent(data.logName)}` : "";
      router.push(`/threads/${data.jobId}${qs}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create thread.");
      setStep("confirm");
      setBusy(false);
    }
  }

  const inputClass =
    "block w-full min-h-[44px] px-3 rounded-lg border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-accent";

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 py-5 space-y-5">
      <div className="text-sm">
        <Link href="/threads" className="text-zinc-500 hover:text-zinc-900">
          ← Threads
        </Link>
      </div>
      <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">New thread</h1>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm px-3 py-2">
          {error}
        </div>
      )}

      {step === "creating" ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center space-y-3">
          <Spinner />
          <p className="font-medium text-zinc-900">Creating thread &amp; generating resume…</p>
          <p className="text-sm text-zinc-500">
            Tailoring runs an Opus pass and compiles the PDF — this takes a minute. You&apos;ll be
            taken to the thread automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-zinc-700 mb-1">
              Job posting link <span className="font-normal text-zinc-400">(optional)</span>
            </label>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={busy}
              inputMode="url"
              placeholder="https://…  — paste a link to auto-fill from the posting"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-zinc-400">
              Works for most company / ATS career pages. For LinkedIn or sites that block
              scraping, paste the description below instead.
            </p>
          </div>

          <div>
            <div className="flex items-baseline gap-2 mb-1">
              <label className="block text-sm font-medium text-zinc-700">Job description</label>
              <span className="text-xs text-zinc-400">— or paste it here</span>
            </div>
            <textarea
              value={jdText}
              onChange={(e) => {
                setJdText(e.target.value);
                setProfileMatch(null);
                setRequirements(undefined);
              }}
              disabled={busy}
              rows={12}
              placeholder="Paste the full job description here…"
              className="block w-full px-3 py-2 rounded-lg border border-zinc-300 bg-white text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>

          {step === "confirm" && (
            <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4">
              <p className="text-sm text-zinc-500">
                Confirm the details below, then generate. Edit anything that looks off.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="text-sm">
                  <span className="text-zinc-600">Company</span>
                  <input
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className={inputClass + " mt-1"}
                  />
                </label>
                <label className="text-sm">
                  <span className="text-zinc-600">Role</span>
                  <input
                    value={role}
                    onChange={(e) => {
                      setRole(e.target.value);
                      setProfileMatch(null);
                    }}
                    className={inputClass + " mt-1"}
                  />
                </label>
                <label className="text-sm">
                  <span className="text-zinc-600">Location (optional)</span>
                  <input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className={inputClass + " mt-1"}
                  />
                </label>
                <label className="text-sm">
                  <span className="text-zinc-600">Application URL (optional)</span>
                  <input
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://…"
                    className={inputClass + " mt-1"}
                  />
                </label>
                {profiles.length > 0 && (
                  <label className="text-sm sm:col-span-2">
                    <span className="text-zinc-600">Tailor from profile</span>
                    <select
                      value={profileId}
                      onChange={(e) => setProfileId(e.target.value)}
                      className={inputClass + " mt-1"}
                    >
                      <option value="">
                        {profileMatch ? `Automatic · ${profileMatch.name}` : "Automatic · Best matching profile"}
                      </option>
                      {profiles.map((p) => (
                        <option key={p.id} value={String(p.id)}>
                          {p.name}
                          {p.isDefault ? " (default)" : ""}
                        </option>
                      ))}
                    </select>
                    {!profileId && profileMatch && (
                      <span className="mt-2 block space-y-1 text-xs text-zinc-500" aria-live="polite">
                        <span className="block">
                          {profileMatch.reason === "default"
                            ? "Default profile selected because there is no clear match."
                            : "Suggested from the job’s skills and the profile’s focus."}
                        </span>
                        {profileMatch.matchedSkills.length > 0 && (
                          <span className="block">
                            Listed skills matched: {profileMatch.matchedSkills.slice(0, 8).join(", ")}.
                          </span>
                        )}
                        {profileMatch.draftKeywords.length > 0 && (
                          <span className="block">
                            Draft keywords used for routing: {profileMatch.draftKeywords.slice(0, 8).join(", ")}.
                          </span>
                        )}
                      </span>
                    )}
                  </label>
                )}
              </div>
            </div>
          )}

          <div className="flex gap-2">
            {step === "paste" ? (
              <button
                onClick={extractAndContinue}
                disabled={busy}
                className="flex items-center justify-center min-h-[44px] px-5 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover disabled:opacity-50"
              >
                {busy
                  ? jdText.trim().length >= 20
                    ? "Reading JD…"
                    : "Fetching posting…"
                  : "Continue"}
              </button>
            ) : (
              <button
                onClick={create}
                disabled={busy}
                className="flex items-center justify-center min-h-[44px] px-5 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover disabled:opacity-50"
              >
                Generate resume &amp; create thread
              </button>
            )}
            <Link
              href="/threads"
              className="flex items-center justify-center min-h-[44px] px-4 rounded-lg bg-zinc-100 text-zinc-700 text-sm font-medium hover:bg-zinc-200"
            >
              Cancel
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

function Spinner() {
  return (
    <svg
      className="mx-auto h-7 w-7 animate-spin text-accent"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
      />
    </svg>
  );
}
