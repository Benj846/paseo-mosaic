// The browser and desktop apps can save a file the page made. The phone apps have no `document`.
interface Page {
  document?: {
    body: { appendChild(el: unknown): void };
    createElement(tag: "a"): { href: string; download: string; click(): void; remove(): void };
  };
}

const page = globalThis as unknown as Page;

export const canSaveFile = page.document !== undefined;

export function saveFile(name: string, html: string) {
  if (!page.document) return;
  const url = URL.createObjectURL(new Blob([html], { type: "text/html", lastModified: Date.now() }));
  const a = page.document.createElement("a");
  a.href = url;
  a.download = name;
  page.document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
