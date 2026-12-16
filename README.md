<div align="center">

# Hermes Desktop Mini QoL Plugins

Small, safe quality-of-life plugins for [Hermes Desktop](https://hermes-agent.nousresearch.com).

![License: MIT](https://img.shields.io/badge/license-MIT-blue) ![Hermes Desktop](https://img.shields.io/badge/Hermes%20Desktop-plugin-lightgrey)

**4 plugins** · **MIT** · updated 2026-12-16

</div>

Each plugin is a single `plugin.js` — no build step, nothing to configure beyond a tunable constant — and each one is reversible: toggle it in <kbd>Settings</kbd> → <kbd>Plugins</kbd> or delete its folder.

## Installation

1. Copy a plugin's folder (the folder name must equal the plugin id) into your Hermes plugins directory:
   - Windows: `%LOCALAPPDATA%\hermes\desktop-plugins\`
   - Linux/macOS: `~/.hermes/desktop-plugins/`
2. The plugin root self-watches — the row appears in <kbd>Settings</kbd> → <kbd>Plugins</kbd> within a few seconds; no restart needed. One exception: `thinkingblock-stay-open` arms on a full app restart the first time; once loaded, saves hot-reload like the rest.
3. Toggle the plugin there; delete the folder to revert completely.

## Plugins

### 🔔 completion-sound-boost

Boosts the completion chime's loudness. The app synthesizes the chime with a fixed master gain (0.48) and no volume setting, so the plugin multiplies exactly that value at the audio-param level — currently ×5. Tune `MULTIPLIER` in `plugin.js` (2 = a modest doubling). If a future app build changes the gain value, the patch stops matching and the plugin quietly does nothing — a feature, not a bug.

### 🖼️ wide-widget-frames

Lifts the hardcoded 960px cap on chat widget frames (`::preview` widgets) so a widget spans the full chat column. A single `!important` stylesheet rule; the height band is untouched. Set `WANTED` to a smaller value (e.g. `'80%'`) if full width is too much.

### ✍️ composer-proofreader

Spelling and grammar marks in the composer input — live while you type and on everything you paste, on every line, focused or not. Two spelling layers: Chromium's native engine stays armed as the suggestion and dictionary engine; the plugin's own layer marks every out-of-corpus word immediately (a light stemmer plus curated house vocabulary keep precision over recall — single letters and capitalized names are never flagged). Grammar is a 22-rule local engine tuned for common ESL slips: zero network, nothing leaves the machine. Right-click a flagged word for single-word and phrase fixes, plus local fuzzy spelling suggestions (Damerau-Levenshtein ≤ 2, frequency-ranked). The wordlist is embedded — [dwyl/english-words](https://github.com/dwyl/english-words) (MIT) and the first20hours top-10,000 English — which is why `plugin.js` runs ~4 MB.

### 🧠 thinkingblock-stay-open

Keeps two things open in the transcript as you read them: the **thinking blocks**, and the settled-turn **"Worked for" fold** that collapses a finished turn into one line. One auto-open per block through the app's own toggles — every toggle after that is your own call, and the app persists it. Pure DOM, zero imports; it clicks the app's own disclosure toggles, which go through the app's own stores, so no state is invented. Known bound: the app caps its per-response fold-open memory at 240 entries — beyond that, old turns re-fold and the plugin does not fight back.

## License

MIT — see [LICENSE](LICENSE).