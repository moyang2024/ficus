import { login } from './utils/auth'

App<IAppOption>({
  globalData: {
    token: '',
    userId: 0,
    openid: '',
    reduceMotion: false,
  },
  onLaunch() {
    // 动效降级：检测系统「减少动态效果」（基础库支持则取值）
    try {
      const sys = wx.getSystemInfoSync() as WechatMiniprogram.SystemInfo
      this.globalData.reduceMotion = false // MVP 默认不降级；接入后可按 sys.performance 判定
      void sys
    } catch (e) {
      /* ignore */
    }

    // 登录（dev Mock）；失败静默，页面按需重试
    login().catch(() => {})
  },
})
