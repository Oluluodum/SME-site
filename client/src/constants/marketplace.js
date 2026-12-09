import {
  BriefcaseBusiness,
  LayoutGrid,
  Package,
  Shirt,
  Smartphone,
  Sofa,
  Sparkles,
  Sprout,
} from 'lucide-react'

export const CATEGORIES = [
  { name: 'All Categories', icon: LayoutGrid },
  { name: 'Electronics', icon: Smartphone },
  { name: 'Fashion', icon: Shirt },
  { name: 'Services', icon: BriefcaseBusiness },
  { name: 'Home & Living', icon: Sofa },
  { name: 'Health & Beauty', icon: Sparkles },
  { name: 'Agriculture', icon: Sprout },
]

export const PRODUCT_CATEGORIES = CATEGORIES.slice(1).map((item) => item.name)

export const getCategoryIcon = (categoryName) => {
  const match = CATEGORIES.find((item) => item.name.toLowerCase() === String(categoryName || '').toLowerCase())
  return match?.icon || Package
}

const configuredApiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const apiBase = import.meta.env.PROD ? '' : configuredApiBase

export const assetUrl = (imageUrl) => {
  if (!imageUrl) return ''
  return imageUrl.startsWith('/') ? `${apiBase}${imageUrl}` : imageUrl
}

export const parsePrice = (price) => {
  if (typeof price === 'number') return Number.isFinite(price) ? price : 0
  const numeric = Number(String(price ?? '0').replace(/[^0-9.-]/g, ''))
  return Number.isFinite(numeric) ? numeric : 0
}

export const formatPrice = (price) => {
  if (typeof price === 'number' && Number.isFinite(price)) {
    return `ZMW ${price.toLocaleString()}`
  }
  const text = String(price ?? '').trim()
  if (!text) return 'ZMW 0'
  if (/^zmw/i.test(text)) return text
  const numeric = parsePrice(text)
  return numeric > 0 || text === '0' ? `ZMW ${numeric.toLocaleString()}` : text
}

export const initials = (name = '') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'JV'
  return parts.slice(0, 2).map((part) => part[0]).join('').toUpperCase()
}

export const sortProductsList = (items, sortBy) => {
  const list = [...items]
  if (sortBy === 'price-asc') {
    return list.sort((a, b) => parsePrice(a.price) - parsePrice(b.price))
  }
  if (sortBy === 'price-desc') {
    return list.sort((a, b) => parsePrice(b.price) - parsePrice(a.price))
  }
  if (sortBy === 'newest') {
    return list.sort((a, b) => {
      const aTime = a.created_at ? new Date(a.created_at).getTime() : 0
      const bTime = b.created_at ? new Date(b.created_at).getTime() : 0
      return bTime - aTime
    })
  }
  return list
}
