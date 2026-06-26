import { describe, it, expect, afterEach } from 'vitest'
import { signToken, verifyToken } from '../../src/lib/token'
import { config } from '../../src/config'

describe('token', () => {
  const original = config.tokenSecret
  afterEach(() => {
    config.tokenSecret = original
  })

  it('sign/verify 往返', () => {
    const token = signToken(42)
    expect(token).toMatch(/^v1_42\.[0-9a-f]+$/)
    expect(verifyToken(token)).toBe(42)
  })

  it('格式非法返回 null', () => {
    expect(verifyToken('dev_1')).toBeNull()
    expect(verifyToken('garbage')).toBeNull()
    expect(verifyToken('v1_1')).toBeNull()
  })

  it('篡改 userId 返回 null', () => {
    const token = signToken(1)
    const sig = token.split('.')[1]
    expect(verifyToken(`v1_999.${sig}`)).toBeNull()
  })

  it('篡改签名返回 null', () => {
    const token = signToken(1)
    expect(verifyToken(`${token}deadbeef`)).toBeNull()
  })

  it('不同 secret 校验失败', () => {
    const token = signToken(1)
    config.tokenSecret = 'other-secret'
    expect(verifyToken(token)).toBeNull()
  })
})
