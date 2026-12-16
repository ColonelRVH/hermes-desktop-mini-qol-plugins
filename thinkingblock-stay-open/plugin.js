/**
 * thinkingblock-stay-open v1.0.1 — 2026-12-16 — MIT — ColonelRVH (built by Aigis)
 * v1.0.1: renamed from stay-open (the Colonel's naming — "stay-open" named nothing);
 *   id/name/ledger namespace move with it, so previously auto-opened blocks open
 *   once more after the rename, then hand off exactly as before.
 *
 * What: keeps the transcript's thinking blocks and the settled-turn "Worked for"
 * fold OPEN, as it was read live. One auto-open per block, remembered — every
 * toggle after that is the reader's own call and is never re-clicked.
 *
 * Why: the app folds a settled turn into one line by design (turn-work-fold.tsx),
 * and thoughts that mount already-complete "never latch, so they stay collapsed"
 * (message-parts.tsx) — which is what buries the replies spoken between tool
 * calls. The settings toggle (reasoning.collapsedByDefault) only governs the live
 * preview, not the settle. There is no config knob for the fold, so this plugin
 * is the sanctioned seam: it clicks the app's OWN disclosure toggles once, which
 * goes through the app's OWN stores — the app's persistence then holds the state.
 *
 * Mechanics (pure DOM, no React contribution needed):
 *   - MutationObserver on document.body for elements with
 *     data-slot="aui_turn-work-summary" (the fold line) and
 *     data-slot="aui_thinking-disclosure" (a thought block).
 *   - Stable content key per block: the nearest user row's durable
 *     data-message-id (prompt id — durable at send, survives the settle re-read)
 *     plus slot kind + ordinal within its response group.
 *   - Unknown key + closed toggle  -> click the toggle button once, log 'opened'
 *     to the plugin ledger. Known key -> hands off forever (what the app shows
 *     after that is the reader's own toggle state, which the app persists).
 *   - Ledger persists via ctx.storage (hermes.plugin.thinkingblock-stay-open.*), debounced.
 *
 * Known bounds (app-owned, documented not fixed): the app caps its own per-response
 * fold-open memory at 240 entries (tool-view MAX_DISCLOSURE_STATES) — beyond that
 * the app re-folds old turns and the plugin (hand-off rule) does not fight back.
 *
 * Install: this folder (name = plugin id) lives in <hermes-home>/desktop-plugins/.
 * A brand-new folder arms on a full app restart; once loaded, saves hot-reload.
 * Proof of life: the banner below prints to the renderer console on register.
 */

const VERSION = '1.0.1'
const LEDGER_KEY = 'ledger.v1'
const LEDGER_MAX = 10000 // house rule: light; trim oldest insertions past this
const SWEEP_BATCH = 12 // toggles per rAF sweep — no jank on mass-mount
const SAVE_DEBOUNCE_MS = 500
const ARM_FLAG = '__thinkingBlockStayOpenArmed' // survives hot-reload; guards double observers

const WATCH = [
  ['aui_turn-work-summary', 'f'],
  ['aui_thinking-disclosure', 't']
]

const TOGGLE = '[data-slot="disclosure-row-toggle"]'
const GROUP = '[data-slot="aui_response-group"]'

function log(msg) {
  console.log('[thinkingblock-stay-open] ' + msg)
}

