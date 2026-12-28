import { HandLandmarker } from '@mediapipe/tasks-vision'
import type { HandFrame } from './handTracker'

const FINGERTIPS = new Set([4, 8, 12, 16, 20])
const BONE_COLOR = '#ff8a3d'
const JOINT_COLOR = '#ffe3c7'
const TIP_COLOR = '#ffc24b'

/** Draws the 21 landmarks and the bones between them over the current video frame. */
export function drawHand(canvas: HTMLCanvasElement, video: HTMLVideoElement, hand: HandFrame | null) {
  const context = canvas.getContext('2d')
  if (!context) return

  // Matching the video's own size keeps both aligned under the same CSS object-fit.
  if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
  }
  context.clearRect(0, 0, canvas.width, canvas.height)
  if (!hand) return

  const { width, height } = canvas
  // Sized for the small camera view.
  const unit = height / 300

  context.lineCap = 'round'
  context.lineWidth = 2.5 * unit
  context.strokeStyle = BONE_COLOR
  context.beginPath()
  for (const { start, end } of HandLandmarker.HAND_CONNECTIONS) {
    const from = hand.landmarks[start]
    const to = hand.landmarks[end]
    if (!from || !to) continue
    context.moveTo(from.x * width, from.y * height)
    context.lineTo(to.x * width, to.y * height)
  }
  context.stroke()

  hand.landmarks.forEach((point, index) => {
    const isTip = FINGERTIPS.has(index)
    context.beginPath()
    context.arc(point.x * width, point.y * height, (isTip ? 5 : 3.5) * unit, 0, Math.PI * 2)
    context.fillStyle = isTip ? TIP_COLOR : JOINT_COLOR
    context.fill()
  })
}
