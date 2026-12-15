// @ts-nocheck -- Mosaic gallery fixtures, copied verbatim; used by catalog-coverage.test.ts.
/**
 * One live example per variant of every catalog component, written exactly as
 * a model would write it. The gallery's Catalog view renders these through the
 * real parser, and tests/catalog.test.ts checks that every component has one.
 */

export interface Sample {
  /** What this example demonstrates, e.g. `variant="pills"`. */
  label: string;
  source: string;
}

const LATENCY = `[{"label":"Mon","p50":182,"p95":640},{"label":"Tue","p50":176,"p95":612},{"label":"Wed","p50":171,"p95":598},{"label":"Thu","p50":149,"p95":470},{"label":"Fri","p50":144,"p95":431}]`;
const BUNDLE = `[{"label":"main","app":142,"vendor":196},{"label":"checkout","app":61,"vendor":27},{"label":"reports","app":48,"vendor":79},{"label":"admin","app":33,"vendor":12}]`;

// Longer datasets are generated so the file stays readable; the result is what a model would write out in full.
const ACTIVITY = JSON.stringify(
  Array.from({ length: 98 }, (_, i) => ({
    date: new Date(Date.UTC(2026, 7, 31) + i * 864e5).toISOString().slice(0, 10),
    value: i % 7 > 4 ? (i * 3) % 2 : 1 + ((i * 7 + 3) % 9) + (i > 70 ? 4 : 0),
  })).filter((d) => d.value > 0),
);
const DURATIONS = JSON.stringify(
  Array.from({ length: 90 }, (_, i) =>
    Math.round(95 + 70 * Math.abs(Math.sin(i * 1.7)) + ((i * 37) % 41) + (i % 14 === 0 ? 190 : 0)),
  ),
);
const ROUTES = JSON.stringify(
  ["users", "orders", "invoices", "products", "sessions", "webhooks", "reports"].flatMap((r, i) => [
    ["GET", `/api/${r}`, 40 + i * 13, { text: "cached", tone: "success" }],
    [
      "POST",
      `/api/${r}`,
      95 + i * 21,
      { text: i % 3 ? "auth" : "public", tone: i % 3 ? "neutral" : "warning" },
    ],
    ["DELETE", `/api/${r}/:id`, 60 + i * 9, { text: "admin", tone: "danger" }],
  ]),
);

