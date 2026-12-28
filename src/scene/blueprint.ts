import * as THREE from 'three'

export const PAPER = '#1a4f96'
export const LINE = '#dce9fb'
export const DRAWING_FONT = "'B612 Mono', monospace"

const WALL_Z = -7
const CURVE_RADIUS = 2
const WALL_HEIGHT = 14
const SHEET_WIDTH = 60
const FRONT_Z = 9

type Draw = (context: CanvasRenderingContext2D) => void

/** One sheet of blueprint paper that forms the floor and curves up into the back wall. */
export function createBlueprint() {
  const group = new THREE.Group()
  group.add(createSheet(), createShadowCatcher())

  // Each object's drawing sits on the wall behind it, as seen from the camera.
  const drawings: [number, number, number, number, Draw][] = [
    [-5, 3.1, 3, 2.8, drawPhone],
    [-1.7, 3.1, 3, 2.8, drawBottle],
    [1.7, 3.1, 3, 2.8, drawBook],
    [5, 3.1, 3, 2.8, drawMug],
    [-8.7, 3.6, 3.6, 2.2, drawTitleBlock],
    [8.8, 3.7, 3.8, 4.2, drawHandPlan],
  ]
  for (const [x, y, width, height, draw] of drawings) {
    const drawing = createDrawing(width, height, draw)
    drawing.position.set(x, y, WALL_Z + 0.04)
    group.add(drawing)
  }
  return group
}

function createSheet() {
  // Side view of the paper: along the floor, around the curve and up the wall.
  const profile: [number, number][] = [[FRONT_Z, 0]]
  for (let i = 0; i <= 16; i++) {
    const angle = (i / 16) * (Math.PI / 2)
    profile.push([
      WALL_Z + CURVE_RADIUS - Math.sin(angle) * CURVE_RADIUS,
      CURVE_RADIUS - Math.cos(angle) * CURVE_RADIUS,
    ])
  }
  profile.push([WALL_Z, WALL_HEIGHT])

  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  let length = 0
  profile.forEach(([z, y], i) => {
    const previous = profile[i - 1]
    if (previous) length += Math.hypot(z - previous[0], y - previous[1])
    positions.push(-SHEET_WIDTH / 2, y, z, SHEET_WIDTH / 2, y, z)
    uvs.push(0, length, SHEET_WIDTH, length)
    const row = i * 2
    if (previous) indices.push(row - 2, row - 1, row, row - 1, row + 1, row)
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)

  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: createGridTile(), toneMapped: false }))
}

/** One grid square, with five finer divisions. It repeats across the sheet. */
function createGridTile() {
  const size = 256
  const texture = createTexture(size, size, (context) => {
    context.fillStyle = PAPER
    context.fillRect(0, 0, size, size)
    context.strokeStyle = LINE
    for (let i = 0; i <= 5; i++) {
      const isMajor = i % 5 === 0
      context.globalAlpha = isMajor ? 0.42 : 0.13
      context.lineWidth = isMajor ? 4 : 2
      const at = (i / 5) * size
      context.beginPath()
      context.moveTo(at, 0)
      context.lineTo(at, size)
      context.moveTo(0, at)
      context.lineTo(size, at)
      context.stroke()
    }
  })
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  return texture
}

/** Shows only the shadows that fall on the floor, so the paper itself needs no lighting. */
function createShadowCatcher() {
  const catcher = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 12),
    new THREE.ShadowMaterial({ color: '#04142e', opacity: 0.5 }),
  )
  catcher.rotation.x = -Math.PI / 2
  catcher.position.y = 0.01
  catcher.receiveShadow = true
  return catcher
}

export function createTexture(width: number, height: number, draw: Draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** A drawing in white line on clear film. `draw` works in units of 1/100 of a scene unit. */
function createDrawing(width: number, height: number, draw: Draw) {
  const resolution = 2
  const texture = createTexture(width * 100 * resolution, height * 100 * resolution, () => {})
  const context = (texture.image as HTMLCanvasElement).getContext('2d')!
  const render = () => {
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, context.canvas.width, context.canvas.height)
    // Origin in the middle.
    context.setTransform(resolution, 0, 0, resolution, (width * 100 * resolution) / 2, (height * 100 * resolution) / 2)
    context.strokeStyle = context.fillStyle = LINE
    context.lineWidth = 2
    context.lineJoin = 'round'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    draw(context)
    texture.needsUpdate = true
  }
  render()
  // Draw again once the lettering has loaded.
  void document.fonts.load(`12px ${DRAWING_FONT}`).then(render)

  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0.85, toneMapped: false }),
  )
}

function line(context: CanvasRenderingContext2D, ...points: [number, number][]) {
  context.beginPath()
  points.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)))
  context.stroke()
}

function text(context: CanvasRenderingContext2D, label: string, x: number, y: number, size = 12) {
  context.font = `${size}px ${DRAWING_FONT}`
  context.fillText(label, x, y)
}

