import { login } from './utils/auth'

App<IAppOption>({
  globalData: {
    token: '',
    userId: 0,
    openid: '',
    reduceMotion: false,
    statusBarHeight: 20,
    menuRightSpace: 90, // 胶囊左边缘到屏幕右沿的距离（px），用于右侧元素避让
    navContentHeight: 44, // 状态栏下方导航内容区高度（与胶囊对齐）
  },
  onLaunch() {
    // 状态栏高度 + 胶囊避让尺寸
    try {
      const info: any = (wx as any).getWindowInfo ? (wx as any).getWindowInfo() : wx.getSystemInfoSync()
      const sbh = (info && info.statusBarHeight) || 20
      this.globalData.statusBarHeight = sbh
      const menu = wx.getMenuButtonBoundingClientRect()
      const ww = (info && (info.windowWidth || info.screenWidth)) || 375
      if (menu && menu.width) {
        this.globalData.menuRightSpace = ww - menu.left
        this.globalData.navContentHeight = (menu.top - sbh) * 2 + menu.height
      }
    } catch (e) {
      /* keep defaults */
    }
    this.globalData.reduceMotion = false // MVP 默认不降级；可按 sys.performance 判定

    // 登录（dev Mock）；失败静默，页面按需重试
    login().catch(() => {})
  },
})
