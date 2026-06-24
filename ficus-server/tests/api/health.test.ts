import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import request from 'supertest'
import { createApp } from '../../src/app'
import { setupTestDb, teardownTestDb, TEST_TOKEN } from './helpers'

const auth = (req: request.Test) => req.set('Authorization', `Bearer ${TEST_TOKEN}`)
const today = new Date().toISOString().slice(0, 10)

describe('health routes', () => {
  beforeEach(setupTestDb)
  afterEach(teardownTestDb)

  it('meal-record create/list/delete', async () => {
    const created = await auth(request(createApp()).post('/api/health/meal-records'))
      .send({ meal_type: 'lunch', food_name: '鸡胸沙拉', calories: 280, record_date: today })
      .expect(200)
    expect(created.body.record.calories).toBe(280)

    const list = await auth(request(createApp()).get('/api/health/meal-records').query({ date: today }))
    expect(list.body.records.some((r: any) => r.id === created.body.record.id)).toBe(true)

    await auth(request(createApp()).delete(`/api/health/meal-records/${created.body.record.id}`)).expect(200)
    const list2 = await auth(request(createApp()).get('/api/health/meal-records').query({ date: today }))
    expect(list2.body.records.some((r: any) => r.id === created.body.record.id)).toBe(false)
  })

  it('invalid record returns 400', async () => {
    const res = await auth(request(createApp()).post('/api/health/meal-records')).send({ meal_type: 'x' })
    expect(res.status).toBe(400)
  })

  it('today: target null without profile, set after profile', async () => {
    const before = await auth(request(createApp()).get('/api/health/today'))
    expect(before.body.target).toBeNull()
    await auth(request(createApp()).put('/api/user/health-profile'))
      .send({ gender: 'male', age: 30, height: 175, weight: 70, activity_level: 'moderate', goal: 'maintain' })
    await auth(request(createApp()).post('/api/health/meal-records'))
      .send({ meal_type: 'lunch', food_name: '饭', calories: 500, record_date: today })
    const after = await auth(request(createApp()).get('/api/health/today'))
    expect(after.body.target).toBeCloseTo(2555.56, 1)
    expect(after.body.intake).toBe(500)
    expect(after.body.progress).toBeGreaterThan(0)
  })
})
