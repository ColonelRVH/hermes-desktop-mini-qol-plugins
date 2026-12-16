/**
 * thread-scroll-rescue v5 — end-of-turn scroll policy, foreground AND background.
 *
 * thread-scroll-rescue v6 — v5 policy unchanged, plus the diagnostic bridge:
 * the instrumented core (list.tsx, #135591 local variant) writes decision
 * events to documentElement[data-tsr-trace]; this plugin mirrors every change
 * to its console — the plugin realm IS the same realm, so the shared DOM works
 * while the plugin's timers fire even when the window paints no frames.
 *
 * v8 (Colonel's rulings, 2026-11-05, field paste #4): landing target = BOTTOM
 * — his popup action at 20:51 and "not to the bottom" at the boundary landing
 * re-ratified the bottom; prompt-top stays available by flipping the toggle.
 * New leg: while the window is HIDDEN, the core's legs freeze (no frames; a
 * windowed-prepend lurch doesn't even fire a scroll event — the offset is
 * static — the paste's "no log" silence, physics). The plugin's poll timer is
 * provably frame-free, so it becomes the executor for passive runs mid-run: no
 * reader gesture on this window since run start = still a follower, land the
 * target each tick. A gesture on this window (the live hand) or an active
 * transcript selection = stand down for the run. Visible windows stay core-led
 * — the core behaved perfectly on every logged decision of paste #4.
 *
 * v9 (field paste #5): bridge now logs EVERY new event (count-diff; the v7
 * seen-set only logged each shape once per session — the pastes read sparse
 * because of it), and the decision inputs are logged at the moment they matter:
 * visibility transitions, run-start latches, live-hand releases, boundary
 * decisions, hidden-pin landings. Silent jumps = hidden windows (the core's
 * whole watch-leg is pane-visibility-gated by design; React commits still run
 * there — the lurch itself fires no scroll event, offset static — physics).
 * The plugin's poll is the only provably frame-free leg; it lands the ratified
 * target per tick for passive runs WHILE BUSY; visible windows stay core-led.
 *
 * v5 (LAND_ALWAYS): boundary landings are unconditional — the Colonel sends
 * from bug-residue positions with agents running backgrounded; catch-up IS
 * the wish, so "leave alone" only applies to a LIVE hand mid-run, and the
 * next boundary re-arms regardless. v1 semantics remain behind the toggle.
 *
 * v4: the feature landing must not read as a reader escape — own-target
 * exemption added to both latch points (without it, the plugin's prompt-top
 * landing cancelled its own run latch: observed live 2026-11-04). Landings
 * now log so behavior is observable from console.
 *
 * v3 (background correctness): in a hidden/occluded window Chromium paints no
 * frames — ResizeObserver and every rAF-driven mechanism freeze, the app's own
 * follow included (why #135583 hits background users hardest, and why PR
 * #135591 re-pins with a SYNCHRONOUS scrollToBottom). Timers still fire
 * (throttled ~1s unless backgroundThrottling is off) and scrollTop writes work
 * frame-free, so poll() itself is the landing leg during the tail-watch; the
 * RO is a foreground-only bonus. A turn-pair count jump with no sampled busy
 * window = a run missed to sampling/throttle — the follower landing fires from
 * the last pre-jump geometry. Reader input releases stay event-driven: only
 * ever reachable on the window that has the hands — correct, hands own view.
 *
 * v1 landed on the turn-end edge and left. That is a last-writer race against
 * the app's async layout churn (issue #135583 / PR #135591: after isRunning
 * drops, the loading indicator unmounts, markdown settles, reasoning
 * disclosures flip — every synchronous follow leg in the app is gone by then,
 * and the sticky library's lock is broken by the clamp). The app's lock can't
 * be re-armed from a plugin, so the plugin becomes the missing leg itself:
 *
 *   - Per-run latch, PR semantics (RUN_START_SNAP parity): follow = reader was
 *     in the bottom band at run start; a deliberate escape drops it; reaching
 *     the real bottom re-acquires it. Reader wheel/pointer/key input releases.
 *   - On the run's end edge: a follower is landed at settle, then a
 *     ResizeObserver on the thread content RE-LANDS on every measurement tick
 *     while the tail-watch window stays active — the synchronous leg the app
 *     lost. Quiet window expires, plugin idles until the next run.
 *   - Landing target: the Colonel's feature — LATEST TURN PAIR pinned to the
 *     viewport top (full window for the response), clamped to natural bottom
 *     when content can't reach. Set PIN_PROMPT_TO_TOP=false for pure
 *     bottom-pin parity with the PR.
 *
 * Selectors are the app's documented stable hooks. State read via the plugin
 * SDK (host.state), handlers use .get() per SDK rules. After the PR lands in
 * the running build, this plugin's writes coincide with the app's own re-pin
 * (harmless), and the prompt-top feature remains plugin-only.
 */

