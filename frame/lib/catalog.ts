/**
 * The generative UI component catalog.
 *
 * This is the single source of truth for which tags exist. The server turns it
 * into the system prompt the agent sees, the parser uses it to decide what is a
 * component tag vs. plain prose, and the client registry maps each name to a
 * React component. Adding a component = one entry here + one renderer in
 * src/genui/registry.tsx (+ a sample in src/genui/samples.ts for the gallery).
 *
 * Variants are props with a closed set of values, written a|b|c in `usage`.
 * The first value listed is the default.
 */

export type CatalogGroup =
  | "Layout"
  | "Content"
  | "Everyday"
  | "Tools"
  | "Data"
  | "Diagram"
  | "Code"
  | "Interactive";

export interface CatalogEntry {
  name: string;
  group: CatalogGroup;
  /** How the tag is written — shown to the model verbatim. */
  usage: string;
  /** When to reach for it — shown to the model verbatim. */
  doc: string;
  /** Raw tags take their body literally up to the closing tag (like <script>). */
  raw?: boolean;
  /** Only valid as a child of another component. */
  childOf?: string;
}

export const CATALOG: CatalogEntry[] = [
  // ── Layout ────────────────────────────────────────────────────────────────
  {
    name: "Card",
    group: "Layout",
    usage:
      '<Card title="…" subtitle="…" badge="…" tone="neutral|info|success|warning|danger" variant="surface|outline|filled" collapsible open={true}>…</Card>',
    doc: "A titled surface that groups related content. Children can be prose or any components. `outline` is lighter (use when nesting or when several cards sit side by side), `filled` is heavier (one card that should stand out). `collapsible` lets the reader fold away secondary detail; add open={false} to start folded.",
  },
  {
    name: "Grid",
    group: "Layout",
    usage:
      '<Grid cols={2|3|4} gap="md|sm|lg">…</Grid>  — or unequal columns: <Grid cols="2:1">…</Grid>',
    doc: 'Lays children out in columns (collapses on narrow screens). Use for Stat rows and side-by-side Cards. A ratio such as "2:1" or "1:1:2" gives a main column and a side column.',
  },
  {
    name: "Tabs",
    group: "Layout",
    usage:
      '<Tabs variant="line|pills|segmented"><Tab label="…">…</Tab><Tab label="…">…</Tab></Tabs>',
    doc: "Alternative views of the same thing (before/after, per-platform instructions) where only one is needed at a time. `pills` has no frame and suits tabs nested inside a Card; `segmented` suits two or three short labels.",
  },
  {
    name: "Tab",
    group: "Layout",
    usage: '<Tab label="…">…</Tab>',
    doc: "One pane of Tabs.",
    childOf: "Tabs",
  },
  {
    name: "Accordion",
    group: "Layout",
    usage:
      '<Accordion multiple><Section title="…" badge="…" tone="neutral|info|success|warning|danger" open>…</Section>…</Accordion>',
    doc: "Several sections the reader opens as needed (a FAQ, per-file notes, long details behind short headings). Unlike Tabs, sections can be scanned as a list and, with `multiple`, opened together.",
  },
  {
    name: "Section",
    group: "Layout",
    usage: '<Section title="…" badge="…" tone="…" open>…</Section>',
    doc: "One fold of an Accordion. `open` starts it expanded.",
    childOf: "Accordion",
  },
  {
    name: "Divider",
    group: "Layout",
    usage: '<Divider label="…" />',
    doc: "A labelled rule between two parts of a long reply. Use sparingly; most replies need none.",
  },

  // ── Content ───────────────────────────────────────────────────────────────
  {
    name: "Callout",
    group: "Content",
    usage:
      '<Callout tone="info|success|warning|danger|neutral" variant="soft|outline|solid" title="…">…</Callout>',
    doc: "One thing the reader must not miss: the verdict, a caveat, a failure, a risk. `solid` is for the single most important message of the reply (data loss, a blocked deploy); `outline` is for a quiet aside.",
  },
  {
    name: "Stat",
    group: "Content",
    usage:
      '<Stat label="…" value="…" delta="+4%" trend="up|down|flat" tone="neutral|success|warning|danger" hint="…" spark={[12,14,13,18,21]} variant="card|plain" />',
    doc: "A headline number. Put several in a Grid. `tone` colours the delta by whether the change is good, `trend` adds an arrow, `spark` draws a small trend line from recent values. `plain` drops the frame, for stats inside a Card.",
  },
  {
    name: "Steps",
    group: "Content",
    usage:
      '<Steps variant="vertical|horizontal|compact"><Step title="…" status="done|active|pending|failed">optional detail</Step>…</Steps>',
    doc: "An ordered sequence: a plan, a procedure, or a record of what you did. `horizontal` is a stage tracker for up to five short steps; `compact` is a dense list for many steps with little detail.",
  },
  {
    name: "Step",
    group: "Content",
    usage: '<Step title="…" status="done|active|pending|failed">…</Step>',
    doc: "One step of Steps.",
    childOf: "Steps",
  },
  {
    name: "Timeline",
    group: "Content",
    usage:
      '<Timeline items={[{"time":"09:14","title":"…","detail":"…","tone":"neutral|info|success|warning|danger"}]} />',
    doc: "Events that happened at known times: an incident, a deploy history, a git log. Use Steps instead when the order matters but the times do not.",
  },
  {
    name: "KeyValue",
    group: "Content",
    usage: '<KeyValue variant="rows|grid|inline" items={[{"key":"Runtime","value":"Node 22"}]} />',
    doc: "A short list of labelled facts (config, metadata, environment). `grid` puts each value under its label in columns, for four or more short facts; `inline` is a single wrapping line of pairs.",
  },
  {
    name: "Checklist",
    group: "Content",
    usage:
      '<Checklist id="…" tickable items={[{"label":"…","status":"done|todo|failed|skipped|active","note":"…","group":"…"}]} />',
    doc: 'Unordered items that each have a state (requirements, test cases, review points). `"done":true` is accepted in place of status. With `tickable` it is a list the reader ticks off themselves: a shopping list, a packing list, things to do before a trip. `group` puts items under headings (by aisle, by room, by day).',
  },
  {
    name: "Progress",
    group: "Content",
    usage:
      '<Progress label="…" value={72} max={100} tone="neutral|success|warning|danger" hint="…" variant="bar|ring|segments" />',
    doc: "A single completion or coverage figure. `ring` is a compact dial for a Grid; `segments` shows a small count out of `max` (3 of 5 checks) as discrete blocks.",
  },
  {
    name: "Badges",
    group: "Content",
    usage:
      '<Badges variant="soft|outline|dot" items={["TypeScript",{"text":"breaking","tone":"danger"}]} />',
    doc: "A row of short labels: tags, versions, statuses, affected areas. `dot` is for status lists (service up / degraded / down).",
  },
  {
    name: "Quote",
    group: "Content",
    usage: '<Quote source="…" href="https://…">…</Quote>',
    doc: "Text quoted from somewhere else (documentation, an error message from a human, a commit message), with where it came from.",
  },
  {
    name: "Image",
    group: "Content",
    usage: '<Image src="https://…" alt="…" caption="…" width={320} href="https://…" />',
    doc: 'A picture the reader should see: a screenshot, a product photo, a diagram that already exists as an image. `src` is an https URL (or a data:image URI); never invent one. `width` is a maximum in pixels (default: the full width). `href` makes it a link. Put several in a Grid to show them side by side; to show one next to each row of facts, put {"image":"https://…"} in a Table cell instead.',
  },
  {
    name: "Compare",
    group: "Content",
    usage:
      '<Compare><Option title="…" subtitle="…" recommended pros={["…"]} cons={["…"]} send="what to tell you if chosen">optional detail</Option>…</Compare>',
    doc: "Two to four alternatives weighed side by side with their pros and cons. Give each Option a `send` when you want the user to pick one; leave it off for a comparison that is only informative. Use Choices instead when the options need no pros and cons.",
  },
  {
    name: "Option",
    group: "Content",
    usage:
      '<Option title="…" subtitle="…" recommended pros={["…"]} cons={["…"]} send="…">…</Option>',
    doc: "One alternative of Compare.",
    childOf: "Compare",
  },
  {
    name: "Flow",
    group: "Content",
    usage:
      '<Flow direction="row|column" items={[{"label":"Browser"},{"label":"API","note":"rate limited","tone":"warning","edge":"POST /orders"},"Postgres"]} />',
    doc: "A linear chain of boxes joined by arrows: a request path, a pipeline, a data flow. `edge` labels the arrow leading into that item. For anything that branches, merges or loops use Graph.",
  },
  {
    name: "Board",
    group: "Content",
    usage:
      '<Board columns={[{"title":"To do","items":["Plain card",{"title":"…","note":"…","tag":"…","tone":"warning"}]},{"title":"Done","tone":"success","items":[]}]} />',
    doc: "Items sorted into named columns: work by status, findings by severity, tasks by owner.",
  },
  {
    name: "Links",
    group: "Content",
    usage: '<Links items={[{"title":"…","url":"https://…","description":"…"}]} />',
    doc: "References the reader may want to open: sources you used, docs, related issues. Only http(s) URLs.",
  },
  {
    name: "FileTree",
    group: "Content",
    usage:
      '<FileTree title="…" items={[{"path":"src/app.ts","status":"added|modified|deleted|renamed","note":"…"}]} />',
    doc: "A set of files as a tree: what you changed, or how a project is laid out.",
  },

  // ── Everyday ──────────────────────────────────────────────────────────────
  {
    name: "Picks",
    group: "Everyday",
    usage:
      '<Picks title="…" layout="cards|list" items={[{"title":"…","subtitle":"…","icon":"🎧","badge":"Best overall","rating":4.6,"reviews":"2,300 reviews","price":"$249","tags":["30 h battery","USB-C"],"note":"…","url":"https://…","send":"what to tell you if chosen","action":"Choose this"}]} />',
    doc: "A shortlist of real things to choose between: products, restaurants, hotels, films, books, apps, gifts. `icon` is a single emoji, `rating` is out of 5, `badge` marks the one or two that stand out and why. Give an item a `send` when picking it should continue the conversation. `list` suits more than four items. Use Compare when the choice turns on trade-offs rather than on the items themselves.",
  },
  {
    name: "Rating",
    group: "Everyday",
    usage:
      '<Rating title="…" score={4.3} max={5} count="1,204 reviews" summary="…" breakdown={[{"label":"Battery life","value":4.8},{"label":"Comfort","value":3.9}]} />',
    doc: "A verdict as one score with the criteria behind it: how good a product, place or option is and why. `breakdown` scores each criterion on the same scale; it can instead hold a count per star level.",
  },
  {
    name: "Recipe",
    group: "Everyday",
    usage:
      '<Recipe title="…" servings={4} time="35 min" difficulty="easy" ingredients={[{"qty":400,"unit":"g","item":"spaghetti"},{"qty":"1/2","unit":"cup","item":"grated pecorino","note":"plus extra to serve","group":"Sauce"},{"item":"black pepper"}]} steps={[{"text":"Boil the pasta until just tender.","minutes":10},"Toss with the sauce off the heat."]} nutrition={[{"label":"kcal","value":"520"}]} />',
    doc: 'Something to cook or mix. Keep `qty` a number (or a fraction such as "1/2") with the unit separate, so the reader can change the servings and have every amount rescaled. A step with `minutes` gets a timer. Ingredients and steps can be ticked off as the reader goes.',
  },
  {
    name: "Itinerary",
    group: "Everyday",
    usage:
      '<Itinerary title="…" currency="$" days={[{"label":"Day 1","date":"2026-05-02","title":"Old town","stops":[{"time":"09:00","title":"…","kind":"sight|food|activity|transit|stay|shop|nature|other","place":"…","duration":"2 h","note":"…","cost":18}]}]} />',
    doc: "A trip or a day out, stop by stop: where to be when, how long it takes and roughly what it costs. Numeric `cost` values are added up per day and for the whole trip (use 0 for free). Use Planner for a routine that repeats and Timeline for things that already happened.",
  },
  {
    name: "Planner",
    group: "Everyday",
    usage:
      '<Planner title="…" layout="columns|rows" days={[{"day":"Mon","title":"Legs","items":[{"time":"07:00","title":"Squats","note":"3 × 10","tag":"strength","tone":"neutral|info|success|warning|danger"},"Stretch"]},{"day":"Tue","items":[],"empty":"Rest day"}]} />',
    doc: "A week, or any run of days, with what goes in each: a meal plan, a workout split, a study schedule, a chore rota, a timetable. `rows` suits items with longer text. A day with no items shows its `empty` text.",
  },
  {
    name: "Event",
    group: "Everyday",
    usage:
      '<Event title="…" start="2026-12-24T18:30" end="2026-12-24T21:00" location="…" note="…" url="https://…" />',
    doc: 'One dated thing the reader should not miss: an appointment, a deadline, a booking, a match, a launch. Shows how far away it is and offers to add it to their calendar. Leave the time off (`start="2026-12-24"`) for an all-day event. Times are the reader\'s local time unless you include an offset.',
  },
  {
    name: "Weather",
    group: "Everyday",
    usage:
      '<Weather place="Lisbon" unit="°C" now={{"temp":21,"condition":"sunny|partly|cloudy|rain|showers|storm|snow|fog|wind|clear-night","feels":22,"note":"Light breeze"}} days={[{"day":"Sat","high":23,"low":15,"condition":"partly","rain":10}]} />',
    doc: "Current conditions and a forecast you looked up. `rain` is the chance of rain in percent. Either `now` or `days` may be left out. Never fill it with guessed values.",
  },
  {
    name: "Budget",
    group: "Everyday",
    usage:
      '<Budget title="…" currency="$" period="month" income={4200} items={[{"label":"Rent","amount":1450,"group":"Needs"},{"label":"Eating out","amount":310,"limit":250,"group":"Wants"}]} />',
    doc: "Where money goes: a monthly budget, the cost of a trip or a project, a bill split into its parts. Shows each item's share and the total; with `income`, what is left over. `limit` is the cap for an item and flags it when the amount goes over. `group` gathers items into a few categories.",
  },
  {
    name: "Draft",
    group: "Everyday",
    usage:
      '<Draft kind="email|message|post|letter" to="…" subject="…" revise={["Shorter","Warmer","More formal"]}>\n…the text, written literally…\n</Draft>',
    doc: "Text you wrote for the user to send or post as their own: an email, a reply, a cover letter, a caption. It is set apart from your own words and has a copy button. `revise` offers one-click changes (each sends that request back to you). Write the body exactly as it should be sent, with no formatting marks.",
    raw: true,
  },
  {
    name: "Define",
    group: "Everyday",
    usage:
      '<Define term="ephemeral" say="ih-FEM-er-uhl" kind="adjective" meanings={[{"text":"Lasting for a very short time.","example":"The ephemeral beauty of cherry blossom."}]} synonyms={["fleeting","short-lived"]} origin="…" />',
    doc: "What a word, phrase or term means: a dictionary-style entry with pronunciation, numbered meanings and examples. Also suits jargon, an abbreviation or a foreign phrase.",
  },

  // ── Tools ─────────────────────────────────────────────────────────────────
  {
    name: "Calculator",
    group: "Tools",
    usage:
      '<Calculator title="…" inputs={[{"name":"price","label":"Home price","value":400000,"min":100000,"max":900000,"step":5000,"unit":"$"},{"name":"rate","label":"Interest rate","value":6.5,"min":2,"max":10,"step":0.05,"unit":"%"},{"name":"years","label":"Term","value":30,"options":[15,20,30],"unit":"years"}]} outputs={[{"name":"monthly","label":"Monthly payment","formula":"pmt(rate/100/12, years*12, price)","unit":"$","primary":true},{"label":"Total interest","formula":"monthly*years*12 - price","unit":"$"}]} send="…" submit="Use these numbers" />',
    doc: "A what-if the reader can play with: a loan, savings growth, a tip split, unit prices, running costs. Inputs become sliders (with `min` and `max`), number boxes, or buttons (with `options`); outputs recompute from their `formula` as the inputs change. Formulas use input names, + - * / ^ %, comparisons, `a ? b : c`, and min, max, round, floor, ceil, abs, sqrt, pow, log, exp, pmt(ratePerPeriod, periods, principal), fv(ratePerPeriod, periods, paymentPerPeriod, startAmount). An output with a `name` can be used by later outputs, and `decimals` fixes how many decimal places it shows. Use it whenever the answer depends on numbers the user may want to change; with `send`, a button reports their numbers back to you.",
  },
  {
    name: "Quiz",
    group: "Tools",
    usage:
      '<Quiz title="…" questions={[{"q":"…","options":["…","…","…"],"answer":1,"explain":"why that is right"}]} />',
    doc: "Multiple-choice questions the reader answers one at a time, with the explanation shown after each and a score at the end. `answer` is the position of the right option, counting from 0. For practice, revision, or checking that an explanation landed. The reader can send what they missed back to you.",
  },
  {
    name: "Flashcards",
    group: "Tools",
    usage: '<Flashcards title="…" cards={[{"front":"…","back":"…","hint":"…"}]} />',
    doc: "A deck to memorise from: vocabulary, dates, formulas, terms and definitions. The reader flips each card and sorts it into known or again-later until none are left.",
  },
  {
    name: "Timer",
    group: "Tools",
    usage: '<Timer label="…" minutes={4} seconds={30} />',
    doc: "A countdown the reader starts themselves, with a sound at the end: steeping, resting, a work sprint, a plank. Steps inside a Recipe have their own timers.",
  },

  // ── Data ──────────────────────────────────────────────────────────────────
  {
    name: "Table",
    group: "Data",
    usage:
      '<Table variant="plain|striped|bordered" dense sortable searchable pageSize={10} columns={["Name","Size"]} rows={[["main.js","120 kB"],["vendor.js","310 kB"]]} caption="…" />',
    doc: 'Facts with two or more attributes each. Cells are strings or numbers; strings may use inline formatting. A cell can also be {"text":"…","tone":"success"} to render as a badge, or {"image":"https://…","alt":"…"} to show a small preview picture. Add `sortable` when there are more than about eight rows, `dense` for long reference tables, `striped` for wide ones. For a long list the reader will look things up in (dependencies, routes, test cases), add `searchable` for a filter box and `pageSize` to show it a page at a time.',
  },
  {
    name: "Chart",
    group: "Data",
    usage:
      '<Chart type="bar|column|line|area|donut|scatter|heatmap|radar|funnel|treemap|sankey|calendar|histogram" title="…" unit="ms" stacked data={[{"label":"Mon","value":12}]} />' +
      '\n— multi-series (bar, column, line, area, radar): series={["p50","p99"]} data={[{"label":"Mon","p50":12,"p99":40}]}' +
      '\n— scatter: data={[{"x":1.2,"y":40,"label":"…","group":"…"}]} xLabel="…" yLabel="…"' +
      '\n— heatmap: data={[{"x":"Mon","y":"09:00","value":12}]}' +
      '\n— treemap: data={[{"label":"react-dom","value":130,"group":"vendor"}]}' +
      '\n— sankey: data={[{"from":"Visits","to":"Sign-ups","value":420}]}' +
      '\n— calendar: data={[{"date":"2026-03-14","value":5}]}' +
      "\n— histogram: data={[112,98,143,…raw values…]} bins={12}",
    doc: "Quantities compared across categories (bar for long labels, column for short ordered ones), over an ordered axis (line/area), as parts of a whole (donut for up to about six parts, treemap for many parts or parts in groups, `stacked` bar/column when comparing wholes), as a relationship between two measures (scatter), across two categorical dimensions (heatmap), as profiles over three or more axes that share one scale (radar), through stages that each lose some volume (funnel), as volumes splitting and merging between stages (sankey), per day over weeks or months (calendar), or as the shape of a set of raw measurements (histogram).",
  },
  {
    name: "Gantt",
    group: "Data",
    usage:
      '<Gantt title="…" unit="ms" items={[{"label":"DNS","start":0,"end":24},{"label":"TLS","start":24,"end":90,"group":"network","parent":"DNS","tone":"neutral|success|warning|danger"}]} />' +
      '\n— a schedule uses dates: items={[{"label":"Design","start":"2026-03-02","end":"2026-03-13","progress":60},{"label":"Launch","at":"2026-04-01"}]}',
    doc: "Things that each take time, on one shared axis: a request trace or build broken into spans (numeric `start`/`end` in `unit`, nested with `parent`), or a project schedule (dates, optional `progress` percent, `at` for a milestone). `group` colours related bars alike; `duration` may replace `end`. Use Timeline for moments with no length.",
  },
  {
    name: "Flame",
    group: "Data",
    usage:
      '<Flame title="…" unit="ms" variant="icicle|flame" data={{"name":"handleRequest","value":480,"children":[{"name":"parseBody","value":60},{"name":"render","value":310,"children":[{"name":"serialize","value":190}]}]}} />',
    doc: "Where time (or memory, or bytes) goes in a call tree: a CPU profile, a slow test, nested build steps. `value` is the total for a frame including its children; leave it off a parent to use the sum. The reader can click a frame to zoom in. `icicle` puts the root on top, `flame` at the bottom.",
  },
  {
    name: "Quadrant",
    group: "Data",
    usage:
      '<Quadrant title="…" xLabel="Effort" yLabel="Impact" quadrants={["Quick wins","Big bets","Fill-ins","Avoid"]} items={[{"label":"Cache tokens","x":0.2,"y":0.8,"note":"…","tone":"neutral|info|success|warning|danger"}]} />',
    doc: "Items placed by two judgements at once: effort against impact, likelihood against severity, usage against complexity. x and y run 0 to 1 (or all 0 to 10, or all 0 to 100). `quadrants` names the four areas in reading order: top-left, top-right, bottom-left, bottom-right.",
  },

  // ── Diagram ───────────────────────────────────────────────────────────────
  {
    name: "Graph",
    group: "Diagram",
    usage:
      '<Graph title="…" direction="down|right" nodes={[{"id":"api","label":"API","note":"Node 22","shape":"box|pill|diamond|cylinder","tone":"neutral|info|success|warning|danger","group":"Backend"}]} edges={[{"from":"web","to":"api","label":"REST","style":"solid|dashed"}]} />',
    doc: "Things and the connections between them, laid out automatically: an architecture, a dependency graph, a state machine, a branching pipeline, a decision flow. Give every node a short `id` and connect them in `edges`; a node only named in an edge is drawn as a plain box, so `nodes` can list just the ones that need a label, note, shape or tone. `cylinder` is a data store, `diamond` a decision, `pill` a start or end. `group` gives related nodes the same colour dot, with a legend. `tone` marks state (the failing service, the changed module). Cycles and self-loops are fine. Use `right` for pipelines, `down` for hierarchies and layers.",
  },
  {
    name: "Sequence",
    group: "Diagram",
    usage:
      '<Sequence title="…" numbered actors={["Browser","API","Postgres"]} messages={[{"from":"Browser","to":"API","text":"POST /login"},{"from":"API","to":"Postgres","text":"SELECT user"},{"from":"Postgres","to":"API","text":"row","kind":"call|reply|async"},{"note":"Token cached for 15 min","over":"API"},{"from":"API","to":"API","text":"sign JWT","tone":"neutral|info|success|warning|danger"}]} />',
    doc: 'Who says what to whom, in order: a request across services, an auth handshake, a race between two callers. `reply` draws a dashed return, `async` an open arrowhead for fire-and-forget. A message to the sender itself is a self-call. `note` puts an aside over one actor, or over a span with "over":["API","Postgres"]. `tone` marks the message that fails or matters. Use Graph when the structure matters more than the order.',
  },
  {
    name: "Tree",
    group: "Diagram",
    usage:
      '<Tree title="…" direction="right|down" depth={3} data={{"label":"App","children":[{"label":"Router","note":"lazy","tone":"neutral|info|success|warning|danger","children":[{"label":"Checkout"},"Reports"]}]}} />',
    doc: "A hierarchy drawn as connected nodes: a component tree, a call tree, a class hierarchy, a decision tree, an org chart. The reader can fold any branch; `depth` folds everything below that many levels to begin with. `down` suits shallow, wide trees; `right` suits deep ones and long labels. Use FileTree for files and Flame when the nodes have a cost.",
  },
  {
    name: "Schema",
    group: "Diagram",
    usage:
      '<Schema title="…" tables={[{"name":"users","columns":[{"name":"id","type":"uuid","key":"pk"},{"name":"email","type":"text","note":"unique"}]},{"name":"orders","columns":[{"name":"id","type":"uuid","key":"pk"},{"name":"user_id","type":"uuid","ref":"users.id"}]}]} />',
    doc: 'Database tables (or types, or API resources) with their fields and how they reference each other. A column with "ref":"table.column" is a foreign key and gets a line to the column it points at. Use it when explaining a data model, a migration, or a query that joins several tables.',
  },

  // ── Code ──────────────────────────────────────────────────────────────────
  {
    name: "Code",
    group: "Code",
    usage:
      '<Code lang="ts" file="src/app.ts" lines start={41} highlight={[43,44]} wrap>\n…code, written literally…\n</Code>',
    doc: "Any code or config longer than a few words. All props are optional. `lines` shows line numbers (from `start`, default 1); `highlight` marks the lines you are talking about; `wrap` wraps long lines instead of scrolling.",
    raw: true,
  },
  {
    name: "Diff",
    group: "Code",
    usage:
      '<Diff file="src/app.ts" view="unified|split">\n@@ -1,3 +1,4 @@\n context\n-removed\n+added\n</Diff>',
    doc: "A change, in unified diff format. Prefer this over two Code blocks when showing before/after. `split` puts old and new side by side, which reads better when lines are rewritten rather than added.",
    raw: true,
  },
  {
    name: "Terminal",
    group: "Code",
    usage: '<Terminal title="npm test">\n…output, written literally…\n</Terminal>',
    doc: "Command output or a shell session worth showing.",
    raw: true,
  },
  {
    name: "Json",
    group: "Code",
    usage: '<Json title="…" depth={2}>\n{"any": ["JSON", "value"]}\n</Json>',
    doc: "Structured data the reader will want to explore: an API response, a parsed config, a log record. Renders as a collapsible tree, expanded to `depth` levels. Use Code for JSON that should be read top to bottom or copied.",
    raw: true,
  },
  {
    name: "Walkthrough",
    group: "Code",
    usage:
      '<Walkthrough file="src/session.ts" lang="ts" start={1} steps={[{"lines":"3-5","title":"…","text":"…"},{"lines":"9","title":"…","text":"…"}]}>\n…code, written literally…\n</Walkthrough>',
    doc: 'One piece of code explained in several steps, each pointing at the lines it is about. The reader steps through and the code scrolls to match. Use it to explain how a function works or to review a longer change; use Code with `highlight` when there is only one thing to point at. `lines` is in the same numbering as the gutter ("12", "12-18", or "3, 9-11").',
    raw: true,
  },
  {
    name: "Canvas",
    group: "Code",
    usage: '<Canvas title="…" height={320}>\n…self-contained HTML/SVG/CSS/JS…\n</Canvas>',
    doc: 'A sandboxed frame for bespoke visuals no component covers: layout mock-ups, illustrations, animations, small interactive demos. Prefer Graph, Sequence, Tree or Schema for diagrams. No external resources. Theme CSS variables are available (--bg, --surface, --border, --text, --muted, --accent, --success, --warning, --danger, --font, --mono), and `mosaic.send("…")` sends a message to you as the user.',
    raw: true,
  },

  // ── Interactive ───────────────────────────────────────────────────────────
  {
    name: "Choices",
    group: "Interactive",
    usage:
      '<Choices prompt="…" multi={false} variant="list|cards|chips"><Choice label="…" description="…" send="what to tell you if picked" recommended />…</Choices>',
    doc: "Ask the user to decide. Clicking a choice sends its `send` text (or its label) to you as their next message. With multi, the user ticks several and confirms. `cards` lays two to four weighty options side by side; `chips` is for many short options with no descriptions.",
  },
  {
    name: "Choice",
    group: "Interactive",
    usage: '<Choice label="…" description="…" send="…" recommended />',
    doc: "One option of Choices.",
    childOf: "Choices",
  },
  {
    name: "Actions",
    group: "Interactive",
    usage:
      '<Actions align="start|end|between" layout="row|stack"><Button label="…" send="…" variant="secondary|primary|danger|ghost" />…</Actions>',
    doc: "Suggested next moves, as buttons. Clicking sends the `send` text to you as the user's next message. At most one primary button; `danger` for destructive moves; `ghost` for low-priority ones.",
  },
  {
    name: "Button",
    group: "Interactive",
    usage: '<Button label="…" send="…" variant="secondary|primary|danger|ghost" />',
    doc: "One button of Actions.",
    childOf: "Actions",
  },
  {
    name: "Confirm",
    group: "Interactive",
    usage:
      '<Confirm title="…" tone="warning|danger|info" confirm="Delete them" cancel="Keep them" send="what to tell you if confirmed" cancelSend="what to tell you if declined">what exactly will happen</Confirm>',
    doc: "A yes/no gate before something consequential or irreversible that you are about to do. State exactly what will happen in the body. Use Choices when there are more than two ways forward.",
  },
  {
    name: "Form",
    group: "Interactive",
    usage:
      '<Form title="…" submit="Create" columns={1|2} send="Scaffold the component with these settings:"><Field name="name" label="Name" type="text" placeholder="…" required /><Field name="style" label="Styling" type="select" options={["CSS modules","Tailwind"]} default="Tailwind" /></Form>',
    doc: "Collect several inputs at once. On submit, the `send` text plus the filled-in values are sent to you as the user's next message.",
  },
  {
    name: "Field",
    group: "Interactive",
    usage:
      '<Field name="…" label="…" type="text|textarea|number|select|radio|checkboxes|toggle|slider|date" options={[…]} default={…} min={0} max={100} step={1} placeholder="…" hint="…" required />',
    doc: "One input of Form. `select` picks one of a few short options, `radio` one of several longer ones, `checkboxes` any number of them.",
    childOf: "Form",
  },
  {
    name: "Update",
    group: "Interactive",
    usage: '<Update id="…" items={[…]} />  — any props of the component being changed',
    doc: 'Changes a component you showed earlier in this conversation instead of writing the whole reply again. Give that component an `id` first (<Checklist id="pack" …>), then write <Update id="pack" …> with only the props that change; they replace the earlier ones. Give an `id` to any component you may change, or whose state (ticks, form values, slider positions) the user will set: you are told what they changed with their next message.',
  },
  {
    name: "NewComponent",
    group: "Interactive",
    usage:
      '<NewComponent name="SeatMap" props="title seats=[name, status]" brief="When to use it." example={{"title":"…","seats":[["Kim","coming"]]}}>\n…Canvas HTML that reads window.props…\n</NewComponent>',
    doc: "Proposes a Canvas worth using again as a named component of this project. The body is Canvas HTML that draws everything, its title included, from `window.props` (the tag's props as a JSON object). `example` holds sample props for the preview. The user approves it on the card; until you are told it was approved, its tag does not exist.",
    raw: true,
  },
];

export const CATALOG_GROUPS: CatalogGroup[] = [
  "Layout",
  "Content",
  "Everyday",
  "Tools",
  "Data",
  "Diagram",
  "Code",
  "Interactive",
];
export const CATALOG_NAMES: ReadonlySet<string> = new Set(CATALOG.map((c) => c.name));
export const RAW_TAGS: ReadonlySet<string> = new Set(
  CATALOG.filter((c) => c.raw).map((c) => c.name),
);
