import { request } from '../../utils/request'
import { safeTop } from '../../behaviors/safe-top'
import type { Shop, LoadStatus } from '../../types'

Component({
  behaviors: [safeTop],
  data: {
    shops: [] as Shop[],
    loadStatus: 'loading' as LoadStatus,
  },
  onLoad() {
    this.load()
  },
  methods: {
    load() {
      this.setData({ loadStatus: 'loading' })
      request<{ shops: Shop[] }>({ url: '/user/favorites' })
        .then((b) => this.setData({ shops: b.shops, loadStatus: 'success' }))
        .catch(() => this.setData({ loadStatus: 'error' }))
    },
    onDetail(e: WechatMiniprogram.CustomEvent) {
      wx.navigateTo({ url: `/pages/shop-detail/shop-detail?id=${e.detail.id}` })
    },
    onFavorite(e: WechatMiniprogram.CustomEvent) {
      const { id, favorited } = e.detail
      request({ url: `/user/favorites/${id}`, method: favorited ? 'DELETE' : 'POST' })
        .then(() => {
          const shops = this.data.shops.filter((s) => s.id !== id)
          this.setData({ shops })
        })
        .catch(() => wx.showToast({ title: '操作失败，请重试', icon: 'none' }))
    },
    onRetry() {
      this.load()
    },
  },
})
