Mosaic GenUI makes agent replies render as interactive UI instead of markdown. A comparison becomes option cards with a chart, a plan becomes steps, and a question that needs your input becomes a form. Pressing a button, choice or form submit sends its text to the agent as your next message.

## How it works

The plugin adds instructions to the system prompt of every agent that is opened while it is enabled. The instructions describe 52 components and tell the model to use them only when the content has that shape, so short answers stay plain text. In the app, a reply that contains a component tag is drawn in a sandboxed frame with no network access. Replies without tags are left to Paseo's normal renderer.

## Setup

Requires Paseo 0.21.1 or later. No accounts, tokens or settings. The app asks you to allow the plugin once for each host. Agents that were already open when you installed the plugin do not get the instructions, so start a new agent.

## What to know

- The instructions add about 16,000 characters to each agent's system prompt.
- They apply to every agent except background agents. There is no per-workspace switch.
- Rendering and button clicks were verified with Claude agents in the web app, and rendering in the macOS desktop app. Other providers and the mobile apps were not tested.
- The plugin sends nothing outside Paseo. It reads the text of assistant messages to detect component tags and sends a message to the agent only when you press a rendered control.
