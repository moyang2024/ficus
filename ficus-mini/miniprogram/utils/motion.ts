/**
 * 换一批 / 黑名单替换的序列动效：旧卡离场 → gap → 新卡入场 → 解锁
 * 播放期间 isBusy 为真，调用方据此拦截重复点击（防抖）。
 * 返回是否成功启动（busy 中返回 false）。
 */
export function playSwitch(opts: {
  onLeave: () => void
  onEnter: () => void
  gapMs?: number
  totalMs?: number
  isBusy: () => boolean
  setBusy: (b: boolean) => void
}): boolean {
  if (opts.isBusy()) return false
  opts.setBusy(true)
  opts.onLeave()
  setTimeout(() => opts.onEnter(), opts.gapMs != null ? opts.gapMs : 80)
  setTimeout(() => opts.setBusy(false), opts.totalMs != null ? opts.totalMs : 450)
  return true
}
