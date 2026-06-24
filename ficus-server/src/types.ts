export interface User {
  id: number
  openid: string
  nickname: string
  avatar: string
  created_at: string
}

export interface SignatureDish {
  name: string
  calories: number
}

export interface Shop {
  id: number
  name: string
  cuisine: string
  rating: number
  avg_price: number
  lat: number
  lng: number
  address: string
  business_hours: string
  health_tags: string[] // 存 JSON 字符串，读取时 parse
  signature_dishes: SignatureDish[]
  featured_tags: string[]
}

export type MealType = 'breakfast' | 'lunch' | 'dinner'
export type Gender = 'male' | 'female'
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active'
export type Goal = 'lose' | 'gain' | 'maintain'

export interface Preference {
  user_id: number
  avoid_ingredients: string[]
  preferred_cuisines: string[]
  budget: number
}

export interface HealthProfile {
  user_id: number
  gender: Gender
  age: number
  height: number // cm
  weight: number // kg
  activity_level: ActivityLevel
  goal: Goal
  bmr: number
  tdee: number
  calorie_target: number
}

export interface MealRecord {
  id: number
  user_id: number
  meal_type: MealType
  food_name: string
  calories: number
  record_date: string // YYYY-MM-DD
  created_at: string
}
