import { useCallback, useEffect, useRef, useState } from 'react'
import { StartPanel } from './components/StartPanel'
import { StatusBar } from './components/StatusBar'
import type { Gesture } from './hand/gestures'
import { HandInterpreter } from './hand/handInterpreter'
import type { HandFrame } from './hand/types'
import { World, type SceneAction } from './scene/World'
import { drawHand } from './tracking/drawHand'
import { useHandTracking } from './tracking/useHandTracking'

export function App() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const worldRef = useRef<World | null>(null)
  const [interpreter] = useState(() => new HandInterpreter())
  const [gesture, setGesture] = useState<Gesture | null>(null)
  const [sceneFailed, setSceneFailed] = useState(false)
  const [done, setDone] = useState<Record<SceneAction, boolean>>({ grab: false, press: false })

  useEffect(() => {
    try {
      worldRef.current = new World(sceneRef.current!, (action) => setDone((previous) => ({ ...previous, [action]: true })))
    } catch (error) {
      console.error(error)
      setSceneFailed(true)
    }
    return () => {
      worldRef.current?.dispose()
      worldRef.current = null
    }
  }, [])

  const handleFrame = useCallback(
    (hand: HandFrame | null) => {
      const pose = interpreter.update(hand, performance.now())
      worldRef.current?.setHand(pose)
      setGesture(pose?.gesture ?? null)
      if (canvasRef.current && videoRef.current) drawHand(canvasRef.current, videoRef.current, hand)
    },
    [interpreter],
  )

  const handleStop = useCallback(() => {
    interpreter.reset()
    worldRef.current?.setHand(null)
    setGesture(null)
  }, [interpreter])

  const { state, stats, start, stop } = useHandTracking(videoRef, handleFrame, handleStop)
  const running = state.phase === 'running'

  let hint: string | null = null
  if (!gesture) hint = 'Hold one hand up to the camera'
  else if (!done.grab) hint = 'Pinch an object to pick it up'
  else if (!done.press) hint = 'Aim the line from your finger at a sign and hold to press it'

  return (
    <main className="app">
      <div ref={sceneRef} className="scene" />
      <div className={running ? 'camera-view camera-view-live' : 'camera-view'}>
        <video ref={videoRef} muted playsInline aria-label="Webcam view" />
        <canvas ref={canvasRef} aria-hidden="true" />
      </div>
      <StatusBar state={state} stats={stats} gesture={gesture} onStop={stop} />
      {sceneFailed ? (
        <section className="start-panel" role="alert">
          <h2>3D graphics are unavailable</h2>
          <p>Turn on graphics acceleration in your browser's system settings, then reload the page.</p>
        </section>
      ) : (
        <StartPanel state={state} onStart={start} />
      )}
      {running && hint && <p className="hint">{hint}</p>}
    </main>
  )
}
