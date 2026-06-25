import { safeTop } from '../../behaviors/safe-top'

// 二级页面通用导航栏：左侧返回箭头 + 居中标题，高度对齐胶囊带
Component({
  behaviors: [safeTop],
  properties: {
    title: { type: String, value: '' },
  },
  methods: {
    onBack() {
      wx.navigateBack()
    },
  },
})
