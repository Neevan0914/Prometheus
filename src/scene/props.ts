import * as THREE from 'three'
import type { Grabbable, SurfaceHeight } from './Grabber'

const PLINTH_HEIGHT = 0.8
const PLINTH_RADIUS = 0.55
const PLINTHS = [
  { x: -2.5, z: 0.2 },
  { x: -0.85, z: -0.5 },
  { x: 0.85, z: -0.5 },
  { x: 2.5, z: 0.2 },
]

/** Lets objects land on a plinth or, beside one, on the floor. */
export const surfaceHeight: SurfaceHeight = (x, z) =>
  PLINTHS.some((plinth) => Math.hypot(x - plinth.x, z - plinth.z) < PLINTH_RADIUS) ? PLINTH_HEIGHT : 0

export function createPlinths() {
  const plinths = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(PLINTH_RADIUS, PLINTH_RADIUS + 0.06, PLINTH_HEIGHT, 40),
    new THREE.MeshStandardMaterial({ color: '#8d8a83', roughness: 0.85 }),
    PLINTHS.length,
  )
  PLINTHS.forEach(({ x, z }, index) => {
    plinths.setMatrixAt(index, new THREE.Matrix4().makeTranslation(x, PLINTH_HEIGHT / 2, z))
  })
  plinths.castShadow = plinths.receiveShadow = true
  return plinths
}

export interface Fire {
  /** `strength` brightens the light around the fire, from 0 to 1. */
  update(time: number, strength: number): void
}

export function createProps() {
  const { item: brazier, fire } = createBrazier()
  const items = [createAmphora(), brazier, createMarbleBlock(), createRing()]
  items.forEach(({ object, restHeight }, index) => {
    const { x, z } = PLINTHS[index]!
    object.position.set(x, PLINTH_HEIGHT + restHeight, z)
  })
  return { items, fire }
}

function createAmphora() {
  const clay = new THREE.MeshStandardMaterial({ color: '#b4532f', roughness: 0.55, side: THREE.DoubleSide })
  const glaze = new THREE.MeshStandardMaterial({ color: '#1d2226', roughness: 0.35 })
  const outline: [number, number][] = [
    [0, -0.55], [0.17, -0.55], [0.17, -0.5], [0.1, -0.44], [0.2, -0.3], [0.33, -0.08],
    [0.36, 0.1], [0.3, 0.25], [0.15, 0.34], [0.11, 0.42], [0.12, 0.5], [0.18, 0.55], [0.14, 0.55], [0.09, 0.45],
  ]
  const curve = new THREE.SplineCurve(outline.map(([x, y]) => new THREE.Vector2(x, y)))
  const body = new THREE.Mesh(new THREE.LatheGeometry(curve.getPoints(60), 48), clay)

  const bands = [-0.02, 0.17].map((y) => {
    const band = new THREE.Mesh(new THREE.TorusGeometry(y < 0 ? 0.348 : 0.345, 0.016, 8, 48), glaze)
    band.rotation.x = Math.PI / 2
    band.position.y = y
    return band
  })
  const handles = [-1, 1].map((side) => {
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.12, 0.47, 0),
      new THREE.Vector3(side * 0.31, 0.46, 0),
      new THREE.Vector3(side * 0.36, 0.33, 0),
      new THREE.Vector3(side * 0.28, 0.22, 0),
    ])
    return new THREE.Mesh(new THREE.TubeGeometry(path, 20, 0.028, 8), glaze)
  })
  return toGrabbable([body, ...bands, ...handles], [clay, glaze], 0.5, 0.55)
}

