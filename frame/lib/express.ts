/**
 * Express mode: the same catalog, described and written with fewer tokens.
 *
 * Two ideas, both borrowed from A2UI Express:
 *
 * 1. The prompt lists each component as a one-line signature plus one line of
 *    guidance, instead of a worked example and a paragraph.
 * 2. Lists of records are written as positional rows, so the model does not
 *    repeat every key on every row: ["Rent", 1450, "Needs"] instead of
 *    {"label":"Rent","amount":1450,"group":"Needs"}. The parser turns rows back
 *    into records using the field order declared here, so renderers never see
 *    the difference. The keyed form keeps working.
 */

// ── Row specs ───────────────────────────────────────────────────────────────

/**
 * Field order for each list-of-records prop, keyed by component then by prop
 * path ("days.stops" is the `stops` field of each row of `days`).
 *
 * Fields before "+" are positional; "?" marks one that may be left off the end
 * (or skipped with null). Fields after "+" are rare, so they are only ever
 * written by name, in an object at the end of the row. A ":a|b" suffix lists
 * the allowed values and is shown to the model verbatim.
 */
export const ROWS: Record<string, Record<string, string>> = {
  Timeline: { items: "time title detail? tone?" },
  KeyValue: { items: "key value" },
  Checklist: { items: "label status?:todo|done|failed|skipped|active note? group?" },
  Badges: { items: "text tone?" },
  Flow: { items: "label note? + tone edge" },
  Board: { columns: "title items + tone", "columns.items": "title note? + tag tone" },
  Links: { items: "title url description?" },
  FileTree: { items: "path status?:added|modified|deleted|renamed note?" },
  Picks: { items: "title subtitle? icon? + badge rating reviews price tags note url send action" },
  Rating: { breakdown: "label value" },
  Recipe: {
    ingredients: "item qty? unit? + note group",
    steps: "text minutes?",
    nutrition: "label value",
  },
  Itinerary: {
    days: "label title stops + date",
    "days.stops":
      "time title kind?:sight|food|activity|transit|stay|shop|nature|other cost? + place duration note",
  },
  Planner: { days: "day items + title empty", "days.items": "title note? + time tag tone" },
  Weather: { days: "day high low condition? rain?" },
  Budget: { items: "label amount group? limit?" },
  Define: { meanings: "text example?" },
  Calculator: {
    inputs: "name label value + min max step unit options",
    outputs: "label formula unit? + name decimals primary",
  },
  Quiz: { questions: "q options answer explain?" },
  Flashcards: { cards: "front back hint?" },
  Gantt: { items: "label start end? + at duration group parent tone progress" },
  Quadrant: { items: "label x y + note tone" },
  Graph: {
    nodes: "id label? + note shape:box|pill|diamond|cylinder tone group",
    edges: "from to label? + style:solid|dashed tone",
  },
  Sequence: { messages: "from to text kind?:call|reply|async + tone" },
  Schema: { tables: "name columns", "tables.columns": "name type? + key:pk|fk ref note" },
  Walkthrough: { steps: "lines title text?" },
};

export interface RowSpec {
  /** Positional field names, in order. */
  pos: string[];
  /** Fields only ever written by name. */
  named: string[];
  /** The spec as the model sees it: [label, amount, group?, {note}]. */
  shown: (nested: (field: string) => string | null) => string;
}

const bare = (field: string) => field.replace(/[?:].*$/, "");

function parseSpec(spec: string): RowSpec {
  const [left = "", right = ""] = spec.split("+");
  const posRaw = left.trim().split(/\s+/);
  const namedRaw = right.trim() ? right.trim().split(/\s+/) : [];
  return {
    pos: posRaw.map(bare),
    named: namedRaw.map(bare),
    shown: (nested) => {
      const one = (f: string) => {
        const inner = nested(bare(f));
        return inner ? `${bare(f)}=${inner}` : f;
      };
      const parts = posRaw.map(one);
      if (namedRaw.length) parts.push(`{${namedRaw.map(one).join(", ")}}`);
      return `[${parts.join(", ")}]`;
    },
  };
}

const SPECS: Record<string, Record<string, RowSpec>> = Object.fromEntries(
  Object.entries(ROWS).map(([name, props]) => [
    name,
    Object.fromEntries(Object.entries(props).map(([path, spec]) => [path, parseSpec(spec)])),
  ]),
);

export const rowSpec = (component: string, path: string): RowSpec | undefined =>
  SPECS[component]?.[path];

