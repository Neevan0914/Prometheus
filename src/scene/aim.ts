export interface ScreenPoint {
  x: number
  y: number
}

export interface ScreenBox {
  min: ScreenPoint
  max: ScreenPoint
}

/**
 * Finds where a line on screen crosses a box. Returns the middle of the crossing and
 * how far along the line it starts, from 0 to 1, or null when the line misses.
 */
export function crossBox(from: ScreenPoint, to: ScreenPoint, box: ScreenBox) {
  let enter = 0
  let leave = 1
  for (const axis of ['x', 'y'] as const) {
    const delta = to[axis] - from[axis]
    if (Math.abs(delta) < 1e-6) {
      if (from[axis] < box.min[axis] || from[axis] > box.max[axis]) return null
      continue
    }
    const a = (box.min[axis] - from[axis]) / delta
    const b = (box.max[axis] - from[axis]) / delta
    enter = Math.max(enter, Math.min(a, b))
    leave = Math.min(leave, Math.max(a, b))
  }
  if (enter > leave) return null
  const middle = (enter + leave) / 2
  return {
    distance: enter,
    point: { x: from.x + (to.x - from.x) * middle, y: from.y + (to.y - from.y) * middle },
  }
}
