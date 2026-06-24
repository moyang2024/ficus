import { request } from './request'

export function track(event: string, props: Record<string, any> = {}) {
  request({ url: '/track', method: 'POST', data: { event, props } }).catch(() => {})
}