/** How a row prop is shown in the prompt, nested rows included. */
export function shownRows(component: string, path: string): string | null {
  const spec = rowSpec(component, path);
  return spec ? spec.shown((field) => shownRows(component, `${path}.${field}`)) : null;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

function expandRow(component: string, path: string, row: unknown): unknown {
  const spec = rowSpec(component, path);
  if (!spec) return row;
  let record: Record<string, unknown>;
  if (Array.isArray(row)) {
    record = {};
    // A trailing object holds the fields written by name.
    const extras =
      row.length > 0 && isRecord(row[row.length - 1])
        ? (row[row.length - 1] as Record<string, unknown>)
        : null;
    const values = extras ? row.slice(0, -1) : row;
    spec.pos.forEach((field, i) => {
      if (values[i] != null) record[field] = values[i];
    });
    if (extras) Object.assign(record, extras);
  } else if (typeof row === "string") {
    // A bare string is shorthand for a row with only its first field.
    record = { [spec.pos[0] ?? ""]: row };
  } else if (isRecord(row)) {
    record = row;
  } else {
    return row;
  }
  for (const field of Object.keys(record)) {
    if (rowSpec(component, `${path}.${field}`) && Array.isArray(record[field])) {
      record[field] = (record[field] as unknown[]).map((r) =>
        expandRow(component, `${path}.${field}`, r),
      );
    }
  }
  return record;
}

/** Chart rows depend on the chart type, and on `series` for the multi-series shapes. */
function chartFields(props: Record<string, unknown>): string[] | null {
  switch (String(props.type ?? "bar")) {
    case "scatter":
      return ["x", "y", "label", "group"];
    case "heatmap":
      return ["x", "y", "value"];
    case "treemap":
      return ["label", "value", "group"];
    case "sankey":
      return ["from", "to", "value"];
    case "calendar":
      return ["date", "value"];
    case "histogram":
      return null; // a flat list of numbers
    default: {
      const series = Array.isArray(props.series) ? props.series.map(String) : [];
      return ["label", ...(series.length ? series : ["value"])];
    }
  }
}

/**
 * Turns positional rows in a component's props into records, in place.
 * Runs on every parse, including on props that are still streaming in: a row
 * that has only half arrived becomes a record with only its first fields.
 */
export function expandRows(component: string, props: Record<string, unknown>): void {
  if (component === "Chart") {
    const fields = chartFields(props);
    if (fields && Array.isArray(props.data)) {
      props.data = props.data.map((row) =>
        Array.isArray(row)
          ? Object.fromEntries(fields.flatMap((f, i) => (row[i] == null ? [] : [[f, row[i]]])))
          : row,
      );
    }
    return;
  }
  const specs = SPECS[component];
  if (!specs) return;
  for (const prop of Object.keys(specs)) {
    if (prop.includes(".") || !Array.isArray(props[prop])) continue;
    props[prop] = (props[prop] as unknown[]).map((row) => expandRow(component, prop, row));
  }
}

/**
 * The reverse of expandRows, for tests and for measuring the saving: rewrites
 * records as positional rows wherever every key is one the spec knows.
 */
export function toPositional(component: string, path: string, row: unknown): unknown {
  const spec = rowSpec(component, path);
  if (!spec || !isRecord(row)) return row;
  const known = new Set([...spec.pos, ...spec.named]);
  if (Object.keys(row).some((k) => !known.has(k))) return row;
  const value = (field: string) => {
    const v = row[field];
    return rowSpec(component, `${path}.${field}`) && Array.isArray(v)
      ? v.map((r) => toPositional(component, `${path}.${field}`, r))
      : v;
  };
  const out: unknown[] = spec.pos.map((f) => (row[f] === undefined ? null : value(f)));
  while (out.length > 1 && out[out.length - 1] === null) out.pop();
  const extras = Object.fromEntries(
    spec.named.filter((f) => row[f] !== undefined).map((f) => [f, value(f)]),
  );
  if (Object.keys(extras).length) out.push(extras);
  // A row that ends in an object would be read as having named fields.
  return isRecord(out[out.length - 1]) && !Object.keys(extras).length ? row : out;
}

// ── Signatures ──────────────────────────────────────────────────────────────

export interface ExpressEntry {
  /**
   * The props, in the order worth writing them. `name=a|b` takes one of those
   * values (first is the default), `name!` is a switch, `name=[…]` is data, a
   * bare `rows:name` is replaced by that prop's row spec, and `>…` describes
   * the body.
   */
  sig: string;
  /** One line on when to use it and what is easy to get wrong. */
  brief: string;
}

export const EXPRESS: Record<string, ExpressEntry> = {
  // Layout
  Card: {
    sig: "title subtitle badge tone variant=surface|outline|filled collapsible! open=true >children",
    brief:
      "Groups related content under a title. outline when nested or side by side, filled for the one card that must stand out, collapsible (open={false} to start folded) for detail the reader may skip.",
  },
  Grid: {
    sig: 'cols=2|3|4|"2:1" gap=md|sm|lg >children',
    brief:
      "Columns that collapse on narrow screens: a row of Stat, Cards side by side. A ratio gives a main and a side column.",
  },
  Tabs: {
    sig: "variant=line|pills|segmented >Tab…",
    brief:
      "Alternative views where one at a time is enough. pills inside a Card, segmented for two or three short labels.",
  },
  Tab: { sig: "label >children", brief: "" },
  Accordion: {
    sig: "multiple! >Section…",
    brief:
      "Sections the reader opens as needed: a FAQ, per-file notes, long detail behind short headings.",
  },
  Section: { sig: "title badge tone open! >children", brief: "" },
  Divider: { sig: "label", brief: "A labelled rule between parts of a long reply. Rarely needed." },

  // Content
  Callout: {
    sig: "tone=info|success|warning|danger|neutral variant=soft|outline|solid title >children",
    brief:
      "The one thing the reader must not miss: a verdict, caveat, failure or risk. solid only for the most important message of the reply.",
  },
  Stat: {
    sig: "label value delta trend=up|down|flat tone hint spark=[numbers] variant=card|plain",
    brief:
      "A headline number; put several in a Grid. tone colours the delta by whether the change is good. plain inside a Card.",
  },
  Steps: {
    sig: "variant=vertical|horizontal|compact >Step…",
    brief:
      "An ordered plan, procedure, or record of what you did. horizontal for up to five short stages, compact for many steps.",
  },
  Step: { sig: "title status=pending|done|active|failed >detail", brief: "" },
  Timeline: {
    sig: "rows:items",
    brief:
      "Events at known times: an incident, a history, a log. Use Steps when the order matters but the times do not.",
  },
  KeyValue: {
    sig: "variant=rows|grid|inline rows:items",
    brief: "A few labelled facts. grid for four or more short ones, inline for one wrapping line.",
  },
  Checklist: {
    sig: "id tickable! rows:items",
    brief:
      "Items that each have a state. tickable makes it a list the reader ticks off themselves (shopping, packing), and needs an id to be changed later; group puts items under headings.",
  },
  Progress: {
    sig: "label value max=100 tone hint variant=bar|ring|segments",
    brief: "One completion figure. ring for a Grid, segments for a small count out of max.",
  },
  Badges: {
    sig: "variant=soft|outline|dot rows:items",
    brief: "Short tags or statuses. dot for lists of up, degraded, down.",
  },
  Quote: { sig: "source href >text", brief: "Someone else's words, with where they came from." },
  Image: {
    sig: "src alt caption width href",
    brief:
      'A picture to show: a screenshot or photo. src is an https URL you were given or found, never invented. width is a max in px. In a Table, a cell {"image":"https://…","alt":"…"} shows a preview.',
  },
  Compare: {
    sig: ">Option…",
    brief:
      "Two to four alternatives weighed by pros and cons. Give each Option a send to let the user pick one.",
  },
  Option: {
    sig: "title subtitle recommended! pros=[strings] cons=[strings] send >detail",
    brief: "",
  },
  Flow: {
    sig: "direction=row|column rows:items",
    brief:
      "A straight chain of stages joined by arrows; edge labels the arrow into an item. Use Graph for anything that branches.",
  },
  Board: {
    sig: "rows:columns",
    brief: "Items sorted into named columns: by status, severity or owner.",
  },
  Links: { sig: "rows:items", brief: "Sources and further reading. http(s) URLs only." },
  FileTree: {
    sig: "title rows:items",
    brief: "Files as a tree: what you changed, or how a project is laid out.",
  },

  // Everyday
  Picks: {
    sig: "title layout=cards|list rows:items",
    brief:
      "A shortlist of real things to choose between: products, places, films, books. icon is one emoji, rating is out of 5, badge marks a standout and why, send makes an item pickable. list for more than four.",
  },
  Rating: {
    sig: "title score max=5 count summary rows:breakdown",
    brief: "One score with the criteria behind it, each on the same scale.",
  },
  Recipe: {
    sig: "title servings time difficulty rows:ingredients rows:steps rows:nutrition",
    brief:
      'Something to cook. Keep qty a number or a fraction such as "1/2", with the unit separate, so the reader can rescale servings. A step with minutes gets a timer.',
  },
  Itinerary: {
    sig: 'title currency="$" rows:days',
    brief:
      "A trip or day out, stop by stop. Numeric cost values are added up per day and overall (0 is free).",
  },
  Planner: {
    sig: "title layout=columns|rows rows:days",
    brief:
      "A week of meals, workouts, study or chores, one block per day. rows for longer text; a day with no items shows its empty text.",
  },
  Event: {
    sig: "title start end location note url",
    brief:
      'One dated thing not to miss, with an add-to-calendar button. start is local time like "2026-12-24T18:30", or a bare date for all day.',
  },
  Weather: {
    sig: 'place unit="°C" now={temp, condition, feels, note} rows:days',
    brief:
      "Conditions and a forecast you looked up, never guessed. condition is sunny|partly|cloudy|rain|showers|storm|snow|fog|wind|clear-night; rain is the chance in percent.",
  },
  Budget: {
    sig: 'title currency="$" period income rows:items',
    brief:
      "Money split into parts, with shares and a total. income shows what is left over; limit caps an item and flags it when exceeded; group gathers items into categories.",
  },
  Draft: {
    sig: "kind=email|message|post|letter to subject revise=[strings] >text, literal",
    brief:
      "Text for the user to send as their own, with a copy button. revise offers one-click changes. Write the body exactly as it should be sent, with no formatting marks.",
  },
  Define: {
    sig: "term say kind rows:meanings synonyms=[strings] origin",
    brief:
      "A dictionary-style entry for a word, phrase, abbreviation or term. say is the pronunciation.",
  },

  // Tools
  Calculator: {
    sig: "title rows:inputs rows:outputs send submit",
    brief:
      "A what-if with live results; use it whenever the answer depends on numbers the user may want to change. An input with min and max is a slider, with options a set of buttons. Formulas use input names, + - * / ^ %, comparisons, a ? b : c, and min max round floor ceil abs sqrt pow log exp pmt(ratePerPeriod, periods, principal) fv(ratePerPeriod, periods, payment, start). An output with a name can be used by later outputs; primary marks the headline; decimals fixes the decimal places. send adds a button that reports the numbers to you.",
  },
  Quiz: {
    sig: "title rows:questions",
    brief:
      "Multiple choice, one question at a time, scored at the end. answer is the position of the right option, counting from 0.",
  },
  Flashcards: { sig: "title rows:cards", brief: "A deck to memorise: vocabulary, dates, terms." },
  Timer: {
    sig: "label minutes seconds",
    brief: "A countdown the reader starts. Recipe steps have their own.",
  },

  // Data
  Table: {
    sig: "columns=[strings] rows=[[cells]] caption variant=plain|striped|bordered dense! sortable! searchable! pageSize",
    brief:
      'Facts with several attributes each. A cell may be {"text":"…","tone":"…"} to show as a badge, or {"image":"https://…"} for a preview picture. sortable past eight rows; searchable and pageSize for long lists the reader looks things up in.',
  },
  Chart: {
    sig: "type=bar|column|line|area|donut|scatter|heatmap|radar|funnel|treemap|sankey|calendar|histogram title unit stacked! series=[names] xLabel yLabel bins data",
    brief:
      "data rows are [label, value], or [label, v1, v2…] in the order of series. scatter: [x, y, label?, group?]. heatmap: [x, y, value]. treemap: [label, value, group?]. sankey: [from, to, value]. calendar: [date, value]. histogram: a flat list of raw numbers. bar for long labels, column for short ordered ones, line or area over an ordered axis, donut for up to six parts, treemap for many or grouped parts, stacked to compare wholes, scatter for two measures, heatmap for two categories, radar for profiles on one scale, funnel for stages that lose volume, sankey for flows that split and merge.",
  },
  Gantt: {
    sig: "title unit rows:items",
    brief:
      "Spans on one axis: a trace or build (numbers in unit, nested with parent) or a schedule (dates, progress in percent, at for a milestone). duration may replace end; group colours related bars.",
  },
  Flame: {
    sig: "title unit variant=icicle|flame data={name, value, children}",
    brief: "Where time or size goes in a call tree. value is a frame total including its children.",
  },
  Quadrant: {
    sig: "title xLabel yLabel quadrants=[top-left, top-right, bottom-left, bottom-right] rows:items",
    brief:
      "Items placed by two judgements at once, such as effort against impact. x and y run from 0 to 1.",
  },

  // Diagram
  Graph: {
    sig: "title direction=down|right rows:nodes rows:edges",
    brief:
      "Things and their connections, laid out for you: an architecture, dependencies, states, a decision flow. A node only named in an edge is a plain box. cylinder is a store, diamond a decision, pill a start or end. right for pipelines, down for layers. Five to fifteen nodes with short labels.",
  },
  Sequence: {
    sig: "title numbered! actors=[names] rows:messages",
    brief:
      'Who says what to whom, in order. reply is a dashed return, async is fire-and-forget, from equal to to is a self-call. An aside is written {"note":"…","over":"Actor"} among the messages.',
  },
  Tree: {
    sig: "title direction=right|down depth data={label, note, tone, children}",
    brief:
      "A hierarchy the reader can fold; depth folds below that level to start. A child may be a plain string.",
  },
  Schema: {
    sig: "title rows:tables",
    brief: 'Tables or types with their fields. ref is "table.column" and draws the relation.',
  },

  // Code
  Code: {
    sig: "lang file lines! start=1 highlight=[line numbers] wrap! >code, literal",
    brief: "Any code or config longer than a few words. highlight the lines you are discussing.",
  },
  Diff: {
    sig: "file view=unified|split >unified diff, literal",
    brief: "A change you made or propose. Prefer it over two Code blocks.",
  },
  Terminal: { sig: "title >output, literal", brief: "Command output worth showing." },
  Json: {
    sig: "title depth=2 >JSON, literal",
    brief: "Data the reader will explore, as a collapsible tree.",
  },
  Walkthrough: {
    sig: "file lang start=1 rows:steps >code, literal",
    brief:
      'One piece of code explained in steps. lines is "12", "12-18" or "3, 9-11" in the numbering of the gutter.',
  },
  Canvas: {
    sig: "title height >HTML, literal",
    brief:
      'Sandboxed HTML, SVG, CSS and JS for a visual no component covers. No external resources. Style with var(--bg) --surface --border --text --muted --accent --success --warning --danger --font --mono. It is shown in light and dark, so never mix: take both text and background colours from these, or fix both; mosaic.send("…") sends a message as the user.',
  },

  // Interactive
  Choices: {
    sig: "prompt multi! variant=list|cards|chips >Choice…",
    brief:
      "Ask the user to decide; a click sends that choice. cards for two to four weighty options, chips for many short ones.",
  },
  Choice: { sig: "label description send recommended!", brief: "" },
  Actions: {
    sig: "align=start|end|between layout=row|stack >Button…",
    brief: "Suggested next moves as buttons. At most one primary; danger for destructive ones.",
  },
  Button: { sig: "label send variant=secondary|primary|danger|ghost", brief: "" },
  Confirm: {
    sig: "title tone=warning|danger|info confirm cancel send cancelSend >what will happen",
    brief:
      "A yes/no gate before something consequential or irreversible. confirm and cancel are the button labels.",
  },
  Form: {
    sig: "title submit columns=1|2 send >Field…",
    brief: "Collects several inputs at once; submitting sends send plus the values.",
  },
  Field: {
    sig: "name label type=text|textarea|number|select|radio|checkboxes|toggle|slider|date options=[strings] default min max step placeholder hint required!",
    brief: "",
  },
  Update: {
    sig: "id",
    brief:
      "Changes a component you showed earlier: write only the props that change; they replace the earlier ones. Give a component an id first if you may change it, or if the reader will set its state (ticks, form values): you are told what they changed.",
  },
  NewComponent: {
    sig: "name props brief example={…} >HTML, literal",
    brief:
      'Proposes a visual worth using again as a named component of this project, when the user asks for one or you drew a Canvas worth keeping. name is PascalCase; props lists its props the way this list does; brief says when to use it; example is sample props for the preview. The body is plain HTML with no Canvas tag around it, such as <div id="root"></div><script>const { title } = window.props; …</script>; it draws everything, its title included, from window.props (the tag\'s props as a JSON object). The user approves it on the card: do not write the new tag until you are told it was approved.',
  },
};

/** One component as the express prompt lists it: `<Budget title currency="$" items=[label, amount, group?, limit?] />`. */
export function signature(component: string): string {
  const sig = EXPRESS[component]?.sig ?? "";
  const gt = sig.indexOf(">");
  const body = gt === -1 ? null : sig.slice(gt + 1);
  // Split on spaces, but not on the ones inside [ ] or { }.
  const props = (gt === -1 ? sig : sig.slice(0, gt))
    .trim()
    .split(/\s+(?![^[{]*[\]}])/)
    .filter(Boolean)
    .map((p: string) =>
      p.startsWith("rows:") ? `${p.slice(5)}=${shownRows(component, p.slice(5))}` : p,
    );
  const open = [`<${component}`, ...props].join(" ");
  return body ? `${open}>${body}</${component}>` : `${open} />`;
}
