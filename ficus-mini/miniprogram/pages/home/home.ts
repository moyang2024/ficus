import { ensureLogin } from '../../utils/auth'
import { ensureLocation } from '../../utils/location'
import { request } from '../../utils/request'
import { track } from '../../utils/track'
import { playSwitch } from '../../utils/motion'
import { safeTop } from '../../behaviors/safe-top'
import type { Shop } from '../../types'

Component({
  behaviors: [safeTop],
  data: {
    reduceMotion: false,
    locationText: '正在定位…',
    meal: 'lunch',
    decisionState: 'idle' as 'idle' | 'loading' | 'done',
    btnPressing: false,
    card: null as Shop | null,
    cardFresh: false,
    refreshCount: 0,
    showHint: false,
    activeFilter: '',
    filterTags: [
      { key: 'low-price', label: '低价' },
      { key: 'light', label: '低脂' },
      { key: 'favorite', label: '仅收藏' },
    ],
    _loc: { lat: 31.2304, lng: 121.4737 },
    _busy: false,
  },
  lifetimes: {
    attached() {
      const app = getApp<IAppOption>()
      this.setData({ reduceMotion: app.globalData.reduceMotion })
      ensureLogin().then(() => this.init())
    },
  },
  methods: {
    init() {
      ensureLocation().then((loc) => this.setData({ _loc: loc, locationText: '当前位置附近' }))
    },
    onRelocate() {
      ensureLocation().then((loc) => this.setData({ _loc: loc, locationText: '当前位置附近' }))
    },
    onMealChange(e: WechatMiniprogram.CustomEvent) {
      this.setData({ meal: e.detail.meal })
    },
    fetchRecommend(): Promise<Shop | null> {
      const { _loc, meal } = this.data
      return request<{ shop: Shop | null }>({
        url: `/shops/recommend?lat=${_loc.lat}&lng=${_loc.lng}&meal=${meal}`,
      }).then((b) => b.shop)
    },
    onMainTap() {
      const st = this.data.decisionState
      if (st === 'idle') return this.onRecommend()
      if (st === 'done') return this.onRefresh()
    },
    onRecommend() {
      if (this.data.decisionState === 'loading') return
      this.setData({ decisionState: 'loading' })
      track('home_decision_click', { meal: this.data.meal })
      this.fetchRecommend()
        .then((shop) => setTimeout(() => this.setData({ decisionState: 'done', card: shop, cardFresh: true }), 320))
        .catch(() => this.setData({ decisionState: 'done', card: null }))
    },
    onRefresh() {
      track('home_refresh_count', { count: this.data.refreshCount + 1 })
      playSwitch({
        isBusy: () => this.data._busy,
        setBusy: (b) => this.setData({ _busy: b }),
        onLeave: () => this.setData({ cardFresh: false }),
        onEnter: () => {
          this.fetchRecommend()
            .then((shop) => this.setData({ card: shop, cardFresh: true, refreshCount: this.data.refreshCount + 1 }))
            .catch(() => {})
          if (this.data.refreshCount + 1 >= 5) {
            this.setData({ showHint: true })
            setTimeout(() => this.setData({ showHint: false }), 3000)
          }
        },
      })
    },
    onFavorite(e: WechatMiniprogram.CustomEvent) {
      const { id, favorited } = e.detail
      request({ url: `/user/favorites/${id}`, method: favorited ? 'DELETE' : 'POST' })
        .then(() => {
          track('shop_collect', { id, favorited: !favorited })
          this.setData({ 'card.favorited': !favorited })
        })
        .catch(() => {})
    },
    onDetail(e: WechatMiniprogram.CustomEvent) {
      track('shop_detail_view', { id: e.detail.id })
      wx.navigateTo({ url: `/pages/shop-detail/shop-detail?id=${e.detail.id}` })
    },
    onTag(e: WechatMiniprogram.CustomEvent) {
      const key = e.detail.key
      this.setData({ activeFilter: key })
      if (!key) return
      const map: Record<string, string> = { 'low-price': 'max_price=30', 'light': 'health=低脂', 'favorite': 'only_favorite=1' }
      wx.navigateTo({ url: `/pages/shop-list/shop-list?${map[key]}` })
    },
    onMore() {
      wx.navigateTo({ url: '/pages/shop-list/shop-list' })
    },
    onCloseHint() {
      this.setData({ showHint: false })
    },
    onBtnPressStart() {
      this.setData({ btnPressing: true })
    },
    onBtnPressEnd() {
      this.setData({ btnPressing: false })
    },
  },
})
