# Mosaic GenUI for Paseo

A Paseo plugin (no fork of Paseo). Claude replies that contain Mosaic component tags render as live,
interactive components instead of text; pressing a button sends its text to the agent as the next message.

| Piece | File | What it does |
| --- | --- | --- |
| Prompt | `index.server.ts` | `agent.open.before` hook appends the GenUI instructions to every non-background agent |
| Detect + swap | `index.client.tsx` | timeline transformer: `assistant_message` containing a catalog tag becomes a plugin item |
| Renderer | `client/genui-frame.tsx` | Paseo `HtmlFrame` (sandboxed) running the bundled renderer; relays `send` to `agents.ref(id).send(...)` |
| Bundle | `frame/` → `client/frame-html.ts`, `server/prompt-text.ts`, `client/tags.ts` | generated; `frame/src` is the Mosaic renderer, `frame/lib` the catalog/prompt |

Rebuild after changing the renderer or catalog: `npm run build:frame && npm run typecheck`,
then `paseo plugin reload mosaic-genui`.

Install (on the daemon you want; plugins are trusted, unsandboxed code):

    paseo daemon config set pluginsEnabled true   # global switch for ALL plugins; then `paseo reload`
    paseo plugin install /path/to/paseo-mosaic

Known gaps: `Canvas` is not offered (HtmlFrame forbids nested frames); the prompt is injected for every
provider but only Claude was tested; `frame/src` and `frame/lib` are copies of the T3 port, so catalog
changes must be copied over by hand.
