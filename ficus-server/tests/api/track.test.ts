import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import request from 'supertest'
import { createApp } from '../../src/app'
import { setupTestDb, teardownTestDb, TEST_TOKEN } from './helpers'
import { getDb } from '../../src/db/connection'

const auth = (req: request.Test) => req.set('Authorization', `Bearer ${TEST_TOKEN}`)

describe('track route', () => {
  beforeEach(setupTestDb)
  afterEach(teardownTestDb)

  it('stores an event', async () => {
    await auth(request(createApp()).post('/api/track'))
      .send({ event: 'home_decision_click', props: { meal: 'lunch' } })
      .expect(200)
    const row = getDb().prepare('SELECT * FROM track_events WHERE event = ?').get('home_decision_click') as any
    expect(row).toBeTruthy()
    expect(JSON.parse(row.props).meal).toBe('lunch')
  })

  it('rejects empty event with 400', async () => {
    const res = await auth(request(createApp()).post('/api/track')).send({ event: '' })
    expect(res.status).toBe(400)
  })
})
