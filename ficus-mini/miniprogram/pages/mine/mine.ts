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