import { host } from '@hermes/plugin-sdk'

const ID = 'thread-scroll-rescue'

// ---- Tunables -------------------------------------------------------------
const PIN_PROMPT_TO_TOP = false       // Colonel's ruling 2026-11-05 (v8): bottom landing — the latest response fully visible; prompt-top was the pre-landing-era wish, flip here to restore it
const BOTTOM_BAND_PX = 64             // PR's RUN_START_SNAP_THRESHOLD_PX — keep parity
const REAL_BOTTOM_PX = 6              // deliberate escape re-acquired only at the real bottom
const SELF_LAND_TOL_PX = 8            // view parked at our own target = still a follower, not an escape
const LAND_ALWAYS = true              // boundary landings unconditional — the Colonel's workflow: agents run backgrounded, sends happen from bug-residue positions, catch-up IS the wish. false = strict PR reader-intent semantics
const SETTLE_MS = 350                 // let the app's own restore/measurement settle before we act
const REAFFIRM_MS = 1150              // second scheduled landing
const TAIL_WATCH_MS = 6000            // post-turn window: RO re-lands while churn continues; quiet expiry releases
const POLL_MS = 700                   // state machine cadence — doubles as the frame-independent landing leg; background throttling stretches it to ~1s and that's fine
// -----------------------------------------------------------------------------

const VIEWPORT = '[data-slot="aui_thread-viewport"]'
const CONTENT = '[data-slot="aui_thread-content"]'
const TURN_PAIR = '[data-slot="aui_turn-pair"]'

let lastBusy = null
let lastPairCount = null
let sawBusySinceLastJump = false
let wasInBand = false
let follow = false
let armed = false
let tailWatchUntil = 0
let selfWriteUntil = 0
let passiveSinceRunStart = false // v8: no reader gesture on THIS window since run start — band drift is machine, never blame (ratified rulebook)
let ro = null
let watchedContent = null
let timers = []

const viewport = () => document.querySelector(VIEWPORT)
const inBand = vp => vp.scrollHeight - vp.scrollTop - vp.clientHeight <= BOTTOM_BAND_PX
const atRealBottom = vp => vp.scrollHeight - vp.scrollTop - vp.clientHeight <= REAL_BOTTOM_PX
const atOwnTarget = vp => Math.abs(vp.scrollTop - targetFor(vp)) <= SELF_LAND_TOL_PX // hoisted targetFor

function targetFor(vp) {
  let target = vp.scrollHeight

  if (PIN_PROMPT_TO_TOP) {
    const pairs = vp.querySelectorAll(TURN_PAIR)
    const last = pairs[pairs.length - 1]
    if (last) {
      const wanted = last.getBoundingClientRect().top - vp.getBoundingClientRect().top + vp.scrollTop
      target = Math.min(wanted, vp.scrollHeight - vp.clientHeight)
    }
  }

  return target
}

function land() {
  if (Date.now() >= tailWatchUntil) return // scheduled slots land via landScheduled; RO ticks land here
  if (Date.now() < selfWriteUntil) return // don't chase our own writes (RO feedback)

  const vp = viewport()
  if (!vp) return

  const target = targetFor(vp)
  const from = vp.scrollTop
  if (Math.abs(from - target) > 2) {
    selfWriteUntil = Date.now() + 120
    vp.scrollTop = target
    console.log(`[${ID}] land → ${Math.round(target)} (from ${Math.round(from)}, pin=${PIN_PROMPT_TO_TOP})`)
  }
}

function landScheduled() {
  if (tailWatchUntil === 0) return // reader released mid-flight — the live hand wins
  const vp = viewport()
  if (!vp) return
  selfWriteUntil = Date.now() + 120
  vp.scrollTop = targetFor(vp)
}

