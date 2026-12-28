import type { Gesture } from './gestures'

export interface Point2 {
  x: number
  y: number
}

export interface Point3 extends Point2 {
  z: number
}

/** One raw result from the hand model. */
export interface HandFrame {
  /** 21 points in image space: x and y run 0 to 1 across the unmirrored video. */
  landmarks: Point2[]
  /** The same 21 points in meters, centered on the hand. */
  worldLandmarks: Point3[]
  /** Video width divided by height. */
  aspect: number
}

/** A smoothed hand, described the way the 3D scene needs it. */
export interface HandPose {
  gesture: Gesture
  /** Where the hand is on screen, from -1 to 1. Right and up are positive. */
  screen: { x: number; y: number }
  /** Estimated distance from the webcam in meters. */
  cameraDistance: number
  /** 21 points in meters around the hand's center, seen from behind the hand. */
  points: Point3[]
}
