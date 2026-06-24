/** 通用按压反馈：touchstart/touchend 切 _pressing，配合 CSS scale 过渡 */
export const pressable = Behavior({
  data: { _pressing: false },
  methods: {
    onPressStart(this: WechatMiniprogram.Component.TrivialInstance) {
      this.setData({ _pressing: true })
    },
    onPressEnd(this: WechatMiniprogram.Component.TrivialInstance) {
      this.setData({ _pressing: false })
    },
  },
})
