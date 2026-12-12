interface Point { x: number; y: number }
interface Drag {
  start: Point;
  offset: Point;
  pointerId?: number;
}

export function createPhotoDrag(viewport: HTMLElement, image: HTMLImageElement) {
  let offset: Point = { x: 0, y: 0 };
  let drag: Drag | undefined;

  function moveTo(point: Point) {
    // Leave enough of the photo in the viewport to grab it again at every position.
    const limit = (frame: number, photo: number) => (frame + photo) / 2 - Math.min(frame, photo) * .70;
    const x = limit(viewport.clientWidth, image.offsetWidth);
    const y = limit(viewport.clientHeight, image.offsetHeight);
    offset = { x: Math.max(-x, Math.min(x, point.x)), y: Math.max(-y, Math.min(y, point.y)) };
    image.style.translate = `${offset.x}px ${offset.y}px`;
  }

  function begin(start: Point, pointerId?: number) {
    if (drag || !image.complete || !image.naturalWidth) return false;
    drag = { start, offset, pointerId };
    viewport.classList.add("is-dragging");
    return true;
  }

  function move(point: Point) {
    if (!drag) return;
    moveTo({
      x: drag.offset.x + point.x - drag.start.x,
      y: drag.offset.y + point.y - drag.start.y,
    });
  }

  function end() {
    const pointerId = drag?.pointerId;
    drag = undefined;
    viewport.classList.remove("is-dragging");
    if (pointerId !== undefined && image.hasPointerCapture(pointerId)) image.releasePointerCapture(pointerId);
  }

  image.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !begin({ x: event.clientX, y: event.clientY }, event.pointerId)) return;
    image.setPointerCapture(event.pointerId);
  });
  image.addEventListener("pointermove", (event) => {
    if (drag?.pointerId === event.pointerId) move({ x: event.clientX, y: event.clientY });
  });
  image.addEventListener("pointerup", (event) => {
    if (drag?.pointerId !== event.pointerId) return;
    move({ x: event.clientX, y: event.clientY });
    end();
  });
  for (const eventName of ["pointercancel", "lostpointercapture"] as const) {
    image.addEventListener(eventName, (event) => {
      if (drag?.pointerId === event.pointerId) end();
    });
  }

  new ResizeObserver(() => {
    if (viewport.clientWidth && viewport.clientHeight) moveTo(offset);
  }).observe(viewport);

  function handPoint(point: Point) {
    return { x: point.x * viewport.clientWidth * 1.34, y: point.y * viewport.clientHeight * 1.38 };
  }

  return {
    get active() { return !!drag; },
    beginHand(point: Point) { begin(handPoint(point)); },
    moveHand(point: Point) { if (drag && drag.pointerId === undefined) move(handPoint(point)); },
    endHand() { if (drag && drag.pointerId === undefined) end(); },
    reset() { end(); moveTo({ x: 0, y: 0 }); },
  };
}
