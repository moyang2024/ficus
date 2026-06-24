/// <reference path="./types/index.d.ts" />

interface IAppOption {
  globalData: {
    token: string
    userId: number
    openid: string
    location?: { lat: number; lng: number }
    reduceMotion: boolean
  }
  /** 已登录就绪回调（页面可在 onShow 注册避免竞态） */
  loginReady?: () => void
}
