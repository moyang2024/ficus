// 小程序环境无 URLSearchParams，极简替代
export function buildQuery(params: Record<string, string | string[]>): string {
  const parts: string[] = []
  for (const k of Object.keys(params)) {
    const v = params[k]
    if (Array.isArray(v)) v.forEach((x) => parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(x)}`))
    else parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
  }
  return parts.join('&')
}
