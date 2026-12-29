// A row that scrolls sideways - the room's aisle, the chips, the product
// rows - moved by a finger natively, and here also by the mouse (dragged)
// and by the wheel turned up and down. A drag is not a click: the click
// that ends it is swallowed.

export function dragScroll (element: HTMLElement): () => void {
  let startX = 0
  let startLeft = 0
  let pointer = -1
  let dragged = false

  function down (event: PointerEvent) {
    if (event.pointerType !== 'mouse' || event.button !== 0) {
      return
    }
    pointer = event.pointerId
    startX = event.clientX
    startLeft = element.scrollLeft
    dragged = false
  }
  function move (event: PointerEvent) {
    if (event.pointerId !== pointer) {
      return
    }
    const dx = event.clientX - startX
    if (!dragged && Math.abs(dx) > 6) {
      dragged = true
      element.setPointerCapture(pointer)
      element.classList.add('pw-dragging')
    }
    if (dragged) {
      element.scrollLeft = startLeft - dx
    }
  }
  function up (event: PointerEvent) {
    if (event.pointerId !== pointer) {
      return
    }
    pointer = -1
    element.classList.remove('pw-dragging')
  }
  function click (event: MouseEvent) {
    if (dragged) {
      event.preventDefault()
      event.stopPropagation()
      dragged = false
    }
  }
  function wheel (event: WheelEvent) {
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || element.scrollWidth <= element.clientWidth) {
      return
    }
    const end = element.scrollWidth - element.clientWidth
    const goingOn = event.deltaY > 0 ? element.scrollLeft < end - 1 : element.scrollLeft > 1
    if (goingOn) {
      event.preventDefault()
      element.scrollBy({ left: event.deltaY })
    }
  }

  element.addEventListener('pointerdown', down)
  element.addEventListener('pointermove', move)
  element.addEventListener('pointerup', up)
  element.addEventListener('pointercancel', up)
  element.addEventListener('click', click, true)
  element.addEventListener('wheel', wheel, { passive: false })
  return () => {
    element.removeEventListener('pointerdown', down)
    element.removeEventListener('pointermove', move)
    element.removeEventListener('pointerup', up)
    element.removeEventListener('pointercancel', up)
    element.removeEventListener('click', click, true)
    element.removeEventListener('wheel', wheel)
  }
}
