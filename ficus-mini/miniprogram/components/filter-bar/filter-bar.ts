Component({
  properties: {
    tags: { type: Array, value: [] as { key: string; label: string }[] },
    active: { type: String, value: '' },
  },
  methods: {
    onTag(e: WechatMiniprogram.TouchEvent) {
      const key = e.currentTarget.dataset.key as string
      this.triggerEvent('change', { key: this.data.active === key ? '' : key })
    },
    onMore() {
      this.triggerEvent('more')
    },
  },
})
