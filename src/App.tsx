import { useCallback, useRef } from 'react'
import { StartPanel } from './components/StartPanel'
import { StatusBar } from './components/StatusBar'
import { drawHand } from './tracking/drawHand'
import type { HandFrame } from './tracking/handTracker'
import { useHandTracking } from './tracking/useHandTracking'

export function App() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const handleFrame = useCallback((hand: HandFrame | null) => {
    if (canvasRef.current && videoRef.current) drawHand(canvasRef.current, videoRef.current, hand)
  }, [])

  const { state, stats, start, stop } = useHandTracking(videoRef, handleFrame)
  const running = state.phase === 'running'

  return (
    <main className="app">
      <div className={running ? 'stage stage-live' : 'stage'}>
        <video ref={videoRef} muted playsInline aria-label="Webcam view" />
        <canvas ref={canvasRef} aria-hidden="true" />
      </div>
      <StatusBar state={state} stats={stats} onStop={stop} />
      <StartPanel state={state} onStart={start} />
      {running && !stats.hand && <p className="hint">Hold one hand up to the camera</p>}
    </main>
  )
}
