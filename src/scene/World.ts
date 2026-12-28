import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { HandPose } from '../hand/types'
import { Grabber, type GrabInput } from './Grabber'
import { HAND_SCALE, HandModel } from './HandModel'
import { createPlinths, createProps, surfaceHeight } from './props'
import { createScenery } from './Scenery'
import { SignButton } from './SignButton'

/** A comfortable distance from the webcam. The hand sits mid-scene here. */
const NEUTRAL_DISTANCE = 0.5
/** Scene units per meter moved towards or away from the webcam. */
const DEPTH_SCALE = 9
const DEPTH_LIMIT = 2.2
/** How low the fingertips can go, so objects on the floor stay within reach. */
const MIN_FINGER_HEIGHT = 0.35
const NIGHTFALL_SECONDS = 2.5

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
  private readonly scenery = createScenery()
  private readonly props = createProps()
  private readonly key = new THREE.DirectionalLight()
  private readonly rim = new THREE.DirectionalLight()
  private readonly grabber: Grabber
  private readonly signs: SignButton[]
  private readonly raycaster = new THREE.Raycaster()
  private readonly grabInput: GrabInput = {
    point: new THREE.Vector3(),
    orientation: new THREE.Quaternion(),
    pinching: false,
  }
  private isNight = false
  private nightAmount = 0
  private lastTime = 0

  constructor(
    private readonly container: HTMLElement,
    private readonly onAction: (action: SceneAction) => void,
  ) {
    this.scene.fog = this.scenery.fog
    this.camera.position.set(0, 2.7, 7.5)
    this.camera.lookAt(0, 1.9, 0)

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.shadowMap.enabled = true
    container.append(this.renderer.domElement)

    this.addLights()
    this.grabber = new Grabber(this.props.items, this.camera.position, surfaceHeight, () => this.onAction('grab'))
    this.signs = this.createSigns()
    this.scene.add(
      this.scenery.object,
      createPlinths(),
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
      if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
        object.geometry.dispose()
        object.material.map?.dispose()
        object.material.dispose()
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
    const ray = this.center.set(screen.x, screen.y, 0.5).unproject(this.camera).sub(this.camera.position)
    ray.multiplyScalar((depth - this.camera.position.z) / ray.z).add(this.camera.position)
    const fingers = (HAND_SCALE * (points[4]!.y + points[8]!.y)) / 2
    ray.y = Math.max(ray.y, MIN_FINGER_HEIGHT - fingers)
  }

  private createSigns() {
    const gravity = new SignButton('Gravity: on', () => {
      this.grabber.gravity = !this.grabber.gravity
      gravity.setLabel(this.grabber.gravity ? 'Gravity: on' : 'Gravity: off')
      this.onAction('press')
    })
    const time = new SignButton('Nightfall', () => {
      this.isNight = !this.isNight
      time.setLabel(this.isNight ? 'Sunrise' : 'Nightfall')
      this.onAction('press')
    })
    const reset = new SignButton('Reset', () => {
      this.grabber.reset()
      this.onAction('press')
    })
    const signs = [gravity, time, reset]
    signs.forEach(({ object }, index) => object.position.set((index - 1) * 2.4, 3.9, -2))
    return signs
  }

  private addLights() {
    const { key, rim } = this
    key.position.set(1.5, 8, 3)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.camera.left = key.shadow.camera.bottom = -6
    key.shadow.camera.right = key.shadow.camera.top = 6
    key.shadow.radius = 4
    rim.position.set(-5, 3, -9)

    // Gives the metal something to reflect.
    const generator = new THREE.PMREMGenerator(this.renderer)
    const room = new RoomEnvironment()
    this.scene.environment = generator.fromScene(room, 0.04).texture
    room.dispose()
    generator.dispose()

    this.scene.add(key, rim)
    this.setNight(0)
  }

  private setNight(amount: number) {
    this.nightAmount = amount
    this.scenery.setNight(amount)
    this.key.color.set('#ffdcb4').lerp(color.set('#8fb4d6'), amount)
    this.key.intensity = THREE.MathUtils.lerp(1.6, 0.35, amount)
    this.rim.color.set('#ffab66').lerp(color.set('#7fa8cc'), amount)
    this.rim.intensity = THREE.MathUtils.lerp(2.2, 0.5, amount)
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.6, 0.16, amount)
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
   * A sign counts as pointed at when the fingertip covers it on screen. That is far
   * steadier than following the finger's own angle, which is hard to track head-on.
   */
  private updateSigns(seconds: number) {
    const pointing = this.hand.gesture === 'point'
    const { ray } = this.raycaster
    if (pointing) {
      ray.origin.copy(this.camera.position)
      ray.direction.subVectors(this.hand.indexTip, this.camera.position).normalize()
    }
    let target: THREE.Vector3 | null = null
    for (const sign of this.signs) {
      const hit: THREE.Vector3 | null = pointing && !target ? sign.hit(ray, hitPoint) : null
      target ??= hit
      sign.update(hit !== null, seconds)
    }
    this.hand.aimBeam(target)
  }

  private render(time: number) {
    const seconds = Math.min((time - this.lastTime) / 1000, 0.1)
    this.lastTime = time
    this.hand.update(seconds)
    this.updateGrab(seconds)
    this.updateSigns(seconds)
    this.props.fire.update(time / 1000, this.nightAmount)

    const nightTarget = this.isNight ? 1 : 0
    if (this.nightAmount !== nightTarget) {
      const step = seconds / NIGHTFALL_SECONDS
      this.setNight(THREE.MathUtils.clamp(this.nightAmount + (this.isNight ? step : -step), 0, 1))
    }
    this.renderer.render(this.scene, this.camera)
  }
}

// Reused every frame to avoid allocating.
const color = new THREE.Color()
const hitPoint = new THREE.Vector3()