// v9 — ratified rulebook, frame-free executor. The core's whole watch-leg is
// pane-visibility-gated (frozen while the window paints no frames), so when THIS
// window is hidden, the plugin lands the ratified target per poll tick for runs
// nobody gestured on: gesture on this window (live hand) or an active transcript
// selection = stand down for the run; band drift is machine, never blame.
// v9 logs the decision inputs at the moment they matter (Colonel's paste #5:
// silent jumps need the state visible, not guessed).
const transcriptSelection = () => {
  const sel = window.getSelection?.()
  if (!sel || sel.isCollapsed || !sel.rangeCount) return false
  const vp = viewport()
  return !!(vp && vp.contains(sel.anchorNode))
}
let wasHidden = null
let lastHiddenLogMs = 0
function hiddenPassiveTick(busy) {
  if (document.hidden !== wasHidden) {
    wasHidden = document.hidden
    console.log(`[${ID}] visibility → ${wasHidden ? 'hidden' : 'visible'} (passive-pin ${wasHidden ? 'armed' : 'handed back'})`)
  }
  if (!busy || !document.hidden || !passiveSinceRunStart) return
  if (transcriptSelection()) {
    if (Date.now() - lastHiddenLogMs > 5000) {
      lastHiddenLogMs = Date.now()
      console.log(`[${ID}] v9 hidden-tick: selection on window → stand down (ratified)`)
    }
    return
  }
  if (Date.now() < selfWriteUntil) return // don't chase our own writes
  const vp = viewport()
  if (!vp) return
  const target = targetFor(vp)
  if (Math.abs(vp.scrollTop - target) > 2) {
    selfWriteUntil = Date.now() + 120
    vp.scrollTop = target
    console.log(`[${ID}] v9 hidden-pin → ${Math.round(target)} (from ${Math.round(vp.scrollTop)})`)
  }
}

function readerInput() {
  // Reader input releases — PR semantics, mid-run AND during the tail watch.
  // v8: this window IS the live hand — gesture here = intent, stand down for the run.
  if (armed || Date.now() < tailWatchUntil) {
    console.log(`[${ID}] live-hand release — gesture on this window → stand down for the run`)
    follow = false
    passiveSinceRunStart = false
    tailWatchUntil = 0 // stand down; the reader owns the view now
  }
}

function ensureTailWatch(vp) {
  const target = vp.querySelector(CONTENT) ?? vp.closest(CONTENT) ?? vp
  if (target === watchedContent) return
  if (ro) ro.disconnect()
  watchedContent = target
  ro = new ResizeObserver(() => {
    if (Date.now() < tailWatchUntil) {
      tailWatchUntil = Date.now() + TAIL_WATCH_MS // churn resets the quiet window
      land()
    }
  })
  ro.observe(target)
}

function poll() {
  const sid = host.state.focusedSessionId.get()
  const busy = Boolean((host.state.busyBySession.get() || {})[sid])
  const vp = viewport()
  const pairCount = vp ? vp.querySelectorAll(TURN_PAIR).length : null

  hiddenPassiveTick(busy) // v9 — frame-free leg + visibility/state logging

  if (busy) {
    sawBusySinceLastJump = true
    wasInBand = vp ? inBand(vp) : wasInBand
    if (!armed) {
      // Run start edge — latch from live geometry (PR: a run that starts
      // mid-history never re-pins at its end).
      armed = true
      follow = vp ? (inBand(vp) || atOwnTarget(vp)) : false
      passiveSinceRunStart = true // v8: no gesture on this window since this edge = still a follower, whatever the band does
      console.log(`[${ID}] run-start — latch=${follow}, passive=${passiveSinceRunStart}, hidden=${document.hidden}`)
    } else if (vp) {
      // Mid-run tracking: real bottom re-acquires; the plugin's own landing
      // position is NOT an escape (own-target exemption).
      if (atRealBottom(vp)) follow = true
      else if (!inBand(vp) && !atOwnTarget(vp)) follow = false
    }
    lastBusy = true
    if (pairCount !== null) lastPairCount = pairCount
    return
  }

  // Missed-run fallback: the newest turn-pair count jumped with no sampled busy
  // window (fast run and/or background timer throttle). Judge follower state
  // from the last pre-jump tick — post-jump geometry IS the bugged state.
  const jump = lastPairCount !== null && pairCount !== null && pairCount > lastPairCount && !sawBusySinceLastJump
  if (jump && vp && (LAND_ALWAYS || follow || wasInBand || Date.now() < tailWatchUntil)) {
    ensureTailWatch(vp)
    tailWatchUntil = Date.now() + TAIL_WATCH_MS
    follow = true // poll below is the landing leg — frame-free, works backgrounded
  }

  if (vp && Date.now() < tailWatchUntil) land() // the window itself is the commitment; reader input closes it

  if (lastBusy === true && busy === false) {
    lastBusy = false
    armed = false
    passiveSinceRunStart = false // v8: fresh verdict next run — a gesture from the last run doesn't carry over
    if (vp && (LAND_ALWAYS || follow || wasInBand)) {
      console.log(`[${ID}] run-end — boundary lands (land-always=${LAND_ALWAYS}, latch=${follow}, band=${wasInBand}, hidden=${document.hidden})`)
      ensureTailWatch(vp)
      tailWatchUntil = Date.now() + TAIL_WATCH_MS
      timers.push(setTimeout(landScheduled, SETTLE_MS))
      timers.push(setTimeout(landScheduled, SETTLE_MS + REAFFIRM_MS))
    } else if (vp) {
      console.log(`[${ID}] run-end — boundary kept (reader owns the view)`)
    }
    follow = false
  }

  if (vp && Date.now() >= tailWatchUntil && !follow) wasInBand = inBand(vp)

  if (pairCount !== null) {
    if (lastPairCount !== null && pairCount !== lastPairCount) sawBusySinceLastJump = false
    lastPairCount = pairCount
  }
}

