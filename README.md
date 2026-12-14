# Mosaic GenUI for Paseo

Agent replies in [Paseo](https://github.com/getpaseo/paseo) as live, interactive UI instead of a wall of markdown.

Ask for a comparison and you get option cards with a chart. Ask a question that needs your input and you get a form. Press a button and its text goes back to the agent as your next message.

It is a plugin. Paseo itself is not forked or patched.

<p align="center">
  <img src="docs/compare.png" alt="A database comparison rendered as a callout, a radar chart, three option cards and action buttons" width="720">
</p>

## What you get

- **52 components** the agent can use: cards, tables, 13 chart types, diagrams, diffs, checklists, calculators, quizzes, forms and more.
- **Clickable replies.** Buttons, choices, option cards and forms send a complete instruction back to the agent, so you can steer with one click.
- **Plain answers stay plain.** A reply without component tags is left to Paseo's normal renderer.
- **Follows your theme.** Colors are taken from the active Paseo theme.
- **Sandboxed rendering.** Components run inside Paseo's `HtmlFrame`, which blocks network access.

<p align="center">
  <img src="docs/form.png" alt="A follow-up reply rendered as a form with radio buttons, checkboxes, a segmented control and a submit button" width="520">
</p>

## Install

Requires Paseo 0.21.1 or later.

```sh
# Plugins are off by default. This switch applies to all plugins on the daemon.
paseo daemon config set pluginsEnabled true

paseo plugin install git:Benj846/paseo-mosaic
```

Open a workspace in the Paseo app. The first time, the app asks **Allow plugin in this app?** for each host. Choose **Allow**. Until you do, replies show the raw tags as text.

Check that it is running:

```sh
paseo plugin ls
```

> [!WARNING]
> Paseo plugins are trusted code. The server half of a plugin runs unsandboxed inside the daemon. Read the source before you install any plugin, including this one.

## Try it

Start a new agent and ask something that has a shape:

```text
I'm choosing between PostgreSQL, MySQL and SQLite for a small side project.
Show me a visual comparison with a recommendation, and give me next-step buttons.
```

The agent must be opened after the plugin is installed. Agents that were already running do not have the instructions.

## How it works

```mermaid
sequenceDiagram
    participant U as You
    participant C as Paseo app (client plugin)
    participant F as HtmlFrame (renderer)
    participant D as Paseo daemon (server plugin)
    participant A as Agent

    D->>A: agent.open.before appends the GenUI instructions
    A-->>C: reply with component tags
    C->>C: timeline transformer spots a known tag
    C->>F: postMessage: source text and theme colors
    F-->>U: rendered components
    U->>F: clicks a button
    F->>C: postMessage: send text
    C->>A: agents.ref(agentId).send(text)
```

| Piece | File | What it does |
| --- | --- | --- |
| Prompt | `index.server.ts` | An `agent.open.before` hook appends the component reference and usage rules to the system prompt of every non-background agent |
| Detect and swap | `index.client.tsx` | A timeline transformer turns an `assistant_message` that contains a known tag into a plugin item. Everything else passes through untouched |
| Renderer | `client/genui-frame.tsx` | Renders the item in an `HtmlFrame` and relays button clicks to `agents.ref(id).send()` |
| Bundle | `frame/` | Source of the renderer. Builds into one self-contained HTML file |

### Who decides when to use a component?

The model does. The plugin only checks whether a reply contains a known tag. The instructions tell the model to keep it minimal:

- A simple answer is a sentence or two with no components.
- Use a component only when the content has that shape, and pick the most specific one.
- No components for decoration, and no prose repeating what a component already shows.
- End with choices or buttons when a decision or next step is needed, and ask for confirmation before anything destructive.

## Components

| Group | Components |
| --- | --- |
| Layout | Card, Grid, Tabs, Accordion, Divider |
| Content | Callout, Stat, Steps, Timeline, KeyValue, Checklist, Progress, Badges, Quote, Image, Compare, Flow, Board, Links, FileTree |
| Everyday | Picks, Rating, Recipe, Itinerary, Planner, Event, Weather, Budget, Draft, Define |
| Tools | Calculator, Quiz, Flashcards, Timer |
| Data | Table, Chart, Gantt, Flame, Quadrant |
| Diagram | Graph, Sequence, Tree, Schema |
| Code | Code, Diff, Terminal, Json, Walkthrough |
| Interactive | Choices, Actions, Confirm, Form |

`Chart` covers bar, column, line, area, donut, scatter, heatmap, radar, funnel, treemap, sankey, calendar and histogram.

## Tested with

| | Status |
| --- | --- |
| Paseo 0.21.1, hosted web app | Rendering and button clicks verified |
| Paseo 0.21.1, macOS desktop app | Rendering verified |
| Claude agents | Verified |
| Other providers | The instructions are injected, but replies were not tested |
| iOS and Android apps | Not tested |
| Light themes | Not tested |

## Development

```sh
npm install
npm run build:frame   # rebuilds the renderer bundle, the prompt and the tag list
npm run typecheck
paseo plugin reload mosaic-genui
```

To work from a local checkout, install the directory instead of the Git source:

```sh
paseo plugin install /path/to/paseo-mosaic
```

```text
index.server.ts          server hook that appends the prompt
index.client.tsx         timeline transformer and renderer registration
client/genui-frame.tsx   HtmlFrame host and message relay
client/detect.ts         tag detection
shared/genui-message.ts  schema of the plugin timeline item
frame/src/               renderer source (React)
frame/lib/               component catalog and prompt builder
frame/build.mjs          esbuild script
```

These three files are generated by `npm run build:frame`. Do not edit them by hand:

- `client/frame-html.ts`: the renderer as a single HTML string, about 620 KB
- `server/prompt-text.ts`: the instructions sent to the agent
- `client/tags.ts`: the tag names used for detection

## Limitations

- **No `Canvas` component.** `HtmlFrame` does not allow nested frames, so it is left out of the instructions.
- **Every non-background agent gets the instructions.** There is no per-agent or per-workspace switch yet. Disable the plugin with `paseo plugin disable mosaic-genui` to turn it off.
- **The prompt adds about 16,000 characters** to each agent's system prompt.
- **Renderer and catalog are copies.** `frame/src` and `frame/lib` were ported from the original Mosaic project, so upstream catalog changes have to be copied over by hand.

## Uninstall

```sh
paseo plugin disable mosaic-genui   # turn it off, keep it installed
paseo plugin remove mosaic-genui    # remove it from the daemon
```

## Credits

The component catalog, parser and renderer come from Mosaic, a generative UI harness for Claude. Built on the [Paseo plugin API](https://github.com/getpaseo/paseo). The renderer bundles [React](https://react.dev) and [highlight.js](https://highlightjs.org).
