import type { TrackingState } from '../tracking/useHandTracking'

interface Props {
  state: TrackingState
  onStart: () => void
}

export function StartPanel({ state, onStart }: Props) {
  if (state.phase === 'running') return null

  if (state.phase === 'starting') {
    return (
      <section className="start-panel" role="status">
        <h2>Starting hand tracking</h2>
        <p>Allow camera access if your browser asks. The first start takes a few seconds.</p>
        <div className="progress" />
      </section>
    )
  }

  if (state.phase === 'error') {
    return (
      <section className="start-panel" role="alert">
        <h2>{state.error.title}</h2>
        <p>{state.error.help}</p>
        <button type="button" onClick={onStart}>
          Try again
        </button>
      </section>
    )
  }

  return (
    <section className="start-panel">
      <h2>Your hand is the controller</h2>
      <p>Prometheus follows your hand through the webcam. The video stays on this computer.</p>
      <button type="button" onClick={onStart}>
        Start camera
      </button>
    </section>
  )
}
