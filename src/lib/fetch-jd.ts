// Server-side job-posting fetcher. The LLM can't browse the web, so the
// Next.js server fetches the page HTML and strips it to readable text; that
// text then flows into the same `claude -p` extraction used for pasted JDs.
//
// Best-effort by design: works for static job pages (most ATS / company career
// pages). JS-rendered or anti-scraping sites (LinkedIn, Workday, etc.) return
// little usable text — we detect that and tell the caller to paste the JD.

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

export type FetchResult =
  | { ok: true; text: string; finalUrl: string }
  | { ok: false; error: string };

// Strip HTML to plain, readable text. Removes non-content elements, turns
// block-level tags into line breaks, decodes common entities.
function htmlToText(html: string): string {
  let s = html;
  s = s.replace(/<!--[\s\S]*?-->/g, " ");
  s = s.replace(/<(script|style|noscript|svg|head|template|iframe)[\s\S]*?<\/\1>/gi, " ");
  s = s.replace(/<li[^>]*>/gi, "\n• ");
  s = s.replace(/<\/(p|div|section|article|tr|h[1-6]|ul|ol|li)>/gi, "\n");
  s = s.replace(/<br\s*\/?>/gi, "\n");
  s = s.replace(/<[^>]+>/g, " ");
  s = s
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&(?:#39|apos|rsquo|lsquo);/gi, "'")
    .replace(/&(?:quot|rdquo|ldquo);/gi, '"')
    .replace(/&mdash;/gi, "—")
    .replace(/&#(\d+);/g, (_, n) => {
      try {
        return String.fromCodePoint(Number(n));
      } catch {
        return " ";
      }
    });
  s = s.replace(/[ \t\f\r]+/g, " ");
  s = s
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n");
  s = s.replace(/\n{3,}/g, "\n\n");
  return s.trim();
}

export async function fetchJobDescription(rawUrl: string): Promise<FetchResult> {
  let u: URL;
  try {
    u = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: "That doesn't look like a valid URL." };
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    return { ok: false, error: "Only http/https links are supported." };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  let res: Response;
  try {
    res = await fetch(u.toString(), {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": UA,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
  } catch (e) {
    clearTimeout(timer);
    const aborted = e instanceof Error && e.name === "AbortError";
    return {
      ok: false,
      error: aborted ? "The page took too long to respond." : "Couldn't reach that URL.",
    };
  }
  clearTimeout(timer);

  if (!res.ok) {
    return {
      ok: false,
      error: `The site returned ${res.status} — it may block automated access. Paste the JD instead.`,
    };
  }
  const ctype = res.headers.get("content-type") || "";
  if (ctype && !/(text|html|xml|json)/i.test(ctype)) {
    return { ok: false, error: "That link isn't a readable web page." };
  }

  let html = await res.text();
  if (html.length > 2_000_000) html = html.slice(0, 2_000_000);
  const text = htmlToText(html);

  if (text.length < 200) {
    return {
      ok: false,
      error:
        "Couldn't read a job description from that page (it may render with JavaScript or block scraping). Paste the JD instead.",
    };
  }
  return { ok: true, text: text.slice(0, 20_000), finalUrl: res.url || u.toString() };
}
