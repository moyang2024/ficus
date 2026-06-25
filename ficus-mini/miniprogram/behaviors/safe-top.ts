/** 顶部避让：状态栏高度 + 胶囊右侧空间 + 导航内容高度，注入页面 data */
export const safeTop = Behavior({
  data: {
    statusBarHeight: 0,
    menuRightSpace: 90,
    navContentHeight: 44,
  },
  lifetimes: {
    attached(this: WechatMiniprogram.Component.TrivialInstance) {
      const g = getApp<IAppOption>().globalData
      this.setData({
        statusBarHeight: g.statusBarHeight || 0,
        menuRightSpace: g.menuRightSpace || 90,
        navContentHeight: g.navContentHeight || 44,
      })
    },
  },
})
