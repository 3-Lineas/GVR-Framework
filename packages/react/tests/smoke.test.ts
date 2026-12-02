import { describe, expect, it } from 'vitest'
import { GRV_REACT_VERSION } from '../src/index.js'

describe('@grv/react', () => {
  it('exports react version', () => {
    expect(GRV_REACT_VERSION).toBe('0.0.1')
  })
})
