import { API_BASE } from '../config'

export interface ApiBody {
  ok: boolean
  code?: string
  msg?: string
  [k: string]: any
}

/** 统一请求：自动注入 Mock token；ok=false 走 reject，ok=true resolve 整个 body（含 ok） */
export function request<T = {}>(opts: {
  url: string
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  data?: any
}): Promise<ApiBody & T> {
  const token = wx.getStorageSync('token') || ''
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${API_BASE}${opts.url}`,
      method: opts.method || 'GET',
      data: opts.data,
      header: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      success: (res) => {
        const body = res.data as ApiBody & T
        if (body && body.ok) resolve(body)
        else reject(body)
      },
      fail: (err) => reject({ ok: false, code: 'NETWORK', msg: '网络开小差了', err }),
    })
  })
}
