import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { HandFrame } from '../hand/types'
import { describeCameraError, openCamera, type TrackingError } from './camera'
import { detectHand, loadHandLandmarker } from './handTracker'

export type TrackingState =
  | { phase: 'idle' }
  | { phase: 'starting' }
  | { phase: 'running' }
  | { phase: 'error'; error: TrackingError }

export interface TrackingStats {
  fps: number
  /** Average time the hand model needs per frame. */
  modelMs: number
}

const NO_STATS: TrackingStats = { fps: 0, modelMs: 0 }
const STATS_INTERVAL_MS = 500

/**
 * Runs the webcam and the hand model. `onFrame` gets every result directly, so
 * per-frame drawing never goes through React. `onStop` runs whenever tracking ends.
 */
export function useHandTracking(
  videoRef: RefObject<HTMLVideoElement | null>,
  onFrame: (hand: HandFrame | null) => void,
  onStop: () => void,
) {
  const [state, setState] = useState<TrackingState>({ phase: 'idle' })
  const [stats, setStats] = useState<TrackingStats>(NO_STATS)
  const cleanupRef = useRef<(() => void) | null>(null)

  const stop = useCallback(() => {
    cleanupRef.current?.()
    cleanupRef.current = null
    setStats(NO_STATS)
    setState({ phase: 'idle' })
  }, [])

  const start = useCallback(async () => {
    const video = videoRef.current
    if (!video) return

    cleanupRef.current?.()
    let active = true
    let stream: MediaStream | undefined
    let frameRequest = 0

    const cleanup = () => {
      active = false
      video.cancelVideoFrameCallback(frameRequest)
      stream?.getTracks().forEach((track) => track.stop())
      video.srcObject = null
      onStop()
    }
    cleanupRef.current = cleanup

    const fail = (error: TrackingError) => {
      if (!active) return
      cleanup()
      cleanupRef.current = null
      setStats(NO_STATS)
      setState({ phase: 'error', error })
    }

    setState({ phase: 'starting' })

    // Load the model while the permission prompt is open. Its errors are handled below.
    const modelLoad = loadHandLandmarker()
    modelLoad.catch(() => {})

    try {
      stream = await openCamera()
      if (!active) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      stream.getVideoTracks()[0]?.addEventListener('ended', () =>
        fail({ title: 'The camera disconnected', help: 'Reconnect it, then try again.' }),
      )
      video.srcObject = stream
      await video.play()
    } catch (error) {
      console.error(error)
      fail(describeCameraError(error))
      return
    }

    let handLandmarker
    try {
      handLandmarker = await modelLoad
    } catch (error) {
      console.error(error)
      fail({
        title: 'The hand model did not load',
        help: 'Check your connection and that your browser is up to date, then try again.',
      })
      return
    }
    if (!active) return

    let frames = 0
    let modelTime = 0
    let statsStart = performance.now()

    const processFrame = () => {
      if (!active) return
      const now = performance.now()

      try {
        const hand = detectHand(handLandmarker, video, now)
        modelTime += performance.now() - now
        onFrame(hand)

        frames += 1
        const elapsed = now - statsStart
        if (elapsed >= STATS_INTERVAL_MS) {
          setStats({ fps: Math.round((frames * 1000) / elapsed), modelMs: Math.round(modelTime / frames) })
          frames = modelTime = 0
          statsStart = now
        }
      } catch (error) {
        console.error(error)
        fail({ title: 'Hand tracking stopped', help: 'Try again. If it keeps happening, reload the page.' })
        return
      }

      frameRequest = video.requestVideoFrameCallback(processFrame)
    }

    setState({ phase: 'running' })
    frameRequest = video.requestVideoFrameCallback(processFrame)
  }, [videoRef, onFrame, onStop])

  useEffect(() => () => cleanupRef.current?.(), [])

  return { state, stats, start, stop }
}
