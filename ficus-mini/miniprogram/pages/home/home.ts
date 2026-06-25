import { ensureLogin } from '../../utils/auth'
import { ensureLocation } from '../../utils/location'
import { request } from '../../utils/request'
import { track } from '../../utils/track'
import { playSwitch } from '../../utils/motion'
import { buildQuery } from '../../utils/query'
import { safeTop } from '../../behaviors/safe-top'
import type { Shop } from '../../types'

interface FilterTag { key: string; label: string; active: boolean }
interface OptGroup { field: string; label: string; options: { value: string; label: string }[] }

const BUDGET_OPTS = [
  { value: 'p30', label: '<30' },
  { value: 'p50', label: '30-50' },
  { value: 'p80', label: '50-80' },
  { value: 'p100', label: '80-100' },
]
const CUISINE_OPTS = ['川菜', '粤菜', '日料', '轻食', '快餐', '面食', '火锅', '西餐', '韩餐', '中餐']
const BUDGET_MAX: Record<string, number> = { p30: 30, p50: 50, p80: 80, p100: 100 }
const BUDGET_LABEL: Record<string, string> = { p30: '<30', p50: '30-50', p80: '50-80', p100: '80-100' }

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
    // 筛选状态
    budgetCode: '',
    cuisine: '',
    onlyFavorite: false,
    excludeBlacklist: true,
    filterTags: [] as FilterTag[],
    panelOpen: false,
    panelField: '' as '' | 'budget' | 'cuisine',
    panelGroups: [] as OptGroup[],
    panelSelected: {} as Record<string, string[]>,
    _loc: { lat: 31.2304, lng: 121.4737 },
    _busy: false,
  },
  lifetimes: {
    attached() {
      const app = getApp<IAppOption>()
      this.setData({ reduceMotion: app.globalData.reduceMotion })
      this.refreshTags()
      ensureLogin().then(() => this.init())
    },
  },
  methods: {
    refreshTags() {
      const { budgetCode, cuisine, onlyFavorite, excludeBlacklist } = this.data
      const budgetLabel = budgetCode ? `预算 ${BUDGET_LABEL[budgetCode]}` : '预算'
      const cuisineLabel = cuisine ? `菜系·${cuisine}` : '菜系'
      const filterTags: FilterTag[] = [
        { key: 'budget', label: budgetLabel, active: !!budgetCode },
        { key: 'cuisine', label: cuisineLabel, active: !!cuisine },
        { key: 'favorite', label: '只看收藏', active: onlyFavorite },
        { key: 'blacklist', label: '排除黑名单', active: excludeBlacklist },
      ]
      this.setData({ filterTags })
    },
    init() {
      ensureLocation().then((loc) => this.setData({ _loc: loc, locationText: '当前位置附近' }))
    },
    onRelocate() {
      ensureLocation().then((loc) => this.setData({ _loc: loc, locationText: '当前位置附近' }))
    },
    onMealChange(e: WechatMiniprogram.CustomEvent) {
      this.setData({ meal: e.detail.meal })
    },
    recommendQuery(): string {
      const { _loc, meal, budgetCode, cuisine, onlyFavorite, excludeBlacklist } = this.data
      const p: Record<string, string | string[]> = { lat: String(_loc.lat), lng: String(_loc.lng), meal }
      if (budgetCode && BUDGET_MAX[budgetCode]) p.max_price = String(BUDGET_MAX[budgetCode])
      if (cuisine) p.cuisine = cuisine
      if (onlyFavorite) p.only_favorite = '1'
      if (!excludeBlacklist) p.exclude_blacklist = '0'
      return buildQuery(p)
    },
    fetchRecommend(): Promise<Shop | null> {
      return request<{ shop: Shop | null }>({ url: `/shops/recommend?${this.recommendQuery()}` }).then((b) => b.shop)
    },
    recommendIfDone() {
      if (this.data.decisionState !== 'done') return
      this.fetchRecommend()
        .then((shop) => this.setData({ card: shop, cardFresh: true }))
        .catch(() => {})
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
    onResetFilters() {
      this.setData({ budgetCode: '', cuisine: '', onlyFavorite: false }, () => {
        this.refreshTags()
        this.recommendIfDone()
      })
    },
    onFilterTap(e: WechatMiniprogram.CustomEvent) {
      const key = e.detail.key
      if (key === 'budget') return this.openPanel('budget')
      if (key === 'cuisine') return this.openPanel('cuisine')
      if (key === 'favorite') {
        this.setData({ onlyFavorite: !this.data.onlyFavorite }, () => { this.refreshTags(); this.recommendIfDone() })
      } else if (key === 'blacklist') {
        this.setData({ excludeBlacklist: !this.data.excludeBlacklist }, () => { this.refreshTags(); this.recommendIfDone() })
      }
    },
    openPanel(field: 'budget' | 'cuisine') {
      const groups: OptGroup[] = field === 'budget'
        ? [{ field: 'budget', label: '预算', options: BUDGET_OPTS }]
        : [{ field: 'cuisine', label: '菜系', options: CUISINE_OPTS.map((v) => ({ value: v, label: v })) }]
      const selected: Record<string, string[]> = field === 'budget'
        ? { budget: this.data.budgetCode ? [this.data.budgetCode] : [] }
        : { cuisine: this.data.cuisine ? [this.data.cuisine] : [] }
      this.setData({ panelField: field, panelGroups: groups, panelSelected: selected, panelOpen: true })
    },
    onPanelConfirm(e: WechatMiniprogram.CustomEvent) {
      const sel = e.detail.selected as Record<string, string[]>
      if (this.data.panelField === 'budget') {
        this.setData({ budgetCode: (sel.budget && sel.budget[0]) || '' })
      } else if (this.data.panelField === 'cuisine') {
        this.setData({ cuisine: (sel.cuisine && sel.cuisine[0]) || '' })
      }
      this.setData({ panelOpen: false }, () => { this.refreshTags(); this.recommendIfDone() })
    },
    onPanelClose() {
      this.setData({ panelOpen: false })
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
