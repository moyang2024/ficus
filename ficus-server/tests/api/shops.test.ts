import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import request from 'supertest'
import { createApp } from '../../src/app'
import { setupTestDb, teardownTestDb, TEST_TOKEN } from './helpers'

const auth = (req: request.Test) => req.set('Authorization', `Bearer ${TEST_TOKEN}`)

describe('shops routes', () => {
  beforeEach(setupTestDb)
  afterEach(teardownTestDb)

  it('GET /api/shops/recommend returns a shop near Shanghai CBD', async () => {
    const res = await auth(request(createApp()).get('/api/shops/recommend').query({ lat: 31.2304, lng: 121.4737, meal: 'lunch' }))
    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(res.body.shop).toBeTruthy()
    expect(res.body.shop.cuisine).toBeTruthy()
  })

  it('recommend honors cuisine filter', async () => {
    const list = await auth(request(createApp()).get('/api/shops').query({ lat: 31.2304, lng: 121.4737, max_price: '50' }))
    const cui = list.body.shops[0].cuisine
    const res = await auth(request(createApp()).get('/api/shops/recommend').query({ lat: 31.2304, lng: 121.4737, max_price: '50', cuisine: cui }))
    expect(res.body.shop).toBeTruthy()
    expect(res.body.shop.cuisine).toBe(cui)
  })

  it('recommend honors only_favorite', async () => {
    const r0 = await auth(request(createApp()).get('/api/shops/recommend').query({ lat: 31.2304, lng: 121.4737, only_favorite: '1' }))
    expect(r0.body.shop).toBeNull()
    const list = await auth(request(createApp()).get('/api/shops').query({ lat: 31.2304, lng: 121.4737, max_price: '50' }))
    const id = list.body.shops[0].id
    await auth(request(createApp()).post(`/api/user/favorites/${id}`)).expect(200)
    const r1 = await auth(request(createApp()).get('/api/shops/recommend').query({ lat: 31.2304, lng: 121.4737, max_price: '50', only_favorite: '1' }))
    expect(r1.body.shop).toBeTruthy()
    expect(r1.body.shop.id).toBe(id)
  })

  it('GET /api/shops returns a list', async () => {
    const res = await auth(request(createApp()).get('/api/shops').query({ lat: 31.2304, lng: 121.4737 }))
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body.shops)).toBe(true)
    expect(res.body.shops.length).toBeGreaterThan(0)
    expect(res.body.shops[0]).toHaveProperty('distanceKm')
  })

  it('GET /api/shops filters by cuisine', async () => {
    const res = await auth(request(createApp()).get('/api/shops').query({ lat: 31.2304, lng: 121.4737, cuisine: '日料' }))
    expect(res.body.shops.length).toBeGreaterThan(0)
    expect(res.body.shops.every((s: any) => s.cuisine === '日料')).toBe(true)
  })

  it('GET /api/shops/:id returns detail with favorite flags', async () => {
    const list = await auth(request(createApp()).get('/api/shops').query({ lat: 31.2304, lng: 121.4737 }))
    const id = list.body.shops[0].id
    const res = await auth(request(createApp()).get(`/api/shops/${id}`))
    expect(res.status).toBe(200)
    expect(res.body.shop.id).toBe(id)
    expect(res.body.shop).toHaveProperty('favorited')
  })

  it('protected routes require auth', async () => {
    const res = await request(createApp()).get('/api/shops')
    expect(res.status).toBe(401)
  })
})
