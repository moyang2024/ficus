Component({
  properties: {
    intake: { type: Number, value: 0 },
    target: { type: Number, value: 0 },
  },
  data: { percent: 0, overflow: false },
  observers: {
    'intake, target'(intake: number, target: number) {
      if (!target) {
        this.setData({ percent: 0, overflow: false })
        return
      }
      const p = Math.min(intake / target, 1)
      this.setData({ percent: Math.round(p * 100), overflow: intake > target })
    },
  },
})
