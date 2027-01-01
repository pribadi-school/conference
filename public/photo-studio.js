'use strict'

document.addEventListener('submit', async event => {
  const form = event.target
  if (form.matches('[data-studio-discard]')) {
    event.preventDefault()
    const button = form.querySelector('button')
    if (button.disabled) return
    button.disabled = true
    const status = document.querySelector('[data-studio-action-status]')
    status.hidden = false
    try {
      const response = await fetch(form.action, { method: 'POST', body: new URLSearchParams(new FormData(form)) })
      const result = await response.json()
      status.textContent = result.message
      await refreshStudio({ force: true })
    } catch { status.textContent = 'Could not discard the draft. Please try again.' }
    finally { button.disabled = false }
    return
  }
  const studio = form.matches('[data-photo-studio]')
  if (!studio && !form.matches('[data-hero-photo-upload]')) return
  event.preventDefault()
  const button = form.querySelector('button')
  if (button.disabled) return
  const status = form.querySelector('[data-hero-upload-status]')
  const files = form.elements[studio ? 'photo' : 'photos'].files
  status.hidden = false
  if (!files.length || files.length > (studio ? 1 : 10) || [...files].some(file => file.size > 5 * 1024 * 1024)) {
    status.textContent = studio ? 'Choose one photo, up to 5 MB.' : 'Choose 1–10 files, up to 5 MB each.'
    return
  }
  button.disabled = true
  status.textContent = studio ? 'Submitting photo…' : 'Uploading photos…'
  try {
    const response = await fetch(form.action, {
      method: 'POST', body: new FormData(form), redirect: 'manual',
      headers: { 'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]').content }
    })
    if (response.type === 'opaqueredirect' || response.status === 403) {
      throw Error('Sign in again before uploading.')
    }
    const result = await response.json()
    if (!response.ok) throw Error(result.message || 'Could not upload the photos.')
    if (result.redirect) {
      window.location.assign(result.redirect)
      return
    }
    form.reset()
    status.textContent = 'Photo queued. The result will appear under Your portraits.'
    button.disabled = false
    await refreshStudio({ force: true })
  } catch (error) {
    status.textContent = error instanceof SyntaxError || error instanceof TypeError ?
      'Could not upload the photos. Please try again.' : error.message
    button.disabled = false
  }
})

let refreshingStudio = false
let studioRequest = 0
async function refreshStudio({ force = false } = {}) {
  const current = document.querySelector(force ? '[data-studio-results]' : '[data-studio-pending]')
  if (!current || document.hidden || (refreshingStudio && !force)) return
  refreshingStudio = true
  const request = ++studioRequest
  try {
    const response = await fetch(current.dataset.studioResults, { redirect: 'manual' })
    if (!response.ok) return
    const template = document.createElement('template')
    template.innerHTML = await response.text()
    const next = template.content.querySelector('[data-studio-results]')
    if (request === studioRequest && next && current.isConnected && (force || !current.contains(document.activeElement)) &&
        next.innerHTML.trim() !== current.innerHTML.trim()) current.replaceWith(next)
  } catch {
    // Keep the current list available when the status check cannot reach the server.
  } finally { if (request === studioRequest) refreshingStudio = false }
}
setInterval(refreshStudio, 4000)
document.addEventListener('click', event => {
  if (event.target.closest('[data-studio-refresh]')) refreshStudio({ force: true })
})

