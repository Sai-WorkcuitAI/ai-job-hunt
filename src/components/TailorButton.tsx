"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export function TailorButton({ jobId }: { jobId: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [logName, setLogName] = useState<string | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [success, setSuccess] = useState(false);
  const pollRef = useRef<number | null>(null);

  async function start() {
    setBusy(true);
    setErr(null);
    setLines([]);
    setDone(false);
    setSuccess(false);
    try {
      const res = await fetch(`/api/jobs/${jobId}/tailor`, { method: "POST" });
      const data = (await res.json()) as { logName?: string; error?: string };
      if (!res.ok || !data.logName) {
        setErr(data.error || `HTTP ${res.status}`);
        setBusy(false);
        return;
      }
      setLogName(data.logName);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!logName) return;
    let cancelled = false;
    async function tick() {
      try {
        const res = await fetch(
          `/api/jobs/${jobId}/tailor/status?log=${encodeURIComponent(logName!)}`,
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          done: boolean;
          success: boolean;
          failure: boolean;
          hasPdf: boolean;
          lines: string[];
        };
        if (cancelled) return;
        setLines(data.lines || []);
        if (data.done) {
          setDone(true);
          setSuccess(data.success);
          setBusy(false);
          if (pollRef.current) {
            window.clearInterval(pollRef.current);
            pollRef.current = null;
          }
          if (data.hasPdf) {
            // Reload server data so the iframe + status badge update.
            router.refresh();
          }
        }
      } catch {
        /* keep polling */
      }
    }
    tick();
    pollRef.current = window.setInterval(tick, 3000);
    return () => {
      cancelled = true;
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [logName, jobId, router]);

  if (done && success) {
    return (
      <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-5 text-sm text-emerald-800">
        Resume generated. Reloading…
      </div>
    );
  }

  if (busy || logName) {
    return (
      <div className="bg-white border border-zinc-200 rounded-lg p-5">
        <div className="flex items-center gap-2 mb-3">
          <span className="inline-block w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
          <span className="text-sm font-medium">
            {done ? "Finished" : "Generating tailored resume…"}
          </span>
          {!done && (
            <span className="text-xs text-zinc-500">Opus call, typically 60–90s</span>
          )}
        </div>
        {lines.length > 0 && (
          <pre className="text-xs font-mono text-zinc-600 leading-relaxed max-h-48 overflow-y-auto whitespace-pre-wrap bg-zinc-50 rounded p-2 border border-zinc-200">
            {lines.join("\n")}
          </pre>
        )}
        {done && !success && (
          <div className="mt-3 text-sm text-rose-700">
            Tailoring didn&apos;t complete. Check the log above — usually a
            transient Opus timeout. Click <em>Generate PDF</em> again.
          </div>
        )}
        {done && !success && (
          <button
            onClick={() => {
              setLogName(null);
              setLines([]);
              setDone(false);
              setSuccess(false);
            }}
            className="mt-3 px-3 py-1.5 rounded bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white border border-zinc-200 border-dashed rounded-lg p-8 text-center">
      <p className="text-sm text-zinc-600 mb-4">
        No tailored PDF yet. Generate one now — Opus will pick 5–7 of your
        Workcuit bullets, reorder skills, pick 2–3 projects, and produce the
        rationale.
      </p>
      <button
        onClick={start}
        className="px-4 py-2 rounded bg-violet-600 text-white text-sm font-medium hover:bg-violet-700"
      >
        Generate PDF
      </button>
      {err && (
        <div className="mt-3 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded p-2">
          {err}
        </div>
      )}
    </div>
  );
}
