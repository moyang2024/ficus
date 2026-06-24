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
  health_tags: string[]
  signature_dishes: SignatureDish[]
  featured_tags: string[]
  distanceKm?: number
  favorited?: boolean
  blacklisted?: boolean
}

export type LoadStatus = 'loading' | 'success' | 'error' | 'empty'
