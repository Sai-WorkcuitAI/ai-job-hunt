"use client";

import { useState, type ReactNode } from "react";

// Accordion-style card used for the profile sections. Header toggles the body;
// an optional `action` (e.g. "+ Add") sits on the right and doesn't toggle.
export function CollapsibleCard({
  title,
  action,
  children,
  defaultOpen = true,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
      <div className="flex items-center justify-between px-4 sm:px-6">
        <button
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-2 font-semibold min-h-[48px] flex-1 text-left"
          aria-expanded={open}
        >
          <span className={`text-zinc-400 transition-transform ${open ? "rotate-90" : ""}`}>
            ▸
          </span>
          {title}
        </button>
        {action}
      </div>
      <div className={`${open ? "block" : "hidden"} px-4 sm:px-6 pb-5`}>{children}</div>
    </section>
  );
}
