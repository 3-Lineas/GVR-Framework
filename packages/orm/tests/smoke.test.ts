import { describe, expect, it } from 'vitest'
import { GRV_ORM_VERSION } from '../src/index.js'

describe('@grv/orm', () => {
  it('exports orm version', () => {
    expect(GRV_ORM_VERSION).toBe('0.0.1')
  })
})
