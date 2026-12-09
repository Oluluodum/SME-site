function BrandLogo({ variant = 'default', showText = true }) {
  const isSidebar = variant === 'sidebar'
  const isAdmin = variant === 'admin'
  const markClass = isAdmin ? 'admin-brand-mark' : isSidebar ? 'buyer-brand-mark' : 'brand-mark'
  const innerClass = isSidebar ? 'buyer-brand-inner' : 'brand-inner'

  return (
    <span className={innerClass}>
      <span className={markClass} aria-hidden="true">
        <svg viewBox="0 0 40 40" width="23" height="23" fill="none">
          <path d="M20 3.5 32.5 10.75v14.5L20 32.5 7.5 25.25v-14.5L20 3.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="m20 10 8.5 5v10L20 30l-8.5-5V15l8.5-5Z" fill="#F07850" />
          <path d="m11.5 15 8.5 5 8.5-5M20 20v10" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      </span>
      {showText && (
        <span className="brand-wordmark">
          JAVENZA{isAdmin && <> <b>Admin</b></>}
        </span>
      )}
    </span>
  )
}

export default BrandLogo
