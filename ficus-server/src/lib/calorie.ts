import type { ActivityLevel, Gender, Goal } from '../types'

const ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
}

const GOAL_FACTOR: Record<Goal, number> = {
  lose: 0.8,
  gain: 1.1,
  maintain: 1.0,
}

export function calcBMR(gender: Gender, weightKg: number, heightCm: number, age: number): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age
  return gender === 'male' ? base + 5 : base - 161
}

export function calcTDEE(bmr: number, activityLevel: ActivityLevel): number {
  return bmr * ACTIVITY_FACTOR[activityLevel]
}

export function calcCalorieTarget(tdee: number, goal: Goal): number {
  return tdee * GOAL_FACTOR[goal]
}

export interface HealthInput {
  gender: Gender
  age: number
  height: number
  weight: number
  activity_level: ActivityLevel
  goal: Goal
}

export function computeHealthProfile(input: HealthInput) {
  const bmr = calcBMR(input.gender, input.weight, input.height, input.age)
  const tdee = calcTDEE(bmr, input.activity_level)
  const calorie_target = calcCalorieTarget(tdee, input.goal)
  return { bmr, tdee, calorie_target }
}
