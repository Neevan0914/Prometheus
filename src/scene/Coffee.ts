import * as THREE from 'three'
import type { SurfaceHeight } from './Grabber'

/** The inside of the mug, measured from the mug's center. */
export const MUG = { bottom: -0.25, rim: 0.31, radius: 0.235 }
const FULL = 0.235

const GRAVITY = 14
/** How strongly moving the mug pushes the coffee around. */
const SLOSH = 0.35
const DROPS_PER_UNIT = 230
const MAX_DROPS = 160
const MAX_SPLATS = 120
const SPLAT_SECONDS = 9

interface Drop {
  position: THREE.Vector3
  velocity: THREE.Vector3
  size: number
}

interface Splat {
  position: THREE.Vector3
  size: number
  age: number
}

/** The coffee in the mug. It sloshes, pours over the rim, and splashes when the mug lands. */
export class Coffee {
  /** Moves with the mug. */
  readonly surface = new THREE.Mesh(
    new THREE.CircleGeometry(MUG.radius, 40).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#4a2410', roughness: 0.15 }),
  )
  /** Drops and puddles, which stay in the scene. */
  readonly spills = new THREE.Group()
  /** Height of the coffee in the mug when it stands still. */
  level = FULL

  private readonly liquid = new THREE.MeshStandardMaterial({ color: '#4a2410', roughness: 0.2 })
  private readonly dropMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), this.liquid, MAX_DROPS)
  private readonly splatMesh = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#4d2811', toneMapped: false }),
    MAX_SPLATS,
  )
  private drops: Drop[] = []
  private splats: Splat[] = []
  private pending = 0

  /** Steepness of the surface along x and z, which swings like a spring. */
  private readonly slope = new THREE.Vector2()
  private readonly slopeSpeed = new THREE.Vector2()
  private readonly lastPosition = new THREE.Vector3()
  private readonly velocity = new THREE.Vector3()
  private readonly acceleration = new THREE.Vector3()

  constructor(
    private readonly mug: THREE.Object3D,
    private readonly surfaceHeight: SurfaceHeight,
  ) {
    this.surface.matrixAutoUpdate = false
    for (const mesh of [this.dropMesh, this.splatMesh]) {
      mesh.count = 0
      mesh.frustumCulled = false
    }
    this.spills.add(this.dropMesh, this.splatMesh)
    this.refill()
  }

  get isEmpty() {
    return this.level <= MUG.bottom + 0.01
  }

  refill() {
    this.level = FULL
    this.slope.set(0, 0)
    this.slopeSpeed.set(0, 0)
    this.velocity.set(0, 0, 0)
    this.acceleration.set(0, 0, 0)
    this.lastPosition.copy(this.mug.position)
    this.placeSurface()
  }

  /** Throws coffee up out of the mug, for example when it hits the floor. */
  splash(speed: number) {
    if (this.isEmpty) return
    const count = Math.min(Math.round(speed * 6), 40)
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const out = Math.random()
      local.set(Math.cos(angle) * out * MUG.radius, MUG.rim, Math.sin(angle) * out * MUG.radius)
      push.set(Math.cos(angle) * (0.3 + out), 1.4 + speed * 0.4 * Math.random(), Math.sin(angle) * (0.3 + out))
      this.addDrop(this.mug.localToWorld(local), push)
    }
    this.drain(count / DROPS_PER_UNIT)
  }

  update(seconds: number, gravity: boolean) {
    if (seconds <= 0) return
    this.mug.updateWorldMatrix(true, false)
    this.trackMotion(seconds)
    this.slosh(Math.min(seconds, 1 / 30), seconds)
    this.placeSurface()
    this.moveDrops(seconds, gravity)
    this.ageSplats(seconds)
  }

  private trackMotion(seconds: number) {
    push.subVectors(this.mug.position, this.lastPosition).divideScalar(seconds)
    this.lastPosition.copy(this.mug.position)
    local.subVectors(push, this.velocity).divideScalar(seconds)
    this.velocity.copy(push)
    this.acceleration.lerp(local, 1 - Math.exp(-12 * seconds)).clampLength(0, 30)
  }

  private slosh(step: number, seconds: number) {
    // "Up" for the coffee: against gravity, tipped by however the mug is being pushed.
    up.copy(this.acceleration).multiplyScalar(SLOSH)
    up.y += GRAVITY
    up.applyQuaternion(turn.copy(this.mug.quaternion).invert()).normalize()

    const isTippedOver = up.y < 0.1
    const steepness = Math.max(up.y, 0.1)
    target.set(-up.x / steepness, -up.z / steepness)
    this.slopeSpeed.x += (90 * (target.x - this.slope.x) - 6 * this.slopeSpeed.x) * step
    this.slopeSpeed.y += (90 * (target.y - this.slope.y) - 6 * this.slopeSpeed.y) * step
    this.slope.addScaledVector(this.slopeSpeed, step)

    if (this.isEmpty) return
    const overflow = this.level + MUG.radius * this.slope.length() - MUG.rim
    if (overflow <= 0 && !isTippedOver) return

    const lost = Math.min(isTippedOver ? 1.4 : overflow * 4, 1.4) * seconds
    this.pour(this.drain(lost))
  }

  /** Lowers the level and returns how much actually left the mug. */
  private drain(amount: number) {
    const lost = Math.min(amount, this.level - MUG.bottom)
    this.level -= lost
    return lost
  }

  private pour(amount: number) {
    this.pending += amount * DROPS_PER_UNIT
    const angle = Math.atan2(this.slope.y, this.slope.x)
    for (; this.pending >= 1; this.pending--) {
      const spread = angle + (Math.random() - 0.5) * 0.7
      local.set(Math.cos(spread) * MUG.radius, MUG.rim, Math.sin(spread) * MUG.radius)
      this.mug.localToWorld(local)
      push.set(Math.cos(spread), 0.4, Math.sin(spread)).applyQuaternion(this.mug.quaternion)
      push.multiplyScalar(0.5 + Math.random() * 0.4).addScaledVector(this.velocity, 0.7)
      this.addDrop(local, push)
    }
  }

  private addDrop(position: THREE.Vector3, velocity: THREE.Vector3) {
    if (this.drops.length >= MAX_DROPS) this.drops.shift()
    this.drops.push({
      position: position.clone(),
      velocity: velocity.clone().clampLength(0, 7),
      size: 0.02 + Math.random() * 0.025,
    })
  }

  /**
   * Tilts the surface by shearing instead of rotating it, so its edge always meets the
   * mug's wall. The visible slope stops at the rim and the bottom.
   */
  private placeSurface() {
    const steepest = Math.max(Math.min(MUG.rim - this.level, this.level - MUG.bottom), 0) / MUG.radius
    target.copy(this.slope).clampLength(0, steepest)
    this.surface.matrix.set(1, 0, 0, 0, target.x, 1, target.y, this.level, 0, 0, 1, 0, 0, 0, 0, 1)
    this.surface.matrixWorldNeedsUpdate = true
    this.surface.visible = !this.isEmpty
  }

  private moveDrops(seconds: number, gravity: boolean) {
    this.drops = this.drops.filter((drop) => {
      if (gravity) drop.velocity.y -= GRAVITY * seconds
      const before = drop.position.y
      drop.position.addScaledVector(drop.velocity, seconds)
      const { x, y, z } = drop.position
      if (Math.abs(x) > 12 || y > 9 || z > 8 || z < -5) return false

      const top = this.surfaceHeight(x, z)
      const ground = before >= top - 0.05 ? top : 0
      if (y > ground) return true
      if (this.splats.length >= MAX_SPLATS) this.splats.shift()
      drop.position.y = ground + 0.02
      this.splats.push({ position: drop.position, size: drop.size * (1.6 + Math.random() * 1.6), age: 0 })
      return false
    })
    this.drops.forEach(({ position, size }, index) => {
      this.dropMesh.setMatrixAt(index, matrix.makeScale(size, size, size).setPosition(position))
    })
    this.dropMesh.count = this.drops.length
    this.dropMesh.instanceMatrix.needsUpdate = true
  }

  private ageSplats(seconds: number) {
    if (!this.splats.length && !this.splatMesh.count) return
    for (const splat of this.splats) splat.age += seconds
    this.splats = this.splats.filter(({ age }) => age < SPLAT_SECONDS)
    this.splats.forEach(({ position, size, age }, index) => {
      // Dry up over the last two seconds.
      const scale = size * Math.min(1, (SPLAT_SECONDS - age) / 2)
      this.splatMesh.setMatrixAt(index, matrix.makeScale(scale, 1, scale).setPosition(position))
    })
    this.splatMesh.count = this.splats.length
    this.splatMesh.instanceMatrix.needsUpdate = true
  }
}

// Reused every frame to avoid allocating.
const local = new THREE.Vector3()
const push = new THREE.Vector3()
const up = new THREE.Vector3()
const turn = new THREE.Quaternion()
const target = new THREE.Vector2()
const matrix = new THREE.Matrix4()
