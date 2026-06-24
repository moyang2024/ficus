import { DEFAULT_LOCATION } from '../config'

export interface Loc {
  lat: number
  lng: number
}

function rawGet(): Promise<Loc> {
  return new Promise((resolve, reject) => {
    wx.getLocation({
      type: 'gcj02',
      success: (res) => resolve({ lat: res.latitude, lng: res.longitude }),
      fail: reject,
    })
  })
}

/** 前置授权说明 → 定位；失败/拒绝返回兜底默认点位 */
export function ensureLocation(): Promise<Loc> {
  return new Promise((resolve) => {
    wx.getSetting({
      success: (res) => {
        if (res.authSetting['scope.userLocation'] === false) {
          wx.showModal({
            title: '需要定位授权',
            content: '用于推荐你周边的餐厅，请允许定位权限',
            confirmText: '去设置',
            success: (m) => {
              if (m.confirm) {
                wx.openSetting({
                  success: (s) => {
                    if (s.authSetting['scope.userLocation']) rawGet().then(resolve, () => resolve(DEFAULT_LOCATION))
                    else resolve(DEFAULT_LOCATION)
                  },
                  fail: () => resolve(DEFAULT_LOCATION),
                })
              } else {
                resolve(DEFAULT_LOCATION)
              }
            },
          })
        } else {
          rawGet().then(resolve, () => resolve(DEFAULT_LOCATION))
        }
      },
      fail: () => resolve(DEFAULT_LOCATION),
    })
  })
}
