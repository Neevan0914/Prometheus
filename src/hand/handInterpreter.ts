import type { HandFrame } from '../tracking/handTracker'
import { GestureRecognizer } from './gestures'
import { OneEuroFilter } from './oneEuroFilter'
import type { HandPose, Point3 } from './types'

/** Keep the last pose through short dropouts, such as a fast swipe that blurs the video. */
const LOST_AFTER_MS = 250
/** Focal length in image widths for a typical 60 degree webcam. */
const FOCAL_LENGTH = 0.87
/** Reach the screen edges before the hand leaves the camera's view. */
const REACH = 1.35

/** Turns raw landmarks into a steady pose with a gesture. */
export class HandInterpreter {
  private readonly gestures = new GestureRecognizer()
  private readonly screenX = new OneEuroFilter(1.5, 4)
  private readonly screenY = new OneEuroFilter(1.5, 4)
  private readonly cameraDistance = new OneEuroFilter(0.8, 4)
  private readonly points = Array.from({ length: 21 }, () => ({
    x: new OneEuroFilter(2, 12),
    y: new OneEuroFilter(2, 12),
    z: new OneEuroFilter(1.5, 12),
  }))
  private pose: HandPose | null = null
  private lastSeen = 0

  update(frame: HandFrame | null, time: number): HandPose | null {
    if (!frame) {
      if (this.pose && time - this.lastSeen > LOST_AFTER_MS) this.reset()
      return this.pose
    }

    const seconds = this.pose ? (time - this.lastSeen) / 1000 : 0
    this.lastSeen = time

    const center = average(frame.landmarks)
    // Flipping x and y turns the camera's view of the hand into the view from behind it,
    // so a right hand stays a right hand and moving towards the webcam reaches into the scene.
    const points = this.points.map((filter, index) => {
      const point = frame.worldLandmarks[index]!
      return {
        x: filter.x.update(-point.x, seconds),
        y: filter.y.update(-point.y, seconds),
        z: filter.z.update(point.z, seconds),
      }
    })

    this.pose = {
      gesture: this.gestures.update(frame.worldLandmarks, time),
      screen: {
        x: clamp(this.screenX.update((1 - 2 * center.x) * REACH, seconds), -1, 1),
        y: clamp(this.screenY.update((1 - 2 * center.y) * REACH, seconds), -1, 1),
      },
      cameraDistance: this.cameraDistance.update(estimateDistance(frame), seconds),
      points,
    }
    return this.pose
  }

  reset() {
    this.pose = null
    this.gestures.reset()
    this.screenX.reset()
    this.screenY.reset()
    this.cameraDistance.reset()
    for (const { x, y, z } of this.points) {
      x.reset()
      y.reset()
      z.reset()
    }
  }
}

/**
 * Compares the hand's size in the image with its real size in meters. Using all
 * points keeps the estimate steady when the hand tilts.
 */
export function estimateDistance({ landmarks, worldLandmarks, aspect }: HandFrame) {
  const imageSize = spread(landmarks.map(({ x, y }) => ({ x, y: y / aspect })))
  return (FOCAL_LENGTH * spread(worldLandmarks)) / Math.max(imageSize, 1e-3)
}

function spread(points: Pick<Point3, 'x' | 'y'>[]) {
  const center = average(points)
  const total = points.reduce((sum, { x, y }) => sum + (x - center.x) ** 2 + (y - center.y) ** 2, 0)
  return Math.sqrt(total / points.length)
}

function average(points: Pick<Point3, 'x' | 'y'>[]) {
  const sum = points.reduce((total, { x, y }) => ({ x: total.x + x, y: total.y + y }), { x: 0, y: 0 })
  return { x: sum.x / points.length, y: sum.y / points.length }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}
