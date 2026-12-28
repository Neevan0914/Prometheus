import { average, imageScale } from './geometry'
import { GestureRecognizer } from './gestures'
import { OneEuroFilter } from './oneEuroFilter'
import type { HandFrame, HandPose } from './types'

/** Keep the last pose through short dropouts, such as a fast swipe that blurs the video. */
const LOST_AFTER_MS = 250
/** Focal length in image widths for a typical 60 degree webcam. */
const FOCAL_LENGTH = 0.87

export interface InterpreterOptions {
  /** Above 1, the hand reaches the screen edges before it leaves the camera's view. */
  sensitivity: number
  /** From 0 to 1. */
  smoothing: number
  mirror: boolean
}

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
  private options: InterpreterOptions = { sensitivity: 1.35, smoothing: 0.5, mirror: true }

  configure(options: InterpreterOptions) {
    // The hand jumps to the other side, so don't smooth across it.
    if (options.mirror !== this.options.mirror) this.reset()
    this.options = options
  }

  update(frame: HandFrame | null, time: number): HandPose | null {
    if (!frame) {
      if (this.pose && time - this.lastSeen > LOST_AFTER_MS) this.reset()
      return this.pose
    }

    const seconds = this.pose ? (time - this.lastSeen) / 1000 : 0
    this.lastSeen = time

    const { sensitivity, smoothing, mirror } = this.options
    // From 4 times as quick at 0 to 4 times as steady at 1.
    const response = 4 ** (1 - 2 * smoothing)
    // A webcam that mirrors its own picture has already swapped left and right.
    const side = mirror ? 1 : -1
    const center = average(frame.landmarks)
    // Flipping x and y turns the camera's view of the hand into the view from behind it,
    // so a right hand stays a right hand and moving towards the webcam reaches into the scene.
    const points = this.points.map((filter, index) => {
      const point = frame.worldLandmarks[index]!
      return {
        x: filter.x.update(-side * point.x, seconds, response),
        y: filter.y.update(-point.y, seconds, response),
        z: filter.z.update(point.z, seconds, response),
      }
    })

    this.pose = {
      gesture: this.gestures.update(frame, time),
      screen: {
        x: clamp(this.screenX.update(side * (1 - 2 * center.x) * sensitivity, seconds, response), -1, 1),
        y: clamp(this.screenY.update((1 - 2 * center.y) * sensitivity, seconds, response), -1, 1),
      },
      cameraDistance: this.cameraDistance.update(FOCAL_LENGTH / imageScale(frame), seconds, response),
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

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}
