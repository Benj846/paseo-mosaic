/**
 * What a GenUI reply keeps between turns, shared by the server that stores it
 * and the web app that shows it: what the reader set in a component, the last
 * refresh of one with a `source` command, the project's own components, and
 * the pins on the board.
 */
import { CATALOG_NAMES } from "./catalog.ts";

export const GENUI_STATE_PATH = "/api/genui";

/** What the reader set in a component that has an `id`. */
export interface UIStateEntry {
  value: unknown;
  /** One line for the agent, such as "ticked 2 of 5: passport, charger". */
  summary: string;
  component: string;
}

export interface RefreshEntry {
  props: Record<string, unknown>;
  at: number;
  /** The last reply there was then: an Update in a later reply wins over the refresh. */
  after: string;
}

/** A component the agent proposed and the reader approved for a project: a Canvas template that takes props. */
export interface CustomComponent {
  name: string;
  /** The prop list as the model sees it, e.g. `title data=[path, bytes]`. */
  props: string;
  brief: string;
  /** HTML for a sandboxed frame. `window.props` holds the tag's props. */
  template: string;
}

/** A component kept on the board with its own props, so it outlives the thread it came from. */
export interface Pin {
  id: string;
  title: string;
  cwd: string;
  name: string;
  props: Record<string, unknown>;
  raw?: string;
  source?: string;
  updatedAt: number;
  error?: string;
}

export interface ThreadGenUIState {
  /** Where a `source` command runs. */
  cwd: string;
  ui: Record<string, UIStateEntry>;
  refreshed: Record<string, RefreshEntry>;
  components: CustomComponent[];
}

export type GenUIRequest =
  | { op: "thread"; threadId: string }
  | { op: "ui"; threadId: string; id: string; entry: UIStateEntry }
  | { op: "refresh"; threadId: string; source: string; after: string }
  | { op: "pin"; threadId: string; pin: Pick<Pin, "title" | "name" | "props" | "raw" | "source"> }
  | { op: "approve"; threadId: string; component: CustomComponent }
  | { op: "forget"; threadId: string; name: string }
  | { op: "board" }
  | { op: "unpin"; id: string }
  | { op: "refreshPin"; id: string };

export interface GenUIResponse {
  error?: string;
  thread?: ThreadGenUIState;
  pins?: Pin[];
}

const MAX_TEMPLATE = 40_000;

export type ComponentProblem = "name" | "taken" | "brief" | "props" | "empty" | "long" | "embed";

/** Why a proposed component cannot be added, or null when it can. The web app has its own, translated text for each. */
export function componentProblem(def: CustomComponent): ComponentProblem | null {
  if (!/^[A-Z][A-Za-z0-9]{2,31}$/.test(def.name)) return "name";
  if (CATALOG_NAMES.has(def.name)) return "taken";
  if (!def.brief.trim() || def.brief.length > 300) return "brief";
  if (def.props.length > 400) return "props";
  if (!def.template.trim()) return "empty";
  if (def.template.length > MAX_TEMPLATE) return "long";
  if (/<\s*(iframe|object|embed|base|meta\s+http-equiv)/i.test(def.template)) return "embed";
  return null;
}

const PROBLEM_TEXT: Record<ComponentProblem, string> = {
  name: "The name must be PascalCase letters and digits, 3 to 32 characters.",
  taken: "This is the name of a built-in component. It needs another name.",
  brief: "The brief must say when to use it, in at most 300 characters.",
  props: "The prop list is too long.",
  empty: "The template is empty.",
  long: "The template is too long.",
  embed: "The template may not embed other pages or change the frame.",
};

/** The same reason in English, for the server's answers. */
export function checkComponent(def: CustomComponent): string | null {
  const problem = componentProblem(def);
  return problem && PROBLEM_TEXT[problem];
}

/** A proposed body as HTML: models also wrap it in a Canvas tag or a fence, or write only the script. */
export function templateOf(body: string): string {
  let html = body
    .trim()
    .replace(/^```\w*\n([\s\S]*?)\n?```$/, "$1")
    .trim();
  html = html.replace(/^<Canvas\b[^>]*>([\s\S]*?)(?:<\/Canvas>)?$/, "$1").trim();
  const isHtml = html.startsWith("<") || /<script\b/i.test(html);
  return html && !isHtml ? `<script>\n${html}\n</script>` : html;
}

