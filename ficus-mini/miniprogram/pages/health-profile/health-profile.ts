import { request } from '../../utils/request'
import { track } from '../../utils/track'
import { safeTop } from '../../behaviors/safe-top'

interface ProfileResult {
  bmr: number
  tdee: number
  calorie_target: number
}

const ACT = [
  { value: 'sedentary', label: '久坐（1.2）' },
  { value: 'light', label: '轻度活动（1.375）' },
  { value: 'moderate', label: '中度活动（1.55）' },
  { value: 'active', label: '高度活动（1.725）' },
]
const GOAL = [
  { value: 'lose', label: '减脂' },
  { value: 'maintain', label: '维持' },
  { value: 'gain', label: '增肌' },
]

Component({
  behaviors: [safeTop],
  data: {
    gender: 'male',
    age: 30,
    height: 175,
    weight: 70,
    activity: 'moderate',
    goal: 'maintain',
    goalLabel: '维持',
    result: null as ProfileResult | null,
    actOpts: ACT,
    goalOpts: GOAL,
  },
  onShow() {
    request<{ profile: any }>({ url: '/user/health-profile' })
      .then((b) => {
        const p = b.profile
        if (!p) return
        this.setData({
          gender: p.gender,
          age: p.age,
          height: p.height,
          weight: p.weight,
          activity: p.activity_level,
          goal: p.goal,
          goalLabel: p.goal === 'lose' ? '减脂' : p.goal === 'gain' ? '增肌' : '维持',
          result: { bmr: Math.round(p.bmr), tdee: Math.round(p.tdee), calorie_target: Math.round(p.calorie_target) },
        })
      })
      .catch(() => {})
  },
  methods: {
    pickGender(e: WechatMiniprogram.TouchEvent) {
      this.setData({ gender: e.currentTarget.dataset.v })
    },
    pickAct(e: WechatMiniprogram.TouchEvent) {
      this.setData({ activity: e.currentTarget.dataset.v })
    },
    pickGoal(e: WechatMiniprogram.TouchEvent) {
      this.setData({ goal: e.currentTarget.dataset.v })
    },
    onAge(e: WechatMiniprogram.Input) {
      this.setData({ age: Number(e.detail.value) || 0 })
    },
    onHeight(e: WechatMiniprogram.Input) {
      this.setData({ height: Number(e.detail.value) || 0 })
    },
    onWeight(e: WechatMiniprogram.Input) {
      this.setData({ weight: Number(e.detail.value) || 0 })
    },
    onSave() {
      request<{ profile: ProfileResult & Record<string, any> }>({
        url: '/user/health-profile',
        method: 'PUT',
        data: {
          gender: this.data.gender,
          age: this.data.age,
          height: this.data.height,
          weight: this.data.weight,
          activity_level: this.data.activity,
          goal: this.data.goal,
        },
      })
        .then((b) => {
          track('health_profile_set')
          const goal = this.data.goal
          this.setData({
            result: {
              bmr: Math.round(b.profile.bmr),
              tdee: Math.round(b.profile.tdee),
              calorie_target: Math.round(b.profile.calorie_target),
            },
            goalLabel: goal === 'lose' ? '减脂' : goal === 'gain' ? '增肌' : '维持',
          })
          wx.showToast({ title: '已计算', icon: 'success' })
        })
        .catch(() => wx.showToast({ title: '保存失败', icon: 'none' }))
    },
  },
})
