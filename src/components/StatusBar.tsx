import type { Gesture } from '../hand/gestures'
import type { TrackingState, TrackingStats } from '../tracking/useHandTracking'

const GESTURE_LABELS: Record<Gesture, string> = {
  pinch: 'Pinch',
  point: 'Point',
  open: 'Open hand',
  closed: 'Closed hand',
  relaxed: 'No gesture',
}

interface Props {
  state: TrackingState
  stats: TrackingStats
  /** Null while no hand is tracked. */
  gesture: Gesture | null
  settingsOpen: boolean
  onStop: () => void
  onToggleSettings: () => void
}

export function StatusBar({ state, stats, gesture, settingsOpen, onStop, onToggleSettings }: Props) {
  return (
    <header className="status-bar">
      <h1>Prometheus</h1>
      {state.phase === 'running' && (
        <>
          {gesture && <p className="gesture">{GESTURE_LABELS[gesture]}</p>}
          <p className={gesture ? 'signal signal-on' : 'signal'} role="status">
            {gesture ? 'Hand tracked' : 'Looking for a hand'}
          </p>
          <p className="fps">{stats.fps} fps</p>
          <button type="button" className="button-quiet" onClick={onStop}>
            Stop camera
          </button>
        </>
      )}
      <button
        type="button"
        className="button-quiet"
        aria-expanded={settingsOpen}
        aria-controls="settings"
        onClick={onToggleSettings}
      >
        Settings
      </button>
    </header>
  )
}
