import Link from "next/link";

export function Nav() {
  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto max-w-7xl px-6 h-14 flex items-center gap-8">
        <Link href="/" className="font-semibold text-zinc-900 tracking-tight">
          AI Job Hunt
        </Link>
        <nav className="flex items-center gap-6 text-sm text-zinc-600">
          <Link href="/" className="hover:text-zinc-900">
            Jobs
          </Link>
          <Link href="/companies" className="hover:text-zinc-900">
            Companies
          </Link>
          <Link href="/profile" className="hover:text-zinc-900">
            Profile
          </Link>
        </nav>
      </div>
    </header>
  );
}
