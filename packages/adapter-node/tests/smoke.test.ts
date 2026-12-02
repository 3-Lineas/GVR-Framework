import { describe, expect, it } from 'vitest'
import { node } from '../src/index.js'

describe('@grv/adapter-node', () => {
  it('returns node adapter', () => {
    expect(node().name).toBe('node')
  })
})
