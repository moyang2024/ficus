Component({
  properties: {
    show: { type: Boolean, value: false },
    multiple: { type: Boolean, value: true },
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
      const cur = draft[field] ? [...draft[field]] : []
      let next: string[]
      if (this.data.multiple) {
        const i = cur.indexOf(value)
        next = i >= 0 ? cur.filter((x) => x !== value) : [...cur, value]
      } else {
        // 单选：再次点同一项 → 取消；否则只选这一项
        next = cur[0] === value ? [] : [value]
      }
      this.setData({ [`_draft.${field}`]: next })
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
