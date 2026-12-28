import type { Gesture } from './gestures'

export interface Point3 {
  x: number
  y: number
  z: number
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
