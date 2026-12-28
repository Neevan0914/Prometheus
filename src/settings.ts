import { useEffect, useState } from 'react'

export interface Settings {
  /** How far the virtual hand moves for the same real movement. */
  sensitivity: number
  /** 0 follows the hand most directly, 1 is the steadiest. */
  smoothing: number
  /** Turn off for webcams that already mirror their own picture. */
  mirror: boolean
  showCamera: boolean
}

export const DEFAULT_SETTINGS: Settings = { sensitivity: 1.35, smoothing: 0.5, mirror: true, showCamera: true }
export const SENSITIVITY_RANGE = { min: 1, max: 2 }

const STORAGE_KEY = 'prometheus-settings'

/** Fills gaps and ignores anything unusable, since stored settings may be old or edited. */
export function parseSettings(stored: string | null): Settings {
  let saved: Partial<Record<keyof Settings, unknown>> = {}
  try {
    saved = Object(JSON.parse(stored ?? '{}'))
  } catch {
    // Not JSON, so use the defaults.
  }
  const number = (value: unknown, fallback: number, min: number, max: number) =>
    typeof value === 'number' ? Math.min(max, Math.max(min, value)) : fallback
  const flag = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback)

  return {
    sensitivity: number(saved.sensitivity, DEFAULT_SETTINGS.sensitivity, SENSITIVITY_RANGE.min, SENSITIVITY_RANGE.max),
    smoothing: number(saved.smoothing, DEFAULT_SETTINGS.smoothing, 0, 1),
    mirror: flag(saved.mirror, DEFAULT_SETTINGS.mirror),
    showCamera: flag(saved.showCamera, DEFAULT_SETTINGS.showCamera),
  }
}

/** Settings that are remembered in this browser. */
export function useSettings() {
  const [settings, setSettings] = useState(() => {
    try {
      return parseSettings(localStorage.getItem(STORAGE_KEY))
    } catch {
      return DEFAULT_SETTINGS // Storage is blocked.
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // Storage is blocked, so the settings last until the page closes.
    }
  }, [settings])
  return [settings, setSettings] as const
}
