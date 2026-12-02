import { describe, expect, it } from 'vitest'
import { GRV_TESTING_VERSION } from '../src/index.js'

describe('@grv/testing', () => {
  it('exports testing version', () => {
    expect(GRV_TESTING_VERSION).toBe('0.0.1')
  })
})
