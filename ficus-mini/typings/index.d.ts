/// <reference path="./types/index.d.ts" />

interface IAppOption {
  globalData: {
    token: string
    userId: number
    openid: string
    location?: { lat: number; lng: number }
    reduceMotion: boolean
    statusBarHeight: number
    menuRightSpace: number
    navContentHeight: number
  }
  /** 已登录就绪回调（页面可在 onShow 注册避免竞态） */
  loginReady?: () => void
}

// 用 Component() 构造页面时，页面生命周期（onLoad/onShow 等）运行时支持，
// 但脚手架 typings 未在 Component.Options 中声明，这里以声明合并补齐。
declare namespace WechatMiniprogram.Component {
  interface OtherOption {
    onLoad?(query?: any): void
    onShow?(): void
    onReady?(): void
    onHide?(): void
    onUnload?(): void
    onPullDownRefresh?(): void
    onReachBottom?(): void
    onShareAppMessage?(options?: any): any
    onPageScroll?(options: { scrollTop: number }): void
  }
}
