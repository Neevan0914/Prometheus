import { HandLandmarker, type Landmark, type NormalizedLandmark } from '@mediapipe/tasks-vision'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'

export interface HandFrame {
  /** 21 points in image space: x and y run 0 to 1 across the unmirrored video. */
  landmarks: NormalizedLandmark[]
  /** The same 21 points in meters, centered on the hand. */
  worldLandmarks: Landmark[]
  handedness: 'Left' | 'Right'
}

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
    handedness: result.handedness[0]?.[0]?.categoryName === 'Left' ? 'Left' : 'Right',
  }
}
