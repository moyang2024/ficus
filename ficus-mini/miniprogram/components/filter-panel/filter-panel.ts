Component({
  properties: {
    show: { type: Boolean, value: false },
    groups: {
      type: Array,
      value: [] as { field: string; label: string; options: { value: string; label: string }[] }[],
    },
    selected: { type: Object, value: {} as Record<string, string[]> },
  },
  data: { _draft: {} as Record<string, string[]> },
  observers: {
    show(v: boolean) {
      if (v) this.setData({ _draft: JSON.parse(JSON.stringify(this.data.selected)) })
    },
  },
  methods: {
    onToggle(e: WechatMiniprogram.TouchEvent) {
      const { field, value } = e.currentTarget.dataset
      const draft = this.data._draft as Record<string, string[]>
      const arr = draft[field] ? [...draft[field]] : []
      const i = arr.indexOf(value)
      if (i >= 0) arr.splice(i, 1)
      else arr.push(value)
      this.setData({ [`_draft.${field}`]: arr })
    },
    onReset() {
      this.setData({ _draft: {} })
    },
    onConfirm() {
      this.triggerEvent('confirm', { selected: this.data._draft })
      this.triggerEvent('close')
    },
    onClose() {
      this.triggerEvent('close')
    },
    onMask() {
      this.triggerEvent('close')
    },
  },
})
