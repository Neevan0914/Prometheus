import type { Point3 } from './types'

export type Gesture = 'pinch' | 'point' | 'open' | 'closed' | 'relaxed'

/** Landmark indices from knuckle to tip: index, middle, ring and little finger. */
const FINGERS = [
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
] as const

const EXTENDED = 0.8
const CURLED = 0.7
/** Below this the index finger is folded into the palm, so its tip cannot be pinching. */
const INDEX_FOLDED = 0.5
/** Thumb-to-index gap relative to palm length. The higher release value stops flicker while holding. */
const PINCH_START = 0.3
const PINCH_RELEASE = 0.45
/** How long a new hand shape must last before it counts. */
const SETTLE_MS = 60

export function distance(a: Point3, b: Point3) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
}

/** 1 for a straight finger, falling towards 0 as it curls. Works at any hand angle or distance. */
function straightness(points: Point3[], finger: (typeof FINGERS)[number]) {
  const [knuckle, middle, upper, tip] = finger.map((index) => points[index]!) as [Point3, Point3, Point3, Point3]
  const length = distance(knuckle, middle) + distance(middle, upper) + distance(upper, tip)
  return distance(knuckle, tip) / length
}

export function classifyGesture(points: Point3[], wasPinching: boolean): Gesture {
  const [index, ...others] = FINGERS.map((finger) => straightness(points, finger)) as [number, ...number[]]

  if (index >= INDEX_FOLDED) {
    const gap = distance(points[4]!, points[8]!) / distance(points[0]!, points[9]!)
    if (gap < (wasPinching ? PINCH_RELEASE : PINCH_START)) return 'pinch'
  }

  const othersCurled = others.every((value) => value < CURLED)
  if (index < CURLED && othersCurled) return 'closed'
  if (index > EXTENDED && othersCurled) return 'point'
  if (index > EXTENDED && others.every((value) => value > EXTENDED)) return 'open'
  return 'relaxed'
}

/** Turns per-frame hand shapes into a steady gesture by ignoring changes that last only a moment. */
export class GestureRecognizer {
  private current: Gesture = 'relaxed'
  private candidate: Gesture = 'relaxed'
  private candidateSince = 0

  update(points: Point3[], time: number): Gesture {
    const next = classifyGesture(points, this.current === 'pinch')
    if (next !== this.candidate) {
      this.candidate = next
      this.candidateSince = time
    }
    if (time - this.candidateSince >= SETTLE_MS) this.current = next
    return this.current
  }

  reset() {
    this.current = 'relaxed'
    this.candidate = 'relaxed'
  }
}
