import { describe, it, expect, afterEach, vi } from 'vitest'

const original = { ...process.env }

describe('config 启动校验', () => {
  afterEach(() => {
    process.env = { ...original }
  })

  it('生产模式缺凭证抛错', async () => {
    process.env.NODE_ENV = 'production'
    delete process.env.WX_APPID
    delete process.env.WX_SECRET
    delete process.env.TOKEN_SECRET
    vi.resetModules()
    await expect(import('../src/config')).rejects.toThrow(/WX_APPID/)
  })

  it('生产模式凭证齐全不抛错且 dev=false', async () => {
    process.env.NODE_ENV = 'production'
    process.env.WX_APPID = 'real-appid'
    process.env.WX_SECRET = 'real-secret'
    process.env.TOKEN_SECRET = 'real-token-secret'
    vi.resetModules()
    const mod = await import('../src/config')
    expect(mod.config.dev).toBe(false)
  })
})
