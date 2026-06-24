import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import request from 'supertest'
import { createApp } from '../../src/app'
import { setupTestDb, teardownTestDb, TEST_TOKEN } from './helpers'

const auth = (req: request.Test) => req.set('Authorization', `Bearer ${TEST_TOKEN}`)

describe('user routes', () => {
  beforeEach(setupTestDb)
  afterEach(teardownTestDb)

  it('favorite add/list/remove', async () => {
    const shop = await auth(request(createApp()).get('/api/shops/1'))
    const id = shop.body.shop.id
    await auth(request(createApp()).post(`/api/user/favorites/${id}`)).expect(200)
    const list1 = await auth(request(createApp()).get('/api/user/favorites'))
    expect(list1.body.shops.some((s: any) => s.id === id)).toBe(true)
    await auth(request(createApp()).delete(`/api/user/favorites/${id}`)).expect(200)
    const list2 = await auth(request(createApp()).get('/api/user/favorites'))
    expect(list2.body.shops.some((s: any) => s.id === id)).toBe(false)
  })

  it('blacklist add/list', async () => {
    await auth(request(createApp()).post('/api/user/blacklist/1')).expect(200)
    const list = await auth(request(createApp()).get('/api/user/blacklist'))
    expect(list.body.shops.some((s: any) => s.id === 1)).toBe(true)
  })

  it('preference put/get', async () => {
    await auth(request(createApp()).put('/api/user/preference'))
      .send({ avoid_ingredients: ['辣'], preferred_cuisines: ['日料'], budget: 60 })
      .expect(200)
    const get = await auth(request(createApp()).get('/api/user/preference'))
    expect(get.body.preference.budget).toBe(60)
    expect(get.body.preference.preferred_cuisines).toContain('日料')
  })

  it('health-profile put computes bmr/tdee/target', async () => {
    const res = await auth(request(createApp()).put('/api/user/health-profile'))
      .send({ gender: 'male', age: 30, height: 175, weight: 70, activity_level: 'moderate', goal: 'maintain' })
      .expect(200)
    expect(res.body.profile.tdee).toBeCloseTo(2555.56, 1)
    expect(res.body.profile.calorie_target).toBeCloseTo(2555.56, 1)
    const get = await auth(request(createApp()).get('/api/user/health-profile'))
    expect(get.body.profile.tdee).toBeCloseTo(2555.56, 1)
  })

  it('invalid health-profile returns 400', async () => {
    const res = await auth(request(createApp()).put('/api/user/health-profile')).send({ gender: 'x' })
    expect(res.status).toBe(400)
  })
})
