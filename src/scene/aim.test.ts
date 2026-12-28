import { describe, expect, it } from 'vitest'
import { crossBox } from './aim'

const box = { min: { x: -0.2, y: 0.5 }, max: { x: 0.2, y: 0.7 } }

describe('crossBox', () => {
  it('finds a box the line passes through, even from far away', () => {
    const crossing = crossBox({ x: 0, y: -0.5 }, { x: 0, y: 1.5 }, box)
    expect(crossing?.point.y).toBeCloseTo(0.6)
    expect(crossing?.distance).toBeCloseTo(0.5)
  })

  it('counts a fingertip that is already on the box', () => {
    expect(crossBox({ x: 0.1, y: 0.6 }, { x: 0.1, y: 0.6 }, box)?.distance).toBe(0)
  })

  it('misses when the line passes beside the box, stops short or points away', () => {
    expect(crossBox({ x: 0.5, y: 0 }, { x: 0.5, y: 1 }, box)).toBeNull()
    expect(crossBox({ x: 0, y: 0 }, { x: 0, y: 0.4 }, box)).toBeNull()
    expect(crossBox({ x: 0, y: 0 }, { x: 0, y: -1 }, box)).toBeNull()
  })
})
