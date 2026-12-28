import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { HandPose } from '../hand/types'
import { HandModel } from './HandModel'

const BACKGROUND = '#120d0b'
/** A comfortable distance from the webcam. The hand sits mid-scene here. */
const NEUTRAL_DISTANCE = 0.5
/** Scene units per meter moved towards or away from the webcam. */
const DEPTH_SCALE = 9
const DEPTH_LIMIT = 2.2
/** Keeps the hand's center above the floor. */
const MIN_HEIGHT = 0.9

/** Owns the Three.js scene. React only creates it, feeds it hand poses and disposes of it. */
export class World {
  private readonly renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 60)
  private readonly hand = new HandModel()
  private readonly center = new THREE.Vector3()
  private readonly resizeObserver: ResizeObserver
  private lastTime = 0

  constructor(private readonly container: HTMLElement) {
    this.scene.background = new THREE.Color(BACKGROUND)
    this.scene.fog = new THREE.Fog(BACKGROUND, 9, 24)
    this.camera.position.set(0, 2.7, 7.5)
    this.camera.lookAt(0, 1.9, 0)

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.shadowMap.enabled = true
    container.append(this.renderer.domElement)

    this.addLights()
    this.addFloor()
    this.scene.add(this.hand.object)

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
      if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
        object.geometry.dispose()
        object.material.dispose()
      }
    })
    this.scene.environment?.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  /** Puts the hand under its on-screen position, at a depth set by its distance from the webcam. */
  private placeCenter({ screen, cameraDistance }: HandPose) {
    const depth = THREE.MathUtils.clamp(
      (cameraDistance - NEUTRAL_DISTANCE) * DEPTH_SCALE,
      -DEPTH_LIMIT,
      DEPTH_LIMIT,
    )
    const ray = this.center.set(screen.x, screen.y, 0.5).unproject(this.camera).sub(this.camera.position)
    ray.multiplyScalar((depth - this.camera.position.z) / ray.z).add(this.camera.position)
    ray.y = Math.max(ray.y, MIN_HEIGHT)
  }

  private addLights() {
    const key = new THREE.DirectionalLight('#ffe2c4', 2)
    key.position.set(1.5, 8, 3)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.camera.left = key.shadow.camera.bottom = -6
    key.shadow.camera.right = key.shadow.camera.top = 6
    key.shadow.radius = 4

    const rim = new THREE.DirectionalLight('#ff6a1f', 1.5)
    rim.position.set(-4, 3, -6)

    // Gives the metal something to reflect.
    const generator = new THREE.PMREMGenerator(this.renderer)
    const room = new RoomEnvironment()
    this.scene.environment = generator.fromScene(room, 0.04).texture
    this.scene.environmentIntensity = 0.6
    room.dispose()
    generator.dispose()

    this.scene.add(key, rim)
  }

  private addFloor() {
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(24, 64),
      new THREE.MeshStandardMaterial({ color: '#1c1512', roughness: 0.9 }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true

    const grid = new THREE.GridHelper(48, 48, '#7a4526', '#54382a')
    grid.position.y = 0.02

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.46, 3.5, 96),
      new THREE.MeshBasicMaterial({ color: '#ff7a2b' }),
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.03

    this.scene.add(floor, grid, ring)
  }

  private resize() {
    const { clientWidth, clientHeight } = this.container
    if (!clientWidth || !clientHeight) return
    this.camera.aspect = clientWidth / clientHeight
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(clientWidth, clientHeight)
  }

  private render(time: number) {
    const seconds = Math.min((time - this.lastTime) / 1000, 0.1)
    this.lastTime = time
    this.hand.update(seconds)
    this.renderer.render(this.scene, this.camera)
  }
}
