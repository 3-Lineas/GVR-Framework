import { describe, expect, it } from 'vitest'
import { cloudflare } from '../src/index.js'

describe('@grv/adapter-cloudflare', () => {
  it('returns cloudflare adapter', () => {
    expect(cloudflare().name).toBe('cloudflare')
  })
})
