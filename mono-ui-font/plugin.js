export default {
  id: 'mono-ui-font',
  name: 'Mono UI font',
  description: 'Use the theme monospace stack for chat and chrome, without changing colors.',
  register(ctx) {
    // Put your chosen font name here — this version actually uses it.
    // Empty string = original behavior (mirror the theme's mono stack).
    const CHOSEN_FONT = 'IBM Plex Mono'
	// IBM Plex Mono, Intel One Mono, JetBrains Mono
    const apply = () => {
      const root = document.documentElement
      const themeMono = getComputedStyle(root).getPropertyValue('--dt-font-mono').trim()
      const stack = CHOSEN_FONT
        ? themeMono
          ? `"${CHOSEN_FONT}", ${themeMono}`
          : `"${CHOSEN_FONT}"`
        : themeMono
      if (!stack) return
      root.style.setProperty('--dt-font-sans', stack, 'important')
      root.style.setProperty('--font-sans', stack, 'important')
    }
    apply()
    const observer = new MutationObserver(apply)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] })
    const timer = setInterval(apply, 1000)
    ctx.onDispose(() => {
      clearInterval(timer)
      observer.disconnect()
      document.documentElement.style.removeProperty('--dt-font-sans')
      document.documentElement.style.removeProperty('--font-sans')
    })
  }
}