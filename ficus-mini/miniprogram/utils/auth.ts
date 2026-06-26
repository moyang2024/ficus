import { request } from './request'

export interface LoginResult {
  token: string
  userId: number
  openid: string
  nickname: string
  avatar: string
}

export function isLoggedIn(): boolean {
  return !!wx.getStorageSync('token')
}

export function login(): Promise<LoginResult> {
  return new Promise((resolve, reject) => {
    wx.login({
      success: ({ code }) => {
        request<{ token: string; user: { id: number; openid: string; nickname: string; avatar: string } }>({
          url: '/auth/login',
          method: 'POST',
          data: { code: code || 'guest' },
        })
          .then((body) => {
            const { token, user } = body
            wx.setStorageSync('token', token)
            wx.setStorageSync('userId', user.id)
            wx.setStorageSync('openid', user.openid)
            wx.setStorageSync('nickname', user.nickname)
            wx.setStorageSync('avatar', user.avatar)
            const app = getApp<IAppOption>()
            app.globalData.token = token
            app.globalData.userId = user.id
            app.globalData.openid = user.openid
            if (app.loginReady) app.loginReady()
            resolve({ token, userId: user.id, openid: user.openid, nickname: user.nickname, avatar: user.avatar })
          })
          .catch(reject)
      },
      fail: reject,
    })
  })
}

/** 页面 onShow 调用：未登录则触发登录，已登录直接 resolve */
export function ensureLogin(): Promise<LoginResult> {
  if (isLoggedIn()) {
    return Promise.resolve({
      token: wx.getStorageSync('token'),
      userId: wx.getStorageSync('userId'),
      openid: wx.getStorageSync('openid'),
      nickname: wx.getStorageSync('nickname'),
      avatar: wx.getStorageSync('avatar'),
    })
  }
  return login()
}
