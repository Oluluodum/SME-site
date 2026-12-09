import { useState } from 'react'
import {
  BriefcaseBusiness,
  Package,
  Shirt,
  Smartphone,
  Sofa,
  Sparkles,
  Sprout,
} from 'lucide-react'
import { assetUrl } from '../constants/marketplace'

function CategoryIcon({ category, size }) {
  switch (String(category || '').toLowerCase()) {
    case 'electronics':
      return <Smartphone size={size} strokeWidth={1.75} />
    case 'fashion':
      return <Shirt size={size} strokeWidth={1.75} />
    case 'services':
      return <BriefcaseBusiness size={size} strokeWidth={1.75} />
    case 'home & living':
      return <Sofa size={size} strokeWidth={1.75} />
    case 'health & beauty':
      return <Sparkles size={size} strokeWidth={1.75} />
    case 'agriculture':
      return <Sprout size={size} strokeWidth={1.75} />
    default:
      return <Package size={size} strokeWidth={1.75} />
  }
}

function ProductImage({ src, alt = '', category, className = '', iconSize = 26, placeholderClassName = 'product-image-placeholder' }) {
  const [failedSrc, setFailedSrc] = useState('')
  const resolvedSrc = assetUrl(src)

  if (!resolvedSrc || failedSrc === resolvedSrc) {
    return (
      <span className={placeholderClassName} aria-hidden="true">
        <CategoryIcon category={category} size={iconSize} />
      </span>
    )
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      className={className}
      loading="lazy"
      onError={() => setFailedSrc(resolvedSrc)}
    />
  )
}

export default ProductImage
