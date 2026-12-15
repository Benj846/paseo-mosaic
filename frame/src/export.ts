// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/**
 * Export: one reply as a single HTML file that opens in any browser, with
 * nothing to install and nothing to fetch. The file is a snapshot of what is on
 * screen: styles are inlined, charts and tables are as drawn, and Canvas
 * frames keep working because their document travels in the page. What needs
 * the app (sending a message, switching a tab) is shown but does nothing.
 */

export const EXPORT_NOTICE =
  "This file is a snapshot of a reply. It can contain file paths, code or data from your project: check it before you share it.";

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A file name for a title: letters, digits and dashes. */
export function fileNameFor(title: string): string {
  const slug = title
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 60);
  return `${slug || "mosaic-reply"}.html`;
}

export interface ExportParts {
  title: string;
  /** The reply as HTML, already cleaned. */
  body: string;
  /** All the styles the page uses. */
  css: string;
  /** 'light' or 'dark' when the reader chose one; otherwise the file follows the system. */
  theme?: string;
  /** ISO date shown in the footer. */
  date: string;
}

/** `</style>` inside styles would end the block early. */
const safeCss = (css: string) => css.replace(/<\/style/gi, "<\\/style");

export function buildExport({ title, body, css, theme, date }: ExportParts): string {
  const attr = theme === "light" || theme === "dark" ? ` data-theme="${theme}"` : "";
  return `<!doctype html>
<html lang="en"${attr}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${safeCss(css)}
.export-page{max-width:820px;margin:0 auto;padding:32px 20px 64px}
.export-foot{margin-top:40px;padding-top:14px;border-top:1px solid var(--border);color:var(--muted);font-size:12px}
</style>
</head>
<body>
<main class="export-page">
<h1 class="export-title">${escapeHtml(title)}</h1>
<div class="msg msg-assistant">${body}</div>
<p class="export-foot">${escapeHtml(EXPORT_NOTICE)} Exported ${escapeHtml(date)}.</p>
</main>
</body>
</html>
`;
}

// ── From the page ───────────────────────────────────────────────────────────

function pageCss(): string {
  const out: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) out.push(rule.cssText);
    } catch {
      // A style sheet from another origin cannot be read; the app has none.
    }
  }
  return out.join("\n");
}

/** Takes what the file cannot use out of a copy of the reply. */
function clean(root: HTMLElement): void {
  root.querySelectorAll(".msg-tools, .g-live, .g-canvas-send, script").forEach((el) => el.remove());
  // Pictures served by the app would be broken links in a file on its own.
  root.querySelectorAll("img").forEach((img) => {
    const src = img.getAttribute("src") ?? "";
    if (src.startsWith("data:") || /^https?:/i.test(src)) return;
    const note = document.createElement("span");
    note.textContent = img.getAttribute("alt") || "image";
    img.replaceWith(note);
  });
  root.querySelectorAll('a[href^="/"]').forEach((a) => a.removeAttribute("href"));
  root
    .querySelectorAll("button, input, textarea, select")
    .forEach((el) => el.setAttribute("disabled", ""));
}

/** A reply on screen as the text of that file. */
export function replyAsFile(el: HTMLElement, title: string): string {
  const copy = el.cloneNode(true) as HTMLElement;
  clean(copy);
  return buildExport({
    title,
    body: copy.innerHTML,
    css: pageCss(),
    theme: document.documentElement.dataset.theme,
    date: new Date().toISOString().slice(0, 10),
  });
}

export function exportReply(el: HTMLElement, title: string): void {
  const html = replyAsFile(el, title);
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileNameFor(title);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
