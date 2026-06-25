import { login } from './utils/auth'

App<IAppOption>({
  globalData: {
    token: '',
    userId: 0,
    openid: '',
    reduceMotion: false,
    statusBarHeight: 20,
  },
  onLaunch() {
    // 状态栏高度（自定义导航栏避让用）
    try {
      const info: any = (wx as any).getWindowInfo ? (wx as any).getWindowInfo() : wx.getSystemInfoSync()
      this.globalData.statusBarHeight = (info && info.statusBarHeight) || 20
    } catch (e) {
      this.globalData.statusBarHeight = 20
    }
    this.globalData.reduceMotion = false // MVP 默认不降级；可按 sys.performance 判定

    // 登录（dev Mock）；失败静默，页面按需重试
    login().catch(() => {})
  },
})
