Component({
  properties: {
    value: { type: String, value: '' }, // 'lunch' | 'dinner'；空则按时间默认
  },
  data: { meal: 'lunch' as 'lunch' | 'dinner' },
  lifetimes: {
    attached() {
      const init = (this.data.value || (new Date().getHours() < 16 ? 'lunch' : 'dinner')) as 'lunch' | 'dinner'
      this.setData({ meal: init })
      this.triggerEvent('change', { meal: init })
    },
  },
  methods: {
    onSwitch(e: WechatMiniprogram.TouchEvent) {
      const meal = e.currentTarget.dataset.meal as 'lunch' | 'dinner'
      if (meal === this.data.meal) return
      this.setData({ meal })
      this.triggerEvent('change', { meal })
    },
  },
})
