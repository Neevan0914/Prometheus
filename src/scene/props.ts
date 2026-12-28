import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createTexture, LINE, PAPER } from './blueprint'
import { Coffee, MUG } from './Coffee'
import type { Grabbable, SurfaceHeight } from './Grabber'

const BLOCK_SIZE = 1.1
const BLOCK_HEIGHT = 0.8
const BLOCKS = [
  { x: -2.6, z: 0.2 },
  { x: -0.9, z: -0.5 },
  { x: 0.9, z: -0.5 },
  { x: 2.6, z: 0.2 },
]

/** Lets things land on a block or, beside one, on the floor. */
export const surfaceHeight: SurfaceHeight = (x, z) =>
  BLOCKS.some((block) => Math.max(Math.abs(x - block.x), Math.abs(z - block.z)) < BLOCK_SIZE / 2) ? BLOCK_HEIGHT : 0

/** Stands for the objects, drawn like the sheet: flat blue faces with white edges. */
export function createBlocks() {
  const box = new THREE.BoxGeometry(BLOCK_SIZE, BLOCK_HEIGHT, BLOCK_SIZE)
  const edges = new THREE.EdgesGeometry(box)
  const faces = new THREE.MeshLambertMaterial({ color: '#3a5a8a', emissive: PAPER, emissiveIntensity: 0.12 })
  const lines = new THREE.LineBasicMaterial({ color: LINE })
  return BLOCKS.map(({ x, z }) => {
    const block = new THREE.Group()
    const solid = new THREE.Mesh(box, faces)
    solid.receiveShadow = true
    block.add(solid, new THREE.LineSegments(edges, lines))
    block.position.set(x, BLOCK_HEIGHT / 2, z)
    return block
  })
}

export function createProps() {
  const mug = createMug()
  const items = [createPhone(), createBottle(), createBook(), mug]
  items.forEach(({ object, restHeight }, index) => {
    const { x, z } = BLOCKS[index]!
    object.position.set(x, BLOCK_HEIGHT + restHeight, z)
  })
  const coffee = new Coffee(mug.object, surfaceHeight)
  mug.object.add(coffee.surface)
  mug.onLand = (speed) => coffee.splash(speed)
  return { items, coffee }
}

function createPhone() {
  const body = new THREE.MeshStandardMaterial({ color: '#23272d', metalness: 0.7, roughness: 0.35 })
  const screen = new THREE.MeshBasicMaterial({ map: createPhoneScreen(), toneMapped: false })
  const lens = new THREE.MeshStandardMaterial({ color: '#0b0d10', roughness: 0.1 })

  const shell = new THREE.Mesh(new RoundedBoxGeometry(0.52, 1.07, 0.07, 4, 0.034), body)
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.47, 1.01), screen)
  glass.position.z = 0.036
  const cameras = [0.42, 0.29].map((y) => {
    const camera = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 20).rotateX(Math.PI / 2), lens)
    camera.position.set(0.15, y, -0.045)
    return camera
  })
  return toGrabbable([shell, glass, ...cameras], [body], 0.45, 0.535)
}

function createPhoneScreen() {
  return createTexture(282, 606, (context) => {
    const sky = context.createLinearGradient(0, 0, 0, 606)
    sky.addColorStop(0, '#0d2036')
    sky.addColorStop(0.65, '#2a6f86')
    sky.addColorStop(1, '#f0b878')
    context.fillStyle = sky
    context.fillRect(0, 0, 282, 606)
    context.fillStyle = '#0b1826'
    context.beginPath()
    context.moveTo(0, 606)
    for (const [x, y] of [[0, 470], [80, 400], [140, 455], [210, 370], [282, 450], [282, 606]] as const) context.lineTo(x, y)
    context.fill()
    context.fillStyle = '#ffffff'
    context.textAlign = 'center'
    context.font = "600 74px 'Segoe UI', system-ui, sans-serif"
    const now = new Date()
    context.fillText(now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, ''), 141, 150)
    context.font = "24px 'Segoe UI', system-ui, sans-serif"
    context.fillText(now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }), 141, 192)
    context.beginPath()
    context.roundRect(101, 16, 80, 20, 10)
    context.fillStyle = '#05080c'
    context.fill()
    context.beginPath()
    context.roundRect(91, 586, 100, 6, 3)
    context.fillStyle = '#ffffff'
    context.fill()
  })
}

