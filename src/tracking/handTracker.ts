import { HandLandmarker } from '@mediapipe/tasks-vision'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'
import type { HandFrame } from '../hand/types'

const MODEL_PATH = `${import.meta.env.BASE_URL}models/hand_landmarker.task`

function createLandmarker(delegate: 'GPU' | 'CPU') {
  return HandLandmarker.createFromOptions(
    { wasmLoaderPath, wasmBinaryPath },
    {
      baseOptions: { modelAssetPath: MODEL_PATH, delegate },
      runningMode: 'VIDEO',
      numHands: 1,
    },
  )
}

let landmarker: Promise<HandLandmarker> | undefined

/** Loads the model once and reuses it. A failed load can be retried. */
export function loadHandLandmarker(): Promise<HandLandmarker> {
  landmarker ??= createLandmarker('GPU')
    .catch((error) => {
      console.warn('GPU hand tracking is unavailable, using the CPU.', error)
      return createLandmarker('CPU')
    })
    .catch((error) => {
      landmarker = undefined
      throw error
    })
  return landmarker
}

export function detectHand(
  handLandmarker: HandLandmarker,
  video: HTMLVideoElement,
  timestamp: number,
): HandFrame | null {
  const result = handLandmarker.detectForVideo(video, timestamp)
  const landmarks = result.landmarks[0]
  const worldLandmarks = result.worldLandmarks[0]
  if (!landmarks || !worldLandmarks) return null

  return {
    landmarks,
    worldLandmarks,
    aspect: video.videoWidth / video.videoHeight,
  }
}