export const SAMPLES: Record<string, Sample[]> = {
  // ── Layout ────────────────────────────────────────────────────────────────
  Card: [
    {
      label: 'variant="surface" (default), with badge',
      source: `<Card title="Session refresh" subtitle="src/session.ts" badge="fixed" tone="success">Concurrent callers now share one in-flight token request.</Card>`,
    },
    {
      label: 'variant="outline" and variant="filled"',
      source: `<Grid cols={2}>
<Card title="Outline" variant="outline">Lighter. Good for cards that sit side by side or inside another card.</Card>
<Card title="Filled" variant="filled" tone="info">Heavier. For the one card that should stand out.</Card>
</Grid>`,
    },
    {
      label: "collapsible",
      source: `<Card title="Full stack trace" subtitle="42 frames" collapsible open={false}>
<Terminal title="stderr">
TypeError: Cannot read properties of undefined (reading 'token')
    at refresh (src/session.ts:44:19)
    at retry (src/http.ts:88:11)
</Terminal>
</Card>`,
    },
  ],
  Grid: [
    {
      label: "cols={3}",
      source: `<Grid cols={3}>
<Stat label="Requests" value="1.2M" />
<Stat label="Errors" value="0.04%" tone="success" delta="-0.01" />
<Stat label="p95" value="431 ms" />
</Grid>`,
    },
    {
      label: 'cols="2:1" with gap="lg"',
      source: `<Grid cols="2:1" gap="lg">
<Card title="Main column">Twice the width of its neighbour.</Card>
<Card title="Side" variant="outline">Notes.</Card>
</Grid>`,
    },
  ],
  Tabs: [
    {
      label: 'variant="line" (default)',
      source: `<Tabs>
<Tab label="npm">\`npm install mosaic\`</Tab>
<Tab label="pnpm">\`pnpm add mosaic\`</Tab>
<Tab label="bun">\`bun add mosaic\`</Tab>
</Tabs>`,
    },
    {
      label: 'variant="pills"',
      source: `<Tabs variant="pills">
<Tab label="Before"><Stat label="Bundle" value="412 kB" /></Tab>
<Tab label="After"><Stat label="Bundle" value="338 kB" delta="-74 kB" tone="success" /></Tab>
</Tabs>`,
    },
    {
      label: 'variant="segmented"',
      source: `<Tabs variant="segmented">
<Tab label="macOS">Press \`⌘ K\` to open the palette.</Tab>
<Tab label="Windows">Press \`Ctrl K\` to open the palette.</Tab>
</Tabs>`,
    },
  ],
  Accordion: [
    {
      label: "single open (default)",
      source: `<Accordion>
<Section title="Why did the build get slower?" open>The type checker now runs on every package instead of only the changed ones.</Section>
<Section title="Can I turn that off?">Yes: set \`incremental: true\` in the root config.</Section>
<Section title="Does it affect CI?" badge="no" tone="success">CI already ran the full check.</Section>
</Accordion>`,
    },
    {
      label: "multiple",
      source: `<Accordion multiple>
<Section title="src/session.ts" badge="2 issues" tone="warning" open>The retry path still bypasses the dedupe.</Section>
<Section title="src/http.ts" badge="clean" tone="success" open>No findings.</Section>
</Accordion>`,
    },
  ],
  Divider: [
    { label: "with a label", source: `<Divider label="Follow-ups" />` },
    { label: "plain", source: `<Divider />` },
  ],

  // ── Content ───────────────────────────────────────────────────────────────
  Callout: [
    {
      label: 'variant="soft" (default), four tones',
      source: `<Callout tone="info" title="Heads up">The migration is reversible until step 4.</Callout>
<Callout tone="success">All 212 tests pass.</Callout>
<Callout tone="warning" title="Not covered">The retry path still calls \`fetchToken\` directly.</Callout>
<Callout tone="danger" title="Build failed">\`tsc\` reported 3 errors.</Callout>`,
    },
    {
      label: 'variant="outline"',
      source: `<Callout tone="info" variant="outline">This only applies if you deploy to more than one region.</Callout>`,
    },
    {
      label: 'variant="solid"',
      source: `<Callout tone="danger" variant="solid" title="This deletes production data">The script drops \`orders\` before recreating it. There is no backup newer than Sunday.</Callout>`,
    },
  ],
  Stat: [
    {
      label: 'variant="card" (default), with delta and trend',
      source: `<Grid cols={3}>
<Stat label="Bundle" value="338 kB" delta="-74 kB" trend="down" tone="success" hint="gzip, main chunk" />
<Stat label="Error rate" value="0.9%" delta="+0.4" trend="up" tone="danger" />
<Stat label="Coverage" value="87%" trend="flat" />
</Grid>`,
    },
    {
      label: "spark={[…]}",
      source: `<Grid cols={2}>
<Stat label="p95 latency" value="431 ms" delta="-209 ms" tone="success" spark={[640,612,598,470,455,431]} />
<Stat label="Weekly installs" value="18.4k" delta="+12%" tone="success" spark={[11.2,12.1,12.0,13.8,15.9,16.4,18.4]} />
</Grid>`,
    },
    {
      label: 'variant="plain", inside a Card',
      source: `<Card title="This release">
<Grid cols={3}>
<Stat variant="plain" label="Commits" value="48" />
<Stat variant="plain" label="Authors" value="6" />
<Stat variant="plain" label="Files" value="131" />
</Grid>
</Card>`,
    },
  ],
  Steps: [
    {
      label: 'variant="vertical" (default)',
      source: `<Steps>
<Step title="Reproduce the double refresh" status="done">Two tabs racing on \`refresh()\`.</Step>
<Step title="Deduplicate in-flight refreshes" status="active" />
<Step title="Cover the retry path" status="pending" />
</Steps>`,
    },
    {
      label: 'variant="horizontal"',
      source: `<Steps variant="horizontal">
<Step title="Build" status="done">41 s</Step>
<Step title="Test" status="done">212 passing</Step>
<Step title="Deploy" status="failed">Health check timed out</Step>
<Step title="Verify" status="pending" />
</Steps>`,
    },
    {
      label: 'variant="compact"',
      source: `<Steps variant="compact">
<Step title="Read package.json" status="done" />
<Step title="Bump 14 dependencies" status="done">3 majors</Step>
<Step title="Run the type checker" status="done" />
<Step title="Run the tests" status="active" />
<Step title="Write the changelog" status="pending" />
</Steps>`,
    },
  ],
  Timeline: [
    {
      label: "events with times and tones",
      source: `<Timeline items={[
  {"time":"09:02","title":"Deploy \`v4.18.0\` started","tone":"info"},
  {"time":"09:06","title":"Error rate crossed 2%","detail":"Mostly 401s from /api/session.","tone":"danger"},
  {"time":"09:11","title":"Rolled back to \`v4.17.3\`","tone":"warning"},
  {"time":"09:14","title":"Error rate back under 0.1%","tone":"success"}
]} />`,
    },
  ],
  KeyValue: [
    {
      label: 'variant="rows" (default)',
      source: `<KeyValue items={[{"key":"Runtime","value":"Node 23.6"},{"key":"Package manager","value":"pnpm 10"},{"key":"Entry","value":"\`server/index.ts\`"}]} />`,
    },
    {
      label: 'variant="grid"',
      source: `<KeyValue variant="grid" items={[{"key":"Region","value":"eu-west-1"},{"key":"Instances","value":"6"},{"key":"Version","value":"4.18.0"},{"key":"Uptime","value":"41 d"}]} />`,
    },
    {
      label: 'variant="inline"',
      source: `<KeyValue variant="inline" items={[{"key":"Branch","value":"\`fix/session-race\`"},{"key":"Ahead","value":"3"},{"key":"Behind","value":"0"}]} />`,
    },
  ],
  Checklist: [
    {
      label: "all five statuses",
      source: `<Checklist items={[
  {"label":"Unit tests","status":"done","note":"212 passing"},
  {"label":"Integration tests","status":"active"},
  {"label":"Bundle budget","status":"failed","note":"12 kB over"},
  {"label":"Visual regression","status":"skipped","note":"no UI changes"},
  {"label":"Release notes","status":"todo"}
]} />`,
    },
    {
      label: "tickable, with groups: a list the reader works through",
      source: `<Checklist tickable items={[
  {"label":"Passport","group":"Documents","done":true},
  {"label":"Travel insurance","group":"Documents","note":"policy number in email"},
  {"label":"Phone charger","group":"Bag"},
  {"label":"Plug adapter","group":"Bag","note":"type F for Portugal"},
  {"label":"Sunscreen","group":"Bag"}
]} />`,
    },
  ],
  Progress: [
    {
      label: 'variant="bar" (default)',
      source: `<Progress label="Branch coverage" value={87} hint="up from 81%" />`,
    },
    {
      label: 'variant="ring", with tones',
      source: `<Grid cols={3}>
<Progress variant="ring" label="Coverage" value={87} tone="success" />
<Progress variant="ring" label="Disk used" value={78} tone="warning" />
<Progress variant="ring" label="Migrated" value={9} max={24} hint="files" />
</Grid>`,
    },
    {
      label: 'variant="segments"',
      source: `<Progress variant="segments" label="Required checks" value={3} max={5} tone="warning" hint="lint and e2e still running" />`,
    },
  ],
  Badges: [
    {
      label: 'variant="soft" (default)',
      source: `<Badges items={["TypeScript","React 19",{"text":"breaking","tone":"danger"},{"text":"needs review","tone":"warning"},{"text":"tested","tone":"success"}]} />`,
    },
    {
      label: 'variant="outline"',
      source: `<Badges variant="outline" items={["v4.18.0","v4.17.3",{"text":"latest","tone":"info"}]} />`,
    },
    {
      label: 'variant="dot"',
      source: `<Badges variant="dot" items={[{"text":"api","tone":"success"},{"text":"worker","tone":"success"},{"text":"search","tone":"warning"},{"text":"billing","tone":"danger"}]} />`,
    },
  ],
  Quote: [
    {
      label: "with a linked source",
      source: `<Quote source="Node.js docs: TypeScript" href="https://nodejs.org/api/typescript.html">By default Node.js will execute TypeScript files that contain only erasable TypeScript syntax.</Quote>`,
    },
  ],
  Image: [
    {
      label: "with caption",
      source: `<Image src="https://raw.githubusercontent.com/github/explore/main/topics/typescript/typescript.png" alt="TypeScript logo" caption="A screenshot or photo, with a caption" width={160} />`,
    },
    {
      label: "side by side in a Grid",
      source: `<Grid cols={2}><Image src="https://raw.githubusercontent.com/github/explore/main/topics/react/react.png" caption="React" /><Image src="https://raw.githubusercontent.com/github/explore/main/topics/nodejs/nodejs.png" caption="Node.js" /></Grid>`,
    },
  ],
  Compare: [
    {
      label: "informative",
      source: `<Compare>
<Option title="SQLite" subtitle="One file on disk" pros={["Nothing to run","Trivial backups"]} cons={["Single writer"]} />
<Option title="Postgres" subtitle="A server" pros={["Concurrent writers","Rich types"]} cons={["Something to operate"]} />
</Compare>`,
    },
    {
      label: "with send, so the user can pick",
      source: `<Compare>
<Option title="Route through refresh()" recommended pros={["Smallest change","Reuses a tested path"]} cons={["Leaves 30 call sites as they are"]} send="Route the retry interceptor through refresh() and add a test." />
<Option title="One fetch wrapper" pros={["Cleaner long-term"]} cons={["Touches about 30 call sites","Larger review"]} send="Refactor auth into a single fetch wrapper and migrate the call sites." />
<Option title="Leave it" pros={["No risk today"]} cons={["The race stays possible on retries"]} send="Leave the retry path as is and note it as a follow-up." />
</Compare>`,
    },
  ],
  Flow: [
    {
      label: 'direction="row" (default)',
      source: `<Flow items={[{"label":"Browser"},{"label":"Edge cache","note":"60 s TTL","edge":"GET /orders"},{"label":"API","note":"rate limited","tone":"warning"},{"label":"Postgres","edge":"SQL","tone":"info"}]} />`,
    },
    {
      label: 'direction="column"',
      source: `<Flow direction="column" items={["Lint",{"label":"Type check","edge":"on success"},{"label":"Test","tone":"success","note":"212 passing"},{"label":"Deploy","tone":"danger","note":"blocked: health check"}]} />`,
    },
  ],
  Board: [
    {
      label: "work by status",
      source: `<Board columns={[
  {"title":"To do","items":["Cover the retry path",{"title":"Write the changelog","note":"after the PR merges"}]},
  {"title":"In progress","tone":"info","items":[{"title":"Split the charts chunk","tag":"perf","tone":"info"}]},
  {"title":"Blocked","tone":"danger","items":[{"title":"Roll out to eu-west","note":"waiting on the flag service","tag":"infra","tone":"danger"}]},
  {"title":"Done","tone":"success","items":["Reproduce the race","Dedupe in-flight refreshes"]}
]} />`,
    },
  ],
  Links: [
    {
      label: "references",
      source: `<Links items={[
  {"title":"Running TypeScript natively","url":"https://nodejs.org/api/typescript.html","description":"Which syntax Node can strip without a build step."},
  {"title":"Container queries","url":"https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_queries"}
]} />`,
    },
  ],
  FileTree: [
    {
      label: "changed files",
      source: `<FileTree title="Changed files" items={[
  {"path":"src/session.ts","status":"modified"},
  {"path":"src/routes/reports.lazy.tsx","status":"added","note":"lazy import"},
  {"path":"src/legacy/token.ts","status":"deleted"},
  {"path":"tests/session.race.test.ts","status":"added"}
]} />`,
    },
  ],

  // ── Everyday ──────────────────────────────────────────────────────────────
  Picks: [
    {
      label: 'layout="cards" (default), with a badge and a button on each',
      source: `<Picks title="Noise-cancelling headphones under $400" items={[
  {"title":"Sony WH-1000XM5","subtitle":"Over-ear, wireless","icon":"🎧","badge":"Best overall","rating":4.7,"reviews":"18,200 reviews","price":"$348","tags":["30 h battery","Folds flat"],"note":"The strongest noise cancelling of the three, and the most comfortable on long flights.","send":"Tell me more about the Sony WH-1000XM5 and where to buy it.","action":"Tell me more"},
  {"title":"Bose QuietComfort","subtitle":"Over-ear, wireless","icon":"🎧","rating":4.5,"reviews":"9,400 reviews","price":"$299","tags":["24 h battery","Lightest"],"note":"Nearly as quiet, lighter on the head, and usually cheaper.","send":"Tell me more about the Bose QuietComfort and where to buy it.","action":"Tell me more"},
  {"title":"Sennheiser Momentum 4","subtitle":"Over-ear, wireless","icon":"🎧","badge":"Best battery","rating":4.4,"reviews":"6,100 reviews","price":"$329","tags":["60 h battery","Best sound"],"note":"The one to pick if music matters more to you than silence.","send":"Tell me more about the Sennheiser Momentum 4 and where to buy it.","action":"Tell me more"}
]} />`,
    },
    {
      label: 'layout="list", for a longer shortlist',
      source: `<Picks layout="list" items={[
  {"title":"Taberna do Mar","subtitle":"Seafood · Alfama","icon":"🐟","rating":4.6,"reviews":"1,240","price":"€€","tags":["Book ahead","Set menu"]},
  {"title":"Casa da Ana","subtitle":"Portuguese home cooking · Graça","icon":"🍲","badge":"Closest to you","rating":4.4,"reviews":"860","price":"€","tags":["Walk-in","Cash only"]},
  {"title":"Mesa Verde","subtitle":"Vegetarian · Chiado","icon":"🥗","rating":4.5,"reviews":"530","price":"€€","tags":["Vegan options"]},
  {"title":"O Forno","subtitle":"Wood-fired pizza · Bairro Alto","icon":"🍕","rating":4.2,"reviews":"2,010","price":"€","tags":["Open late"]}
]} />`,
    },
  ],
  Rating: [
    {
      label: "a score with the criteria behind it",
      source: `<Rating title="Sony WH-1000XM5" score={4.7} max={5} count="18,200 reviews" summary="Outstanding at blocking noise and comfortable for hours. The case is bulky and the price rarely drops." breakdown={[
  {"label":"Noise cancelling","value":4.9},
  {"label":"Comfort","value":4.7},
  {"label":"Sound","value":4.5},
  {"label":"Battery life","value":4.4},
  {"label":"Value","value":3.8}
]} />`,
    },
    {
      label: "a count per star level",
      source: `<Rating score={4.2} count="2,010 reviews" breakdown={[
  {"label":"5 stars","value":1120},
  {"label":"4 stars","value":520},
  {"label":"3 stars","value":190},
  {"label":"2 stars","value":80},
  {"label":"1 star","value":100}
]} />`,
    },
  ],
  Recipe: [
    {
      label: "servings rescale the amounts; steps with minutes get a timer",
      source: `<Recipe title="Spaghetti cacio e pepe" servings={2} time="20 min" difficulty="easy" ingredients={[
  {"qty":200,"unit":"g","item":"spaghetti"},
  {"qty":2,"unit":"tsp","item":"black peppercorns","note":"freshly cracked"},
  {"qty":"3/4","unit":"cup","item":"finely grated pecorino romano","note":"plus extra to serve","group":"Sauce"},
  {"qty":"1/2","unit":"cup","item":"pasta cooking water","group":"Sauce"},
  {"item":"salt, for the pasta water"}
]} steps={[
  {"text":"Boil the spaghetti in well-salted water until just short of tender.","minutes":9},
  {"text":"Meanwhile, toast the cracked pepper in a dry pan until fragrant.","minutes":1},
  "Add a ladle of the pasta water to the pepper, then the drained pasta.",
  {"title":"Off the heat,","text":"add the pecorino a handful at a time, tossing hard and loosening with more water until the sauce is glossy."},
  "Serve straight away with more cheese and pepper."
]} nutrition={[{"label":"kcal","value":"560"},{"label":"protein","value":"24 g"},{"label":"carbs","value":"74 g"},{"label":"fat","value":"17 g"}]} />`,
    },
  ],
  Itinerary: [
    {
      label: "two days, with costs added up",
      source: `<Itinerary title="A weekend in Lisbon" currency="€" days={[
  {"label":"Day 1","date":"2027-05-01","title":"Alfama and the river","stops":[
    {"time":"09:00","title":"Breakfast at Pastelaria Alfama","kind":"food","place":"Rua de São Miguel","duration":"45 min","cost":8},
    {"time":"10:00","title":"São Jorge Castle","kind":"sight","duration":"2 h","note":"Go early: the queue triples by eleven.","cost":15},
    {"time":"12:30","title":"Tram 28 to Chiado","kind":"transit","duration":"25 min","cost":3},
    {"time":"13:00","title":"Lunch at Mesa Verde","kind":"food","place":"Chiado","duration":"1 h","cost":18},
    {"time":"15:00","title":"Walk along the riverfront","kind":"nature","duration":"1 h 30 min","cost":0},
    {"time":"19:30","title":"Dinner and fado","kind":"activity","place":"Taberna do Mar","note":"Book ahead.","cost":45}
  ]},
  {"label":"Day 2","date":"2027-05-02","title":"Belém","stops":[
    {"time":"09:30","title":"Train to Belém","kind":"transit","duration":"20 min","cost":2},
    {"time":"10:00","title":"Jerónimos Monastery","kind":"sight","duration":"1 h 30 min","cost":12},
    {"time":"11:45","title":"Pastéis de Belém","kind":"food","note":"Take them to the garden across the road.","cost":6},
    {"time":"14:00","title":"LX Factory","kind":"shop","duration":"2 h","cost":0}
  ]}
]} />`,
    },
  ],
  Planner: [
    {
      label: 'layout="columns" (default): a week of workouts',
      source: `<Planner title="Four-day strength split" days={[
  {"day":"Mon","title":"Legs","items":[{"title":"Squats","note":"4 × 8"},{"title":"Lunges","note":"3 × 12 each side"},{"title":"Calf raises","note":"3 × 15"}]},
  {"day":"Tue","title":"Push","items":[{"title":"Bench press","note":"4 × 8"},{"title":"Shoulder press","note":"3 × 10"},{"title":"Dips","note":"3 × max"}]},
  {"day":"Wed","items":[],"empty":"Rest day"},
  {"day":"Thu","title":"Pull","items":[{"title":"Deadlift","note":"3 × 5","tag":"heavy","tone":"warning"},{"title":"Rows","note":"4 × 10"},{"title":"Pull-ups","note":"3 × max"}]},
  {"day":"Fri","title":"Core and cardio","items":[{"title":"Plank","note":"3 × 60 s"},{"title":"Easy run","note":"30 min","tag":"zone 2","tone":"info"}]},
  {"day":"Sat","items":["Long walk or bike ride"]},
  {"day":"Sun","items":[],"empty":"Rest day"}
]} />`,
    },
    {
      label: 'layout="rows": a meal plan with times',
      source: `<Planner layout="rows" days={[
  {"day":"Monday","items":[{"time":"08:00","title":"Overnight oats with berries"},{"time":"13:00","title":"Lentil soup and bread","note":"Make a double batch for Wednesday"},{"time":"19:00","title":"Baked salmon, potatoes, green beans","tag":"35 min"}]},
  {"day":"Tuesday","items":[{"time":"08:00","title":"Yoghurt and granola"},{"time":"13:00","title":"Salmon salad","note":"Uses last night's leftovers","tag":"leftovers","tone":"success"},{"time":"19:00","title":"Vegetable stir-fry with rice","tag":"20 min"}]},
  {"day":"Wednesday","items":[{"time":"08:00","title":"Overnight oats with banana"},{"time":"13:00","title":"Lentil soup","tag":"leftovers","tone":"success"},{"time":"19:00","title":"Eating out"}]}
]} />`,
    },
  ],
  Event: [
    {
      label: "with a time, a place and a link",
      source: `<Event title="Dentist: check-up and clean" start="2027-01-14T15:30" end="2027-01-14T16:15" location="Bright Smile Dental, 40 Harbour Road" note="Bring your insurance card. Arrive ten minutes early for the forms." url="https://example.com/appointments" />`,
    },
    {
      label: "all day (no time given)",
      source: `<Event title="Tax return deadline" start="2027-04-15" note="Online filing closes at midnight." />`,
    },
  ],
  Weather: [
    {
      label: "current conditions and a five-day forecast",
      source: `<Weather place="Lisbon" unit="°C" now={{"temp":21,"condition":"partly","feels":22,"note":"Light breeze from the west"}} days={[
  {"day":"Sat","high":23,"low":15,"condition":"sunny"},
  {"day":"Sun","high":24,"low":16,"condition":"partly","rain":10},
  {"day":"Mon","high":19,"low":14,"condition":"rain","rain":80},
  {"day":"Tue","high":17,"low":12,"condition":"storm","rain":90},
  {"day":"Wed","high":20,"low":13,"condition":"cloudy","rain":20}
]} />`,
    },
  ],
  Budget: [
    {
      label: "grouped, with income",
      source: `<Budget title="Monthly budget" currency="$" period="month" income={4200} items={[
  {"label":"Rent","amount":1450,"group":"Needs"},
  {"label":"Groceries","amount":520,"group":"Needs"},
  {"label":"Utilities and phone","amount":230,"group":"Needs"},
  {"label":"Transport","amount":180,"group":"Needs"},
  {"label":"Eating out","amount":310,"group":"Wants"},
  {"label":"Subscriptions","amount":64,"group":"Wants"},
  {"label":"Emergency fund","amount":400,"group":"Savings"},
  {"label":"Retirement","amount":350,"group":"Savings"}
]} />`,
    },
    {
      label: "with a limit on each item",
      source: `<Budget title="Trip spending so far" currency="€" items={[
  {"label":"Flights","amount":380,"limit":400},
  {"label":"Hotel","amount":540,"limit":500},
  {"label":"Food","amount":210,"limit":300},
  {"label":"Activities","amount":95,"limit":150}
]} />`,
    },
  ],
  Draft: [
    {
      label: 'kind="email" (default), with one-click revisions',
      source: `<Draft kind="email" to="landlord@example.com" subject="Heating not working in flat 4B" revise={["Shorter","Firmer","More polite"]}>
Hi Mr Alvarez,

The heating in flat 4B stopped working on Tuesday evening and the radiators have been cold since. I have checked the thermostat and the boiler pressure, and both look normal.

Could you arrange for someone to look at it this week? I am home after 5pm on weekdays and all day Saturday.

Thank you,
Dana
</Draft>`,
    },
    {
      label: 'kind="message"',
      source: `<Draft kind="message" revise={["Funnier","More casual"]}>
Happy birthday, Sam! Hope the day is as good as your taste in friends. Dinner is on me when you are back in town.
</Draft>`,
    },
  ],
  Define: [
    {
      label: "a word with two meanings",
      source: `<Define term="ephemeral" say="ih-FEM-er-uhl" kind="adjective" meanings={[
  {"text":"Lasting for a very short time.","example":"The ephemeral beauty of cherry blossom."},
  {"text":"Of a plant: having a very short life cycle.","example":"Desert ephemerals flower within days of rain."}
]} synonyms={["fleeting","short-lived","transient","momentary"]} origin="From Greek *ephēmeros*, lasting only a day." />`,
    },
  ],

  // ── Tools ─────────────────────────────────────────────────────────────────
  Calculator: [
    {
      label: "sliders, a choice of terms, and outputs that build on each other",
      source: `<Calculator title="Mortgage payment" inputs={[
  {"name":"price","label":"Home price","value":400000,"min":100000,"max":900000,"step":5000,"unit":"$"},
  {"name":"down","label":"Down payment","value":20,"min":0,"max":50,"step":1,"unit":"%"},
  {"name":"rate","label":"Interest rate","value":6.5,"min":2,"max":10,"step":0.05,"unit":"%"},
  {"name":"years","label":"Term","value":30,"options":[15,20,30],"unit":"years"}
]} outputs={[
  {"name":"loan","label":"Loan amount","formula":"price * (1 - down/100)","unit":"$"},
  {"name":"monthly","label":"Monthly payment","formula":"pmt(rate/100/12, years*12, loan)","unit":"$","primary":true},
  {"label":"Total interest","formula":"monthly*years*12 - loan","unit":"$"}
]} send="Use these mortgage numbers from now on:" />`,
    },
    {
      label: "number boxes when there is no range",
      source: `<Calculator title="Split the bill" inputs={[
  {"name":"bill","label":"Bill","value":86.4,"step":0.01,"unit":"$"},
  {"name":"tip","label":"Tip","value":18,"options":[15,18,20,25],"unit":"%"},
  {"name":"people","label":"People","value":4,"min":1,"max":12,"step":1}
]} outputs={[
  {"label":"Each person pays","formula":"bill * (1 + tip/100) / people","unit":"$","decimals":2,"primary":true},
  {"label":"Total with tip","formula":"bill * (1 + tip/100)","unit":"$","decimals":2}
]} />`,
    },
  ],
  Quiz: [
    {
      label: "one question at a time, then a score",
      source: `<Quiz title="The solar system" questions={[
  {"q":"Which planet has the shortest year?","options":["Venus","Mercury","Mars"],"answer":1,"explain":"Mercury orbits the Sun in just 88 Earth days."},
  {"q":"What is the Great Red Spot?","options":["A storm on Jupiter","A volcano on Mars","A crater on the Moon","A desert on Venus"],"answer":0,"explain":"It is a storm wider than Earth that has raged for centuries."},
  {"q":"Which of these is a dwarf planet?","options":["Titan","Europa","Pluto"],"answer":2,"explain":"Pluto was reclassified in 2006. Titan and Europa are moons."}
]} />`,
    },
  ],
  Flashcards: [
    {
      label: "flip, then sort each card",
      source: `<Flashcards title="Spanish: at the café" cards={[
  {"front":"la cuenta","back":"the bill","hint":"you ask for it at the end"},
  {"front":"una mesa para dos","back":"a table for two"},
  {"front":"sin hielo","back":"without ice"},
  {"front":"¿Qué me recomienda?","back":"What do you recommend?"},
  {"front":"para llevar","back":"to take away"}
]} />`,
    },
  ],
  Timer: [
    {
      label: "minutes and seconds",
      source: `<Timer label="Steep the tea" minutes={3} seconds={30} />`,
    },
  ],

  // ── Data ──────────────────────────────────────────────────────────────────
  Table: [
    {
      label: "preview images in cells",
      source: `<Table columns={["Tool","Used for","Logo"]} rows={[["TypeScript","Types",{"image":"https://raw.githubusercontent.com/github/explore/main/topics/typescript/typescript.png","alt":"TypeScript"}],["React","UI",{"image":"https://raw.githubusercontent.com/github/explore/main/topics/react/react.png","alt":"React"}]]} />`,
    },
    {
      label: 'variant="plain" (default), with badge cells',
      source: `<Table columns={["File","Change","Lines","Risk"]} rows={[
  ["\`src/session.ts\`","In-flight dedupe",9,{"text":"low","tone":"success"}],
  ["\`vite.config.ts\`","Manual chunk",6,{"text":"medium","tone":"warning"}],
  ["\`src/http.ts\`","Untouched",0,{"text":"open","tone":"danger"}]
]} caption="Three files reviewed" />`,
    },
    {
      label: 'sortable, variant="striped"',
      source: `<Table sortable variant="striped" columns={["Package","Current","Latest","Size"]} rows={[
  ["react","19.2.0","19.2.1","7 kB"],
  ["vite","8.4.0","8.4.2","2100 kB"],
  ["highlight.js","11.11.1","11.11.1","290 kB"],
  ["ws","8.18.3","8.19.0","61 kB"],
  ["typescript","7.0.2","7.0.4","9800 kB"]
]} />`,
    },
    {
      label: 'dense, variant="bordered"',
      source: `<Table dense variant="bordered" columns={["Code","Meaning","Retry"]} rows={[["401","Token expired",true],["403","Not allowed",false],["429","Rate limited",true],["503","Upstream down",true]]} />`,
    },
    {
      label: "searchable, with pageSize",
      source: `<Table searchable sortable pageSize={6} dense columns={["Method","Route","p95 ms","Access"]} rows={${ROUTES}} caption="Try filtering for 'orders' or 'admin'" />`,
    },
  ],
  Chart: [
    {
      label: 'type="bar" (default)',
      source: `<Chart type="bar" title="Bundle by chunk" unit="kB" data={[{"label":"main","value":338},{"label":"vendor-charts","value":61},{"label":"checkout","value":88},{"label":"reports (lazy)","value":127}]} />`,
    },
    {
      label: 'type="bar" stacked',
      source: `<Chart type="bar" stacked title="What each chunk is made of" unit="kB" series={["app","vendor"]} data={${BUNDLE}} />`,
    },
    {
      label: 'type="column"',
      source: `<Chart type="column" title="Deploys per day" data={[{"label":"Mon","value":4},{"label":"Tue","value":7},{"label":"Wed","value":3},{"label":"Thu","value":9},{"label":"Fri","value":2}]} />`,
    },
    {
      label: 'type="column" stacked',
      source: `<Chart type="column" stacked title="Chunk size" unit="kB" series={["app","vendor"]} data={${BUNDLE}} />`,
    },
    {
      label: 'type="line"',
      source: `<Chart type="line" title="Latency this week" unit="ms" series={["p50","p95"]} data={${LATENCY}} />`,
    },
    {
      label: 'type="area"',
      source: `<Chart type="area" title="p95 latency" unit="ms" series={["p95"]} data={${LATENCY}} />`,
    },
    {
      label: 'type="donut"',
      source: `<Chart type="donut" title="What's in main" unit="kB" data={[{"label":"App code","value":142},{"label":"React","value":96},{"label":"Router","value":41},{"label":"State","value":33},{"label":"Other","value":26}]} />`,
    },
    {
      label: 'type="scatter"',
      source: `<Chart type="scatter" title="Test duration against file size" xLabel="Lines of code" yLabel="Duration" unit="ms" data={[
  {"x":120,"y":40,"label":"math.test.ts","group":"unit"},{"x":310,"y":95,"label":"parser.test.ts","group":"unit"},{"x":540,"y":130,"label":"store.test.ts","group":"unit"},
  {"x":220,"y":610,"label":"login.e2e.ts","group":"e2e"},{"x":480,"y":1240,"label":"checkout.e2e.ts","group":"e2e"},{"x":760,"y":1890,"label":"reports.e2e.ts","group":"e2e"},
  {"x":650,"y":210,"label":"session.test.ts","group":"unit"},{"x":900,"y":320,"label":"http.test.ts","group":"unit"}
]} />`,
    },
    {
      label: 'type="heatmap"',
      source: `<Chart type="heatmap" title="Failed builds by day and hour" data={[
  {"x":"Mon","y":"09:00","value":1},{"x":"Tue","y":"09:00","value":0},{"x":"Wed","y":"09:00","value":2},{"x":"Thu","y":"09:00","value":1},{"x":"Fri","y":"09:00","value":0},
  {"x":"Mon","y":"12:00","value":3},{"x":"Tue","y":"12:00","value":2},{"x":"Wed","y":"12:00","value":5},{"x":"Thu","y":"12:00","value":4},{"x":"Fri","y":"12:00","value":2},
  {"x":"Mon","y":"15:00","value":2},{"x":"Tue","y":"15:00","value":6},{"x":"Wed","y":"15:00","value":9},{"x":"Thu","y":"15:00","value":7},{"x":"Fri","y":"15:00","value":11},
  {"x":"Mon","y":"18:00","value":0},{"x":"Tue","y":"18:00","value":1},{"x":"Wed","y":"18:00","value":3},{"x":"Thu","y":"18:00","value":2},{"x":"Fri","y":"18:00","value":8}
]} />`,
    },
    {
      label: 'type="radar"',
      source: `<Chart type="radar" title="Two bundlers on the same project (score out of 10)" series={["Vite","Webpack"]} data={[{"label":"Cold start","Vite":9,"Webpack":4},{"label":"Hot reload","Vite":9,"Webpack":6},{"label":"Build time","Vite":7,"Webpack":5},{"label":"Plugin range","Vite":7,"Webpack":9},{"label":"Config size","Vite":8,"Webpack":4},{"label":"Legacy support","Vite":5,"Webpack":9}]} />`,
    },
    {
      label: 'type="funnel"',
      source: `<Chart type="funnel" title="Checkout, last 7 days" unit="users" data={[{"label":"Viewed cart","value":8420},{"label":"Started checkout","value":5130},{"label":"Entered payment","value":3310},{"label":"Paid","value":2870}]} />`,
    },
    {
      label: 'type="treemap", grouped',
      source: `<Chart type="treemap" title="What ships in the main bundle" unit="kB" data={[
  {"label":"react-dom","value":130,"group":"vendor"},{"label":"highlight.js","value":96,"group":"vendor"},{"label":"router","value":41,"group":"vendor"},{"label":"zod","value":33,"group":"vendor"},{"label":"date-fns","value":22,"group":"vendor"},
  {"label":"checkout","value":61,"group":"app"},{"label":"reports","value":48,"group":"app"},{"label":"admin","value":33,"group":"app"},{"label":"shared ui","value":27,"group":"app"},{"label":"auth","value":14,"group":"app"},
  {"label":"icons","value":38,"group":"assets"},{"label":"fonts","value":24,"group":"assets"},{"label":"locale data","value":19,"group":"assets"}
]} />`,
    },
    {
      label: 'type="sankey"',
      source: `<Chart type="sankey" title="Where a second of page load goes" unit="ms" data={[
  {"from":"Page load","to":"Network","value":420},{"from":"Page load","to":"Script","value":380},{"from":"Page load","to":"Render","value":200},
  {"from":"Network","to":"HTML","value":90},{"from":"Network","to":"JS bundles","value":250},{"from":"Network","to":"Images","value":80},
  {"from":"Script","to":"Framework","value":160},{"from":"Script","to":"App code","value":150},{"from":"Script","to":"Analytics","value":70},
  {"from":"Render","to":"Layout","value":120},{"from":"Render","to":"Paint","value":80}
]} />`,
    },
    {
      label: 'type="calendar"',
      source: `<Chart type="calendar" title="Commits per day" unit="commits" data={${ACTIVITY}} />`,
    },
    {
      label: 'type="histogram"',
      source: `<Chart type="histogram" title="Response time of 90 requests" unit="ms" data={${DURATIONS}} />`,
    },
  ],
  Gantt: [
    {
      label: "a trace: numeric start and end, nested with parent",
      source: `<Gantt title="GET /orders/:id" unit="ms" items={[
  {"label":"handler","start":0,"end":412},
  {"label":"auth middleware","start":2,"end":38,"parent":"handler","group":"app"},
  {"label":"SELECT order","start":40,"end":96,"parent":"handler","group":"database"},
  {"label":"SELECT line items","start":98,"end":331,"parent":"handler","group":"database","tone":"warning"},
  {"label":"pricing service","start":120,"end":214,"parent":"handler","group":"http"},
  {"label":"render JSON","start":333,"end":409,"parent":"handler","group":"app"}
]} />`,
    },
    {
      label: "a schedule: dates, progress and a milestone",
      source: `<Gantt title="Migration plan" items={[
  {"label":"Dual-write to new tables","start":"2026-03-02","end":"2026-03-13","progress":100},
  {"label":"Backfill history","start":"2026-03-09","end":"2026-03-27","progress":60},
  {"label":"Shadow reads","start":"2026-03-23","end":"2026-04-10","progress":10},
  {"label":"Cut over","at":"2026-04-13"},
  {"label":"Drop old tables","start":"2026-04-20","end":"2026-04-24","tone":"danger"}
]} />`,
    },
  ],
  Flame: [
    {
      label: 'variant="icicle" (default), click a frame to zoom',
      source: `<Flame title="renderReport, 480 ms" unit="ms" data={{"name":"renderReport","value":480,"children":[
  {"name":"loadRows","value":150,"children":[{"name":"query","value":118},{"name":"mapRows","value":26}]},
  {"name":"aggregate","value":214,"children":[{"name":"groupBy","value":61},{"name":"sortGroups","value":128,"children":[{"name":"compareDates","value":109}]},{"name":"sum","value":18}]},
  {"name":"toHtml","value":96,"children":[{"name":"escape","value":52},{"name":"join","value":30}]}
]}} />`,
    },
  ],
  Quadrant: [
    {
      label: "effort against impact",
      source: `<Quadrant title="What to fix first" xLabel="Effort" yLabel="Impact" quadrants={["Quick wins","Big bets","Fill-ins","Avoid"]} items={[
  {"label":"Index line_items.order_id","x":0.12,"y":0.9,"tone":"success","note":"Removes the 233 ms scan"},
  {"label":"Cache pricing calls","x":0.3,"y":0.62},
  {"label":"Split vendor chunk","x":0.22,"y":0.38},
  {"label":"Move reports to a worker","x":0.74,"y":0.8},
  {"label":"Rewrite ORM layer","x":0.92,"y":0.45,"tone":"danger","note":"Touches every query"},
  {"label":"Rename config keys","x":0.4,"y":0.1}
]} />`,
    },
  ],

  // ── Diagram ───────────────────────────────────────────────────────────────
  Graph: [
    {
      label: 'direction="down" (default): an architecture, with shapes, groups and a tone',
      source: `<Graph title="Order service and what it talks to" nodes={[
  {"id":"web","label":"Web app","group":"Client"},{"id":"mobile","label":"Mobile app","group":"Client"},
  {"id":"gateway","label":"API gateway","note":"rate limits, auth","group":"Edge"},
  {"id":"orders","label":"Orders","note":"Node 22","group":"Services"},{"id":"pricing","label":"Pricing","note":"p95 240 ms","tone":"warning","group":"Services"},{"id":"notify","label":"Notifier","group":"Services"},
  {"id":"pg","label":"Postgres","shape":"cylinder","group":"Data"},{"id":"redis","label":"Redis","shape":"cylinder","group":"Data"},{"id":"queue","label":"Job queue","shape":"cylinder","group":"Data"}
]} edges={[
  {"from":"web","to":"gateway"},{"from":"mobile","to":"gateway"},
  {"from":"gateway","to":"orders","label":"REST"},{"from":"orders","to":"pricing","label":"gRPC"},
  {"from":"orders","to":"pg"},{"from":"orders","to":"redis","label":"cache"},{"from":"pricing","to":"redis"},
  {"from":"orders","to":"queue","label":"order.created","style":"dashed"},{"from":"queue","to":"notify","style":"dashed"}
]} />`,
    },
    {
      label: 'direction="right": a state machine with a cycle, a decision and a self-loop',
      source: `<Graph direction="right" title="Payment states" nodes={[
  {"id":"new","label":"Created","shape":"pill"},{"id":"check","label":"3-D Secure?","shape":"diamond"},
  {"id":"failed","label":"Failed","tone":"danger"},{"id":"paid","label":"Captured","tone":"success","shape":"pill"}
]} edges={[
  {"from":"new","to":"check"},{"from":"check","to":"challenge","label":"yes"},{"from":"check","to":"authorized","label":"no"},
  {"from":"challenge","to":"authorized","label":"passed"},{"from":"challenge","to":"failed","label":"declined"},
  {"from":"authorized","to":"authorized","label":"retry"},{"from":"authorized","to":"paid"},
  {"from":"failed","to":"new","label":"new card","style":"dashed"}
]} />`,
    },
    {
      label: "edges only: undeclared nodes become plain boxes",
      source: `<Graph direction="right" edges={[{"from":"app.ts","to":"router.ts"},{"from":"app.ts","to":"store.ts"},{"from":"router.ts","to":"pages/checkout.tsx"},{"from":"router.ts","to":"pages/reports.tsx"},{"from":"pages/checkout.tsx","to":"store.ts"},{"from":"pages/reports.tsx","to":"charts.tsx"},{"from":"store.ts","to":"http.ts"},{"from":"charts.tsx","to":"http.ts"}]} />`,
    },
  ],
  Sequence: [
    {
      label: "calls, replies, a self-call, a note and a failing message",
      source: `<Sequence title="Token refresh under two concurrent requests" numbered actors={["Tab A","Tab B","API","Auth"]} messages={[
  {"from":"Tab A","to":"API","text":"GET /orders (expired token)"},
  {"from":"API","to":"Tab A","text":"401","kind":"reply","tone":"warning"},
  {"from":"Tab A","to":"Auth","text":"POST /refresh"},
  {"from":"Tab B","to":"Auth","text":"POST /refresh","tone":"danger"},
  {"note":"Both refreshes carry the same refresh token","over":["Tab A","Auth"]},
  {"from":"Auth","to":"Auth","text":"rotate token"},
  {"from":"Auth","to":"Tab A","text":"new token","kind":"reply"},
  {"from":"Auth","to":"Tab B","text":"409 already rotated","kind":"reply","tone":"danger"},
  {"from":"Tab A","to":"API","text":"analytics ping","kind":"async"}
]} />`,
    },
  ],
  Tree: [
    {
      label: 'direction="right" (default), click a node to fold it',
      source: `<Tree title="Component tree" data={{"label":"App","children":[
  {"label":"AuthProvider","children":[{"label":"Router","children":[
    {"label":"CheckoutPage","note":"re-renders on every keystroke","tone":"warning","children":["CartSummary","PaymentForm","AddressForm"]},
    {"label":"ReportsPage","note":"lazy","children":["FilterBar","ReportTable","ExportButton"]},
    {"label":"SettingsPage"}
  ]}]},
  {"label":"Toaster"}
]}} />`,
    },
    {
      label: 'direction="down", folded below depth={2}',
      source: `<Tree direction="down" depth={2} data={{"label":"Error","children":[
  {"label":"HttpError","children":["NotFound","Unauthorized","RateLimited"]},
  {"label":"ValidationError","children":["MissingField","BadFormat"]},
  {"label":"TimeoutError"}
]}} />`,
    },
  ],
  Schema: [
    {
      label: "tables, keys and references",
      source: `<Schema title="Orders data model" tables={[
  {"name":"users","columns":[{"name":"id","type":"uuid","key":"pk"},{"name":"email","type":"text","note":"unique"},{"name":"created_at","type":"timestamptz"}]},
  {"name":"orders","columns":[{"name":"id","type":"uuid","key":"pk"},{"name":"user_id","type":"uuid","ref":"users.id"},{"name":"status","type":"order_status"},{"name":"total_cents","type":"int"}]},
  {"name":"line_items","columns":[{"name":"id","type":"uuid","key":"pk"},{"name":"order_id","type":"uuid","ref":"orders.id"},{"name":"product_id","type":"uuid","ref":"products.id"},{"name":"quantity","type":"int"}]},
  {"name":"products","columns":[{"name":"id","type":"uuid","key":"pk"},{"name":"sku","type":"text"},{"name":"price_cents","type":"int"},{"name":"parent_id","type":"uuid","ref":"products.id"}]}
]} />`,
    },
  ],

  // ── Code ──────────────────────────────────────────────────────────────────
  Code: [
    {
      label: "default",
      source: `<Code lang="ts" file="src/session.ts">
export async function refresh() {
  inflight ??= fetchToken();
  return inflight;
}
</Code>`,
    },
    {
      label: "lines, start={41}, highlight={[43,44]}",
      source: `<Code lang="ts" file="src/session.ts" lines start={41} highlight={[43,44]}>
async function refresh() {
  // One request serves every concurrent caller.
  inflight ??= fetchToken();
  const token = await inflight;
  inflight = null;
  store.set(token);
}
</Code>`,
    },
    {
      label: "wrap",
      source: `<Code lang="bash" wrap>
curl -sS -X POST https://api.example.com/v2/orders -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"sku":"A-1042","quantity":3,"shipping":{"method":"express","address_id":"addr_81f2"}}'
</Code>`,
    },
  ],
  Diff: [
    {
      label: 'view="unified" (default)',
      source: `<Diff file="src/session.ts">
@@ -41,5 +41,7 @@
 async function refresh() {
-  const token = await fetchToken();
+  inflight ??= fetchToken();
+  const token = await inflight;
+  inflight = null;
   store.set(token);
 }
</Diff>`,
    },
    {
      label: 'view="split"',
      source: `<Diff file="src/http.ts" view="split">
@@ -86,6 +86,6 @@
 async function retry(req: Request) {
-  const token = await fetchToken();
-  return send(req, token);
+  const token = await refresh();
+  return send(req, token, { retried: true });
 }
</Diff>`,
    },
  ],
  Terminal: [
    {
      label: "command output",
      source: `<Terminal title="npm test">
> node --test tests/

✔ parser (14 tests)
✔ catalog (4 tests)
ℹ pass 18
ℹ fail 0
</Terminal>`,
    },
  ],
  Json: [
    {
      label: "depth={2} (default)",
      source: `<Json title="GET /api/orders/81f2">
{"id":"ord_81f2","status":"paid","total":{"amount":4200,"currency":"EUR"},"items":[{"sku":"A-1042","quantity":3},{"sku":"B-0007","quantity":1}],"shipping":{"method":"express","tracking":null},"test":false}
</Json>`,
    },
    {
      label: "depth={1}",
      source: `<Json title="tsconfig.json" depth={1}>
{"compilerOptions":{"target":"ES2023","module":"ESNext","strict":true,"jsx":"react-jsx"},"include":["src","server","shared"]}
</Json>`,
    },
  ],
  Walkthrough: [
    {
      label: "steps that each point at lines",
      source: `<Walkthrough file="src/session.ts" lang="ts" steps={[
  {"lines":"1","title":"One shared promise","text":"\`inflight\` holds the refresh that is currently running, if any."},
  {"lines":"4-5","title":"Join the request in flight","text":"\`??=\` only starts a fetch when none is running, so every concurrent caller awaits the same promise."},
  {"lines":"7-8","title":"Store the result","text":"Each caller gets the same token, and the store ends up with it whichever caller resumes first."},
  {"lines":"10-12","title":"Always clear it","text":"The \`finally\` runs on failure too. Without it, one failed refresh would be handed to every later caller."}
]}>
let inflight: Promise<Token> | null = null;

export async function refresh(): Promise<Token> {
  inflight ??= fetchToken();
  const pending = inflight;
  try {
    const token = await pending;
    store.set(token);
    return token;
  } finally {
    if (inflight === pending) inflight = null;
  }
}
</Walkthrough>`,
    },
  ],
  Canvas: [
    {
      label: "bespoke SVG, themed with CSS variables",
      source: `<Canvas title="Token bucket" height={120}>
<svg viewBox="0 0 420 90" width="100%" font-family="var(--font)" font-size="12">
  <rect x="150" y="10" width="120" height="60" rx="10" fill="var(--surface-2)" stroke="var(--border)"/>
  <text x="210" y="45" text-anchor="middle" fill="var(--text)">bucket (10)</text>
  <text x="60" y="45" text-anchor="middle" fill="var(--muted)">refill 2/s →</text>
  <text x="350" y="45" text-anchor="middle" fill="var(--muted)">→ requests</text>
</svg>
</Canvas>`,
    },
  ],

  // ── Interactive ───────────────────────────────────────────────────────────
  Choices: [
    {
      label: 'variant="list" (default)',
      source: `<Choices prompt="How should I handle the retry path?">
<Choice label="Route it through refresh()" description="Smallest change; reuses the dedupe that is already tested." send="Route the retry interceptor through refresh() and add a test." recommended />
<Choice label="Leave it for now" description="Ship behind the flag and track it as a follow-up." send="Leave the retry path as is." />
</Choices>`,
    },
    {
      label: 'variant="cards"',
      source: `<Choices prompt="Where should state live?" variant="cards">
<Choice label="URL" description="Shareable and survives reloads." send="Keep the filter state in the URL." recommended />
<Choice label="Component" description="Simplest; lost on navigation." send="Keep the filter state in the component." />
<Choice label="Store" description="Shared across views." send="Keep the filter state in the global store." />
</Choices>`,
    },
    {
      label: 'variant="chips" with multi',
      source: `<Choices prompt="Which targets should I build?" variant="chips" multi>
<Choice label="macOS arm64" />
<Choice label="macOS x64" />
<Choice label="Linux x64" />
<Choice label="Linux arm64" />
<Choice label="Windows x64" />
</Choices>`,
    },
  ],
  Actions: [
    {
      label: "all four button variants",
      source: `<Actions>
<Button label="Open a pull request" send="Open a pull request for these changes." variant="primary" />
<Button label="Run the tests again" send="Run the full test suite again." />
<Button label="Revert everything" send="Revert all changes from this session." variant="danger" />
<Button label="Explain the diff" send="Walk me through the diff." variant="ghost" />
</Actions>`,
    },
    {
      label: 'align="between"',
      source: `<Actions align="between">
<Button label="Back to the plan" send="Show me the plan again." variant="ghost" />
<Button label="Continue" send="Continue with the next step." variant="primary" />
</Actions>`,
    },
    {
      label: 'layout="stack"',
      source: `<Actions layout="stack">
<Button label="Fix all 14 lint errors" send="Fix all 14 lint errors." variant="primary" />
<Button label="Fix only the 3 in files I changed" send="Fix only the lint errors in files I changed." />
</Actions>`,
    },
  ],
  Confirm: [
    {
      label: 'tone="danger"',
      source: `<Confirm title="Delete 14 generated files?" tone="danger" confirm="Delete them" cancel="Keep them" send="Yes, delete the 14 generated files under dist/legacy." cancelSend="No, keep the files under dist/legacy.">Everything under \`dist/legacy/\` is removed. They can be rebuilt with \`npm run build:legacy\`.</Confirm>`,
    },
    {
      label: 'tone="warning" (default)',
      source: `<Confirm title="Force-push to fix/session-race?" confirm="Force-push" cancel="Don't push" send="Yes, force-push the rebased branch." cancelSend="Don't push; leave the branch as it is.">The remote branch has 2 commits that the rebase rewrote.</Confirm>`,
    },
  ],
  Update: [
    {
      label: "change a checklist shown earlier",
      source: `<Checklist id="pack" tickable items={[["Passport"], ["Sunscreen"], ["Towel"]]} />
<Update id="pack" items={[["Passport"], ["Sunscreen"], ["Towel"], ["Snorkel", "todo", "rent on site"]]} />`,
    },
  ],
  NewComponent: [
    {
      label: "a component waiting for approval",
      source: `<NewComponent name="SeatMap" props="title seats=[name, status]" brief="Shows who is coming to an event, one seat each." example={{"title":"Workshop","seats":[["Kim","coming"],["Lee","unsure"]]}}>
<b id="t"></b><div id="s" style="display:flex;gap:8px;margin-top:8px"></div>
<script>
t.textContent = props.title || "";
for (const [name, status] of props.seats || []) {
  const el = document.createElement("div");
  el.textContent = name;
  el.style.cssText = "padding:8px 12px;border-radius:8px;border:1px solid var(" + (status === "coming" ? "--success" : "--warning") + ")";
  s.append(el);
}
</script>
</NewComponent>`,
    },
  ],
  Form: [
    {
      label: "every field type, columns={2}",
      source: `<Form title="New service" submit="Scaffold" columns={2} send="Scaffold a service with these settings:">
<Field name="name" label="Name" type="text" placeholder="billing-worker" required />
<Field name="port" label="Port" type="number" default={8080} />
<Field name="runtime" label="Runtime" type="select" options={["Node","Bun","Deno"]} default="Node" />
<Field name="launch" label="First deploy" type="date" />
<Field name="db" label="Database" type="radio" options={["None","SQLite, one file on disk","Postgres, shared cluster"]} default="None" />
<Field name="extras" label="Include" type="checkboxes" options={["Dockerfile","CI workflow","Health check route"]} default={["Dockerfile"]} hint="You can add the others later." />
<Field name="replicas" label="Replicas" type="slider" min={1} max={12} default={2} />
<Field name="public" label="Expose publicly" type="toggle" default={false} />
<Field name="notes" label="Notes" type="textarea" placeholder="Anything else I should know" />
</Form>`,
    },
  ],
};
