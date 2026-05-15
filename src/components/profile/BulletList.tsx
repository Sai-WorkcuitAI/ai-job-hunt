"use client";

export type Bullet = { text: string; tags?: string[] };

export function BulletList({
  bullets,
  onChange,
}: {
  bullets: Bullet[];
  onChange: (next: Bullet[]) => void;
}) {
  function update(i: number, patch: Partial<Bullet>) {
    const next = bullets.slice();
    next[i] = { ...next[i], ...patch };
    onChange(next);
  }
  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= bullets.length) return;
    const next = bullets.slice();
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  }
  function remove(i: number) {
    onChange(bullets.filter((_, idx) => idx !== i));
  }
  function add() {
    onChange([...bullets, { text: "", tags: [] }]);
  }

  return (
    <div className="space-y-2">
      {bullets.map((b, i) => (
        <div key={i} className="border border-zinc-200 rounded bg-white p-2">
          <textarea
            value={b.text}
            onChange={(e) => update(i, { text: e.target.value })}
            placeholder="Bullet text — use **bold** for emphasis"
            rows={2}
            className="block w-full px-2 py-1 rounded border border-zinc-200 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <div className="flex items-center justify-between mt-1.5">
            <input
              type="text"
              value={(b.tags || []).join(", ")}
              onChange={(e) =>
                update(i, {
                  tags: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                })
              }
              placeholder="tags (comma-separated): ios, backend, ai"
              className="flex-1 px-2 py-0.5 text-xs rounded border border-zinc-200 text-zinc-600 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            <div className="flex gap-1 ml-2 text-xs">
              <button
                type="button"
                onClick={() => move(i, -1)}
                disabled={i === 0}
                className="px-1.5 py-0.5 rounded hover:bg-zinc-100 disabled:opacity-30"
                title="Move up"
              >
                ↑
              </button>
              <button
                type="button"
                onClick={() => move(i, 1)}
                disabled={i === bullets.length - 1}
                className="px-1.5 py-0.5 rounded hover:bg-zinc-100 disabled:opacity-30"
                title="Move down"
              >
                ↓
              </button>
              <button
                type="button"
                onClick={() => remove(i)}
                className="px-1.5 py-0.5 rounded text-rose-600 hover:bg-rose-50"
                title="Remove bullet"
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={add}
        className="text-xs text-blue-600 hover:underline"
      >
        + Add bullet
      </button>
    </div>
  );
}