function createMarbleBlock() {
  const marble = new THREE.MeshStandardMaterial({ color: '#f0ece4', roughness: 0.3 })
  const bronze = new THREE.MeshStandardMaterial({ color: '#b98245', metalness: 0.9, roughness: 0.35 })
  const block = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.62), marble)
  // Bronze edges make its rotation easy to read.
  const edge = 0.05
  const edges = [-1, 1].flatMap((a) =>
    [-1, 1].flatMap((b) =>
      [0, 1, 2].map((axis) => {
        const size: [number, number, number] = [edge, edge, edge]
        size[axis] = 0.67
        const bar = new THREE.Mesh(new THREE.BoxGeometry(...size), bronze)
        bar.position.setComponent((axis + 1) % 3, a * 0.31)
        bar.position.setComponent((axis + 2) % 3, b * 0.31)
        return bar
      }),
    ),
  )
  return toGrabbable([block, ...edges], [marble, bronze], 0.42, 0.335)
}

function createRing() {
  const gold = new THREE.MeshStandardMaterial({ color: '#e0a93b', metalness: 1, roughness: 0.22 })
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.085, 20, 64), gold)
  const gem = new THREE.MeshStandardMaterial({ color: '#1f8a8c', roughness: 0.12, metalness: 0.1, flatShading: true })
  const stone = new THREE.Mesh(new THREE.OctahedronGeometry(0.15), gem)
  stone.position.y = 0.46
  return toGrabbable([ring, stone], [gold, gem], 0.45, 0.445)
}

function createBrazier() {
  const bronze = new THREE.MeshStandardMaterial({ color: '#a86f3a', metalness: 0.9, roughness: 0.35, side: THREE.DoubleSide })
  const profile: [number, number][] = [
    [0, -0.3], [0.2, -0.3], [0.2, -0.26], [0.06, -0.2], [0.06, -0.12], [0.24, -0.04], [0.36, 0.1], [0.39, 0.12], [0.33, 0.1], [0, 0.02],
  ]
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 48), bronze)

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 } },
    vertexShader: `
      uniform float time;
      varying float height;
      varying float facing;
      void main() {
        height = position.y;
        vec3 p = position;
        float sway = height * height;
        p.x += sway * (0.16 * sin(time * 6.0 + height * 5.0) + 0.07 * sin(time * 13.0 + height * 9.0));
        p.z += sway * 0.14 * sin(time * 7.3 + height * 6.0);
        p.y *= 1.0 + 0.09 * sin(time * 9.0) + 0.05 * sin(time * 17.0);
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        facing = abs(dot(normalize(normalMatrix * normal), normalize(-view.xyz)));
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      varying float height;
      varying float facing;
      void main() {
        vec3 color = mix(vec3(1.0, 0.86, 0.45), vec3(0.95, 0.27, 0.05), smoothstep(0.1, 0.85, height + 0.35 * (1.0 - facing)));
        float alpha = smoothstep(0.05, 0.6, facing) * (1.0 - 0.6 * smoothstep(0.5, 1.0, height));
        gl_FragColor = vec4(color, alpha);
        #include <colorspace_fragment>
      }`,
  })
  const teardrop = new THREE.SplineCurve(
    ([[0, 0], [0.2, 0.08], [0.25, 0.25], [0.16, 0.52], [0.06, 0.78], [0, 0.95]] as const).map(
      ([x, y]) => new THREE.Vector2(x, y),
    ),
  )
  const flame = new THREE.Mesh(new THREE.LatheGeometry(teardrop.getPoints(32), 32), material)
  flame.position.y = 0.04
  const light = new THREE.PointLight('#ff8f3a', 0, 9)
  light.position.y = 0.6

  // The flame always burns upwards, however the bowl is held.
  const upright = new THREE.Group()
  upright.add(flame, light)
  const item = toGrabbable([bowl], [bronze], 0.5, 0.3)
  item.object.add(upright)

  const fire: Fire = {
    update(time, strength) {
      upright.quaternion.copy(item.object.quaternion).invert()
      material.uniforms.time!.value = time
      light.intensity = (4 + 26 * strength) * (1 + 0.08 * Math.sin(time * 11) + 0.05 * Math.sin(time * 23))
    },
  }
  return { item, fire }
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
      for (const material of materials) material.emissiveIntensity = on ? 0.35 : 0
    },
  }
}
