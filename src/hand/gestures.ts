import { distance, imageScale } from './geometry'
import type { HandFrame, Point3 } from './types'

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
/**
 * Largest thumb-to-index gaps that count as a pinch, in palm lengths. The depth half of the
 * 3D points is a guess, so fingers that touch can look far apart there. What the camera sees
 * is more reliable, and the 3D gap only has to agree roughly. Releasing needs a wider gap
 * than starting, which stops flicker while holding.
 */
const PINCH_START = { seen: 0.25, seenDepth: 0.6, gap: 0.3 }
const PINCH_HOLD = { seen: 0.4, seenDepth: 0.75, gap: 0.45 }
/** How long a new hand shape must last before it counts. Pinching has to feel instant. */
const SETTLE_MS = 60
const PINCH_SETTLE_MS = 25

/** 1 for a straight finger, falling towards 0 as it curls. Works at any hand angle or distance. */
function straightness(points: Point3[], finger: (typeof FINGERS)[number]) {
  const [knuckle, middle, upper, tip] = finger.map((index) => points[index]!) as [Point3, Point3, Point3, Point3]
  const length = distance(knuckle, middle) + distance(middle, upper) + distance(upper, tip)
  return distance(knuckle, tip) / length
}

function isPinching(frame: HandFrame, limits: typeof PINCH_START) {
  const { landmarks, worldLandmarks: points } = frame
  const palm = distance(points[0]!, points[9]!)
  const gap = distance(points[4]!, points[8]!) / palm
  const [thumb, index] = [landmarks[4]!, landmarks[8]!]
  const seen = Math.hypot(thumb.x - index.x, (thumb.y - index.y) / frame.aspect) / imageScale(frame) / palm
  return gap < limits.gap || (seen < limits.seen && gap < limits.seenDepth)
}

export function classifyGesture(frame: HandFrame, wasPinching: boolean): Gesture {
  const [index, ...others] = FINGERS.map((finger) => straightness(frame.worldLandmarks, finger)) as [
    number,
    ...number[],
  ]

  if (index >= INDEX_FOLDED && isPinching(frame, wasPinching ? PINCH_HOLD : PINCH_START)) return 'pinch'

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

  update(frame: HandFrame, time: number): Gesture {
    const next = classifyGesture(frame, this.current === 'pinch')
    if (next !== this.candidate) {
      this.candidate = next
      this.candidateSince = time
    }
    const settle = next === 'pinch' ? PINCH_SETTLE_MS : SETTLE_MS
    if (time - this.candidateSince >= settle) this.current = next
    return this.current
  }

  reset() {
    this.current = 'relaxed'
    this.candidate = 'relaxed'
  }
}
