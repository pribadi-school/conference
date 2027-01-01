'use strict'

function initPortraitEditor(form) {
  const { photo, zoom, tone, crop_x: cropX, crop_y: cropY } = form.elements
  const editor = form.querySelector('.badge-editor')
  const frame = editor.querySelector('[data-crop-frame]')
  const preview = frame.querySelector('[data-crop-preview]')
  const savedPhoto = frame.querySelector('[data-badge-photo]')
  const initials = frame.querySelector('[data-badge-initials]')
  const center = editor.querySelector('[data-center-photo]')
  const status = editor.querySelector('[data-crop-status]')
  let original, selectedStudioPhoto, pending
  let sourceId = 0
  let redraw = 0

  function report(message) {
    status.textContent = message
    status.hidden = !message
  }

  function draw() {
    if (!original || redraw) return
    redraw = requestAnimationFrame(() => {
      redraw = 0
      if (!form.isConnected) return
      toneImage(original, Number(zoom.value), tone.value, Number(cropX.value), Number(cropY.value), preview)
      preview.hidden = false
      savedPhoto.hidden = initials.hidden = true
    })
  }

  async function readPhoto(url, id) {
    const image = new Image()
    image.src = url
    await image.decode()
    if (id !== sourceId || !form.isConnected) return false
    original = image
    frame.tabIndex = 0
    frame.classList.add('is-positionable')
    center.disabled = false
    return true
  }

  function reset(x, y) {
    cropX.value = x
    cropY.value = y
    draw()
  }

  async function useFile(loadFile, studio) {
    const id = ++sourceId
    pending = true
    report('Opening photo…')
    let url
    try {
      const file = await loadFile()
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
        throw Error('Choose a JPEG, PNG or WebP photo up to 5 MB.')
      }
      url = URL.createObjectURL(file)
      if (!await readPhoto(url, id)) return
      selectedStudioPhoto = studio ? file : null
      if (studio) photo.value = ''
      reset(0.5, studio ? 0 : 0.3846154)
      report(studio ? 'Studio portrait selected. Position your photo and save the profile.' : '')
      if (studio) frame.focus()
    } catch (error) {
      if (id !== sourceId) return
      if (!studio) photo.value = ''
      report(error.message.startsWith('Choose ') ? error.message : 'This photo could not be opened. Please try again.')
      if (!original && editor.dataset.original && await readPhoto(editor.dataset.original, id).catch(() => false)) draw()
    } finally {
      if (url) URL.revokeObjectURL(url)
      if (id === sourceId) pending = false
    }
  }

  photo.addEventListener('change', () => {
    const file = photo.files[0]
    if (file) void useFile(() => file, false)
  })
  document.querySelector('#photo-studio')?.addEventListener('click', event => {
    const button = event.target.closest('[data-use-studio-photo]')
    if (!button || button.disabled) return
    button.disabled = true
    void useFile(async () => {
      const response = await fetch(button.dataset.useStudioPhoto, { redirect: 'manual' })
      if (!response.ok) throw Error('Photo unavailable')
      return new File([await response.blob()], 'studio-portrait.webp', { type: 'image/webp' })
    }, true).finally(() => { button.disabled = false })
  })
  for (const control of form.querySelectorAll('input[name=tone], input[name=zoom]')) control.addEventListener('input', draw)
  center.addEventListener('click', () => reset(0.5, 0.5))

  bindPortraitPosition(frame, () => original && {
    image: original, zoom: Number(zoom.value), x: Number(cropX.value), y: Number(cropY.value)
  }, reset)
  if (editor.dataset.original) void readPhoto(editor.dataset.original, sourceId).then(draw).catch(() => {})
  return { loading: () => pending, studioPhoto: () => selectedStudioPhoto }
}
