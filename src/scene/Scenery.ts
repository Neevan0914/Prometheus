import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Everything fades into this color at the horizon. */
export const HAZE = '#e9b98a'
const STONE = '#cbbfae'
const FLOOR_STONE = '#a3988a'
const FLOOR_RADIUS = 7
const COLUMN_RADIUS = 6.1
const COLUMN_HEIGHT = 5.6
const COLUMN_COUNT = 14
const SUN_DIRECTION = new THREE.Vector3(-0.5, 0.17, -1).normalize()

/** A round, open temple above the sea at first light. */
export function createScenery() {
  const group = new THREE.Group()
  group.add(createSky(), createSea(), ...createFloor(), ...createColumns())
  return group
}

function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      sun: { value: SUN_DIRECTION },
      high: { value: new THREE.Color('#123047') },
      middle: { value: new THREE.Color('#4d7f8c') },
      haze: { value: new THREE.Color(HAZE) },
    },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 sun, high, middle, haze;
      varying vec3 direction;
      void main() {
        vec3 view = normalize(direction);
        float height = max(view.y, 0.0);
        vec3 color = mix(haze, middle, smoothstep(0.0, 0.22, height));
        color = mix(color, high, smoothstep(0.15, 0.6, height));
        float towardsSun = max(dot(view, sun), 0.0);
        color += vec3(1.0, 0.62, 0.3) * (0.35 * pow(towardsSun, 12.0) + 0.5 * pow(towardsSun, 90.0));
        color = mix(color, vec3(1.0, 0.95, 0.82), smoothstep(0.9992, 0.9995, towardsSun));
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  })
  return new THREE.Mesh(new THREE.SphereGeometry(90, 32, 24), material)
}

function createSea() {
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(88, 64),
    new THREE.MeshStandardMaterial({ color: '#1d5162', roughness: 0.45, metalness: 0.1 }),
  )
  sea.rotation.x = -Math.PI / 2
  sea.position.y = -4
  return sea
}

function createFloor() {
  const stone = new THREE.MeshStandardMaterial({ color: FLOOR_STONE, roughness: 0.9 })
  const base = new THREE.Mesh(new THREE.CylinderGeometry(FLOOR_RADIUS, FLOOR_RADIUS, 0.5, 96), stone)
  base.position.y = -0.25
  const step = new THREE.Mesh(new THREE.CylinderGeometry(FLOOR_RADIUS + 0.7, FLOOR_RADIUS + 0.7, 4, 96), stone)
  step.position.y = -2.4

  const inlay = new THREE.Mesh(
    ringWithRepeats(3.1, 3.75, 36),
    new THREE.MeshStandardMaterial({ map: createKeyPattern(), transparent: true, roughness: 0.8 }),
  )
  inlay.rotation.x = -Math.PI / 2
  inlay.position.y = 0.012

  for (const mesh of [base, step, inlay]) mesh.receiveShadow = true
  return [base, step, inlay]
}

/** A flat ring whose texture repeats around the circle. */
function ringWithRepeats(inner: number, outer: number, repeats: number) {
  const geometry = new THREE.RingGeometry(inner, outer, repeats * 4)
  const position = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  const segments = repeats * 4
  for (let i = 0; i < position.count; i++) {
    const isOuter = i > segments
    uv.setXY(i, ((i % (segments + 1)) / segments) * repeats, isOuter ? 1 : 0)
  }
  return geometry
}

/** One tile of a Greek key border. */
function createKeyPattern() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const context = canvas.getContext('2d')!
  context.strokeStyle = '#24434d'
  context.lineWidth = 9
  // Border lines, then the key: in from the left, spiral to the middle, and out to the right.
  for (const y of [8, 120]) {
    context.moveTo(0, y)
    context.lineTo(128, y)
  }
  const key: [number, number][] = [
    [0, 100], [20, 100], [20, 28], [104, 28], [104, 76], [68, 76], [68, 52],
  ]
  context.moveTo(...key[0]!)
  for (const point of key.slice(1)) context.lineTo(...point)
  context.moveTo(20, 100)
  context.lineTo(128, 100)
  context.stroke()

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function createColumns() {
  const stone = new THREE.MeshStandardMaterial({ color: STONE, roughness: 0.85 })
  // Only the back of the circle is ever in view.
  const angles = Array.from({ length: COLUMN_COUNT }, (_, i) => (i / COLUMN_COUNT) * Math.PI * 2).filter(
    (angle) => Math.cos(angle) < 0.35,
  )
  const columns = new THREE.InstancedMesh(createColumnGeometry(), stone, angles.length)
  const matrix = new THREE.Matrix4()
  angles.forEach((angle, index) => {
    matrix.makeTranslation(Math.sin(angle) * COLUMN_RADIUS, 0, Math.cos(angle) * COLUMN_RADIUS)
    columns.setMatrixAt(index, matrix)
  })

  const [inner, outer, bottom, top] = [COLUMN_RADIUS - 0.45, COLUMN_RADIUS + 0.45, COLUMN_HEIGHT, COLUMN_HEIGHT + 0.9]
  const lintel = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        [inner, bottom],
        [outer, bottom],
        [outer, top],
        [inner, top],
        [inner, bottom],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      96,
    ),
    new THREE.MeshStandardMaterial({ color: STONE, roughness: 0.85, side: THREE.DoubleSide, flatShading: true }),
  )
  columns.castShadow = columns.receiveShadow = true
  return [columns, lintel]
}

/** A fluted Doric column standing on the floor. */
function createColumnGeometry() {
  const flutes = 18
  const shaft = new THREE.CylinderGeometry(0.33, 0.42, COLUMN_HEIGHT - 0.4, flutes * 6, 1, true)
  const position = shaft.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)]
    const depth = 1 - 0.09 * Math.abs(Math.sin((Math.atan2(z, x) * flutes) / 2))
    position.setX(i, x * depth)
    position.setZ(i, z * depth)
  }
  shaft.computeVertexNormals()
  shaft.translate(0, (COLUMN_HEIGHT - 0.4) / 2, 0)

  const cushion = new THREE.CylinderGeometry(0.52, 0.34, 0.2, 36).translate(0, COLUMN_HEIGHT - 0.3, 0)
  const slab = new THREE.BoxGeometry(1.1, 0.2, 1.1).translate(0, COLUMN_HEIGHT - 0.1, 0)
  return mergeGeometries([shaft, cushion, slab])
}
