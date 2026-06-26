import { safeTop } from '../../behaviors/safe-top'
import { request } from '../../utils/request'
import { API_BASE } from '../../config'

Component({
  behaviors: [safeTop],
  data: {
    nickname: '',
    avatar: '',
    apiBase: API_BASE,
    _pendingAvatarBase64: '',
    menu: [
      { key: 'favorites', label: '我的收藏' },
      { key: 'blacklist', label: '我的黑名单' },
      { key: 'preference', label: '口味偏好设置' },
      { key: 'health-profile', label: '健康档案' },
    ],
  },
  onShow() {
    this.setData({
      nickname: wx.getStorageSync('nickname') || '微信用户',
      avatar: wx.getStorageSync('avatar') || '',
      _pendingAvatarBase64: '',
    })
  },
  methods: {
    onChooseAvatar(e: WechatMiniprogram.CustomEvent) {
      const tempPath = ((e as any).detail.avatarUrl as string) || ''
      const ext = (tempPath.split('.').pop() || 'png').toLowerCase()
      const mime = ext === 'webp' ? 'image/webp' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/png'
      wx.compressImage({
        src: tempPath,
        quality: 80,
        success: (c) => {
          wx.getFileSystemManager().readFile({
            filePath: c.tempFilePath,
            encoding: 'base64',
            success: (r) => this.setData({ _pendingAvatarBase64: `data:${mime};base64,${r.data}` }),
            fail: () => wx.showToast({ title: '读取头像失败', icon: 'none' }),
          })
        },
        fail: () => wx.showToast({ title: '压缩头像失败', icon: 'none' }),
      })
    },
    onSave(e: WechatMiniprogram.CustomEvent) {
      const nickname = (((e as any).detail.value || {}).nickname || '').trim()
      const avatarBase64 = this.data._pendingAvatarBase64
      const oldNickname = wx.getStorageSync('nickname') || '微信用户'
      const nicknameChanged = !!nickname && nickname !== oldNickname
      if (!nicknameChanged && !avatarBase64) {
        wx.showToast({ title: '无变化', icon: 'none' })
        return
      }
      const data: Record<string, string> = {}
      if (nicknameChanged) data.nickname = nickname
      if (avatarBase64) data.avatarBase64 = avatarBase64
      wx.showLoading({ title: '保存中' })
      request<{ user: { nickname: string; avatar: string } }>({ url: '/user/profile', method: 'PUT', data })
        .then((body) => {
          wx.hideLoading()
          wx.setStorageSync('nickname', body.user.nickname)
          wx.setStorageSync('avatar', body.user.avatar)
          this.setData({ nickname: body.user.nickname, avatar: body.user.avatar, _pendingAvatarBase64: '' })
          wx.showToast({ title: '已保存', icon: 'success' })
        })
        .catch((err: any) => {
          wx.hideLoading()
          wx.showToast({ title: (err && err.msg) || '保存失败', icon: 'none' })
        })
    },
    onMenu(e: WechatMiniprogram.TouchEvent) {
      const key = e.currentTarget.dataset.key as string
      if (key === 'favorites') { wx.navigateTo({ url: '/pages/shop-list/shop-list?only_favorite=1' }); return }
      if (key === 'blacklist') { wx.navigateTo({ url: '/pages/shop-list/shop-list?only_blacklist=1' }); return }
      wx.navigateTo({ url: `/pages/${key}/${key}` })
    },
    onAgreement() { wx.navigateTo({ url: '/pages/agreement/agreement' }) },
    onPrivacy() { wx.navigateTo({ url: '/pages/privacy/privacy' }) },
  },
})
