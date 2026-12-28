import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { HandPose } from '../hand/types'
import { crossBox } from './aim'
import { createBlueprint, PAPER } from './blueprint'
import { Grabber, type GrabInput } from './Grabber'
import { HAND_SCALE, HandModel } from './HandModel'
import { createBlocks, createProps, surfaceHeight } from './props'
import { SignButton } from './SignButton'

/** A comfortable distance from the webcam. The hand sits mid-scene here. */
const NEUTRAL_DISTANCE = 0.5
/** Scene units per meter moved towards or away from the webcam. */
const DEPTH_SCALE = 9
const DEPTH_LIMIT = 2.2
/** How low the fingertips can go, so objects on the floor stay within reach. */
const MIN_FINGER_HEIGHT = 0.35
/** The pointing beam ends here when it aims into the scene. The signs hang in this plane. */
const SIGN_Z = -2
const MAX_BEAM_LENGTH = 9
const MAX_FRAME_SECONDS = 0.1
/** Draw fewer pixels while frames take longer than this, so hand tracking keeps its share of the GPU. */
const SLOW_FRAME_SECONDS = 1 / 40
const MAX_PIXEL_RATIO = 1.5
const MIN_PIXEL_RATIO = 0.75

/** Something the hand did in the scene. */
export type SceneAction = 'grab' | 'press'