/**
 * Props for a project component's template. They travel as JSON in a script the
 * template reads as `window.props`, never spliced into markup, and `<` is
 * escaped so a value cannot close the script early.
 */
export function withProps(template: string, props: Record<string, unknown>): string {
  const json = JSON.stringify(props)
    .replace(/</g, "\\u003c")
    .replace(new RegExp("\\u2028", "g"), "\\u2028")
    .replace(new RegExp("\\u2029", "g"), "\\u2029");
  return `<script>window.props=${json};</script>${template}`;
}

/**
 * A command without the endings that only choose which of its output to show. Agents often run
 * `x 2>&1 | head -50` and then name `x` as the source: what runs is the same.
 */
export function commandKey(command: string): string {
  const ending = /\s*(?:2>&1|2>\s*\/dev\/null|\|\s*cat|\|\s*(?:head|tail)(?:\s+-n?\s*\d+)?)$/;
  let key = command.trim();
  while (ending.test(key)) key = key.replace(ending, "");
  return key;
}

const folder = (path: string) => path.replace(/(.)\/+$/, "$1");

/**
 * Every command a finished call ran: the whole line, plus the parts of a plain `a && b` or `a; b`.
 * Anything that could hide or skip a part (substitution, heredoc, `||`, a loop) leaves only the
 * whole line, and so does what follows a shell-changing part such as `cd`, unless it is `cd cwd`.
 */
export function commandKeys(command: string, cwd?: string): string[] {
  const keys = [commandKey(command)];
  // Same length, so a place in `bare` is the same place in `command`.
  const bare = command
    .trim()
    .replace(/'[^']*'|"[^"\\`$]*"/g, (quoted) => "_".repeat(quoted.length));
  const rest = bare.replace(/&&|2>&1/g, " ");
  if (/['"`\\$(){}<#&\n]|\|\|/.test(rest)) return keys;
  if (rest.includes(";") && bare.includes("&&")) return keys;
  let from = 0;
  for (const part of bare.split(/&&|;/)) {
    const text = command
      .trim()
      .slice(from, from + part.length)
      .trim();
    from += part.length + (bare.startsWith("&&", from + part.length) ? 2 : 1);
    const to = /^cd\s+(['"]?)(.+)\1$/.exec(text)?.[2];
    if (cwd && to && folder(to) === folder(cwd)) continue;
    if (
      /^(cd|pushd|popd|exit|exec|eval|export|unset|set|source|alias|if|for|while|until|case|select|function|\.|!|\w+=\S*)(\s|$)/.test(
        text,
      )
    )
      break;
    if (text) keys.push(commandKey(text));
  }
  return [...new Set(keys)];
}

const DIGEST_MAX = 6000;

/** How a component the agent gave no id is known; the rest is its first item. */
export const UNNAMED = "checklist that starts with ";

/**
 * What the agent is told with the reader's next message. It is the whole
 * current state, not a change list: the sender leaves it out when the agent
 * has already seen the same text.
 */
export function stateDigest(
  state: Pick<ThreadGenUIState, "ui" | "refreshed" | "components">,
): string {
  const set = Object.entries(state.ui).map(
    ([id, e]) =>
      `- ${id} (${e.component}${id.startsWith(UNNAMED) ? "; it has no id, so an Update cannot reach it: write it again, with an id, to change it" : ""}): ${e.summary.slice(0, 600)}`,
  );
  for (const [source, r] of Object.entries(state.refreshed)) {
    set.push(
      `- refreshed the component whose source is \`${source}\`; it now shows ${JSON.stringify(r.props).slice(0, 600)}`,
    );
  }
  const parts: string[] = [];
  if (set.length)
    parts.push(
      `What the user has set in the components of your earlier replies, as it stands now:\n${set.join("\n")}`,
    );
  if (state.components.length) {
    const lines = state.components.map((c) => `<${c.name} ${c.props} />\n${c.brief}`);
    parts.push(
      `This project's own components, approved by the user. Use them like any other component:\n\n${lines.join("\n\n")}`,
    );
  }
  return parts.join("\n\n").slice(0, DIGEST_MAX);
}
