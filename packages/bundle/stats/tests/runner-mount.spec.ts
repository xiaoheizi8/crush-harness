/**
 * Runner mount contract: the launcher must provide the exit request before
 * the tree mounts, and a failed collect surfaces on stderr with exit code 1.
 */

import { describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { apply } from '../src/index.ts'

describe('stats runner mount', () => {
  it('refuses to mount without the launcher exit request', () => {
    const ctx = new Context()
    expect(() => { apply(ctx, {}) }).toThrow(/appExit/)
  })

  it('reports a failed collect and exits 1', async () => {
    const ctx = new Context()
    const exits: number[] = []
    ctx.provide('appExit', ((code: number) => {
      exits.push(code)
    }) as never)
    ctx.provide('sessionReport', {
      collect: async () => {
        throw new Error('disk gone')
      },
    } as never)
    const writes: string[] = []
    const spy = vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
      writes.push(String(chunk))
      return true
    })
    try {
      apply(ctx, {})
      await vi.waitFor(() => { expect(exits).toEqual([1]) })
    } finally {
      spy.mockRestore()
    }
    expect(writes.join('')).toContain('crush stats failed: Error: disk gone')
  })
})
