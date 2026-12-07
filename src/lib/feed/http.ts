// Rate-limited fetch helpers. Each site gets its own limiter so one slow site
// never holds up another, and no site sees more than about one request a
// second from us.

const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export class HttpError extends Error {
  constructor(
    public status: number,
    public url: string,
  ) {
    super(`HTTP ${status} for ${url}`);
  }
}

export function makeHttp(opts: { minGapMs?: number; timeoutMs?: number } = {}) {
  const minGap = opts.minGapMs ?? 1100;
  const timeout = opts.timeoutMs ?? 25_000;
  let last = 0;
  let chain: Promise<unknown> = Promise.resolve();

  // Serialize requests and keep at least `minGap` between their starts.
  function throttled<T>(fn: () => Promise<T>): Promise<T> {
    const run = chain.then(async () => {
      const wait = last + minGap - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      last = Date.now();
      return fn();
    });
    chain = run.catch(() => {});
    return run;
  }

  async function raw(url: string, init: RequestInit | undefined, accept: string) {
    return throttled(async () => {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), timeout);
      try {
        const res = await fetch(url, {
          ...init,
          signal: ctl.signal,
          redirect: "follow",
          headers: {
            "User-Agent": UA,
            Accept: accept,
            "Accept-Language": "en-US,en;q=0.9",
            ...(init?.headers as Record<string, string> | undefined),
          },
        });
        if (!res.ok) throw new HttpError(res.status, url);
        return res;
      } finally {
        clearTimeout(t);
      }
    });
  }

  return {
    getText: async (url: string, init?: RequestInit) =>
      (await raw(url, init, "text/html,application/xhtml+xml,*/*;q=0.8")).text(),
    getJson: async <T = unknown>(url: string, init?: RequestInit) =>
      (await (await raw(url, init, "application/json, text/plain, */*")).json()) as T,
  };
}
