import * as THREE from 'three'
import type { ScreenBox } from './aim'
import { DRAWING_FONT, LINE } from './blueprint'

const WIDTH = 1.9
const HEIGHT = 0.62
/** How long to point at a sign before it is pressed. */
const PRESS_SECONDS = 0.7
/** Accept pointing slightly outside the sign, and more so once it is targeted. */
const MARGIN = 0.06
const TARGETED_MARGIN = 0.16

/** A sign that is pressed by pointing at it for a moment. */
export class SignButton {
  readonly object = new THREE.Group()
  private readonly texture: THREE.CanvasTexture
  private readonly face: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>
  private readonly bar: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  private progress = 0
  /** Stops a sign from firing again until the finger leaves it. */
  private pressed = false
  private pointedAt = false

  constructor(
    private label: string,
    private readonly onPress: () => void,
  ) {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = Math.round((512 * HEIGHT) / WIDTH)
    this.texture = new THREE.CanvasTexture(canvas)
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.texture.anisotropy = 8

    this.face = new THREE.Mesh(
      new THREE.BoxGeometry(WIDTH, HEIGHT, 0.08),
      new THREE.MeshStandardMaterial({ map: this.texture, emissiveMap: this.texture, emissive: '#ffffff', emissiveIntensity: 0.25, roughness: 0.6 }),
    )
    this.face.castShadow = true

    this.bar = new THREE.Mesh(
      new THREE.PlaneGeometry(WIDTH, 0.07).translate(WIDTH / 2, 0, 0),
      new THREE.MeshBasicMaterial({ color: '#ff8a3d' }),
    )
    this.bar.position.set(-WIDTH / 2, -HEIGHT / 2 + 0.035, 0.045)
    this.face.add(this.bar)

    this.object.add(this.face)

    this.draw()
    // Draw again once the web font has loaded.
    void document.fonts.load(FONT).then(() => this.draw())
  }

  setLabel(label: string) {
    this.label = label
    this.draw()
  }

  /** The area the sign covers on screen. */
  getScreenBox(camera: THREE.Camera): ScreenBox {
    const margin = this.pointedAt ? TARGETED_MARGIN : MARGIN
    corner.set(WIDTH / 2 + margin, HEIGHT / 2 + margin, 0)
    // The signs face the camera head-on, so two corners describe the whole area.
    const min = screenMin.copy(this.object.position).sub(corner).project(camera)
    const max = screenMax.copy(this.object.position).add(corner).project(camera)
    return { min: { x: min.x, y: min.y }, max: { x: max.x, y: max.y } }
  }

  update(pointedAt: boolean, seconds: number) {
    this.pointedAt = pointedAt
    if (pointedAt && !this.pressed) {
      this.progress += seconds / PRESS_SECONDS
      if (this.progress >= 1) {
        this.pressed = true
        this.onPress()
      }
    } else if (!pointedAt) {
      this.pressed = false
      this.progress = Math.max(0, this.progress - 3 * seconds)
    }
    this.progress = Math.min(this.progress, 1)

    this.bar.visible = this.progress > 0
    this.bar.scale.x = Math.max(this.progress, 0.001)
    this.face.position.z = -0.12 * this.progress
    this.face.material.emissiveIntensity = pointedAt ? 0.6 : 0.25
  }

  private draw() {
    const canvas = this.texture.image as HTMLCanvasElement
    const context = canvas.getContext('2d')!
    context.fillStyle = '#0f3468'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.strokeStyle = LINE
    context.lineWidth = 6
    context.strokeRect(12, 12, canvas.width - 24, canvas.height - 24)
    context.fillStyle = '#ffffff'
    context.font = FONT
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(this.label, canvas.width / 2, canvas.height / 2)
    this.texture.needsUpdate = true
  }
}

const FONT = `44px ${DRAWING_FONT}`
const corner = new THREE.Vector3()
const screenMin = new THREE.Vector3()
const screenMax = new THREE.Vector3()
