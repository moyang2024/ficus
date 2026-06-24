import type Database from 'better-sqlite3'
import type { Shop, SignatureDish } from '../types'

// 简单 LCG，保证种子数据可复现
function makeRng(seed: number) {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    return s / 0x7fffffff
  }
}

const CUISINES: { name: string; tags: string[]; dishes: SignatureDish[] }[] = [
  { name: '川菜', tags: ['重口'], dishes: [{ name: '麻婆豆腐', calories: 420 }, { name: '宫保鸡丁', calories: 480 }] },
  { name: '粤菜', tags: ['清淡', '低脂'], dishes: [{ name: '白切鸡', calories: 320 }, { name: '蒸鱼', calories: 280 }] },
  { name: '日料', tags: ['低脂', '高蛋白'], dishes: [{ name: '三文鱼刺身', calories: 250 }, { name: '鳗鱼饭', calories: 560 }] },
  { name: '轻食', tags: ['低脂', '高蛋白', '少油'], dishes: [{ name: '鸡胸沙拉', calories: 280 }, { name: '藜麦碗', calories: 320 }] },
  { name: '快餐', tags: ['出餐快'], dishes: [{ name: '牛肉饭', calories: 580 }, { name: '汉堡套餐', calories: 720 }] },
  { name: '面食', tags: ['饱腹'], dishes: [{ name: '牛肉面', calories: 520 }, { name: '炸酱面', calories: 480 }] },
  { name: '火锅', tags: ['重口'], dishes: [{ name: '麻辣锅底', calories: 300 }, { name: '肥牛卷', calories: 250 }] },
  { name: '西餐', tags: [], dishes: [{ name: '牛排', calories: 620 }, { name: '意面', calories: 540 }] },
  { name: '韩餐', tags: [], dishes: [{ name: '石锅拌饭', calories: 560 }, { name: '部队锅', calories: 600 }] },
  { name: '中餐', tags: ['家常'], dishes: [{ name: '番茄炒蛋', calories: 260 }, { name: '红烧肉', calories: 520 }] },
]

const FEATURED = ['出餐快', '环境好', '性价比高', '适合一人食', '健康轻负']

const BASE_LAT = 31.2304
const BASE_LNG = 121.4737

function genShops(count: number): Omit<Shop, 'id'>[] {
  const rng = makeRng(20260624)
  const shops: Omit<Shop, 'id'>[] = []
  for (let i = 0; i < count; i++) {
    const cui = CUISINES[Math.floor(rng() * CUISINES.length)]
    const dLat = (rng() - 0.5) * 0.04 // ±~2.2km
    const dLng = (rng() - 0.5) * 0.046
    const rating = Math.round((3.6 + rng() * 1.4) * 10) / 10
    const avg_price = Math.round(15 + rng() * 55) // 15-70 元，约 64% 在默认预算 50 内
    const featured = [FEATURED[Math.floor(rng() * FEATURED.length)]]
    shops.push({
      name: `${cui.name}·${['老', '小', '新', '味', '鲜'][i % 5]}${i + 1}号店`,
      cuisine: cui.name,
      rating,
      avg_price,
      lat: Math.round((BASE_LAT + dLat) * 1e4) / 1e4,
      lng: Math.round((BASE_LNG + dLng) * 1e4) / 1e4,
      address: '上海市浦东新区世纪大道',
      business_hours: '10:00-22:00',
      health_tags: cui.tags,
      signature_dishes: cui.dishes,
      featured_tags: featured,
    })
  }
  return shops
}

export function seedShops(db: Database.Database, count = 40) {
  const existing = (db.prepare('SELECT COUNT(*) AS c FROM shops').get() as { c: number }).c
  if (existing > 0) return // 幂等

  const insert = db.prepare(
    `INSERT INTO shops (name, cuisine, rating, avg_price, lat, lng, address, business_hours, health_tags, signature_dishes, featured_tags)
     VALUES (@name, @cuisine, @rating, @avg_price, @lat, @lng, @address, @business_hours, @health_tags, @signature_dishes, @featured_tags)`
  )
  for (const s of genShops(count)) {
    insert.run({
      ...s,
      health_tags: JSON.stringify(s.health_tags),
      signature_dishes: JSON.stringify(s.signature_dishes),
      featured_tags: JSON.stringify(s.featured_tags),
    })
  }
}
