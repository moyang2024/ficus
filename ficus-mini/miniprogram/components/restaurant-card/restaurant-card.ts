import { pressable } from '../../behaviors/pressable'
import type { Shop } from '../../types'

Component({
  behaviors: [pressable],
  properties: {
    shop: { type: Object, value: {} as Shop },
    mode: { type: String, value: 'recommend' },
    fresh: { type: Boolean, value: true },
  },
  methods: {
    onDetail() {
      this.triggerEvent('detail', { id: this.data.shop.id })
    },
    onFavorite() {
      const shop = this.data.shop as Shop
      this.triggerEvent('favorite', { id: shop.id, favorited: !!shop.favorited })
    },
    onRemove() {
      const shop = this.data.shop as Shop
      this.triggerEvent('remove', { id: shop.id })
    },
  },
})
