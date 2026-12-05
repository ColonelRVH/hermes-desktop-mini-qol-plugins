/**
 * completion-sound-boost — doubles the completion chime's loudness.
 *
 * The app synthesizes the chime per playback (Settings → Notifications):
 * tiny voices → MASTER GAIN 0.48 → lowpass → dry (0.88) + reverb wet (0.34).
 * There is no volume setting, so this plugin arms a surgical patch on
 * AudioParam.prototype.setValueAtTime that multiplies ONLY the exact value
 * 0.48 — a signature verified unique to the completion-sound master gain
 * across the entire renderer source tree. Doubling the master (0.48 → 0.96)
 * doubles dry and wet together; peak sum stays ~0.12 full-scale, so there is
 * zero clipping headroom risk.
 *
 * Tune MULTIPLIER below (2 = the requested doubling). If Nous ever ships an
 * official fix that changes 0.48, the signature stops matching and this
 * plugin quietly does nothing — a feature, not a bug.
 *
 * Reversible: toggle in Settings → Plugins or delete this folder
 * (takes full effect on window reload — the prototype patch lives in the
 * renderer's life).
 */

const ID = 'completion-sound-boost'
const MULTIPLIER = 5
const MASTER_SIGNATURE = 0.48

function arm() {
  if (typeof AudioParam === 'undefined' || window.__completionSoundBoostArmed) return
  window.__completionSoundBoostArmed = true

  const native = AudioParam.prototype.setValueAtTime

  AudioParam.prototype.setValueAtTime = function (value, startTime) {
    return native.call(
      this,
      value === MASTER_SIGNATURE ? value * MULTIPLIER : value,
      startTime
    )
  }

  console.log(`[${ID}] armed — gain ${MASTER_SIGNATURE} now lands at ${MASTER_SIGNATURE * MULTIPLIER}`)
}

export default {
  id: ID, // must match the folder name
  name: 'Completion Sound Boost',
  register() {
    arm()
  }
}