/** Width and height dimension lines around a part, plus its name and center lines. */
function annotate(context: CanvasRenderingContext2D, name: string, halfWidth: number, halfHeight: number, size: [string, string]) {
  context.save()
  context.lineWidth = 1
  const bottom = halfHeight + 18
  line(context, [-halfWidth, halfHeight + 4], [-halfWidth, bottom + 5])
  line(context, [halfWidth, halfHeight + 4], [halfWidth, bottom + 5])
  line(context, [-halfWidth, bottom], [halfWidth, bottom])
  const right = halfWidth + 24
  line(context, [halfWidth + 6, -halfHeight], [right + 5, -halfHeight])
  line(context, [halfWidth + 6, halfHeight], [right + 5, halfHeight])
  line(context, [right, -halfHeight], [right, halfHeight])
  for (const [x, y] of [[-halfWidth, bottom], [halfWidth, bottom], [right, -halfHeight], [right, halfHeight]] as const) {
    line(context, [x - 4, y + 4], [x + 4, y - 4])
  }
  text(context, size[0], 0, bottom + 12)
  context.save()
  context.translate(right + 12, 0)
  context.rotate(-Math.PI / 2)
  text(context, size[1], 0, 0)
  context.restore()

  context.setLineDash([12, 4, 3, 4])
  context.globalAlpha = 0.6
  line(context, [0, -halfHeight - 12], [0, halfHeight + 8])
  line(context, [-halfWidth - 12, 0], [halfWidth + 12, 0])
  context.restore()
  text(context, name, 0, -halfHeight - 24, 14)
}

const drawPhone: Draw = (context) => {
  context.beginPath()
  context.roundRect(-39, -80, 78, 160, 11)
  context.roundRect(-34, -75, 68, 150, 7)
  context.roundRect(-10, -70, 20, 6, 3)
  context.stroke()
  annotate(context, 'PHONE', 39, 80, ['72', '148'])
}

const drawBottle: Draw = (context) => {
  context.beginPath()
  context.roundRect(-11, -85, 22, 14, 2)
  context.moveTo(-9, -71)
  context.bezierCurveTo(-9, -52, -28, -54, -28, -32)
  context.lineTo(-28, 80)
  context.quadraticCurveTo(-28, 85, -23, 85)
  context.lineTo(23, 85)
  context.quadraticCurveTo(28, 85, 28, 80)
  context.lineTo(28, -32)
  context.bezierCurveTo(28, -54, 9, -52, 9, -71)
  context.stroke()
  line(context, [-28, -14], [28, -14])
  line(context, [-28, 36], [28, 36])
  annotate(context, 'WATER BOTTLE', 28, 85, ['65', '220'])
}

const drawBook: Draw = (context) => {
  context.strokeRect(-58, -78, 116, 156)
  line(context, [-46, -78], [-46, 78])
  context.strokeRect(-30, -52, 72, 30)
  context.save()
  context.setLineDash([5, 4])
  context.strokeRect(-54, -73, 106, 146)
  context.restore()
  annotate(context, 'BOOK', 58, 78, ['150', '210'])
}

const drawMug: Draw = (context) => {
  context.strokeRect(-50, -58, 100, 116)
  context.beginPath()
  context.ellipse(-50, 0, 34, 36, 0, Math.PI / 2, (Math.PI * 3) / 2)
  context.moveTo(-50, 24)
  context.ellipse(-50, 0, 22, 24, 0, Math.PI / 2, (Math.PI * 3) / 2)
  context.stroke()
  context.save()
  context.setLineDash([5, 4])
  line(context, [-44, -58], [-44, 50], [44, 50], [44, -58])
  line(context, [-44, -34], [44, -34])
  context.restore()
  annotate(context, 'COFFEE MUG', 50, 58, ['82', '95'])
}

const drawTitleBlock: Draw = (context) => {
  context.strokeRect(-165, -95, 330, 190)
  line(context, [-165, -20], [165, -20])
  line(context, [-165, 38], [165, 38])
  line(context, [0, -20], [0, 95])
  text(context, 'PROMETHEUS', 0, -57, 38)
  const cells: [string, string, number, number][] = [
    ['TITLE', 'HAND CONTROL', -82, 9],
    ['UNITS', 'MM', 82, 9],
    ['SCALE', '1:1', -82, 66],
    ['SHEET', '1 OF 1', 82, 66],
  ]
  for (const [label, value, x, y] of cells) {
    text(context, label, x, y - 15, 10)
    text(context, value, x, y + 6, 17)
  }
}

/** The 21 tracked points of an open hand, numbered the way the hand model numbers them. */
const drawHandPlan: Draw = (context) => {
  const points: [number, number][] = [
    [0, 150], [-48, 122], [-86, 82], [-114, 48], [-138, 18],
    [-48, 18], [-62, -42], [-70, -82], [-76, -116],
    [-8, 8], [-10, -62], [-11, -108], [-12, -146],
    [30, 16], [40, -48], [46, -90], [50, -124],
    [64, 38], [86, -8], [98, -38], [108, -66],
  ]
  for (const chain of [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]]) {
    line(context, ...chain.map((index) => points[index]!))
  }
  points.forEach(([x, y], index) => {
    context.beginPath()
    context.arc(x, y, 6, 0, Math.PI * 2)
    context.fillStyle = PAPER
    context.fill()
    context.stroke()
    context.fillStyle = LINE
    text(context, String(index), x + 17, y - 5, 11)
  })
  text(context, '21 TRACKED POINTS', 0, 188, 14)
}
