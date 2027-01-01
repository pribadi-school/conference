'use strict'

function bindPortraitPosition(frame, getCrop, update) {
  const pointers = new Map()

  function pan(dx, dy) {
    const crop = getCrop()
    if (!crop || !frame.clientWidth) return
    const { image, zoom, x, y } = crop
    const side = Math.max(1, Math.floor(Math.min(image.naturalWidth, image.naturalHeight) / zoom))
    const scale = side / frame.clientWidth
    const shift = (value, delta, available) => available > 0 ?
      Number(Math.max(0, Math.min(1, value - delta * scale / available)).toFixed(7)) : value
    update(shift(x, dx, image.naturalWidth - side), shift(y, dy, image.naturalHeight - side))
  }

  frame.addEventListener('pointerdown', event => {
    if (!getCrop() || event.button !== 0 || pointers.size >= 2) return
    frame.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    frame.setAttribute('data-dragging', '')
  })
  frame.addEventListener('pointermove', event => {
    const previous = pointers.get(event.pointerId)
    if (!previous) return
    pan((event.clientX - previous.x) / pointers.size, (event.clientY - previous.y) / pointers.size)
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  })
  for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    frame.addEventListener(eventName, event => {
      pointers.delete(event.pointerId)
      if (!pointers.size) frame.removeAttribute('data-dragging')
    })
  }
  frame.addEventListener('keydown', event => {
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
    if (!getCrop() || !direction) return
    event.preventDefault()
    const step = event.shiftKey ? 18 : 5
    pan(direction[0] * step, direction[1] * step)
  })
}