/** Owns the Three.js scene. React only creates it, feeds it hand poses and disposes of it. */
export class World {
  private readonly renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200)
  private readonly hand = new HandModel()
  private readonly center = new THREE.Vector3()
  private readonly resizeObserver: ResizeObserver
  private readonly props = createProps()
  private readonly grabber: Grabber
  private readonly signs: SignButton[]
  private readonly grabInput: GrabInput = {
    point: new THREE.Vector3(),
    orientation: new THREE.Quaternion(),
    pinching: false,
  }
  private pixelRatio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO)
  private averageFrame = 1 / 60
  private sinceResize = 0
  private lastTime = 0

  constructor(
    private readonly container: HTMLElement,
    private readonly onAction: (action: SceneAction) => void,
  ) {
    this.scene.background = new THREE.Color(PAPER)
    this.camera.position.set(0, 2.7, 7.5)
    this.camera.lookAt(0, 1.9, 0)

    this.renderer.setPixelRatio(this.pixelRatio)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.shadowMap.enabled = true
    container.append(this.renderer.domElement)

    this.addLights()
    this.grabber = new Grabber(this.props.items, this.camera.position, surfaceHeight, () => this.onAction('grab'))
    this.signs = this.createSigns()
    this.scene.add(
      createBlueprint(),
      ...createBlocks(),
      this.props.coffee.spills,
      ...this.props.items.map(({ object }) => object),
      ...this.signs.map(({ object }) => object),
      this.hand.object,
    )

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)
    this.resize()
    this.renderer.setAnimationLoop((time) => this.render(time))
  }

  setHand(pose: HandPose | null) {
    if (pose) this.placeCenter(pose)
    this.hand.setPose(pose, this.center)
  }

  dispose() {
    this.renderer.setAnimationLoop(null)
    this.resizeObserver.disconnect()
    this.hand.dispose()
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh || object instanceof THREE.LineSegments)) return
      object.geometry.dispose()
      for (const material of [object.material].flat()) {
        material.map?.dispose()
        material.dispose()
      }
    })
    this.scene.environment?.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  /** Puts the hand under its on-screen position, at a depth set by its distance from the webcam. */
  private placeCenter({ screen, cameraDistance, points }: HandPose) {
    const depth = THREE.MathUtils.clamp(
      (cameraDistance - NEUTRAL_DISTANCE) * DEPTH_SCALE,
      -DEPTH_LIMIT,
      DEPTH_LIMIT,
    )
    this.placeAt(this.center, screen, depth)
    const fingers = (HAND_SCALE * (points[4]!.y + points[8]!.y)) / 2
    this.center.y = Math.max(this.center.y, MIN_FINGER_HEIGHT - fingers)
  }

  private createSigns() {
    const gravity = new SignButton('Gravity: on', () => {
      this.grabber.gravity = !this.grabber.gravity
      gravity.setLabel(this.grabber.gravity ? 'Gravity: on' : 'Gravity: off')
      this.onAction('press')
    })
    const refill = new SignButton('Refill coffee', () => {
      this.props.coffee.refill()
      this.onAction('press')
    })
    const reset = new SignButton('Reset', () => {
      this.grabber.reset()
      this.props.coffee.refill()
      this.onAction('press')
    })
    const signs = [gravity, refill, reset]
    signs.forEach(({ object }, index) => object.position.set((index - 1) * 2.5, 4.2, SIGN_Z))
    return signs
  }

  private addLights() {
    const key = new THREE.DirectionalLight('#fff4e6', 2)
    key.position.set(1.5, 8, 3)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.camera.left = key.shadow.camera.bottom = -6
    key.shadow.camera.right = key.shadow.camera.top = 6
    key.shadow.radius = 3
    this.scene.add(key)

    // Gives the metal something to reflect.
    const generator = new THREE.PMREMGenerator(this.renderer)
    const room = new RoomEnvironment()
    this.scene.environmentIntensity = 0.7
    this.scene.environment = generator.fromScene(room, 0.04).texture
    room.dispose()
    generator.dispose()
  }

  private resize() {
    const { clientWidth, clientHeight } = this.container
    if (!clientWidth || !clientHeight) return
    this.camera.aspect = clientWidth / clientHeight
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(clientWidth, clientHeight)
  }

  private updateGrab(seconds: number) {
    const { gesture } = this.hand
    // A pointing hand is choosing a sign, not reaching for an object.
    if (!gesture || gesture === 'point') {
      this.grabber.update(null, seconds)
      return
    }
    this.hand.getPinchPoint(this.grabInput.point)
    this.hand.getOrientation(this.grabInput.orientation)
    this.grabInput.pinching = gesture === 'pinch'
    this.grabber.update(this.grabInput, seconds)
  }

  /**
   * The beam continues the index finger. A sign is targeted when the beam crosses it on
   * screen, so what you see is what gets pressed, whatever the depth of the hand.
   */
  private updateSigns(seconds: number) {
    let target: SignButton | null = null

    if (this.hand.gesture === 'point') {
      const tip = this.hand.indexTip
      const direction = this.hand.getPointDirection(beamDirection)
      let length = MAX_BEAM_LENGTH
      if (direction.z < 0) length = Math.min(length, Math.max((SIGN_Z - tip.z) / direction.z, 0))
      // Stop short of the camera when the finger points out of the screen.
      if (direction.z > 0) length = Math.min(length, (this.camera.position.z - 1.5 - tip.z) / direction.z)
      beamEnd.copy(tip).addScaledVector(direction, length)

      const from = projected.copy(tip).project(this.camera)
      const start = { x: from.x, y: from.y }
      const to = projected.copy(beamEnd).project(this.camera)
      let nearest = Infinity
      for (const sign of this.signs) {
        const crossing = crossBox(start, to, sign.getScreenBox(this.camera))
        if (!crossing || crossing.distance >= nearest) continue
        nearest = crossing.distance
        target = sign
        aimPoint.set(crossing.point.x, crossing.point.y)
      }
      if (target) this.placeAt(beamEnd, aimPoint, SIGN_Z + 0.06)
      this.hand.showBeam(beamEnd)
    } else {
      this.hand.showBeam(null)
    }

    for (const sign of this.signs) sign.update(sign === target, seconds)
  }

  /** Finds the point at depth `z` that appears at a screen position. */
  private placeAt(result: THREE.Vector3, screen: { x: number; y: number }, z: number) {
    const { position } = this.camera
    result.set(screen.x, screen.y, 0.5).unproject(this.camera).sub(position)
    return result.multiplyScalar((z - position.z) / result.z).add(position)
  }

  private adaptResolution(seconds: number) {
    // Skip one-off stalls, such as the hand model loading.
    if (seconds >= MAX_FRAME_SECONDS) return
    this.averageFrame += (seconds - this.averageFrame) * 0.05
    this.sinceResize += seconds
    if (this.sinceResize < 2 || this.averageFrame < SLOW_FRAME_SECONDS || this.pixelRatio <= MIN_PIXEL_RATIO) return
    this.pixelRatio = Math.max(this.pixelRatio - 0.25, MIN_PIXEL_RATIO)
    this.renderer.setPixelRatio(this.pixelRatio)
    this.sinceResize = 0
  }

  private render(time: number) {
    const seconds = Math.min((time - this.lastTime) / 1000, MAX_FRAME_SECONDS)
    this.lastTime = time
    this.hand.update(seconds)
    this.updateGrab(seconds)
    this.updateSigns(seconds)
    this.props.coffee.update(seconds, this.grabber.gravity)
    this.adaptResolution(seconds)
    this.renderer.render(this.scene, this.camera)
  }
}

// Reused every frame to avoid allocating.
const beamDirection = new THREE.Vector3()
const beamEnd = new THREE.Vector3()
const projected = new THREE.Vector3()
const aimPoint = new THREE.Vector2()
