// What replies keep between turns, as small JSON files under <Paseo home>/mosaic-genui.
import { exec } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import {
  checkComponent,
  type CustomComponent,
  type Pin,
  type RefreshEntry,
  type UIStateEntry,
} from "../shared/state";

const REFRESH_TIMEOUT_MS = 30_000;
const REFRESH_MAX_OUTPUT = 1024 * 1024;
const MAX_STATE_BYTES = 64 * 1024;
const MAX_PIN_BYTES = 256 * 1024;
const MAX_PINS = 200;
const MAX_COMPONENTS = 40;

/** Why a request was refused, in a sentence the reader sees as it is. */
export class Refusal extends Error {}

interface AgentFile {
  ui: Record<string, UIStateEntry>;
  refreshed: Record<string, RefreshEntry>;
}

type Props = Record<string, unknown>;
const isProps = (v: unknown): v is Props =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const root = () => join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "mosaic-genui");

// Ids come from clients, so a file name is a hash of one and never the id itself.
const fileFor = (kind: string, id: string) =>
  join(root(), kind, `${createHash("sha256").update(id).digest("hex").slice(0, 24)}.json`);

const pinsFile = () => join(root(), "pins.json");

function read<T>(file: string, empty: T): T {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    return empty;
  }
}

function write(file: string, value: unknown) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, JSON.stringify(value));
  renameSync(`${file}.tmp`, file);
}

export function readAgent(agentId: string): AgentFile {
  const saved = read<Partial<AgentFile>>(fileFor("agents", agentId), {});
  return { ui: saved.ui ?? {}, refreshed: saved.refreshed ?? {} };
}

export function setUI(agentId: string, id: string, entry: UIStateEntry) {
  const state = readAgent(agentId);
  state.ui[id.slice(0, 80)] = {
    value: entry.value,
    summary: String(entry.summary ?? "").slice(0, 2000),
    component: String(entry.component ?? "").slice(0, 40),
  };
  if (JSON.stringify(state.ui).length > MAX_STATE_BYTES)
    throw new Refusal("This agent already keeps too much component state.");
  write(fileFor("agents", agentId), state);
}

export function setRefreshed(agentId: string, source: string, props: Props, after: string) {
  const state = readAgent(agentId);
  state.refreshed[source] = { props, at: Date.now(), after };
  write(fileFor("agents", agentId), state);
}

const valid = (saved: CustomComponent[]) => saved.filter((c) => checkComponent(c) === null);

export const readComponents = (project: string): CustomComponent[] =>
  valid(read<CustomComponent[]>(fileFor("components", project), []));

export function approve(project: string, def: CustomComponent) {
  const problem = checkComponent(def);
  if (problem) throw new Refusal(problem);
  const rest = readComponents(project).filter((c) => c.name !== def.name);
  if (rest.length >= MAX_COMPONENTS)
    throw new Refusal(`This project already has ${MAX_COMPONENTS} components.`);
  const { name, props, brief, template } = def;
  write(fileFor("components", project), [...rest, { name, props, brief, template }]);
}

export function forget(project: string, name: string) {
  write(
    fileFor("components", project),
    readComponents(project).filter((c) => c.name !== name),
  );
}

export const readPins = (): Pin[] => read<Pin[]>(pinsFile(), []);

export function addPin(cwd: string, init: Pick<Pin, "title" | "name" | "props" | "raw" | "source">) {
  const pins = readPins();
  if (pins.length >= MAX_PINS)
    throw new Refusal(`The board holds at most ${MAX_PINS} pins. Remove one first.`);
  if (!isProps(init.props) || typeof init.name !== "string")
    throw new Refusal("There is nothing to pin.");
  if (JSON.stringify(init.props).length + (init.raw?.length ?? 0) > MAX_PIN_BYTES)
    throw new Refusal("This component is too large to pin.");
  const { name, props, raw, source } = init;
  const pin: Pin = {
    id: randomUUID(),
    title: String(init.title || name).slice(0, 120),
    cwd,
    name,
    props,
    ...(raw === undefined ? {} : { raw }),
    ...(source === undefined ? {} : { source }),
    updatedAt: Date.now(),
  };
  write(pinsFile(), [pin, ...pins]);
}

export function removePin(id: string) {
  write(
    pinsFile(),
    readPins().filter((p) => p.id !== id),
  );
}

/** Runs a pin's command again. A failure is kept on the pin, so every window shows it. */
export async function refreshPin(id: string) {
  const pin = readPins().find((p) => p.id === id);
  if (!pin?.source) throw new Refusal("This pin has no command to run again.");
  const result = await runSource(pin.cwd, pin.source);
  // Read again: another pin may have changed while the command ran.
  write(
    pinsFile(),
    readPins().map((p): Pin => {
      if (p.id !== id) return p;
      const { error: _error, ...rest } = p;
      return typeof result === "string"
        ? { ...rest, error: result }
        : { ...rest, props: { ...p.props, ...result }, updatedAt: Date.now() };
    }),
  );
}

/** Reads what a source command printed: one JSON object of props, or a sentence saying what is wrong. */
export function parseSourceOutput(stdout: string): Props | string {
  const text = stdout.trim();
  if (!text) return "The command printed nothing. It must print one JSON object of props.";
  try {
    const value: unknown = JSON.parse(text);
    if (isProps(value)) return value;
  } catch {
    return `The command did not print JSON. It printed: ${text.slice(0, 200)}`;
  }
  return 'The command must print a JSON object such as {"rows": [...]}.';
}

/**
 * Runs a component's `source` command. Callers must have checked that it is a command the agent
 * already ran, and that a person asked for this run.
 */
export function runSource(cwd: string, source: string): Promise<Props | string> {
  return new Promise((resolve) => {
    exec(
      source,
      { cwd, timeout: REFRESH_TIMEOUT_MS, maxBuffer: REFRESH_MAX_OUTPUT, windowsHide: true },
      (error, stdout, stderr) => {
        if (!error) return resolve(parseSourceOutput(stdout));
        resolve(
          error.killed
            ? `The command took longer than ${REFRESH_TIMEOUT_MS / 1000} seconds and was stopped.`
            : `The command failed: ${(stderr || error.message).trim().slice(0, 300)}`,
        );
      },
    );
  });
}
