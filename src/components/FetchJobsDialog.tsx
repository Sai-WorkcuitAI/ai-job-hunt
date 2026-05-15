"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Company = { id: number; name: string };

export function FetchJobsDialog({ companies }: { companies: Company[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [selectAll, setSelectAll] = useState(true);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [roleKeyword, setRoleKeyword] = useState("");
  const [autoScore, setAutoScore] = useState(true);
  const [busy, setBusy] = useState(false);
  const [logName, setLogName] = useState<string | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pollRef = useRef<number | null>(null);

  function reset() {
    setSelectAll(true);
    setSelected(new Set());
    setRoleKeyword("");
    setAutoScore(true);
    setLogName(null);
    setLines([]);
    setDone(false);
    setErr(null);
    setBusy(false);
  }

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setSelectAll(false);
  }

  async function start() {
    setBusy(true);
    setErr(null);
    setLines([]);
    setDone(false);
    try {
      const body: Record<string, unknown> = { autoScore };
      if (!selectAll && selected.size > 0) {
        body.companyIds = Array.from(selected);
      }
      if (roleKeyword.trim().length > 0) body.roleKeyword = roleKeyword.trim();

      const res = await fetch("/api/jobs/fetch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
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

  // Poll the status endpoint while a fetch is running.
  useEffect(() => {
    if (!logName) return;
    let cancelled = false;
    async function tick() {
      try {
        const res = await fetch(`/api/jobs/fetch/status?log=${encodeURIComponent(logName!)}`);
        if (!res.ok) return;
        const data = (await res.json()) as { lines: string[]; done: boolean };
        if (cancelled) return;
        setLines(data.lines || []);
        if (data.done) {
          setDone(true);
          setBusy(false);
          if (pollRef.current) {
            window.clearInterval(pollRef.current);
            pollRef.current = null;
          }
          router.refresh();
        }
      } catch {
        /* ignore — keep polling */
      }
    }
    tick();
    pollRef.current = window.setInterval(tick, 2500);
    return () => {
      cancelled = true;
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [logName, router]);

  return (
    <>
      <button
        onClick={() => {
          reset();
          setOpen(true);
        }}
        className="px-3 py-1.5 rounded bg-zinc-900 text-white text-sm font-medium hover:bg-black"
      >
        Fetch new jobs
      </button>

      {open && (
        <div
          className="fixed inset-0 bg-black/40 z-50 flex items-start justify-center pt-16 px-4"
          onClick={() => !busy && setOpen(false)}
        >
          <div
            className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 border-b border-zinc-200 flex items-center justify-between">
              <h2 className="font-semibold">Fetch new jobs</h2>
              <button
                onClick={() => !busy && setOpen(false)}
                disabled={busy && !done}
                className="text-zinc-500 hover:text-zinc-900 text-xl leading-none"
              >
                ×
              </button>
            </div>

            <div className="px-5 py-4 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-medium">Companies</label>
                  <label className="text-xs text-zinc-600 flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={selectAll}
                      onChange={(e) => {
                        setSelectAll(e.target.checked);
                        if (e.target.checked) setSelected(new Set());
                      }}
                    />
                    All enabled
                  </label>
                </div>
                <div className="max-h-48 overflow-y-auto border border-zinc-200 rounded p-2 grid grid-cols-2 gap-1">
                  {companies.map((c) => (
                    <label
                      key={c.id}
                      className={`flex items-center gap-2 text-sm px-2 py-1 rounded hover:bg-zinc-50 cursor-pointer ${
                        selectAll ? "text-zinc-400" : ""
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={selectAll}
                        checked={selected.has(c.id)}
                        onChange={() => toggle(c.id)}
                      />
                      {c.name}
                    </label>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="text-sm font-medium">Role keywords (optional)</span>
                <input
                  type="text"
                  value={roleKeyword}
                  onChange={(e) => setRoleKeyword(e.target.value)}
                  placeholder='e.g. "ios, swift, mobile" — comma-separated for OR'
                  className="block w-full mt-1 px-2 py-1.5 rounded border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <span className="text-xs text-zinc-500 mt-0.5 block">
                  Title must contain ANY of these (case-insensitive substring). Separate alternatives with commas. Empty = no extra filter.
                </span>
              </label>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={autoScore}
                  onChange={(e) => setAutoScore(e.target.checked)}
                />
                Auto-score new jobs after fetch (recommended)
              </label>

              {err && (
                <div className="p-3 rounded bg-rose-50 border border-rose-200 text-sm text-rose-800">
                  {err}
                </div>
              )}

              {(busy || done) && (
                <div className="border border-zinc-200 rounded">
                  <div className="px-3 py-2 border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-700 flex items-center justify-between">
                    <span>{done ? "Done" : "Running"}</span>
                    {!done && (
                      <span className="text-zinc-500 flex items-center gap-2">
                        <span className="inline-block w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                        polling…
                      </span>
                    )}
                  </div>
                  <pre className="px-3 py-2 text-xs font-mono leading-relaxed text-zinc-700 max-h-72 overflow-y-auto whitespace-pre-wrap">
                    {lines.length > 0 ? lines.join("\n") : "Starting…"}
                  </pre>
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-zinc-200 flex items-center justify-end gap-2">
              {!busy && !done && (
                <>
                  <button
                    onClick={() => setOpen(false)}
                    className="px-3 py-1.5 rounded bg-zinc-200 text-zinc-700 text-sm font-medium hover:bg-zinc-300"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={start}
                    disabled={!selectAll && selected.size === 0}
                    className="px-4 py-1.5 rounded bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
                  >
                    Fetch
                  </button>
                </>
              )}
              {done && (
                <button
                  onClick={() => setOpen(false)}
                  className="px-4 py-1.5 rounded bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
                >
                  Close
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
