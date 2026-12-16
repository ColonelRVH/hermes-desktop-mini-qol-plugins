# Hermes Desktop Mini QoL Plugins

**Name:** `hermes-desktop-mini-qol-plugins` · **Date:** 2026-12-16 · **License:** MIT

Small, safe quality-of-life plugins for [Hermes Desktop](https://hermes-agent.nousresearch.com). Each plugin is a single `plugin.js` — no build step, nothing to configure beyond a tunable constant — and each one is reversible: toggle it in **Settings → Plugins** or delete its folder.

## Installation

1. Copy a plugin's folder (the folder name must equal the plugin id) into your Hermes plugins directory:
   - Windows: `%LOCALAPPDATA%\hermes\desktop-plugins\`
   - Linux/macOS: `~/.hermes/desktop-plugins/`
2. The plugin root self-watches — the row appears in **Settings → Plugins** within a few seconds; no restart needed.
3. Toggle the plugin there; delete the folder to revert completely.

## Plugins

### completion-sound-boost

Boosts the completion chime's loudness. The app synthesizes the chime with a fixed master gain (0.48) and no volume setting, so the plugin multiplies exactly that value at the audio-param level — currently ×5. Tune `MULTIPLIER` in `plugin.js` (2 = a modest doubling). If a future app build changes the gain value, the patch stops matching and the plugin quietly does nothing — a feature, not a bug.

### wide-widget-frames

Lifts the hardcoded 960px cap on chat widget frames (`::preview` widgets) so a widget spans the full chat column. A single `!important` stylesheet rule; the height band is untouched. Set `WANTED` to a smaller value (e.g. `'80%'`) if full width is too much.

### mono-ui-font

Renders chat and chrome in a monospace font without changing colors. Defaults to IBM Plex Mono prepended to the theme's mono stack; set `CHOSEN_FONT = ''` to mirror the theme's mono stack as-is. The font must be installed on your system — IBM Plex Mono, Intel One Mono and JetBrains Mono are known-good picks.

### thread-scroll-rescue

Keeps the chat thread following the conversation while the agent is running — including in background and hidden windows, where the app's own follow leg freezes. At the turn's end it lands the latest response: bottom landing by default (the latest response fully visible); flip `PIN_PROMPT_TO_TOP` in `plugin.js` to pin the prompt to the viewport top instead. Field-tested across app builds; uses the documented plugin SDK.

## License

MIT — see [LICENSE](LICENSE).