import * as THREE from 'three'

/** Something the hand can pick up. Its origin is its center. */
export interface Grabbable {
  object: THREE.Object3D
  /** Rough size, used to decide whether the hand is close enough. */
  radius: number
  /** Height of the center above whatever it stands on. */
  restHeight: number
  setHighlight(on: boolean): void
  /** Called when it hits the ground hard enough to bounce. */
  onLand?: (speed: number) => void
}

export interface GrabInput {
  /** Between the thumb and index fingertips. */
  point: THREE.Vector3
  orientation: THREE.Quaternion
  pinching: boolean
}

/** Height of the surface below a point. */
export type SurfaceHeight = (x: number, z: number) => number

/** How far outside an object's radius a pinch still catches it. */
const REACH = 0.4
/** Depth is hard to judge on a flat screen, so being off in depth counts for less. */
const DEPTH_WEIGHT = 0.3
const GRAVITY = 14
const BOUNCE = 0.3
const MAX_THROW_SPEED = 7
const MAX_DISTANCE = 4.6

interface Body extends Grabbable {
  home: THREE.Vector3
  velocity: THREE.Vector3
}

/** Picks up, carries and drops objects. */
export class Grabber {
  gravity = true
  private readonly bodies: Body[]
  private held: Body | null = null
  private hovered: Body | null = null
  private wasPinching = false
  /** The held object relative to the hand at the moment of the grab. */
  private readonly offset = new THREE.Vector3()
  private readonly turn = new THREE.Quaternion()

  constructor(
    items: Grabbable[],
    private readonly eye: THREE.Vector3,
    private readonly surfaceHeight: SurfaceHeight,
    private readonly onGrab: () => void,
  ) {
    this.bodies = items.map((item) => ({ ...item, home: item.object.position.clone(), velocity: new THREE.Vector3() }))
  }

  get isHolding() {
    return this.held !== null
  }

  update(hand: GrabInput | null, seconds: number) {
    const pinching = hand?.pinching ?? false
    if (this.held && !pinching) this.held = null

    this.hover(this.held ?? (hand ? this.findNearest(hand.point) : null))
    if (hand && pinching && !this.wasPinching && this.hovered) this.grab(this.hovered, hand)
    this.wasPinching = pinching

    if (seconds <= 0) return
    for (const body of this.bodies) {
      if (body === this.held && hand) this.carry(body, hand, seconds)
      else this.settle(body, seconds)
    }
    this.separate(seconds)
  }

  /** Puts everything back where it started. */
  reset() {
    this.held = null
    for (const { object, home, velocity } of this.bodies) {
      object.position.copy(home)
      object.quaternion.identity()
      velocity.set(0, 0, 0)
    }
  }

  private findNearest(point: THREE.Vector3) {
    let nearest: Body | null = null
    let shortest = Infinity
    const sight = scratch.subVectors(point, this.eye)
    const depth = sight.length()
    sight.divideScalar(depth)

    for (const body of this.bodies) {
      const toBody = scratch2.subVectors(body.object.position, this.eye)
      const bodyDepth = toBody.dot(sight)
      const sideways = Math.sqrt(Math.max(toBody.lengthSq() - bodyDepth ** 2, 0))
      const distance = sideways + DEPTH_WEIGHT * Math.abs(bodyDepth - depth)
      if (distance < body.radius + REACH && distance < shortest) {
        nearest = body
        shortest = distance
      }
    }
    return nearest
  }

  private hover(body: Body | null) {
    if (body === this.hovered) return
    this.hovered?.setHighlight(false)
    body?.setHighlight(true)
    this.hovered = body
  }

  private grab(body: Body, hand: GrabInput) {
    this.held = body
    this.offset.subVectors(body.object.position, hand.point)
    this.turn.copy(hand.orientation).invert().multiply(body.object.quaternion)
    this.onGrab()
  }

  private carry({ object, restHeight, velocity }: Body, hand: GrabInput, seconds: number) {
    // Draw the object into the fingers, which also hides any mismatch in depth.
    this.offset.multiplyScalar(Math.exp(-10 * seconds))
    const previous = scratch.copy(object.position)
    object.position.addVectors(hand.point, this.offset)
    object.position.y = Math.max(object.position.y, restHeight)

    const target = turnScratch.multiplyQuaternions(hand.orientation, this.turn)
    object.quaternion.slerp(target, 1 - Math.exp(-18 * seconds))

    // Remember the recent speed, so letting go mid-swing throws the object.
    previous.subVectors(object.position, previous).divideScalar(seconds)
    velocity.lerp(previous, 1 - Math.exp(-12 * seconds)).clampLength(0, MAX_THROW_SPEED)
  }

  private settle({ object, restHeight, velocity, onLand }: Body, seconds: number) {
    const { position, quaternion } = object

    if (!this.gravity) {
      velocity.multiplyScalar(Math.exp(-1.2 * seconds))
      position.addScaledVector(velocity, seconds)
      quaternion.premultiply(turnScratch.setFromAxisAngle(UP, 0.25 * seconds))
      position.y = THREE.MathUtils.clamp(position.y, restHeight, 5)
      this.keepInside(position, velocity)
      return
    }

    // The surface under the object before it moves, so it lands on a block but cannot climb one.
    const wasAbove = position.y - restHeight
    velocity.y -= GRAVITY * seconds
    position.addScaledVector(velocity, seconds)
    this.keepInside(position, velocity)

    const surface = this.surfaceHeight(position.x, position.z)
    const ground = wasAbove >= surface - 0.15 ? surface : 0
    if (position.y > ground + restHeight) return

    position.y = ground + restHeight
    const speed = -velocity.y
    velocity.y = speed > 1.5 ? speed * BOUNCE : 0
    if (speed > 1.5) onLand?.(speed)
    const friction = Math.exp(-7 * seconds)
    velocity.x *= friction
    velocity.z *= friction

    // Stand back up, keeping the direction it faces.
    facing.setFromQuaternion(quaternion, 'YXZ')
    turnScratch.setFromAxisAngle(UP, facing.y)
    quaternion.slerp(turnScratch, 1 - Math.exp(-8 * seconds))
  }

  /** Slides loose objects apart, so two never end up standing inside each other. */
  private separate(seconds: number) {
    this.bodies.forEach((a, index) => {
      for (const b of this.bodies.slice(index + 1)) {
        if (a === this.held || b === this.held) continue
        const gap = scratch.subVectors(b.object.position, a.object.position)
        if (Math.abs(gap.y) > a.restHeight + b.restHeight) continue
        gap.y = 0
        const overlap = 0.8 * (a.radius + b.radius) - gap.length()
        if (overlap <= 0) continue
        if (gap.lengthSq() < 1e-6) gap.x = 1
        gap.setLength((overlap / 2) * (1 - Math.exp(-10 * seconds)))
        a.object.position.sub(gap)
        b.object.position.add(gap)
      }
    })
  }

  private keepInside(position: THREE.Vector3, velocity: THREE.Vector3) {
    const distance = Math.hypot(position.x, position.z)
    if (distance <= MAX_DISTANCE) return
    position.x *= MAX_DISTANCE / distance
    position.z *= MAX_DISTANCE / distance
    velocity.x = velocity.z = 0
  }
}

const UP = new THREE.Vector3(0, 1, 0)
// Reused every frame to avoid allocating.
const scratch = new THREE.Vector3()
const scratch2 = new THREE.Vector3()
const turnScratch = new THREE.Quaternion()
const facing = new THREE.Euler()
