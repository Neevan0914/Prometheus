import type { HandFrame, Point2, Point3 } from './types'

export function distance(a: Point3, b: Point3) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
}

export function average(points: Point2[]): Point2 {
  const sum = points.reduce((total, { x, y }) => ({ x: total.x + x, y: total.y + y }), { x: 0, y: 0 })
  return { x: sum.x / points.length, y: sum.y / points.length }
}

/**
 * How large one meter at the hand's distance looks, in image widths. Using all points
 * keeps it steady when the hand tilts.
 */
export function imageScale({ landmarks, worldLandmarks, aspect }: HandFrame) {
  const imageSize = spread(landmarks.map(({ x, y }) => ({ x, y: y / aspect })))
  return Math.max(imageSize, 1e-3) / spread(worldLandmarks)
}

function spread(points: Point2[]) {
  const center = average(points)
  const total = points.reduce((sum, { x, y }) => sum + (x - center.x) ** 2 + (y - center.y) ** 2, 0)
  return Math.sqrt(total / points.length)
}
