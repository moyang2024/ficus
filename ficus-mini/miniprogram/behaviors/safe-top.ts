/** 顶部状态栏避让：从 globalData 取 statusBarHeight 注入页面 data，配合内联 padding-top */
export const safeTop = Behavior({
  data: { statusBarHeight: 0 },
  lifetimes: {
    attached(this: WechatMiniprogram.Component.TrivialInstance) {
      const app = getApp<IAppOption>()
      this.setData({ statusBarHeight: app.globalData.statusBarHeight || 0 })
    },
  },
})