export default {
  id: 'thinkingblock-stay-open', // must match the folder name
  name: 'ThinkingBlock Stay Open',
  description: 'Keeps thinking blocks and the settled-turn fold open; your toggles win after the one auto-open.',
  register(ctx) {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
      return // harness/plain-node load without DOM: nothing to arm
    }

    if (window[ARM_FLAG]) {
      log('register: another instance is already armed — skipping')
      return
    }

    window[ARM_FLAG] = true

    let ledger
    try {
      const raw = ctx.storage.get(LEDGER_KEY, null)
      ledger = raw && typeof raw === 'object' ? raw : {}
    } catch {
      ledger = {}
    }

    let saveTimer = null
    const save = () => {
      if (saveTimer !== null) return
      saveTimer = ctx.setTimeout(() => {
        saveTimer = null
        try {
          const keys = Object.keys(ledger)
          if (keys.length > LEDGER_MAX) {
            for (const k of keys.slice(0, keys.length - LEDGER_MAX)) delete ledger[k]
          }
          ctx.storage.set(LEDGER_KEY, ledger)
        } catch (err) {
          log('ledger save failed: ' + err)
        }
      }, SAVE_DEBOUNCE_MS)
    }

    // Queue of matched elements discovered by the observer, drained in small
    // rAF sweeps so a settling turn never fires a click storm.
    const queue = []
    let sweeping = false

    const promptKeyOf = el => {
      // The durable user row this block answers: walk previous siblings from the
      // response group (sections are siblings under the thread viewport, and the
      // user rows carry the app's data-message-id stamp).
      const group = el.closest(GROUP)
      let n = (group || el).previousElementSibling
      while (n && !n.hasAttribute('data-message-id')) n = n.previousElementSibling
      return n ? n.getAttribute('data-message-id') : null
    }

    const ordinalWithin = el => {
      const group = el.closest(GROUP)
      if (!group) return 0
      const slot = el.getAttribute('data-slot')
      let i = 0
      for (const n of group.children) {
        if (n === el) return i
        if (n.getAttribute('data-slot') === slot) i += 1
      }
      return i
    }

    const toggleButtonOf = el => {
      const btn = el.matches(TOGGLE) ? el : el.querySelector(TOGGLE)
      return btn && !btn.disabled ? btn : null
    }

    const process = el => {
      const kind = WATCH.find(([slot]) => el.getAttribute('data-slot') === slot)
      if (!kind) return
      const promptKey = promptKeyOf(el)
      if (!promptKey) return // unresolved scope (no durable row above yet): not ours to touch
      const key = kind[1] + ':' + promptKey + ':' + ordinalWithin(el)
      if (Object.prototype.hasOwnProperty.call(ledger, key)) return // hand-off: decided once
      const btn = toggleButtonOf(el)
      if (!btn) {
        ledger[key] = 'seen'
        save()
        return
      }
      if (btn.getAttribute('aria-expanded') === 'false') {
        ledger[key] = 'opened'
        btn.click() // the app's own onToggle -> its own store persists the state
        save()
      } else {
        ledger[key] = 'seen-open'
        save()
      }
    }

    const sweep = () => {
      let n = 0
      while (queue.length > 0 && n < SWEEP_BATCH) {
        const el = queue.shift()
        if (document.contains(el)) process(el) // mount may have unmounted it again
        n += 1
      }
      if (queue.length > 0 && !sweeping) {
        sweeping = true
        requestAnimationFrame(() => {
          sweeping = false
          sweep()
        })
      }
    }

    const collect = node => {
      if (!(node instanceof Element)) return
      for (const [slot] of WATCH) {
        if (node.getAttribute && node.getAttribute('data-slot') === slot) {
          queue.push(node)
          return
        }
        if (node.querySelector) {
          for (const hit of node.querySelectorAll('[data-slot="' + slot + '"]')) queue.push(hit)
        }
      }
    }

    const observer = new MutationObserver(muts => {
      let saw = false
      for (const m of muts) {
        for (const node of m.addedNodes) {
          if (node instanceof Element) {
            collect(node)
            saw = true
          }
        }
      }
      if (saw && queue.length > 0 && !sweeping) {
        sweeping = true
        requestAnimationFrame(() => {
          sweeping = false
          sweep()
        })
      }
    })

    observer.observe(document.body, { childList: true, subtree: true })

    ctx.onDispose(() => {
      observer.disconnect()
      delete window[ARM_FLAG]
    })

    log('armed v' + VERSION + ' — one auto-open per block, ledger ' + Object.keys(ledger).length + ' keys')
  }
}