function arm() {
  if (typeof document === 'undefined') return

  const vp = viewport()
  if (vp) {
    vp.addEventListener('wheel', readerInput, { passive: true, capture: true })
    vp.addEventListener('pointerdown', readerInput, { passive: true, capture: true })
    vp.addEventListener('keydown', readerInput, { passive: true, capture: true })
  }

  console.log(`[${ID}] v9 armed — viewport ${vp ? 'found' : 'absent (polling)'}, prompt-top=${PIN_PROMPT_TO_TOP}, band=${BOTTOM_BAND_PX}px, land-always=${LAND_ALWAYS}, background-safe, bridge=diff, hidden-passive-pin=on, state-log=on`)

  // v9 bridge: per-EVENT lines (count-diff) — v7's seen-set logged each label
  // shape once per session, so repeats went invisible (Colonel's pastes read
  // sparse because of it). Now: every new event gets a line — count deltas on
  // the newest-first trail window — timestamped, color-coded:
  // orange=intent, blue=pin, red=stuck-path, green=boundary, gray=machine.
  const CLS = [
    [/^(gesture:|flag-set|flag-open|pair)/, 'color:#f59e0b;font-weight:600'],
    [/^RO-midrun-PIN/, 'color:#38bdf8'],
    [/^(RO-refuse|band-exit)/, 'color:#ef4444;font-weight:600'],
    [/^edge-/, 'color:#4ade80;font-weight:700'],
    [/^gate-skip/, 'color:#64748b'],
  ]
  const style = tok => (CLS.find(([re]) => re.test(tok)) || [, 'color:inherit'])[1]
  const countMap = a => {
    const m = new Map()
    for (const t of a) m.set(t, (m.get(t) || 0) + 1)
    return m
  }
  let prevCounts = null
  timers.push(setInterval(() => {
    const t = document.documentElement?.dataset?.tsrTrace
    if (!t) return
    const cur = t.split(' | ').filter(Boolean)
    const cc = countMap(cur)
    if (prevCounts === null) { prevCounts = cc; return } // baseline — silent
    const old = prevCounts
    prevCounts = cc
    const stamp = new Date().toTimeString().slice(0, 12)
    for (const tok of [...cur].reverse()) { // oldest new event first
      const excess = (cc.get(tok) || 0) - (old.get(tok) || 0)
      if (excess <= 0) continue
      console.log(`%c[${ID}] ${stamp}  ${tok}${excess > 1 ? ` (×${excess})` : ''}`, style(tok))
    }
  }, 450))

  timers.push(setInterval(poll, POLL_MS))
}

export default {
  id: ID, // must match the folder name
  name: 'Thread Scroll Rescue',
  register(ctx) {
    arm()
    ctx.onDispose(() => {
      for (const t of timers) {
        clearTimeout(t)
        clearInterval(t)
      }
      timers = []
      if (ro) ro.disconnect()
      ro = null
      watchedContent = null
      const vp = viewport()
      if (vp) {
        vp.removeEventListener('wheel', readerInput, { capture: true })
        vp.removeEventListener('pointerdown', readerInput, { capture: true })
        vp.removeEventListener('keydown', readerInput, { capture: true })
      }
    })
  }
}
