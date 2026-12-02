import { describe, expect, expectTypeOf, it } from 'vitest'
import { GRV_CORE_VERSION, type GrvAdapter } from '../src/index.js'

describe('@grv/core', () => {
  it('exports core version and adapter contract', () => {
    expect(GRV_CORE_VERSION).toBe('0.0.1')
    expectTypeOf<GrvAdapter>().toHaveProperty('name')
  })
})
