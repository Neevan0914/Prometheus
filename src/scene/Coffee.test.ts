import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import { Coffee } from './Coffee'

let mug: THREE.Object3D
let coffee: Coffee
let full: number

beforeEach(() => {
  mug = new THREE.Object3D()
  mug.position.set(0, 2, 0)
  coffee = new Coffee(mug, () => 0)
  full = coffee.level
})

function run(seconds: number, move?: (time: number) => void) {
  for (let time = 0; time < seconds; time += 1 / 60) {
    move?.(time)
    coffee.update(1 / 60, true)
  }
}

describe('Coffee', () => {
  it('stays in the mug while it is held level or carried gently', () => {
    run(3, (time) => mug.position.setX(Math.sin(time * 2)))
    expect(coffee.level).toBe(full)
  })

  it('pours a little when tilted and everything when upside down', () => {
    mug.rotation.z = 0.9
    run(2)
    expect(coffee.level).toBeLessThan(full - 0.05)
    expect(coffee.isEmpty).toBe(false)
    mug.rotation.z = Math.PI
    run(1)
    expect(coffee.isEmpty).toBe(true)
  })

  it('spills when shaken, splashes on impact and can be refilled', () => {
    run(1.5, (time) => mug.position.setX(0.5 * Math.sin(time * 16)))
    expect(coffee.level).toBeLessThan(full)
    const before = coffee.level
    coffee.splash(6)
    expect(coffee.level).toBeLessThan(before)
    coffee.refill()
    expect(coffee.level).toBe(full)
  })
})
