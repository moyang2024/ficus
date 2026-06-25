import { safeTop } from '../../behaviors/safe-top'

Component({
  behaviors: [safeTop],
  data: {
    nickname: '',
    avatar: '',
    menu: [
      { key: 'favorites', label: '我的收藏' },
      { key: 'blacklist', label: '我的黑名单' },
      { key: 'preference', label: '口味偏好设置' },
      { key: 'health-profile', label: '健康档案' },
    ],
  },
  onShow() {
    this.setData({
      nickname: wx.getStorageSync('openid') ? '测试用户' : '点击登录',
      avatar: '',
    })
  },
  methods: {
    onMenu(e: WechatMiniprogram.TouchEvent) {
      const key = e.currentTarget.dataset.key as string
      if (key === 'favorites') { wx.navigateTo({ url: '/pages/shop-list/shop-list?only_favorite=1' }); return }
      if (key === 'blacklist') { wx.navigateTo({ url: '/pages/shop-list/shop-list?only_blacklist=1' }); return }
      wx.navigateTo({ url: `/pages/${key}/${key}` })
    },
    onAgreement() {
      wx.navigateTo({ url: '/pages/agreement/agreement' })
    },
    onPrivacy() {
      wx.navigateTo({ url: '/pages/privacy/privacy' })
    },
  },
})
