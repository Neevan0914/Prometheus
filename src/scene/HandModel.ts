import * as THREE from 'three'
import type { HandPose } from '../hand/types'

const BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [5, 6], [6, 7], [7, 8],
  [9, 10], [10, 11], [11, 12],
  [13, 14], [14, 15], [15, 16],
  [17, 18], [18, 19], [19, 20],
]
/** The palm plate, as triangles fanning out from the wrist. */
const PALM = [0, 1, 5, 0, 5, 9, 0, 9, 13, 0, 13, 17]
const FINGERTIPS = new Set([4, 8, 12, 16, 20])

/** Real meters to scene units. */
const HAND_SCALE = 12
/** How quickly the model catches up with the newest camera frame, per second. */
const FOLLOW_SPEED = 35
const BEAM_LENGTH = 6
const GLOW = 0.7
const GLOW_PINCH = 1.1

const EMBER = new THREE.Color('#ff7a2b')
const HOT = new THREE.Color('#ffd27a')
const UP = new THREE.Vector3(0, 1, 0)

/** The virtual hand: dark metal segments with glowing joints. */
export class HandModel {
  readonly object = new THREE.Group()
  /** The 21 points as currently shown, in scene units. */
  readonly points = Array.from({ length: 21 }, () => new THREE.Vector3())

  private readonly targets = Array.from({ length: 21 }, () => new THREE.Vector3())
  private readonly metal = new THREE.MeshStandardMaterial({
    color: '#8d8580',
    metalness: 0.85,
    roughness: 0.32,
    side: THREE.DoubleSide,
  })
  private readonly glow = new THREE.MeshStandardMaterial({ color: '#3a1a0c', emissive: EMBER, emissiveIntensity: GLOW })
  private readonly bones = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.75, 1, 1, 14), this.metal, BONES.length)
  private readonly joints = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 12), this.glow, 21)
  private readonly palm = new THREE.Mesh(new THREE.BufferGeometry(), this.metal)
  private readonly pinchLight = new THREE.PointLight('#ffb35c', 0, 5)
  private readonly beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 1, 8).translate(0, 0.5, 0),
    new THREE.MeshBasicMaterial({ color: HOT, transparent: true, opacity: 0.7 }),
  )
  private visible = false
  private gesture: HandPose['gesture'] = 'relaxed'

  constructor() {
    this.palm.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PALM.length * 3), 3))
    for (const mesh of [this.bones, this.joints, this.palm]) {
      mesh.castShadow = true
      // The points move without updating the meshes' bounds.
      mesh.frustumCulled = false
    }
    this.object.add(this.bones, this.joints, this.palm, this.pinchLight, this.beam)
    this.object.visible = false
  }

  /** Sets where the hand should go. `center` is in scene units. */
  setPose(pose: HandPose | null, center: THREE.Vector3) {
    if (!pose) {
      this.visible = false
      this.object.visible = false
      return
    }
    pose.points.forEach((point, index) => {
      this.targets[index]!.set(point.x, point.y, point.z).multiplyScalar(HAND_SCALE).add(center)
    })
    if (!this.visible) this.points.forEach((point, index) => point.copy(this.targets[index]!))
    this.visible = true
    this.object.visible = true
    this.gesture = pose.gesture
  }

  /** Moves the model between camera frames, so it stays smooth on faster displays. */
  update(seconds: number) {
    if (!this.visible) return
    const follow = 1 - Math.exp(-FOLLOW_SPEED * seconds)
    this.points.forEach((point, index) => point.lerp(this.targets[index]!, follow))

    this.placeJoints()
    this.placeBones()
    this.placePalm()
    this.showGesture(1 - Math.exp(-14 * seconds))
  }

  dispose() {
    for (const mesh of [this.bones, this.joints, this.palm, this.beam]) mesh.geometry.dispose()
    this.bones.dispose()
    this.joints.dispose()
    this.metal.dispose()
    this.glow.dispose()
    this.beam.material.dispose()
  }

  private placeJoints() {
    this.points.forEach((point, index) => {
      const radius = index === 0 ? 0.13 : FINGERTIPS.has(index) ? 0.1 : 0.115
      matrix.compose(point, rotation.identity(), scale.setScalar(radius))
      this.joints.setMatrixAt(index, matrix)
    })
    this.joints.instanceMatrix.needsUpdate = true
  }

  private placeBones() {
    BONES.forEach(([from, to], index) => {
      const start = this.points[from]!
      const end = this.points[to]!
      direction.subVectors(end, start)
      const length = direction.length()
      rotation.setFromUnitVectors(UP, direction.divideScalar(length || 1))
      middle.addVectors(start, end).multiplyScalar(0.5)
      matrix.compose(middle, rotation, scale.set(0.12, length, 0.12))
      this.bones.setMatrixAt(index, matrix)
    })
    this.bones.instanceMatrix.needsUpdate = true
  }

  private placePalm() {
    const position = this.palm.geometry.getAttribute('position')
    PALM.forEach((point, index) => {
      const { x, y, z } = this.points[point]!
      position.setXYZ(index, x, y, z)
    })
    position.needsUpdate = true
    this.palm.geometry.computeVertexNormals()
  }

  private showGesture(blend: number) {
    const pinching = this.gesture === 'pinch'
    const thumb = this.points[4]!
    const indexTip = this.points[8]!

    this.glow.emissive.lerp(pinching ? HOT : EMBER, blend)
    this.glow.emissiveIntensity += ((pinching ? GLOW_PINCH : GLOW) - this.glow.emissiveIntensity) * blend
    this.pinchLight.intensity += ((pinching ? 8 : 0) - this.pinchLight.intensity) * blend
    this.pinchLight.position.addVectors(thumb, indexTip).multiplyScalar(0.5)

    this.beam.visible = this.gesture === 'point'
    if (this.beam.visible) {
      direction.subVectors(indexTip, this.points[5]!).normalize()
      this.beam.position.copy(indexTip)
      this.beam.quaternion.setFromUnitVectors(UP, direction)
      this.beam.scale.set(1, BEAM_LENGTH, 1)
    }
  }
}

// Reused every frame to avoid allocating.
const matrix = new THREE.Matrix4()
const rotation = new THREE.Quaternion()
const scale = new THREE.Vector3()
const direction = new THREE.Vector3()
const middle = new THREE.Vector3()