function createBottle() {
  // Plain transparency. Real refraction would draw the whole scene a second time.
  const plastic = new THREE.MeshStandardMaterial({
    color: '#dff1fb', transparent: true, opacity: 0.32, roughness: 0.08, metalness: 0.1, depthWrite: false,
  })
  const water = new THREE.MeshStandardMaterial({ color: '#7cc7ea', transparent: true, opacity: 0.6, roughness: 0.05 })
  const cap = new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.5 })
  const label = new THREE.MeshStandardMaterial({ map: createBottleLabel(), roughness: 0.6 })

  const outline: [number, number][] = [
    [0, -0.68], [0.18, -0.68], [0.215, -0.64], [0.215, 0.2], [0.2, 0.32], [0.12, 0.46], [0.075, 0.53], [0.075, 0.6],
  ]
  const lathe = (points: [number, number][]) =>
    new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 36)
  const shell = new THREE.Mesh(lathe(outline), plastic)
  const contents = new THREE.Mesh(
    lathe([[0, -0.66], [0.17, -0.66], [0.2, -0.63], [0.2, 0.2], [0.185, 0.31], [0.13, 0.4], [0, 0.4]]),
    water,
  )
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.11, 24), cap)
  lid.position.y = 0.625
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.219, 0.219, 0.42, 36, 1, true), label)
  wrap.position.y = -0.12
  contents.renderOrder = 1
  shell.renderOrder = 2
  const bottle = toGrabbable([contents, shell, lid, wrap], [cap, label, water], 0.45, 0.68)
  shell.castShadow = contents.receiveShadow = shell.receiveShadow = false
  return bottle
}

function createBottleLabel() {
  const texture = createTexture(1024, 320, (context) => {
    context.fillStyle = '#f7fafc'
    context.fillRect(0, 0, 1024, 320)
    context.fillStyle = '#1d6fa5'
    context.fillRect(0, 0, 1024, 26)
    context.fillRect(0, 294, 1024, 26)
    context.font = '700 92px B612, sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    for (const x of [256, 768]) context.fillText('WATER', x, 164)
  })
  // Turn a word towards the camera.
  texture.wrapS = THREE.RepeatWrapping
  texture.offset.x = 0.25
  return texture
}

function createBook() {
  const cover = new THREE.MeshStandardMaterial({ color: '#a63a2c', roughness: 0.7 })
  const front = new THREE.MeshStandardMaterial({ map: createBookCover(), roughness: 0.7 })
  const paper = new THREE.MeshStandardMaterial({ color: '#f1e8d4', roughness: 0.95 })

  const [width, height, thickness] = [0.76, 1.06, 0.2]
  const frontBoard = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.025), [cover, cover, cover, cover, front, cover])
  frontBoard.position.z = thickness / 2
  const backBoard = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.025), cover)
  backBoard.position.z = -thickness / 2
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.025, height, thickness + 0.025), cover)
  spine.position.x = -width / 2
  const pages = new THREE.Mesh(new THREE.BoxGeometry(width - 0.05, height - 0.06, thickness - 0.025), paper)
  pages.position.x = -0.01
  return toGrabbable([frontBoard, backBoard, spine, pages], [cover, front, paper], 0.5, 0.53)
}

function createBookCover() {
  return createTexture(380, 530, (context) => {
    context.fillStyle = '#a63a2c'
    context.fillRect(0, 0, 380, 530)
    context.fillStyle = context.strokeStyle = '#f3dfb4'
    context.lineWidth = 5
    context.strokeRect(24, 24, 332, 482)
    context.textAlign = 'center'
    context.font = '700 40px B612, sans-serif'
    context.fillText('PROMETHEUS', 190, 130)
    context.font = '24px B612, sans-serif'
    context.fillText("Owner's manual", 190, 172)
    context.beginPath()
    context.moveTo(190, 250)
    context.bezierCurveTo(205, 310, 262, 330, 250, 392)
    context.bezierCurveTo(240, 440, 140, 440, 130, 392)
    context.bezierCurveTo(122, 350, 165, 340, 190, 250)
    context.fill()
  })
}

function createMug() {
  const enamel = new THREE.MeshStandardMaterial({ color: '#f5f3ee', roughness: 0.25 })
  const { bottom, rim, radius } = MUG
  const wall = 0.03
  const outside = radius + wall
  const base = -0.31
  const cup = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        [0, base], [outside - 0.03, base], [outside, base + 0.03], [outside, rim], [outside - wall / 2, rim + 0.012],
        [radius, rim], [radius, bottom], [0, bottom],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      48,
    ),
    enamel,
  )
  const grip = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-outside + 0.01, 0.19, 0),
    new THREE.Vector3(-outside - 0.15, 0.17, 0),
    new THREE.Vector3(-outside - 0.18, 0, 0),
    new THREE.Vector3(-outside - 0.13, -0.15, 0),
    new THREE.Vector3(-outside + 0.01, -0.18, 0),
  ])
  const handle = new THREE.Mesh(new THREE.TubeGeometry(grip, 28, 0.036, 12), enamel)
  return toGrabbable([cup, handle], [enamel], 0.42, -base)
}

function toGrabbable(
  meshes: THREE.Mesh[],
  materials: THREE.MeshStandardMaterial[],
  radius: number,
  restHeight: number,
): Grabbable {
  const object = new THREE.Group()
  object.add(...meshes)
  for (const mesh of meshes) mesh.castShadow = mesh.receiveShadow = true
  for (const material of materials) {
    material.emissive.set('#ff8a3d')
    material.emissiveIntensity = 0
  }
  return {
    object,
    radius,
    restHeight,
    setHighlight(on) {
      for (const material of materials) material.emissiveIntensity = on ? 0.28 : 0
    },
  }
}
