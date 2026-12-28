import { describe, expect, it } from 'vitest'
import { distance, imageScale } from './geometry'
import { classifyGesture, GestureRecognizer } from './gestures'
import { OneEuroFilter } from './oneEuroFilter'
import samples from './samplePoses.json'
import type { HandFrame } from './types'

/** An open hand with the thumb tip placed at a gap from the index tip, in palm lengths. */
function handWithGap(gap: number): HandFrame {
  const frame = structuredClone(samples.open)
  const { landmarks, worldLandmarks } = frame
  const offset = gap * distance(worldLandmarks[0]!, worldLandmarks[9]!)
  worldLandmarks[4] = { ...worldLandmarks[8]!, x: worldLandmarks[8]!.x + offset }
  landmarks[4] = { ...landmarks[8]!, x: landmarks[8]!.x + offset * imageScale(samples.open) }
  return frame
}

// The samples are landmarks from Google's MediaPipe test photos.
describe('classifyGesture', () => {
  it.each([
    ['open', samples.open],
    ['closed', samples.closed],
    ['closed', samples.thumbUp],
    ['point', samples.point],
    ['relaxed', samples.victory],
    ['pinch', samples.pinchFacing],
    ['pinch', samples.pinchTilted],
    ['pinch', samples.pinchLow],
  ])('recognizes %s', (gesture, frame) => {
    expect(classifyGesture(frame, false)).toBe(gesture)
  })

  it('needs a wider gap to release a pinch than to start one', () => {
    expect(classifyGesture(handWithGap(0.35), false)).toBe('open')
    expect(classifyGesture(handWithGap(0.35), true)).toBe('pinch')
    expect(classifyGesture(handWithGap(0.5), true)).toBe('open')
  })
})

describe('GestureRecognizer', () => {
  it('starts a pinch on the second camera frame', () => {
    const recognizer = new GestureRecognizer()
    recognizer.update(samples.open, 0)
    recognizer.update(samples.pinchFacing, 33)
    expect(recognizer.update(samples.pinchFacing, 66)).toBe('pinch')
  })

  it('ignores a single odd frame and accepts a lasting change', () => {
    const recognizer = new GestureRecognizer()
    recognizer.update(samples.open, 0)
    expect(recognizer.update(samples.open, 66)).toBe('open')
    expect(recognizer.update(samples.closed, 99)).toBe('open')
    expect(recognizer.update(samples.open, 132)).toBe('open')
    recognizer.update(samples.closed, 165)
    expect(recognizer.update(samples.closed, 231)).toBe('closed')
  })
})

describe('OneEuroFilter', () => {
  it('calms jitter but keeps up with a fast move', () => {
    const filter = new OneEuroFilter(1.5, 4)
    const still = Array.from({ length: 60 }, (_, i) => filter.update(i % 2 ? 0.01 : -0.01, 1 / 30))
    expect(Math.max(...still.slice(30).map(Math.abs))).toBeLessThan(0.005)

    let value = 0
    for (let i = 1; i <= 10; i++) value = filter.update(i * 0.1, 1 / 30)
    expect(value).toBeGreaterThan(0.8)
  })
})
