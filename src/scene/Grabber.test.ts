import * as THREE from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Grabber, type GrabInput } from './Grabber'

const FRAME = 1 / 60
const eye = new THREE.Vector3(0, 2, 8)
const surface = (x: number) => (Math.abs(x) < 0.5 ? 1 : 0)

let object: THREE.Object3D
let grabber: Grabber
const onGrab = vi.fn()

function hand(x: number, y: number, z: number, pinching: boolean, orientation = new THREE.Quaternion()): GrabInput {
  return { point: new THREE.Vector3(x, y, z), orientation, pinching }
}

function run(input: GrabInput | null, frames: number) {
  for (let i = 0; i < frames; i++) grabber.update(input, FRAME)
}

beforeEach(() => {
  onGrab.mockClear()
  object = new THREE.Object3D()
  object.position.set(0, 1.3, 0)
  grabber = new Grabber([{ object, radius: 0.4, restHeight: 0.3, setHighlight() {} }], eye, surface, onGrab)
})

describe('Grabber', () => {
  it('picks up an object and carries it, even when the depth is off', () => {
    run(hand(0, 1.3, 1, false), 1)
    run(hand(0, 1.3, 1, true), 1)
    expect(onGrab).toHaveBeenCalledOnce()
    run(hand(2, 3, 1, true), 60)
    expect(object.position.distanceTo(new THREE.Vector3(2, 3, 1))).toBeLessThan(0.01)
  })

  it('does not pick up an object that is out of reach or swept over mid-pinch', () => {
    run(hand(2.5, 1.3, 0, false), 1)
    run(hand(2.5, 1.3, 0, true), 1)
    run(hand(0, 1.3, 0, true), 10)
    expect(grabber.isHolding).toBe(false)
  })

  it('turns the object with the hand', () => {
    const quarterTurn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2)
    run(hand(0, 1.3, 0, false), 1)
    run(hand(0, 1.3, 0, true), 1)
    run(hand(0, 2, 0, true, quarterTurn), 60)
    expect(object.quaternion.angleTo(quarterTurn)).toBeLessThan(0.01)
  })

  it('drops a released object onto the block or the floor', () => {
    for (const [x, height] of [[0, 1.3], [2, 0.3]] as const) {
      grabber.reset()
      run(hand(0, 1.3, 0, false), 1)
      run(hand(0, 1.3, 0, true), 1)
      run(hand(x, 3, 0, true), 90)
      run(hand(x, 3, 0, false), 180)
      expect(object.position.y).toBeCloseTo(height)
    }
  })

  it('slides an object off another one it lands on', () => {
    const other = new THREE.Object3D()
    other.position.set(3, 0.3, 0)
    const item = { radius: 0.4, restHeight: 0.3, setHighlight() {} }
    grabber = new Grabber([{ object, ...item }, { object: other, ...item }], eye, surface, onGrab)
    run(hand(0, 1.3, 0, false), 1)
    run(hand(0, 1.3, 0, true), 1)
    run(hand(2.9, 2, 0, true), 90)
    run(null, 180)
    expect(Math.abs(object.position.x - other.position.x)).toBeGreaterThan(0.6)
  })

  it('leaves a released object in the air when gravity is off', () => {
    grabber.gravity = false
    run(hand(0, 1.3, 0, false), 1)
    run(hand(0, 1.3, 0, true), 1)
    run(hand(2, 3, 0, true), 120)
    run(null, 180)
    expect(object.position.y).toBeCloseTo(3, 1)
  })
})
