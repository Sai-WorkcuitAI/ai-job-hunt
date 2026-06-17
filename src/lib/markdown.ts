// Minimal markdown → HTML for the AI rationale / summary text. Intentionally
// tiny: headings, bold, bullet lists, paragraphs. Input is escaped first, so
// the output is safe to inject. Not a general-purpose markdown parser.

export function renderMarkdown(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/^## (.+)$/gm, '<h3 class="text-sm font-semibold mt-4 mb-1">$1</h3>')
    .replace(/^### (.+)$/gm, '<h4 class="text-sm font-semibold mt-3 mb-1">$1</h4>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/^- (.+)$/gm, '<li class="ml-5 list-disc">$1</li>')
    .replace(/(<li[\s\S]+?<\/li>)(?!\s*<li)/g, '<ul class="my-2 space-y-1">$1</ul>')
    .replace(/\n\n/g, '</p><p class="my-2">')
    .replace(/^([^<].*)$/gm, "<p>$1</p>")
    .replace(/<p>(<h[34])/g, "$1")
    .replace(/(<\/h[34]>)<\/p>/g, "$1")
    .replace(/<p>(<ul)/g, "$1")
    .replace(/(<\/ul>)<\/p>/g, "$1");
}
