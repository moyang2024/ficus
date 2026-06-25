import { request } from '../../utils/request'
import { track } from '../../utils/track'
import { safeTop } from '../../behaviors/safe-top'

const CUISINES = ['川菜', '粤菜', '日料', '轻食', '快餐', '面食', '火锅', '西餐', '韩餐', '中餐']
const AVOID = ['辣', '海鲜', '油']

Component({
  behaviors: [safeTop],
  data: {
    budget: 50,
    preferred: [] as string[],
    avoid: [] as string[],
    cuisineOpts: CUISINES,
    avoidOpts: AVOID,
  },
  onShow() {
    this.load()
  },
  methods: {
    load() {
      request<{
        preference: {
          budget: number
          preferred_cuisines: string[]
          avoid_ingredients: string[]
        }
      }>({ url: '/user/preference' })
        .then((b) => {
          const p = b.preference || ({} as { budget?: number; preferred_cuisines?: string[]; avoid_ingredients?: string[] })
          this.setData({
            budget: p.budget || 50,
            preferred: p.preferred_cuisines || [],
            avoid: p.avoid_ingredients || [],
          })
        })
        .catch(() => {})
    },
    onBudget(e: WechatMiniprogram.Input) {
      this.setData({ budget: Number(e.detail.value) || 0 })
    },
    toggleCuisine(e: WechatMiniprogram.TouchEvent) {
      const v = e.currentTarget.dataset.v as string
      this.setData({ preferred: this.toggle(this.data.preferred, v) })
    },
    toggleAvoid(e: WechatMiniprogram.TouchEvent) {
      const v = e.currentTarget.dataset.v as string
      this.setData({ avoid: this.toggle(this.data.avoid, v) })
    },
    toggle(arr: string[], v: string) {
      return arr.indexOf(v) >= 0 ? arr.filter((x) => x !== v) : [...arr, v]
    },
    onSave() {
      request({
        url: '/user/preference',
        method: 'PUT',
        data: {
          budget: this.data.budget,
          preferred_cuisines: this.data.preferred,
          avoid_ingredients: this.data.avoid,
        },
      })
        .then(() => {
          track('preference_save')
          wx.showToast({ title: '已保存', icon: 'success' })
        })
        .catch(() => wx.showToast({ title: '保存失败', icon: 'none' }))
    },
  },
})
