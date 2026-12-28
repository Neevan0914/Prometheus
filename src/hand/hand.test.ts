import { describe, expect, it } from 'vitest'
import { classifyGesture, GestureRecognizer } from './gestures'
import { OneEuroFilter } from './oneEuroFilter'
import samples from './samplePoses.json'
import type { Point3 } from './types'

/** The open sample hand with the thumb tip placed at a gap from the index tip, in palm lengths. */
function pinchWithGap(gap: number): Point3[] {
  const points = samples.open.map((point) => ({ ...point }))
  const [wrist, middleKnuckle, indexTip] = [points[0]!, points[9]!, points[8]!]
  const palm = Math.hypot(wrist.x - middleKnuckle.x, wrist.y - middleKnuckle.y, wrist.z - middleKnuckle.z)
  points[4] = { ...indexTip, x: indexTip.x + gap * palm }
  return points
}

describe('classifyGesture', () => {
  it.each([
    ['open', samples.open],
    ['closed', samples.closed],
    ['closed', samples.thumbUp],
    ['point', samples.point],
    ['relaxed', samples.victory],
    ['pinch', pinchWithGap(0.1)],
  ])('recognizes %s', (gesture, points) => {
    expect(classifyGesture(points, false)).toBe(gesture)
  })

  it('needs a wider gap to release a pinch than to start one', () => {
    expect(classifyGesture(pinchWithGap(0.38), false)).toBe('open')
    expect(classifyGesture(pinchWithGap(0.38), true)).toBe('pinch')
    expect(classifyGesture(pinchWithGap(0.5), true)).toBe('open')
  })
})

describe('GestureRecognizer', () => {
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
