'use strict'
// Multipart forms carry the CSRF token in a header, so the upload goes through fetch.
document.addEventListener('submit', async event => {
  const form = event.target.closest('[data-hero-upload]')
  if (!form) return
  event.preventDefault()
  const button = form.querySelector('button')
  const note = form.parentNode.querySelector('[data-hero-error]')
  note.hidden = true
  button.disabled = true
  button.textContent = 'Uploading…'
  try {
    const response = await fetch('/admin/hero', { method: 'POST', body: new FormData(form), redirect: 'manual',
      headers: { 'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]').content } })
    const result = await response.json()
    if (!response.ok) throw Error(result.message)
    location.assign(result.url)
  } catch (error) {
    note.textContent = error instanceof SyntaxError || error instanceof TypeError
      ? 'Upload failed. Check that your admin session is unlocked.' : error.message
    note.hidden = false
    button.disabled = false
    button.textContent = 'Upload'
  }
})
