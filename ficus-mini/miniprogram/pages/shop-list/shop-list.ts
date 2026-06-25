import { request } from '../../utils/request'
import { ensureLogin } from '../../utils/auth'
import { ensureLocation } from '../../utils/location'
import { buildQuery } from '../../utils/query'
import { safeTop } from '../../behaviors/safe-top'
import type { Shop, LoadStatus } from '../../types'

const SORTS = [
  { key: 'recommend', label: '综合推荐' },
  { key: 'distance', label: '距离最近' },
  { key: 'rating', label: '评分最高' },
  { key: 'price', label: '人均最低' },
]
const CUISINE_OPTS = ['川菜', '粤菜', '日料', '轻食', '快餐', '面食', '火锅', '西餐', '韩餐', '中餐']
const FILTER_GROUPS = [
  { field: 'cuisine', label: '菜系', options: CUISINE_OPTS.map((v) => ({ value: v, label: v })) },
  { field: 'health', label: '健康标签', options: ['低脂', '高蛋白', '少油', '清淡'].map((v) => ({ value: v, label: v })) },
  { field: 'price', label: '人均', options: [{ value: 'p30', label: '<30' }, { value: 'p50', label: '30-50' }, { value: 'p80', label: '50-80' }] },
]

Component({
  behaviors: [safeTop],
  data: {
    keyword: '',
    sort: 'recommend',
    shops: [] as Shop[],
    loadStatus: 'loading' as LoadStatus,
    showPanel: false,
    selected: {} as Record<string, string[]>,
    sortList: SORTS,
    filterGroups: FILTER_GROUPS,
    _loc: { lat: 31.2304, lng: 121.4737 },
    _query: {} as Record<string, string>,
  },
  onLoad(query: Record<string, string>) {
    this.setData({ _query: query || {} })
    // 进入即用默认定位加载（从首页进入时 token 已就绪），避免链式 await 卡住首屏
    this.load()
    // 并行确保登录 + 真实定位，拿到后刷新一次
    ensureLogin()
      .then(() => ensureLocation())
      .then((loc) => {
        this.setData({ _loc: loc })
        this.load()
      })
      .catch(() => {})
  },
  methods: {
    buildUrl(): string {
      const { _loc, sort, keyword, selected, _query } = this.data
      const cuisines = selected.cuisine ? [...selected.cuisine] : []
      const healths = selected.health ? [...selected.health] : []
      if (_query.health) healths.push(_query.health)
      const p: Record<string, string | string[]> = {
        lat: String(_loc.lat),
        lng: String(_loc.lng),
        sort,
      }
      if (keyword) p.keyword = keyword
      if (_query.only_favorite) p.only_favorite = _query.only_favorite
      let maxPrice = _query.max_price || ''
      const price = (selected.price || [])[0]
      if (price === 'p30') maxPrice = '30'
      else if (price === 'p50') maxPrice = '50'
      else if (price === 'p80') maxPrice = '80'
      if (maxPrice) p.max_price = maxPrice
      if (cuisines.length) p.cuisine = cuisines
      if (healths.length) p.health = healths
      return `/shops?${buildQuery(p)}`
    },
    load() {
      this.setData({ loadStatus: 'loading' })
      request<{ shops: Shop[] }>({ url: this.buildUrl() })
        .then((b) => this.setData({ shops: b.shops, loadStatus: 'success' }))
        .catch(() => this.setData({ loadStatus: 'error' }))
    },
    onSearch(e: WechatMiniprogram.Input) {
      this.setData({ keyword: e.detail.value })
    },
    onSearchConfirm() {
      this.load()
    },
    onSort(e: WechatMiniprogram.TouchEvent) {
      const sort = e.currentTarget.dataset.sort as string
      if (sort === this.data.sort) return
      this.setData({ sort })
      this.load()
    },
    onOpenPanel() {
      this.setData({ showPanel: true })
    },
    onClosePanel() {
      this.setData({ showPanel: false })
    },
    onPanelConfirm(e: WechatMiniprogram.CustomEvent) {
      this.setData({ selected: e.detail.selected })
      this.load()
    },
    onRetry() {
      this.load()
    },
    onBack() {
      wx.navigateBack()
    },
    onFavorite(e: WechatMiniprogram.CustomEvent) {
      const { id, favorited } = e.detail
      request({ url: `/user/favorites/${id}`, method: favorited ? 'DELETE' : 'POST' })
        .then(() => {
          const shops = this.data.shops.map((s) => (s.id === id ? { ...s, favorited: !favorited } : s))
          this.setData({ shops })
        })
        .catch(() => {})
    },
    onDetail(e: WechatMiniprogram.CustomEvent) {
      wx.navigateTo({ url: `/pages/shop-detail/shop-detail?id=${e.detail.id}` })
    },
  },
})
