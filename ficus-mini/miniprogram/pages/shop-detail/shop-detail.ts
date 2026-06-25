import { request } from '../../utils/request'
import { track } from '../../utils/track'
import { safeTop } from '../../behaviors/safe-top'
import type { Shop, LoadStatus } from '../../types'

Component({
  behaviors: [safeTop],
  data: {
    id: 0,
    shop: null as Shop | null,
    loadStatus: 'loading' as LoadStatus,
  },
  onLoad(query: { id?: string }) {
    const id = Number((query && query.id) || 0)
    this.setData({ id })
    this.load()
  },
  methods: {
    load() {
      request<{ shop: Shop }>({ url: `/shops/${this.data.id}` })
        .then((b) => this.setData({ shop: b.shop, loadStatus: 'success' }))
        .catch(() => this.setData({ loadStatus: 'error' }))
    },
    onFavorite() {
      const shop = this.data.shop as Shop
      const favorited = !!shop.favorited
      request({ url: `/user/favorites/${shop.id}`, method: favorited ? 'DELETE' : 'POST' })
        .then(() => {
          track('shop_collect', { id: shop.id, favorited: !favorited })
          this.setData({ 'shop.favorited': !favorited })
        })
        .catch(() => {})
    },
    onBlacklist() {
      const shop = this.data.shop as Shop
      wx.showActionSheet({
        itemList: ['加入黑名单（永久屏蔽）'],
        success: () => {
          request({ url: `/user/blacklist/${shop.id}`, method: 'POST' })
            .then(() => {
              track('shop_blacklist', { id: shop.id })
              wx.showToast({ title: '已拉黑', icon: 'success' })
            })
            .catch(() => {})
        },
      })
    },
    onNavigate() {
      const shop = this.data.shop as Shop
      wx.openLocation({
        latitude: shop.lat,
        longitude: shop.lng,
        name: shop.name,
        address: shop.address,
      } as WechatMiniprogram.OpenLocationOption)
    },
    onRetry() {
      this.load()
    },
    onBack() {
      wx.navigateBack()
    },
  },
})
