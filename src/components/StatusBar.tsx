import type { TrackingState, TrackingStats } from '../tracking/useHandTracking'

interface Props {
  state: TrackingState
  stats: TrackingStats
  onStop: () => void
}

export function StatusBar({ state, stats, onStop }: Props) {
  const running = state.phase === 'running'

  return (
    <header className="status-bar">
      <h1>Prometheus</h1>
      {running && (
        <>
          <p className={stats.hand ? 'signal signal-on' : 'signal'} role="status">
            {stats.hand ? `${stats.hand} hand tracked` : 'Looking for a hand'}
          </p>
          <p className="fps">{stats.fps} fps</p>
          <button type="button" className="button-quiet" onClick={onStop}>
            Stop camera
          </button>
        </>
      )}
    </header>
  )
}
