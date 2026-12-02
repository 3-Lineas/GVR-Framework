import { describe, expect, it } from 'vitest'
import { GRV_CLI_VERSION } from '../src/index.js'

describe('@grv/cli', () => {
  it('exports cli version', () => {
    expect(GRV_CLI_VERSION).toBe('0.0.1')
  })
})
