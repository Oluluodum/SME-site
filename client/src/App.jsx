import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  ArrowUp,
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  Heart,
  LayoutDashboard,
  LogIn,
  MapPin,
  Menu,
  MessageCircle,
  Minus,
  Moon,
  Package,
  PackageCheck,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Sun,
  X,
} from 'lucide-react'
import './App.css'
import './commerce-theme.css'
import './theme.css'
import AdminDashboard from './AdminDashboard.jsx'
import AuthPage from './AuthPage.jsx'
import BuyerDashboard from './BuyerDashboard.jsx'
import BrandLogo from './components/BrandLogo.jsx'
import ProductImage from './components/ProductImage.jsx'
import SellerDashboard from './SellerDashboard.jsx'
import { CATEGORIES, formatPrice, initials, parsePrice, sortProductsList } from './constants/marketplace'
import { supabase } from './lib/supabase'

const configuredApiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const apiBase = import.meta.env.PROD ? '' : configuredApiBase

const getCurrentView = () => {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/'
  return pathname === '/reset-password' ? 'reset-password' : window.location.hash.slice(1) || 'home'
}

function App() {
  const [products, setProducts] = useState([])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All Categories')
  const [sortBy, setSortBy] = useState('recommended')
  const [selectedBusiness, setSelectedBusiness] = useState('')
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [pendingMessageProduct, setPendingMessageProduct] = useState(null)
  const [modalQty, setModalQty] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [cart, setCart] = useState([])
  const [cartOpen, setCartOpen] = useState(false)
  const [cartNotice, setCartNotice] = useState({ type: '', message: '' })
  const [checkingOut, setCheckingOut] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('sme-theme') === 'dark')
  const [savedProducts, setSavedProducts] = useState(() => {
    try {
      const stored = localStorage.getItem('sme-saved-products')
      return stored ? JSON.parse(stored) : []
    } catch {
      return []
    }
  })
  const [toast, setToast] = useState(null)
  const [view, setView] = useState(getCurrentView)
  const [showScrollTop, setShowScrollTop] = useState(false)
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [authReady, setAuthReady] = useState(!supabase)
  const [installPrompt, setInstallPrompt] = useState(null)
  const [sellerApplications, setSellerApplications] = useState([])
  const [orderRecords, setOrderRecords] = useState([])

  const currentRole = (profile?.role || user?.user_metadata?.role || user?.app_metadata?.role || '').toString().toLowerCase()
  const businessName = profile?.businessName || user?.user_metadata?.business_name || ''

  const isBusinessProfile = (() => {
    const role = currentRole
    return role === 'seller' || role === 'business' || role === 'superadmin' || Boolean(businessName)
  })()

  const isSellerAccount = (() => {
    return currentRole === 'seller' || currentRole === 'business' || currentRole === 'superadmin' || (Boolean(businessName) && currentRole !== 'customer')
  })()

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
  }

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(null), 3000)
    return () => clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light'
    localStorage.setItem('sme-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])

  useEffect(() => {
    try {
      localStorage.setItem('sme-saved-products', JSON.stringify(savedProducts))
    } catch {
      // Ignore storage quota errors
    }
  }, [savedProducts])

  useEffect(() => {
    const installHandler = (event) => {
      event.preventDefault()
      setInstallPrompt(event)
    }

    window.addEventListener('beforeinstallprompt', installHandler)
    return () => window.removeEventListener('beforeinstallprompt', installHandler)
  }, [])

  useEffect(() => {
    const handleHashChange = () => setView(getCurrentView())
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  useEffect(() => {
    const handleScroll = () => setShowScrollTop(window.scrollY > 320)
    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  useEffect(() => {
    if (!supabase) return undefined
    let mounted = true

    const loadSessionProfile = async (session) => {
      const signedInUser = session?.user || null
      if (!mounted) return
      setUser(signedInUser)
      if (!signedInUser) {
        setProfile(null)
        setAuthReady(true)
        return
      }

      const { data } = await supabase
        .from('profiles')
        .select('full_name, email, location, role, business_name, phone, description, verified, documents_url, business_type, registration_number, registration_authority')
        .eq('id', signedInUser.id)
        .maybeSingle()

      if (!mounted) return
      const resolvedRole = data?.role || signedInUser.user_metadata?.role || 'customer'
      const resolvedBusinessName = data?.business_name || signedInUser.user_metadata?.business_name || ''
      setProfile({
        name: data?.full_name || signedInUser.user_metadata?.full_name || signedInUser.email?.split('@')[0] || 'Buyer',
        email: data?.email || signedInUser.email || '',
        location: data?.location || signedInUser.user_metadata?.location || 'Zambia',
        role: resolvedRole,
        businessName: resolvedBusinessName,
        phone: data?.phone || signedInUser.user_metadata?.phone || '',
        description: data?.description || signedInUser.user_metadata?.description || '',
        verified: !!data?.verified,
        documents_url: data?.documents_url || null,
      })
      setAuthReady(true)
    }

    supabase.auth.getSession().then(({ data: { session } }) => loadSessionProfile(session))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => loadSessionProfile(session))
    return () => { mounted = false; subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    if (!supabase) return undefined
    const fetchSellerApplications = async () => {
      const { data, error: fetchError } = await supabase
        .from('profiles')
        .select('id, email, full_name, role, business_name, business_type, registration_number, registration_authority, location, verified, documents_url, phone, description, created_at')
        .order('created_at', { ascending: false })

      if (!fetchError) setSellerApplications(data || [])
    }

    const fetchOrders = async () => {
      const { data, error: fetchError } = await supabase
        .from('orders')
        .select('id, price, status, created_at')
        .order('created_at', { ascending: false })

      if (!fetchError) setOrderRecords(data || [])
    }

    fetchSellerApplications()
    fetchOrders()
    return undefined
  }, [])

  const navigate = (nextView) => {
    if (window.location.pathname.replace(/\/+$/, '') === '/reset-password') {
      window.history.replaceState(null, '', '/')
    }
    window.location.hash = nextView === 'home' ? '' : nextView
    setView(nextView)
    setMenuOpen(false)
  }

  useEffect(() => {
    let active = true
    const search = new URLSearchParams({ q: query, category })

    const loadMarketplace = async () => {
      try {
        const response = await fetch(`${apiBase}/api/marketplace?${search}`)
        if (!response.ok) throw new Error(`Marketplace request failed (${response.status})`)
        const data = await response.json()
        if (!active) return
        setProducts(Array.isArray(data) ? data : [])
        setError('')
      } catch (requestError) {
        if (!active) return
        setError(`The marketplace could not be loaded. ${requestError.message}`)
      } finally {
        if (active) setLoading(false)
      }
    }

    loadMarketplace()
    return () => { active = false }
  }, [query, category])

  const displayedProducts = useMemo(() => {
    const filtered = selectedBusiness
      ? products.filter((product) => product.business?.businessName === selectedBusiness)
      : products
    return sortProductsList(filtered, sortBy)
  }, [products, selectedBusiness, sortBy])

  const businesses = useMemo(() => {
    const unique = new Map()
    products.forEach((product) => {
      const business = product.business
      if (business && !unique.has(business.businessName)) unique.set(business.businessName, { ...business, productCount: 1 })
      else if (business) unique.get(business.businessName).productCount += 1
    })
    return [...unique.values()]
  }, [products])

  const cartCount = cart.reduce((sum, item) => sum + (item.quantity || 1), 0)
  const cartTotal = cart.reduce((sum, product) => sum + parsePrice(product.price) * (product.quantity || 1), 0)

  const addToCart = (product, qty = 1) => {
    setCart((current) => {
      const existing = current.find((item) => item.id === product.id)
      if (existing) {
        return current.map((item) => (item.id === product.id ? { ...item, quantity: (item.quantity || 1) + qty } : item))
      }
      return [...current, { ...product, quantity: qty }]
    })
    setCartNotice({ type: '', message: '' })
    showToast(`Added ${product.name} to your bag.`)
  }

  const updateCartQuantity = (id, nextQty) => {
    if (nextQty <= 0) {
      setCart((current) => current.filter((item) => item.id !== id))
      return
    }
    setCart((current) => current.map((item) => (item.id === id ? { ...item, quantity: nextQty } : item)))
  }

  const removeFromCart = (id) => setCart((current) => current.filter((item) => item.id !== id))

  const toggleSavedProduct = (id) => {
    setSavedProducts((current) => {
      const exists = current.includes(id)
      showToast(exists ? 'Removed from saved items.' : 'Saved to your wishlist.')
      return exists ? current.filter((item) => item !== id) : [...current, id]
    })
  }

  const handleInstallApp = async () => {
    if (!installPrompt) return
    installPrompt.prompt()
    await installPrompt.userChoice
    setInstallPrompt(null)
  }

  const handleSignOut = async () => {
    if (supabase) await supabase.auth.signOut()
    setUser(null)
    setProfile(null)
    setAuthReady(true)
    navigate('home')
  }

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const adminStats = useMemo(() => {
    const businessProfiles = sellerApplications.filter((entry) => {
      const role = (entry.role || 'customer').toString().toLowerCase()
      return role === 'seller' || role === 'business' || !!entry.business_name || !!entry.business_type || !!entry.documents_url || !!entry.registration_number
    })

    const customerProfiles = sellerApplications.filter((entry) => !businessProfiles.some((business) => business.id === entry.id))

    const activeBusinesses = businessProfiles.filter((entry) => entry.verified).length
    const pendingReviews = businessProfiles.filter((entry) => !entry.verified && entry.documents_url).length
    const liveProducts = products.filter((product) => product.status !== 'sold_out').length

    const revenueTotal = orderRecords.reduce((sum, order) => sum + parsePrice(order.price), 0)

    return {
      totalUsers: customerProfiles.length,
      activeBusinesses,
      liveProducts,
      pendingReviews,
      monthlyRevenue: `ZMW ${revenueTotal.toLocaleString()}`,
    }
  }, [sellerApplications, orderRecords, products])

  const handleDownloadDocument = async (filePath) => {
    if (!filePath || !supabase) return
    const { data, error: downloadError } = await supabase.storage.from('business-docs').download(filePath)
    if (downloadError) {
      showToast(downloadError.message, 'error')
      return
    }
    const url = URL.createObjectURL(data)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filePath.split('/').pop() || 'business-document'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const handleApproveSeller = async (sellerId) => {
    if (!supabase) return
    const { error: updateError } = await supabase.from('profiles').update({ verified: true, role: 'seller' }).eq('id', sellerId)
    if (updateError) throw updateError
    setSellerApplications((current) => current.map((item) => item.id === sellerId ? { ...item, verified: true } : item))
  }

  const handleRejectSeller = async (sellerId) => {
    if (!supabase) return
    const { error: updateError } = await supabase.from('profiles').update({ verified: false, documents_url: null }).eq('id', sellerId)
    if (updateError) throw updateError
    setSellerApplications((current) => current.map((item) => item.id === sellerId ? { ...item, verified: false, documents_url: null } : item))
  }

  const checkout = async () => {
    if (!cart.length) return { success: false, message: 'Your bag is empty.' }
    if (!supabase) {
      setCartNotice({ type: 'error', message: 'Order checkout requires marketplace database configuration.' })
      return { success: false, message: 'Marketplace database is not configured.' }
    }
    if (!user) {
      setCartNotice({ type: 'error', message: 'Please sign in to place your order.' })
      return { success: false, message: 'Please sign in to place your order.' }
    }

    setCheckingOut(true)
    setCartNotice({ type: '', message: '' })

    const orderRows = cart.map((product) => {
      const qty = product.quantity || 1
      const lineTotal = parsePrice(product.price) * qty
      return {
        buyer_id: user.id,
        seller_id: product.business?.id || null,
        product_id: product.id,
        product_name: qty > 1 ? `${product.name} (x${qty})` : product.name,
        price: String(lineTotal),
        status: 'pending',
      }
    })

    const { error: orderError } = await supabase.from('orders').insert(orderRows)
    setCheckingOut(false)

    if (orderError) {
      setCartNotice({ type: 'error', message: orderError.message })
      return { success: false, message: orderError.message }
    }

    setCart([])
    setCartNotice({ type: 'success', message: 'Order placed! Track its progress in your dashboard.' })
    showToast('Order placed successfully!')
    return { success: true, message: 'Order placed successfully!' }
  }

  const updateProduct = async (productId, nextFields) => {
    if (!supabase || !user) return { success: false, message: 'Sign in to update listings.' }
    const payload = {
      name: nextFields.name,
      category: nextFields.category,
      price: String(nextFields.price),
      description: nextFields.description,
    }
    const { error: updateError } = await supabase.from('products').update(payload).eq('id', productId).eq('seller_id', user.id)
    if (updateError) return { success: false, message: updateError.message }
    setProducts((current) => current.map((product) => (product.id === productId ? { ...product, ...payload } : product)))
    return { success: true, message: 'Product listing updated.' }
  }

  const updateProductStatus = async (productId, nextStatus) => {
    if (!supabase || !user) return { success: false, message: 'Sign in to update inventory.' }
    const { error: updateError } = await supabase.from('products').update({ status: nextStatus }).eq('id', productId).eq('seller_id', user.id)
    if (updateError) return { success: false, message: updateError.message }
    setProducts((current) => current.map((product) => product.id === productId ? { ...product, status: nextStatus } : product))
    return { success: true, message: nextStatus === 'sold_out' ? 'Product marked as sold out.' : 'Product is available again.' }
  }

  const deleteProduct = async (productId) => {
    if (!supabase || !user) return { success: false, message: 'Sign in to remove products.' }
    const { error: deleteError } = await supabase.from('products').delete().eq('id', productId).eq('seller_id', user.id)
    if (deleteError) return { success: false, message: deleteError.message }
    setProducts((current) => current.filter((product) => product.id !== productId))
    return { success: true, message: 'Product removed from your listings.' }
  }

  const updateSellerProfile = async (nextProfile) => {
    if (!supabase || !user) return { success: false, message: 'Sign in to update your business details.' }

    const basePayload = {
      full_name: nextProfile.name,
      business_name: nextProfile.businessName,
      location: nextProfile.location,
      email: nextProfile.email,
    }
    const payload = {
      ...basePayload,
      ...(nextProfile.phone ? { phone: nextProfile.phone } : {}),
      ...(nextProfile.description ? { description: nextProfile.description } : {}),
    }

    const { error: updateError } = await supabase.from('profiles').update(payload).eq('id', user.id)
    if (updateError) {
      const isMissingColumnError = /column .*phone|column .*description|Could not find the 'phone' column|Could not find the 'description' column|does not exist/i.test(updateError.message)
      if (!isMissingColumnError) return { success: false, message: updateError.message }

      const fallbackResult = await supabase.from('profiles').update(basePayload).eq('id', user.id)
      if (fallbackResult.error) return { success: false, message: fallbackResult.error.message }

      setProfile((current) => ({ ...current, ...nextProfile, phone: current?.phone || '', description: current?.description || '' }))
      return { success: true, message: 'Business details updated successfully.' }
    }

    setProfile((current) => ({ ...current, ...nextProfile }))
    return { success: true, message: 'Business details updated successfully.' }
  }

  const createProduct = async ({ name, category: nextCategory, price, description, imageFile }) => {
    if (!supabase || !user) return { success: false, message: 'Please sign in to add a product.' }
    if (!name || !nextCategory || !price || !description) {
      return { success: false, message: 'Please complete all product details before publishing.' }
    }

    let imageUrl = null
    if (imageFile) {
      const extension = imageFile.name.split('.').pop() || 'png'
      const filePath = `${user.id}/${Date.now()}.${extension}`
      const { error: uploadError } = await supabase.storage.from('product-images').upload(filePath, imageFile, { upsert: true, contentType: imageFile.type || 'image/png' })
      if (uploadError) return { success: false, message: `Image upload failed: ${uploadError.message}` }
      imageUrl = `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/product-images/${filePath}`
    }

    const payload = {
      seller_id: user.id,
      name,
      category: nextCategory,
      price: String(price),
      description,
      image_url: imageUrl,
      status: 'available',
    }

    const { data, error: insertError } = await supabase.from('products').insert(payload).select().single()
    if (insertError) return { success: false, message: insertError.message }

    const nextProduct = {
      ...data,
      id: data.id,
      name: data.name,
      category: data.category,
      price: data.price,
      description: data.description,
      imageUrl: data.image_url,
      status: data.status,
      business: {
        id: user.id,
        businessName: profile?.businessName || profile?.name || 'Business',
        verified: Boolean(profile?.verified),
        location: profile?.location || 'Zambia',
      },
    }

    setProducts((current) => [nextProduct, ...current])
    return { success: true, message: 'Product published successfully.' }
  }

  if (view === 'reset-password') return <AuthPage key="reset-password" mode="reset-password" onNavigate={navigate} />
  if (view === 'login' || view === 'signup') return <AuthPage mode={view} onNavigate={navigate} />

  if (view === 'dashboard') {
    if (!authReady) return <main className="auth-loading">Checking your account...</main>
    if (!user) return <AuthPage mode="login" onNavigate={navigate} />

    const isAdmin = ['admin', 'superadmin'].includes(currentRole)
    const isBusinessAdmin = isAdmin && isBusinessProfile

    if (isAdmin && !isBusinessAdmin) {
      return (
        <AdminDashboard
          user={user}
          profile={profile}
          products={products}
          applications={sellerApplications}
          stats={adminStats}
          onNavigate={navigate}
          onApproveSeller={handleApproveSeller}
          onRejectSeller={handleRejectSeller}
          onDownloadDocument={handleDownloadDocument}
          onSignOut={handleSignOut}
        />
      )
    }

    if (isSellerAccount || isBusinessAdmin) {
      return (
        <SellerDashboard
          products={products}
          profileData={profile}
          userId={user.id}
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((current) => !current)}
          onNavigate={navigate}
          onCreateProduct={createProduct}
          onUpdateProduct={updateProduct}
          onUpdateProductStatus={updateProductStatus}
          onDeleteProduct={deleteProduct}
          onUpdateProfile={updateSellerProfile}
        />
      )
    }

    return (
      <BuyerDashboard
        products={products}
        cart={cart}
        profileData={profile}
        userId={user.id}
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((current) => !current)}
        savedProducts={savedProducts}
        onToggleSaved={toggleSavedProduct}
        onAddToCart={(product) => addToCart(product, 1)}
        onUpdateCartQuantity={updateCartQuantity}
        onRemoveFromCart={removeFromCart}
        onNavigate={navigate}
        onCheckout={checkout}
        pendingMessageProduct={pendingMessageProduct}
        onClearPendingMessage={() => setPendingMessageProduct(null)}
      />
    )
  }

  return (
    <main className="app-shell">
      <div className="announcement">
        <span><ShieldCheck size={13} /> Supporting verified local enterprise across Zambia</span>
        <a href="#businesses">Meet the businesses <ArrowRight size={14} /></a>
      </div>

      {installPrompt && (
        <div className="announcement install-banner">
          <span><Download size={13} /> Install JAVENZA on your device for faster access.</span>
          <button className="account-link" type="button" onClick={handleInstallApp}>
            <Download size={14} /> Install app
          </button>
        </div>
      )}

      <header className="site-header">
        <a className="brand" href="#top" aria-label="JAVENZA home">
          <BrandLogo />
        </a>
        <nav className={menuOpen ? 'main-nav open' : 'main-nav'}>
          <a className="active" href="#shop" onClick={() => setMenuOpen(false)}>Shop</a>
          <a href="#businesses" onClick={() => setMenuOpen(false)}>Businesses</a>
          <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
          <a href="#about" onClick={() => setMenuOpen(false)}>About</a>
        </nav>
        <div className="header-actions">
          <button type="button" className="icon-button menu-button" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle menu">
            {menuOpen ? <X size={20} /> : <Menu size={21} />}
          </button>
          <button type="button" className="account-link" onClick={() => navigate(user ? 'dashboard' : 'login')}>
            {user ? <LayoutDashboard size={16} /> : <LogIn size={16} />}
            <span>{user ? 'Dashboard' : 'Sign in'}</span>
          </button>
          <button
            type="button"
            className="icon-button theme-button"
            onClick={() => setDarkMode((current) => !current)}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {darkMode ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button type="button" className="cart-button" onClick={() => setCartOpen(true)} aria-label="Open shopping bag">
            <ShoppingBag size={19} />
            <span>{cartCount}</span>
          </button>
        </div>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow hero-tagline"><Sparkles size={14} /> One Ecosystem. Endless Opportunities.</p>
          <h1>Find what makes<br /><em>your life better.</em></h1>
          <p className="hero-intro">Discover trusted products, services, and ambitious businesses in one welcoming marketplace built for customers and entrepreneurs across Zambia.</p>
          <div className="hero-search">
            <Search size={19} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' })
              }}
              placeholder="Search products, sellers, or cities..."
              aria-label="Search marketplace"
            />
            {query && (
              <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">
                <X size={15} />
              </button>
            )}
            <button type="button" onClick={() => document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' })}>
              Search
            </button>
          </div>
          <div className="hero-footnote"><BadgeCheck size={16} /> Every business is reviewed before joining</div>
          <button className="hero-business-cta" type="button" onClick={() => navigate(user ? 'dashboard' : 'signup')}>
            Have a business? Join JAVENZA <ArrowRight size={15} />
          </button>
        </div>

        <div className="hero-visual">
          <img src="/images/Online%20shopping%20pic.jpg" alt="Online shopping with a laptop, phone, and shopping bags" />
          <div className="visual-note">
            <span className="note-icon"><ShoppingBag size={17} /></span>
            <div><strong>Shop local, simply</strong><small>Discover products from businesses near you.</small></div>
          </div>
          <div className="hero-stamp"><span>Est.</span><strong>2026</strong></div>
        </div>
      </section>

      <section className="category-section" aria-label="Shop by category">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Browse the marketplace</p>
            <h2>Something for every day.</h2>
          </div>
          <button type="button" className="text-button" onClick={() => { setCategory('All Categories'); setSelectedBusiness('') }}>
            View all <ArrowRight size={16} />
          </button>
        </div>
        <div className="category-grid">
          {CATEGORIES.slice(1).map(({ name, icon: Icon }) => (
            <button
              type="button"
              className={category === name ? 'category-card selected' : 'category-card'}
              key={name}
              onClick={() => {
                setCategory(name)
                setSelectedBusiness('')
                document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' })
              }}
            >
              <span><Icon size={22} /></span>
              <strong>{name}</strong>
              <small>Explore now <ArrowRight size={13} /></small>
            </button>
          ))}
        </div>
      </section>

      <section className="trust-strip">
        <div><strong>{CATEGORIES.length - 1}</strong><span>categories to explore</span></div>
        <div><strong>{businesses.length}</strong><span>businesses listed</span></div>
        <div><strong>{products.length}</strong><span>products available</span></div>
        <div className="trust-message"><BadgeCheck size={22} /><span>Shop with confidence from verified sellers.</span></div>
      </section>

      <section className="how-section" id="how-it-works">
        <div className="how-intro">
          <p className="eyebrow">Simple by design</p>
          <h2>How JAVENZA works.</h2>
          <p>Everything you need to discover local businesses, make confident decisions, and grow your own presence in one place.</p>
          <a className="text-button" href="#shop">Start exploring <ArrowRight size={16} /></a>
        </div>
        <div className="how-steps">
          <article><span className="step-icon"><Search size={20} /></span><span className="step-number">01</span><h3>Discover</h3><p>Search products and services by category, location, or business name.</p></article>
          <article><span className="step-icon"><BadgeCheck size={20} /></span><span className="step-number">02</span><h3>Choose confidently</h3><p>Browse verified businesses with clear details, pricing, and contact information.</p></article>
          <article><span className="step-icon"><MessageCircle size={20} /></span><span className="step-number">03</span><h3>Connect directly</h3><p>Ask questions, discuss your needs, and build a direct relationship with the seller.</p></article>
          <article><span className="step-icon"><PackageCheck size={20} /></span><span className="step-number">04</span><h3>Trade and grow</h3><p>Place orders, share feedback, and help strong local businesses move forward.</p></article>
        </div>
      </section>

      <section className="shop-section" id="shop">
        <div className="section-heading shop-heading">
          <div>
            <p className="eyebrow">Fresh from the community</p>
            <h2>Popular right now.</h2>
          </div>
          <div className="shop-controls">
            <label>
              <span>Sort by</span>
              <select value={sortBy} onChange={(event) => setSortBy(event.target.value)} aria-label="Sort products">
                <option value="recommended">Recommended</option>
                <option value="newest">Newest first</option>
                <option value="price-asc">Price: low to high</option>
                <option value="price-desc">Price: high to low</option>
              </select>
              <ChevronDown size={14} />
            </label>
          </div>
        </div>

        <div className="filter-row">
          <button
            type="button"
            className={category === 'All Categories' && !selectedBusiness ? 'filter active' : 'filter'}
            onClick={() => { setCategory('All Categories'); setSelectedBusiness('') }}
          >
            All products <span>{products.length}</span>
          </button>
          {CATEGORIES.slice(1).map(({ name, icon: Icon }) => (
            <button
              type="button"
              className={category === name ? 'filter active' : 'filter'}
              key={name}
              onClick={() => setCategory(name)}
            >
              <Icon size={13} /> {name}
            </button>
          ))}
          {selectedBusiness && (
            <button type="button" className="filter active" onClick={() => setSelectedBusiness('')}>
              <Store size={13} /> {selectedBusiness} <X size={13} />
            </button>
          )}
        </div>

        {loading && <p className="message">Loading marketplace...</p>}
        {error && <p className="message error"><AlertCircle size={16} /> {error}</p>}
        {!loading && !error && !displayedProducts.length && (
          <div className="empty-state-box">
            <Package size={32} />
            <p className="message" style={{ padding: 0, margin: 0 }}>No products match those filters.</p>
            <button type="button" className="outline-button" onClick={() => { setQuery(''); setCategory('All Categories'); setSelectedBusiness('') }}>
              Reset filters
            </button>
          </div>
        )}

        <div className="product-grid">
          {displayedProducts.map((product) => {
            const isSaved = savedProducts.includes(product.id)
            const inCart = cart.some((item) => item.id === product.id)
            return (
              <article className="product-card" key={product.id}>
                <div className="product-image-wrap">
                  <button
                    type="button"
                    className="product-image-trigger"
                    onClick={() => { setSelectedProduct(product); setModalQty(1) }}
                    aria-label={`View details for ${product.name}`}
                  >
                    <ProductImage src={product.imageUrl} alt={product.name} category={product.category} iconSize={34} />
                  </button>
                  <button
                    type="button"
                    className={isSaved ? 'heart-button saved' : 'heart-button'}
                    onClick={() => toggleSavedProduct(product.id)}
                    aria-label={isSaved ? `Remove ${product.name} from saved` : `Save ${product.name}`}
                  >
                    <Heart size={17} fill={isSaved ? 'currentColor' : 'none'} />
                  </button>
                  {product.business?.verified && <span className="verified"><BadgeCheck size={13} /> Verified</span>}
                </div>

                <div className="product-content">
                  <p className="product-category">{product.category}</p>
                  <h3>
                    <button type="button" className="product-title-button" onClick={() => { setSelectedProduct(product); setModalQty(1) }}>
                      {product.name}
                    </button>
                  </h3>
                  <p className="product-description">{product.description}</p>
                  <div className="product-meta">
                    <div>
                      <strong>{formatPrice(product.price)}</strong>
                      <span>{product.business?.businessName}</span>
                    </div>
                    <button
                      type="button"
                      className={inCart ? 'add-button added' : 'add-button'}
                      onClick={() => addToCart(product, 1)}
                      aria-label={`Add ${product.name} to bag`}
                      title={inCart ? 'Add another to bag' : 'Add to bag'}
                    >
                      {inCart ? <Check size={17} /> : <ShoppingBag size={17} />}
                    </button>
                  </div>
                  <p className="location"><MapPin size={13} /> {product.business?.location || 'Zambia'}</p>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      <section className="business-section" id="businesses">
        <div className="business-intro">
          <p className="eyebrow">The people behind the products</p>
          <h2>Small businesses.<br /><em>Big ideas.</em></h2>
          <p>Meet the independent businesses creating jobs, solving problems, and making life more interesting in our communities.</p>
          <button className="outline-button" type="button" onClick={() => navigate(user ? 'dashboard' : 'signup')}>
            Explore all businesses <ArrowRight size={16} />
          </button>
        </div>
        <div className="business-list">
          {businesses.slice(0, 3).map((business, index) => (
            <button
              type="button"
              className="business-row"
              key={business.businessName}
              onClick={() => {
                setSelectedBusiness(business.businessName)
                setCategory('All Categories')
                document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' })
              }}
            >
              <span className="business-number">0{index + 1}</span>
              <div className="business-icon"><Store size={22} /></div>
              <div className="business-info">
                <h3>{business.businessName} {business.verified && <BadgeCheck size={16} />}</h3>
                <p>{business.description}</p>
                <span><MapPin size={13} /> {business.location || 'Zambia'} · {business.productCount} {business.productCount === 1 ? 'listing' : 'listings'}</span>
              </div>
              <ArrowRight className="business-arrow" size={19} />
            </button>
          ))}
        </div>
      </section>

      <footer id="about">
        <div className="footer-brand">
          <a className="brand" href="#top"><BrandLogo /></a>
          <p>One Ecosystem. Endless Opportunities.</p>
          <p className="footer-parent">JAVENZA — A product of ElinJava.</p>
        </div>
        <div className="footer-links">
          <div>
            <strong>Explore</strong>
            <a href="#shop">Marketplace</a>
            <a href="#businesses">Businesses</a>
            <a href="#how-it-works">How it works</a>
          </div>
          <div>
            <strong>For business</strong>
            <button type="button" className="footer-link-button" onClick={() => navigate('signup')}>Join JAVENZA</button>
            <button type="button" className="footer-link-button" onClick={() => document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' })}>Seller resources</button>
            <a href="mailto:support@smeconnect.zm?subject=Contact%20JAVENZA">Contact us</a>
          </div>
        </div>
        <p className="copyright">© 2026 JAVENZA. A product of ElinJava.</p>
      </footer>

      {showScrollTop && (
        <button type="button" className="scroll-top-button" onClick={scrollToTop} aria-label="Scroll to top">
          <ArrowUp size={18} />
        </button>
      )}

      {toast && (
        <div className={`store-toast ${toast.type}`} role="status" aria-live="polite">
          {toast.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{toast.message}</span>
        </div>
      )}

      {selectedProduct && (
        <div className="drawer-backdrop modal-backdrop" onClick={() => setSelectedProduct(null)}>
          <article className="store-product-modal" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="modal-close-btn" onClick={() => setSelectedProduct(null)} aria-label="Close product details">
              <X size={19} />
            </button>
            <div className="store-modal-media">
              <ProductImage src={selectedProduct.imageUrl} alt={selectedProduct.name} category={selectedProduct.category} iconSize={52} />
            </div>
            <div className="store-modal-body">
              <p className="product-category">{selectedProduct.category}</p>
              <h2>{selectedProduct.name}</h2>
              <div className="modal-seller-row">
                <span className="modal-seller-avatar">{initials(selectedProduct.business?.businessName || 'JV')}</span>
                <div>
                  <strong>{selectedProduct.business?.businessName || 'Local business'}</strong>
                  <small>
                    {selectedProduct.business?.verified && <><BadgeCheck size={13} /> Verified seller · </>}
                    <MapPin size={12} /> {selectedProduct.business?.location || 'Zambia'}
                  </small>
                </div>
              </div>
              <p className="modal-description">{selectedProduct.description}</p>
              <div className="modal-price-row">
                <strong>{formatPrice(selectedProduct.price)}</strong>
                <div className="qty-stepper">
                  <button type="button" onClick={() => setModalQty((q) => Math.max(1, q - 1))} aria-label="Decrease quantity"><Minus size={14} /></button>
                  <span>{modalQty}</span>
                  <button type="button" onClick={() => setModalQty((q) => q + 1)} aria-label="Increase quantity"><Plus size={14} /></button>
                </div>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="checkout-button"
                  onClick={() => { addToCart(selectedProduct, modalQty); setSelectedProduct(null); setCartOpen(true) }}
                >
                  <ShoppingBag size={17} /> Add to bag
                </button>
                <button
                  type="button"
                  className={`outline-button modal-save-btn ${savedProducts.includes(selectedProduct.id) ? 'saved' : ''}`}
                  onClick={() => toggleSavedProduct(selectedProduct.id)}
                >
                  <Heart size={16} fill={savedProducts.includes(selectedProduct.id) ? 'currentColor' : 'none'} />
                  {savedProducts.includes(selectedProduct.id) ? 'Saved' : 'Save'}
                </button>
              </div>
              <button
                type="button"
                className="text-button"
                style={{ marginTop: 10 }}
                onClick={() => {
                  const target = selectedProduct
                  setSelectedProduct(null)
                  if (user) {
                    setPendingMessageProduct(target)
                    navigate('dashboard')
                  } else {
                    navigate('login')
                  }
                }}
              >
                <MessageCircle size={15} /> {user ? 'Message seller in dashboard' : 'Sign in to message seller'}
              </button>
            </div>
          </article>
        </div>
      )}

      {cartOpen && (
        <div className="drawer-backdrop" onClick={() => setCartOpen(false)}>
          <aside className="cart-drawer" onClick={(event) => event.stopPropagation()}>
            <div className="drawer-head">
              <div>
                <p className="eyebrow">Your shopping bag</p>
                <h2>{cartCount ? `${cartCount} item${cartCount === 1 ? '' : 's'}` : 'Your bag is empty'}</h2>
              </div>
              <button type="button" className="icon-button" onClick={() => setCartOpen(false)} aria-label="Close shopping bag">
                <X size={21} />
              </button>
            </div>

            {cartNotice.message && (
              <div className={`cart-notice ${cartNotice.type}`}>
                {cartNotice.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
                <span>{cartNotice.message}</span>
                {!user && cartNotice.type === 'error' && (
                  <button type="button" className="account-link" onClick={() => { setCartOpen(false); navigate('login') }}>
                    Sign in
                  </button>
                )}
              </div>
            )}

            {cart.length ? (
              <>
                <div className="cart-items">
                  {cart.map((product) => {
                    const qty = product.quantity || 1
                    return (
                      <div className="cart-item" key={product.id}>
                        <div className="cart-thumb">
                          <ProductImage src={product.imageUrl} alt={product.name} category={product.category} iconSize={20} placeholderClassName="cart-image-placeholder" />
                        </div>
                        <div>
                          <strong>{product.name}</strong>
                          <span>{product.business?.businessName || 'Local seller'}</span>
                          <b>{formatPrice(parsePrice(product.price) * qty)}</b>
                          <div className="qty-stepper compact">
                            <button type="button" onClick={() => updateCartQuantity(product.id, qty - 1)} aria-label={`Decrease ${product.name} quantity`}><Minus size={12} /></button>
                            <span>{qty}</span>
                            <button type="button" onClick={() => updateCartQuantity(product.id, qty + 1)} aria-label={`Increase ${product.name} quantity`}><Plus size={12} /></button>
                          </div>
                        </div>
                        <button type="button" onClick={() => removeFromCart(product.id)} aria-label={`Remove ${product.name}`}>
                          <X size={15} />
                        </button>
                      </div>
                    )
                  })}
                </div>
                <div className="cart-total">
                  <span>Estimated total</span>
                  <strong>{formatPrice(cartTotal)}</strong>
                </div>
                <button type="button" className="checkout-button" onClick={checkout} disabled={checkingOut}>
                  {checkingOut ? 'Placing order...' : 'Place order'} <ArrowRight size={17} />
                </button>
              </>
            ) : (
              <div className="empty-bag">
                <ShoppingBag size={36} />
                <p>Your bag is waiting for something good.</p>
                <button type="button" className="outline-button" onClick={() => setCartOpen(false)}>Continue shopping</button>
              </div>
            )}
          </aside>
        </div>
      )}
    </main>
  )
}

export default App
