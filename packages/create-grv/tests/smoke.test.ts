import { describe, expect, it } from 'vitest'
import { CREATE_GRV_VERSION } from '../src/index.js'

describe('create-grv', () => {
  it('exports create-grv version', () => {
    expect(CREATE_GRV_VERSION).toBe('0.0.1')
  })
})
