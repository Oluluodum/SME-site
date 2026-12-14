function BrandLogo({ variant = 'default', showText = true }) {
  const isSidebar = variant === 'sidebar'
  const isAdmin = variant === 'admin'
  const innerClass = isSidebar ? 'buyer-brand-inner' : 'brand-inner'
  const imageClass = showText
    ? 'brand-logo-image'
    : 'brand-icon-image'

  return (
    <span className={innerClass}>
      <img
        className={imageClass}
        src={showText ? '/javenta-logo.png' : '/pwa-icon-192.png'}
        alt={showText ? 'Javenta Market' : 'Javenta'}
      />
      {showText && isAdmin && <span className="brand-wordmark"><b>Admin</b></span>}
    </span>
  )
}

export default BrandLogo
