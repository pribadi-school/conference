'use strict'

let refreshing

async function refreshSubmissions(announce = false) {
  const live = one('[data-live]')
  if (!live || document.hidden || refreshing === live) return
  refreshing = live
  try {
    const response = await fetch('/admin/submissions/live', { redirect:'manual' })
    if (!response.ok) throw Error('unavailable')
    const markup = await response.text()
    if (!live.isConnected) return
    const focused = live.contains(document.activeElement) ? document.activeElement.getAttribute('href') : null
    live.innerHTML = markup
    if (focused) Array.from(live.querySelectorAll('a')).find(a=>a.getAttribute('href')===focused)?.focus()
    if (announce) notify('Submission list refreshed.')
  } catch { if (announce && live.isConnected) notify('Could not refresh. Check that your admin session is unlocked.') }
  finally { if (refreshing === live) refreshing = null }
}

async function toggleCode(button) {
  const label = button.parentNode.querySelector('output')
  if (!label.hidden) {
    label.hidden = true
    button.textContent = 'Show code'
    return
  }
  button.disabled = true
  try {
    const response = await fetch(button.dataset.revealCode,{redirect:'manual'})
    if (!response.ok) throw Error('unavailable')
    label.textContent = (await response.json()).code
    label.hidden = false
    button.textContent = 'Hide code'
  } catch { notify('Could not reveal this code. Unlock the dashboard or generate a new code.') }
  finally { button.disabled = false }
}

document.addEventListener('click', event=>{
  const refresh = event.target.closest('[data-refresh]')
  if (refresh) {
    refreshSubmissions(true)
    return
  }
  const reveal = event.target.closest('[data-reveal-code]')
  if (reveal) {
    toggleCode(reveal)
    return
  }
})
setInterval(refreshSubmissions,15000)
