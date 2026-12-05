/**
 * wide-widget-frames v1.0.0 — 2026-12-05 — MIT — ColonelRVH (built by Iuno)
 *
 * What: lifts the 960px cap on chat widget frames (::preview) so a widget
 * spans the full chat column.
 *
 * Why: the cap is hardcoded — apps/desktop/src/components/assistant-ui/
 * inline-preview-directive.tsx exports MAX_FRAME_WIDTH = 960 and stamps it as
 * an INLINE style on the frame wrapper span; no config knob exists.
 * An !important stylesheet rule outranks a plain inline style, so this plugin
 * is the stylesheet. Height band untouched (content-follows up to 1200px).
 *
 * Scope: attribute selectors read inline style attributes only. The frame
 * wrapper span is the app's only element carrying an inline
 * "max-width: 960px", so the rule lands exactly on widget frames and
 * nothing else. Chat column width then rules the frame — widgets are
 * authored fluid, so they fill it.
 *
 * Install: this folder (name = plugin id) lives in
 * <hermes-home>/desktop-plugins/. The root self-watches; saves hot-reload.
 * Remove the folder to revert.
 */

const WANTED = '100%' // Colonel's ruling 2026-12-05: full column width
const TAG_ID = 'wide-widget-frames-style'

export default {
  id: 'wide-widget-frames', // must match the folder name
  name: 'Wide Widget Frames',
  register(ctx) {
    if (document.getElementById(TAG_ID)) return // hot-reload raced a leftover tag
    const style = document.createElement('style')
    style.id = TAG_ID
    style.textContent =
      'span[style*="max-width: 960px"] { max-width: ' + WANTED + ' !important; }'
    document.head.appendChild(style)
    console.log('[wide-widget-frames] armed — widget frames span the chat column')
    ctx.onDispose(() => style.remove())
  }
}
