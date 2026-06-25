// 纯展示型横向标签栏：选中=实心，未选=空心描边。点击只抛 key，由页面决定行为（弹窗/切换）。
Component({
  properties: {
    tags: {
      type: Array,
      value: [] as { key: string; label: string; active: boolean }[],
    },
  },
  methods: {
    onTap(e: WechatMiniprogram.TouchEvent) {
      const key = e.currentTarget.dataset.key as string
      this.triggerEvent('tap', { key })
    },
  },
})
