import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, parseSettings } from './settings'

describe('parseSettings', () => {
  it('uses defaults when nothing usable is stored', () => {
    for (const stored of [null, 'oops', 'null', '3', '{"smoothing":"high"}']) {
      expect(parseSettings(stored)).toEqual(DEFAULT_SETTINGS)
    }
  })

  it('keeps valid values and limits extreme ones', () => {
    expect(parseSettings('{"sensitivity":9,"mirror":false}')).toEqual({
      ...DEFAULT_SETTINGS,
      sensitivity: 2,
      mirror: false,
    })
  })
})
