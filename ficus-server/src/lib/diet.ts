// MVP 简化映射：忌口食材 → 需屏蔽的菜系
const INGREDIENT_TO_CUISINE: Record<string, string[]> = {
  辣: ['川菜', '火锅'],
  海鲜: ['日料', '粤菜'],
  油: ['快餐', '火锅'],
}

export function deriveAvoidCuisines(ingredients: string[]): string[] {
  const set = new Set<string>()
  for (const ing of ingredients) {
    for (const c of INGREDIENT_TO_CUISINE[ing] ?? []) set.add(c)
  }
  return [...set]
}
