import { DEFAULT_SETTINGS, SENSITIVITY_RANGE, type Settings } from '../settings'
import type { TrackingStats } from '../tracking/useHandTracking'

const SLOW_FPS = 25
/** Up to this long per frame, the model could keep up with a 30 fps camera. */
const FAST_MODEL_MS = 25

interface Props {
  settings: Settings
  /** Null while the camera is off. */
  stats: TrackingStats | null
  onChange: (settings: Settings) => void
  onClose: () => void
}

export function SettingsPanel({ settings, stats, onChange, onClose }: Props) {
  const update = (change: Partial<Settings>) => onChange({ ...settings, ...change })

  return (
    <section
      id="settings"
      className="settings"
      aria-label="Settings"
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
    >
      <label className="slider">
        <span>Sensitivity</span>
        <output>{settings.sensitivity.toFixed(2)}×</output>
        <input
          type="range"
          {...SENSITIVITY_RANGE}
          step={0.05}
          value={settings.sensitivity}
          onChange={(event) => update({ sensitivity: event.target.valueAsNumber })}
        />
        <small>Higher reaches further with less movement.</small>
      </label>
      <label className="slider">
        <span>Smoothing</span>
        <output>{Math.round(settings.smoothing * 100)}%</output>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.smoothing}
          onChange={(event) => update({ smoothing: event.target.valueAsNumber })}
        />
        <small>Higher is steadier, lower reacts faster.</small>
      </label>
      <label className="toggle">
        <input type="checkbox" checked={settings.mirror} onChange={(event) => update({ mirror: event.target.checked })} />
        <span>Mirror movement</span>
        <small>Turn this off if the virtual hand moves the opposite way.</small>
      </label>
      <label className="toggle">
        <input
          type="checkbox"
          checked={settings.showCamera}
          onChange={(event) => update({ showCamera: event.target.checked })}
        />
        <span>Show webcam view</span>
      </label>
      {stats && stats.fps > 0 && <Performance {...stats} />}
      <div className="settings-actions">
        <button type="button" className="button-quiet" onClick={() => onChange(DEFAULT_SETTINGS)}>
          Restore defaults
        </button>
        <button type="button" onClick={onClose}>
          Done
        </button>
      </div>
    </section>
  )
}

function Performance({ fps, modelMs }: TrackingStats) {
  let advice = 'Tracking is running smoothly.'
  if (fps < SLOW_FPS) {
    advice =
      modelMs <= FAST_MODEL_MS
        ? 'The hand model is keeping up, so the webcam is probably sending fewer frames. More light usually helps.'
        : 'The hand model is taking too long. Close other heavy tabs and apps, and plug in your laptop.'
  }
  return (
    <p className="performance">
      {fps} fps, {modelMs} ms per frame for the hand model. {advice}
    </p>
  )
}
