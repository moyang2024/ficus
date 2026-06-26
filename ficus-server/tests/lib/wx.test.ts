import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { code2Session, WxError } from '../../src/lib/wx'

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

describe('code2Session', () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, 'fetch')
  })
  afterEach(() => fetchSpy.mockRestore())

  it('成功解析 openid + session_key', async () => {
    fetchSpy.mockResolvedValue(jsonResponse({ openid: 'oABC', session_key: 'sk', unionid: 'u1' }))
    const r = await code2Session('the-code')
    expect(r.openid).toBe('oABC')
    expect(r.session_key).toBe('sk')
    expect(r.unionid).toBe('u1')
    expect(fetchSpy.mock.calls[0][0]).toContain('js_code=the-code')
  })

  it('40029 → INVALID_CODE / 401', async () => {
    fetchSpy.mockResolvedValue(jsonResponse({ errcode: 40029, errmsg: 'invalid code' }))
    await expect(code2Session('bad')).rejects.toMatchObject({ code: 'INVALID_CODE', httpStatus: 401 })
  })

  it('45011 → RATE_LIMIT / 429', async () => {
    fetchSpy.mockResolvedValue(jsonResponse({ errcode: 45011, errmsg: 'rate limit' }))
    await expect(code2Session('x')).rejects.toMatchObject({ code: 'RATE_LIMIT', httpStatus: 429 })
  })

  it('40013 → WX_CONFIG / 500', async () => {
    fetchSpy.mockResolvedValue(jsonResponse({ errcode: 40013, errmsg: 'invalid appid' }))
    await expect(code2Session('x')).rejects.toMatchObject({ code: 'WX_CONFIG', httpStatus: 500 })
  })

  it('40125 → WX_CONFIG / 500', async () => {
    fetchSpy.mockResolvedValue(jsonResponse({ errcode: 40125, errmsg: 'invalid appsecret' }))
    await expect(code2Session('x')).rejects.toMatchObject({ code: 'WX_CONFIG', httpStatus: 500 })
  })

  it('errcode 缺失视为成功', async () => {
    fetchSpy.mockResolvedValue(jsonResponse({ openid: 'oXYZ', session_key: 'sk' }))
    const r = await code2Session('c')
    expect(r.openid).toBe('oXYZ')
    expect(r.session_key).toBe('sk')
  })

  it('未知 errcode → WX_UPSTREAM / 502', async () => {
    fetchSpy.mockResolvedValue(jsonResponse({ errcode: -1, errmsg: 'system busy' }))
    await expect(code2Session('x')).rejects.toMatchObject({ code: 'WX_UPSTREAM', httpStatus: 502 })
  })

  it('网络异常 → WX_NETWORK / 503', async () => {
    fetchSpy.mockRejectedValue(new Error('network'))
    await expect(code2Session('x')).rejects.toMatchObject({ code: 'WX_NETWORK', httpStatus: 503 })
  })

  it('抛出的是 WxError 实例', async () => {
    fetchSpy.mockResolvedValue(jsonResponse({ errcode: 40029, errmsg: 'invalid code' }))
    await expect(code2Session('x')).rejects.toBeInstanceOf(WxError)
  })
})
