"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { statusPillClasses, sanitizeStatus, MAX_STATUS_LEN } from "@/lib/thread-status";
import { renderMarkdown } from "@/lib/markdown";
import type { MatchScore } from "@/lib/match-score";
import { TailoredScore } from "@/components/MatchScore";

type Msg = { id: number; role: "user" | "assistant"; content: string; createdAt: string };

type Props = {
  jobId: number;
  company: string;
  role: string;
  url: string;
  jdText: string;
  status: string;
  allStatuses: string[];
  hasPdf: boolean;
  jdSummary: string;
  summaryRewritten: string;
  rationaleMd: string;
  keywordCoverage: number | null;
  messages: Msg[];
  initialTailoringLog: string | null;
  // Resume profiles: all of them (for the picker), the one this thread will
  // tailor from next, and the one the current PDF was built from.
  resumeProfiles: { id: number; name: string; isDefault: boolean }[];
  selectedProfileId: number | null;
  builtFromProfileName: string | null;
  // Keyword match of the generated resume vs the JD, and of the profile it was built from.
  matchScore: { resume: MatchScore | null; profile: MatchScore | null } | null;
};

type Tab = "resume" | "chat" | "jd";

export function ThreadView(props: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("resume");

  // Status
  const [status, setStatus] = useState(props.status);
  const [statusOptions, setStatusOptions] = useState<string[]>(props.allStatuses);

  // Editable meta
  const [editing, setEditing] = useState(false);
  const [company, setCompany] = useState(props.company);
  const [role, setRole] = useState(props.role);
  const [url, setUrl] = useState(props.url);

  // Tailoring / PDF generation
  const [generating, setGenerating] = useState<boolean>(
    !!props.initialTailoringLog && !props.hasPdf,
  );
  const [genError, setGenError] = useState<string | null>(null);
  const [pdfVersion, setPdfVersion] = useState(0);
  const logRef = useRef<string | null>(props.initialTailoringLog);
  const [profileId, setProfileId] = useState<string>(
    props.selectedProfileId ? String(props.selectedProfileId) : "",
  );

  // Chat
  const [messages, setMessages] = useState<Msg[]>(props.messages);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const [jdOpen, setJdOpen] = useState(false);

  // Poll the tailoring status endpoint while a generation run is in flight.
  useEffect(() => {
    if (!generating || !logRef.current) return;
    let stop = false;
    const log = logRef.current;
    async function poll() {
      try {
        const res = await fetch(
          `/api/jobs/${props.jobId}/tailor/status?log=${encodeURIComponent(log!)}`,
        );
        const data = await res.json();
        if (stop) return;
        if (data.done) {
          if (data.success || data.hasPdf) {
            setGenerating(false);
            setPdfVersion((v) => v + 1);
            router.refresh(); // pull in tailoring summary + pdf availability
          } else {
            setGenerating(false);
            setGenError("Resume generation failed. Check the logs, then try Regenerate.");
          }
          return;
        }
      } catch {
        // transient — keep polling
      }
      if (!stop) setTimeout(poll, 2500);
    }
    const t = setTimeout(poll, 2000);
    return () => {
      stop = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [generating]);

  // Auto-scroll chat to bottom on new messages.
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, tab]);

  async function changeStatus(next: string) {
    const prev = status;
    setStatus(next); // optimistic
    if (!statusOptions.includes(next)) setStatusOptions((o) => [...o, next]);
    const res = await fetch(`/api/threads/${props.jobId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (!res.ok) setStatus(prev);
  }

  // Prompt for a new custom status label and apply it.
  function addCustomStatus() {
    const raw = window.prompt('New status label (e.g. "Pending Assessment"):', "");
    if (raw == null) return; // cancelled
    const s = sanitizeStatus(raw);
    if (!s) {
      alert(`Status must be 1–${MAX_STATUS_LEN} characters.`);
      return;
    }
    changeStatus(s);
  }

  async function saveMeta() {
    const res = await fetch(`/api/threads/${props.jobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ company, role, url }),
    });
    if (res.ok) {
      setEditing(false);
      router.refresh();
    }
  }

  async function regenerate() {
    setGenError(null);
    const res = await fetch(`/api/threads/${props.jobId}/regenerate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resumeProfileId: profileId ? Number(profileId) : null }),
    });
    const data = await res.json();
    if (res.ok && data.logName) {
      logRef.current = data.logName;
      setGenerating(true);
    } else {
      setGenError(data.error || "Could not start regeneration.");
    }
  }

  async function deleteThread() {
    if (!confirm("Delete this thread? The resume, chat, and status will be removed.")) return;
    const res = await fetch(`/api/threads/${props.jobId}`, { method: "DELETE" });
    if (res.ok) router.push("/threads");
  }

  async function send() {
    const content = input.trim();
    if (!content || sending) return;
    setChatError(null);
    setSending(true);
    const optimistic: Msg = {
      id: -Date.now(),
      role: "user",
      content,
      createdAt: new Date().toISOString(),
    };
    setMessages((m) => [...m, optimistic]);
    setInput("");
    try {
      const res = await fetch(`/api/threads/${props.jobId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = await res.json();
      if (res.ok) {
        setMessages((m) =>
          m
            .filter((x) => x.id !== optimistic.id)
            .concat(
              {
                id: data.userMessage.id,
                role: "user",
                content: data.userMessage.content,
                createdAt: data.userMessage.createdAt,
              },
              {
                id: data.assistantMessage.id,
                role: "assistant",
                content: data.assistantMessage.content,
                createdAt: data.assistantMessage.createdAt,
              },
            ),
        );
      } else {
        setChatError(data.error || "Failed to get a reply.");
      }
    } catch (e) {
      setChatError(e instanceof Error ? e.message : "Failed to get a reply.");
    } finally {
      setSending(false);
    }
  }

  const pdfSrc = `/threads/${props.jobId}/resume.pdf?v=${pdfVersion}`;
  const inputClass =
    "block w-full min-h-[44px] px-3 rounded-lg border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-accent";

  // ---- panes ----

  const resumePane = (
    <section className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-zinc-200 bg-zinc-50">
        <span className="text-sm font-medium">Tailored resume</span>
        <div className="flex items-center gap-3 text-xs">
          {props.resumeProfiles.length > 1 && (
            <select
              value={profileId}
              onChange={(e) => setProfileId(e.target.value)}
              disabled={generating}
              title="Resume profile to tailor from — click Regenerate to apply"
              className="max-w-[11rem] px-1.5 py-1 rounded border border-zinc-300 bg-white text-xs text-zinc-700"
            >
              {props.resumeProfiles.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          {props.hasPdf && !generating && (
            <a href={pdfSrc} target="_blank" rel="noreferrer" className="text-accent hover:underline">
              Open / download ↗
            </a>
          )}
          <button
            onClick={regenerate}
            disabled={generating}
            className="text-zinc-600 hover:text-zinc-900 disabled:opacity-50"
          >
            {generating ? "Generating…" : "Regenerate"}
          </button>
        </div>
      </div>

      {generating ? (
        <div className="p-8 text-center space-y-3">
          <Spinner />
          <p className="text-sm font-medium text-zinc-800">Generating tailored resume…</p>
          <p className="text-xs text-zinc-500">Opus tailoring pass + PDF compile, ~a minute.</p>
        </div>
      ) : genError ? (
        <div className="p-6 text-center space-y-3">
          <p className="text-sm text-rose-600">{genError}</p>
          <button
            onClick={regenerate}
            className="min-h-[44px] px-4 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover"
          >
            Try again
          </button>
        </div>
      ) : props.hasPdf ? (
        <>
          {props.matchScore && (
            <TailoredScore
              resume={props.matchScore.resume}
              profile={props.matchScore.profile}
              profileName={props.builtFromProfileName}
            />
          )}
          <iframe
            key={pdfVersion}
            src={pdfSrc}
            className="w-full h-[60vh] lg:h-[78vh] bg-zinc-100"
            title="Tailored resume"
          />
          {(props.summaryRewritten || props.rationaleMd || props.builtFromProfileName) && (
            <div className="p-4 border-t border-zinc-200 space-y-4">
              {props.builtFromProfileName && (
                <p className="text-xs text-zinc-500">
                  Built from the <strong className="text-zinc-700">{props.builtFromProfileName}</strong>{" "}
                  profile
                </p>
              )}
              {props.summaryRewritten && (
                <div>
                  <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wide mb-1">
                    Rewritten summary
                  </h3>
                  <p className="text-sm text-zinc-700 leading-relaxed whitespace-pre-wrap">
                    {props.summaryRewritten}
                  </p>
                </div>
              )}
              {props.rationaleMd && (
                <details className="group">
                  <summary className="text-xs font-semibold text-zinc-500 uppercase tracking-wide cursor-pointer">
                    What the AI changed
                  </summary>
                  <div
                    className="text-sm text-zinc-700 leading-relaxed mt-2"
                    dangerouslySetInnerHTML={{ __html: renderMarkdown(props.rationaleMd) }}
                  />
                </details>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="p-6 text-center space-y-3">
          <p className="text-sm text-zinc-600">No resume generated yet.</p>
          <button
            onClick={regenerate}
            className="min-h-[44px] px-4 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover"
          >
            Generate resume
          </button>
        </div>
      )}
    </section>
  );

  const chatPane = (
    <section className="rounded-xl border border-zinc-200 bg-white flex flex-col h-[70vh] lg:h-[78vh]">
      <div className="px-4 py-2.5 border-b border-zinc-200 bg-zinc-50">
        <span className="text-sm font-medium">Chat</span>
        <span className="ml-2 text-xs text-zinc-400">Grounded in this JD + your resume</span>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <p className="text-sm text-zinc-400 text-center mt-8">
            Ask anything about this role — how to frame your background, draft answers, prep for the
            interview.
          </p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap ${
                m.role === "user"
                  ? "bg-accent text-white rounded-br-sm"
                  : "bg-zinc-100 text-zinc-800 rounded-bl-sm"
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex justify-start">
            <div className="bg-zinc-100 text-zinc-500 rounded-2xl rounded-bl-sm px-3.5 py-2 text-sm">
              Thinking…
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>
      {chatError && (
        <div className="px-4 py-1.5 text-xs text-rose-600 border-t border-rose-100">{chatError}</div>
      )}
      <div className="border-t border-zinc-200 p-2 flex gap-2">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          rows={1}
          placeholder="Message…"
          className="flex-1 resize-none px-3 py-2.5 rounded-lg border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-accent max-h-32"
        />
        <button
          onClick={send}
          disabled={sending || !input.trim()}
          className="min-h-[44px] px-4 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover disabled:opacity-40"
        >
          Send
        </button>
      </div>
    </section>
  );

  const jdSummaryBullets = props.jdSummary.split("\n").filter(Boolean);
  const jdPane = (
    <section className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
      <button
        onClick={() => setJdOpen((o) => !o)}
        className="hidden lg:flex w-full items-center justify-between px-4 py-2.5 border-b border-zinc-200 bg-zinc-50 text-left"
      >
        <span className="text-sm font-medium">Job description</span>
        <span className="text-xs text-zinc-400">{jdOpen ? "Hide" : "Show"}</span>
      </button>
      <div className={`${jdOpen ? "block" : "hidden"} max-lg:block`}>
        {jdSummaryBullets.length > 0 && (
          <div className="px-4 pt-4">
            <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wide mb-1">
              AI summary
            </h3>
            <ul className="list-disc ml-5 space-y-1 text-sm text-zinc-700">
              {jdSummaryBullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          </div>
        )}
        <pre className="text-xs text-zinc-700 whitespace-pre-wrap font-sans leading-relaxed p-4">
          {props.jdText}
        </pre>
      </div>
    </section>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-4 space-y-4">
      {/* Sticky sub-header: identity + status always visible */}
      <div className="sticky top-14 z-30 -mx-4 sm:-mx-6 px-4 sm:px-6 py-2.5 bg-zinc-50/95 backdrop-blur border-b border-zinc-200">
        <div className="flex items-center gap-3">
          <Link href="/threads" className="text-zinc-500 hover:text-zinc-900 text-sm shrink-0">
            ←
          </Link>
          <div className="min-w-0 flex-1">
            <div className="font-medium text-zinc-900 truncate">{props.role}</div>
            <div className="text-xs text-zinc-500 truncate">{props.company}</div>
          </div>
          <select
            value={status}
            onChange={(e) =>
              e.target.value === "__add__" ? addCustomStatus() : changeStatus(e.target.value)
            }
            className={`shrink-0 min-h-[40px] px-2.5 rounded-lg border-0 text-sm font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-accent ${statusPillClasses(status)}`}
          >
            {statusOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
            <option value="__add__">+ Add custom status…</option>
          </select>
        </div>
      </div>

      {/* Editable meta */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4">
        {editing ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-sm">
                <span className="text-zinc-600">Company</span>
                <input value={company} onChange={(e) => setCompany(e.target.value)} className={inputClass + " mt-1"} />
              </label>
              <label className="text-sm">
                <span className="text-zinc-600">Role</span>
                <input value={role} onChange={(e) => setRole(e.target.value)} className={inputClass + " mt-1"} />
              </label>
              <label className="text-sm sm:col-span-2">
                <span className="text-zinc-600">Application URL</span>
                <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" className={inputClass + " mt-1"} />
              </label>
            </div>
            <div className="flex gap-2">
              <button onClick={saveMeta} className="min-h-[44px] px-4 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover">
                Save
              </button>
              <button onClick={() => setEditing(false)} className="min-h-[44px] px-4 rounded-lg bg-zinc-100 text-zinc-700 text-sm font-medium hover:bg-zinc-200">
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="text-sm text-zinc-600 flex items-center gap-3 flex-wrap">
              {props.url ? (
                <a href={props.url} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                  Open application ↗
                </a>
              ) : (
                <span className="text-zinc-400">No application URL</span>
              )}
            </div>
            <div className="flex items-center gap-3 text-sm">
              <button onClick={() => setEditing(true)} className="text-zinc-600 hover:text-zinc-900">
                Edit details
              </button>
              <button onClick={deleteThread} className="text-rose-600 hover:underline">
                Delete
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Mobile tabs */}
      <div className="lg:hidden grid grid-cols-3 gap-1 rounded-lg bg-zinc-100 p-1">
        {(["resume", "chat", "jd"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`min-h-[44px] rounded-md text-sm font-medium capitalize ${
              tab === t ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500"
            }`}
          >
            {t === "jd" ? "JD" : t}
          </button>
        ))}
      </div>

      {/* JD collapsible (desktop top; mobile = jd tab) */}
      <div className={`${tab === "jd" ? "block" : "hidden"} lg:block`}>{jdPane}</div>

      {/* Resume + Chat (desktop two-pane; mobile = tabs) */}
      <div className="lg:grid lg:grid-cols-2 lg:gap-4 lg:items-start">
        <div className={`${tab === "resume" ? "block" : "hidden"} lg:block`}>{resumePane}</div>
        <div className={`${tab === "chat" ? "block" : "hidden"} lg:block mt-4 lg:mt-0`}>
          {chatPane}
        </div>
      </div>
    </div>
  );
}

function Spinner() {
  return (
    <svg className="mx-auto h-7 w-7 animate-spin text-accent" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
    </svg>
  );
}
