'use strict'
const live = one('[data-live]')
if (live) {
  let loading = false
  async function refresh(announce = false) {
    if (document.hidden || loading) return
    loading = true
    try {
      const response = await fetch('/admin/submissions/live', { redirect:'manual' })
      if (!response.ok) throw Error('unavailable')
      // Keep focus on the same revision when the list refreshes in the background.
      const focused = live.contains(document.activeElement) ? document.activeElement.getAttribute('href') : null
      live.innerHTML = await response.text()
      if (focused) Array.from(live.querySelectorAll('a')).find(a=>a.getAttribute('href')===focused)?.focus()
      if (announce) notify('Submission list refreshed.')
    } catch { if (announce) notify('Could not refresh. Check that your admin session is unlocked.') }
    finally { loading = false }
  }
  one('[data-refresh]').onclick = () => refresh(true)
  setInterval(refresh,15000)
}
for (const button of all('[data-reveal-code]')) {
  button.onclick = async () => {
    const label = button.parentNode.querySelector('output')
    if (!label.hidden) { label.hidden=true;button.textContent='Show code';return }
    try {
      const response = await fetch(button.dataset.revealCode,{redirect:'manual'})
      if (!response.ok) throw Error('unavailable')
      label.textContent = (await response.json()).code
      label.hidden=false
      button.textContent='Hide code'
    } catch { notify('Could not reveal this code. Unlock the dashboard or generate a new code.') }
  }
}
