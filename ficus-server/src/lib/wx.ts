import { config } from '../config'

export class WxError extends Error {
  constructor(
    public code: string,
    public httpStatus: number,
    msg?: string,
  ) {
    super(msg || code)
    this.name = 'WxError'
  }
}

interface Code2SessionSuccess {
  openid: string
  session_key: string
  unionid?: string
}

function mapErrcode(errcode: number, errmsg: string): WxError {
  switch (errcode) {
    case 40029:
      return new WxError('INVALID_CODE', 401, '微信 code 无效或已过期')
    case 45011:
      return new WxError('RATE_LIMIT', 429, '登录过于频繁,请稍后再试')
    case 40013:
    case 40125:
      return new WxError('WX_CONFIG', 500, '微信凭证配置错误')
    default:
      return new WxError('WX_UPSTREAM', 502, `微信服务异常:${errmsg}`)
  }
}

/** 用 wx.login 拿到的 code 换 openid + session_key */
export async function code2Session(code: string): Promise<Code2SessionSuccess> {
  const url =
    `https://api.weixin.qq.com/sns/jscode2session` +
    `?appid=${encodeURIComponent(config.wx.appid)}` +
    `&secret=${encodeURIComponent(config.wx.secret)}` +
    `&js_code=${encodeURIComponent(code)}` +
    `&grant_type=authorization_code`

  let resp: Response
  try {
    resp = await fetch(url)
  } catch {
    throw new WxError('WX_NETWORK', 503, '微信网络请求失败')
  }

  const data = (await resp.json()) as Partial<Code2SessionSuccess> & { errcode?: number; errmsg?: string }
  if (typeof data.errcode === 'number' && data.errcode !== 0) {
    throw mapErrcode(data.errcode, data.errmsg || '')
  }
  if (!data.openid || !data.session_key) {
    throw new WxError('WX_UPSTREAM', 502, '微信返回数据异常')
  }
  return { openid: data.openid, session_key: data.session_key, unionid: data.unionid }
}
