import { request } from '../../utils/request'
import { track } from '../../utils/track'
import { safeTop } from '../../behaviors/safe-top'

const MEAL_OPTS = [
  { value: 'breakfast', label: '早餐' },
  { value: 'lunch', label: '午餐' },
  { value: 'dinner', label: '晚餐' },
]

interface MealRecord {
  id: number
  meal_type: string
  food_name: string
  calories: number
}

Component({
  behaviors: [safeTop],
  data: {
    intake: 0,
    target: null as number | null,
    records: [] as MealRecord[],
    hasProfile: false,
    addMeal: 'lunch',
    addFood: '',
    addCal: '',
    mealOpts: MEAL_OPTS,
  },
  onShow() {
    this.load()
  },
  methods: {
    today() {
      return new Date().toISOString().slice(0, 10)
    },
    load() {
      request<{ intake: number; target: number | null }>({ url: '/health/today' })
        .then((b) => this.setData({ intake: b.intake, target: b.target, hasProfile: b.target !== null }))
        .catch(() => {})
      request<{ records: MealRecord[] }>({ url: `/health/meal-records?date=${this.today()}` })
        .then((b) => this.setData({ records: b.records }))
        .catch(() => {})
    },
    onSetProfile() {
      wx.navigateTo({ url: '/pages/health-profile/health-profile' })
    },
    onPickMeal(e: WechatMiniprogram.TouchEvent) {
      this.setData({ addMeal: e.currentTarget.dataset.value })
    },
    onFoodInput(e: WechatMiniprogram.Input) {
      this.setData({ addFood: e.detail.value })
    },
    onCalInput(e: WechatMiniprogram.Input) {
      this.setData({ addCal: e.detail.value })
    },
    onAdd() {
      const { addMeal, addFood, addCal } = this.data
      if (!addFood || !addCal) {
        wx.showToast({ title: '请填写食物与热量', icon: 'none' })
        return
      }
      request({
        url: '/health/meal-records',
        method: 'POST',
        data: { meal_type: addMeal, food_name: addFood, calories: Number(addCal), record_date: this.today() },
      })
        .then(() => {
          track('health_record_meal', { meal_type: addMeal })
          this.setData({ addFood: '', addCal: '' })
          this.load()
        })
        .catch(() => wx.showToast({ title: '记录失败', icon: 'none' }))
    },
    onDelete(e: WechatMiniprogram.TouchEvent) {
      const id = Number(e.currentTarget.dataset.id)
      request({ url: `/health/meal-records/${id}`, method: 'DELETE' })
        .then(() => this.load())
        .catch(() => {})
    },
  },
})
