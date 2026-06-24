Component({
  data: { paddingBottom: 0 },
  lifetimes: {
    attached() {
      let paddingBottom = 0
      try {
        // getWindowInfo 在较新基础库提供；脚手架 typings 较旧，运行时按 any 取
        const w = (wx as any).getWindowInfo ? (wx as any).getWindowInfo() : null
        if (w) paddingBottom = w.paddingBottom || 0
      } catch (e) {
        /* ignore */
      }
      this.setData({ paddingBottom })
    },
  },
})
