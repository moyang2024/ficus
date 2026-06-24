import { describe, it, expect } from 'vitest'
import { calcBMR, calcTDEE, calcCalorieTarget, computeHealthProfile } from '../../src/lib/calorie'

describe('calcBMR (Mifflin-St Jeor)', () => {
  it('male: 70kg/175cm/30y', () => {
    // 10*70 + 6.25*175 - 5*30 + 5 = 1648.75
    expect(calcBMR('male', 70, 175, 30)).toBeCloseTo(1648.75, 2)
  })
  it('female: 60kg/165cm/28y', () => {
    // 10*60 + 6.25*165 - 5*28 - 161 = 1330.25
    expect(calcBMR('female', 60, 165, 28)).toBeCloseTo(1330.25, 2)
  })
})

describe('calcTDEE', () => {
  it('moderate factor 1.55', () => {
    expect(calcTDEE(1648.75, 'moderate')).toBeCloseTo(2555.56, 1)
  })
  it('light factor 1.375', () => {
    expect(calcTDEE(1330.25, 'light')).toBeCloseTo(1829.09, 1)
  })
})

describe('calcCalorieTarget', () => {
  it('maintain = tdee', () => {
    expect(calcCalorieTarget(2555.56, 'maintain')).toBeCloseTo(2555.56, 1)
  })
  it('lose = tdee*0.8', () => {
    expect(calcCalorieTarget(1829.09, 'lose')).toBeCloseTo(1463.27, 1)
  })
  it('gain = tdee*1.1', () => {
    expect(calcCalorieTarget(2000, 'gain')).toBeCloseTo(2200, 1)
  })
})

describe('computeHealthProfile', () => {
  it('returns bmr/tdee/target for male maintain', () => {
    const r = computeHealthProfile({ gender: 'male', age: 30, height: 175, weight: 70, activity_level: 'moderate', goal: 'maintain' })
    expect(r.bmr).toBeCloseTo(1648.75, 1)
    expect(r.tdee).toBeCloseTo(2555.56, 1)
    expect(r.calorie_target).toBeCloseTo(2555.56, 1)
  })
})
