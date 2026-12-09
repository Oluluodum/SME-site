import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Bell,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Heart,
  Leaf,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Minus,
  Moon,
  Package,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  Sun,
  Truck,
  UserRound,
  X,
  XCircle,
} from 'lucide-react'
import BrandLogo from './components/BrandLogo.jsx'
import ChatWorkspace from './components/ChatWorkspace.jsx'
import ProductImage from './components/ProductImage.jsx'
import { CATEGORIES, formatPrice, initials, parsePrice, sortProductsList } from './constants/marketplace'
import { fetchParticipantNames, fetchUserMessages } from './lib/messaging'
import { supabase } from './lib/supabase'
import './buyer-dashboard.css'

const navItems = [
  { id: 'overview', label: 'Dashboard', icon: Leaf },
  { id: 'browse', label: 'Browse products', icon: Search },
  { id: 'orders', label: 'Cart / Orders', icon: ShoppingBag },
  { id: 'messages', label: 'Messages', icon: MessageCircle },
  { id: 'profile', label: 'Profile', icon: UserRound },
]

const getOrderStatusMeta = (status) => {
  const normalized = String(status || 'pending').toLowerCase()
  if (normalized === 'delivered') return { label: 'Delivered', icon: CheckCircle2, tone: 'delivered' }
  if (normalized === 'shipped') return { label: 'Shipped', icon: Truck, tone: 'shipped' }
  if (normalized === 'cancelled') return { label: 'Cancelled', icon: XCircle, tone: 'cancelled' }
  if (normalized === 'processing') return { label: 'Processing', icon: Package, tone: 'processing' }
  return { label: status || 'Pending', icon: Clock, tone: 'pending' }
}

function BuyerDashboard({
  products,
  cart,
  profileData,
  userId,
  darkMode,
  onToggleTheme,
  savedProducts = [],
  onToggleSaved,
  onAddToCart,
  onUpdateCartQuantity,
  onRemoveFromCart,
  onNavigate,
  onCheckout,
  pendingMessageProduct = null,
  onClearPendingMessage,
}) {
  const [activeSection, setActiveSection] = useState(() => (pendingMessageProduct ? 'messages' : 'overview'))
  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All Categories')
  const [sortBy, setSortBy] = useState('recommended')
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [profile, setProfile] = useState(profileData)
  const [orders, setOrders] = useState([])
  const [messages, setMessages] = useState([])
  const [messagesError, setMessagesError] = useState('')
  const [dataLoading, setDataLoading] = useState(true)
  const [messageTarget, setMessageTarget] = useState(() => {
    if (!pendingMessageProduct?.business?.id || pendingMessageProduct.business.id === userId) return null
    return {
      participantId: pendingMessageProduct.business.id,
      participantName: pendingMessageProduct.business.businessName || 'Business',
      productId: pendingMessageProduct.id || null,
      productName: pendingMessageProduct.name || 'Product enquiry',
    }
  })
  const [productDetailNotice, setProductDetailNotice] = useState('')
  const namesMapRef = useRef(new Map())

  useEffect(() => {
    if (!pendingMessageProduct) return
    onClearPendingMessage?.()
  }, [pendingMessageProduct, onClearPendingMessage])

  const filteredProducts = useMemo(() => {
    const matched = products.filter((product) => {
      const matchesCategory = selectedCategory === 'All Categories' || product.category === selectedCategory
      const matchesQuery = `${product.name} ${product.category} ${product.description || ''} ${product.business?.businessName || ''} ${product.business?.location || ''}`
        .toLowerCase()
        .includes(query.toLowerCase())
      return matchesCategory && matchesQuery
    })
    return sortProductsList(matched, sortBy)
  }, [products, query, selectedCategory, sortBy])

  const cartCount = cart.reduce((sum, product) => sum + (product.quantity || 1), 0)
  const cartTotal = cart.reduce((sum, product) => sum + parsePrice(product.price) * (product.quantity || 1), 0)
  const unreadMessages = messages.filter((message) => message.receiver_id === userId && !message.is_read)

  const selectSection = (section) => {
    setSelectedProduct(null)
    setProductDetailNotice('')
    setActiveSection(section)
  }

  const startConversation = (product) => {
    setProductDetailNotice('')
    if (!product?.business?.id) {
      setProductDetailNotice('Seller contact details are not available for this listing.')
      return
    }
    if (product.business.id === userId) {
      setProductDetailNotice('This listing belongs to your own account.')
      return
    }
    namesMapRef.current.set(product.business.id, product.business.businessName || 'Business')
    setMessageTarget({
      participantId: product.business.id,
      participantName: product.business.businessName || 'Business',
      productId: product.id || null,
      productName: product.name,
    })
    setSelectedProduct(null)
    setActiveSection('messages')
  }

  const refreshOrders = async () => {
    if (!supabase || !userId) return
    const { data } = await supabase
      .from('orders')
      .select('id, product_name, price, status, created_at, seller_id, product_id')
      .eq('buyer_id', userId)
      .order('created_at', { ascending: false })
    if (data) setOrders(data)
  }

  const handlePlaceOrder = async () => {
    const result = await onCheckout()
    if (result?.success) {
      await refreshOrders()
    }
    return result
  }

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut()
    onNavigate('login')
  }

  useEffect(() => {
    if (!supabase || !userId) return undefined
    let mounted = true

    Promise.all([
      supabase
        .from('orders')
        .select('id, product_name, price, status, created_at, seller_id, product_id')
        .eq('buyer_id', userId)
        .order('created_at', { ascending: false }),
      fetchUserMessages(userId),
    ]).then(([ordersResult, messagesResult]) => {
      if (!mounted) return
      setOrders(ordersResult.data || [])
      namesMapRef.current = messagesResult.names
      setMessages(messagesResult.messages)
      setMessagesError(messagesResult.error ? `Could not load messages: ${messagesResult.error.message}` : '')
      setDataLoading(false)
    })

    return () => { mounted = false }
  }, [userId])

  useEffect(() => {
    if (!supabase || !userId) return undefined
    const channel = supabase
      .channel(`buyer-messages-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, async (payload) => {
        const record = payload.new || payload.old
        if (!record || (record.sender_id !== userId && record.receiver_id !== userId)) return

        if (payload.eventType === 'DELETE') {
          setMessages((current) => current.filter((message) => message.id !== record.id))
          return
        }

        const otherId = record.sender_id === userId ? record.receiver_id : record.sender_id
        let resolvedName = namesMapRef.current.get(otherId)
        if (!resolvedName && otherId) {
          const fetched = await fetchParticipantNames([otherId])
          resolvedName = fetched.get(otherId) || 'Marketplace user'
          namesMapRef.current.set(otherId, resolvedName)
        }

        setMessages((current) => {
          const nextMessage = {
            ...record,
            participantId: otherId,
            participantName: resolvedName || 'Marketplace user',
          }
          const exists = current.some((message) => message.id === record.id)
          if (exists) {
            return current.map((message) => (message.id === record.id ? nextMessage : message))
          }
          return [...current, nextMessage]
        })
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [userId])

  if (!profile) return <main className="auth-loading">Loading your profile...</main>

  return (
    <main className="buyer-dashboard">
      <aside className="buyer-sidebar">
        <a className="buyer-brand" href="#dashboard" onClick={(event) => { event.preventDefault(); selectSection('overview') }}>
          <BrandLogo variant="sidebar" />
        </a>
        <div className="buyer-profile-mini">
          <span className="avatar">{initials(profile.name)}</span>
          <div>
            <strong>{profile.name}</strong>
            <small>Personal account</small>
          </div>
          <button type="button" aria-label="Account settings" onClick={() => selectSection('profile')}><Settings size={16} /></button>
        </div>
        <nav className="buyer-nav" aria-label="Buyer dashboard navigation">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              className={activeSection === id ? 'buyer-nav-item active' : 'buyer-nav-item'}
              key={id}
              onClick={() => selectSection(id)}
            >
              <Icon size={18} />
              <span>{label}</span>
              {id === 'messages' && unreadMessages.length > 0 && <b>{unreadMessages.length}</b>}
              {id === 'orders' && cartCount > 0 && <b>{cartCount}</b>}
            </button>
          ))}
        </nav>
        <div className="buyer-sidebar-bottom">
          <button type="button" className="buyer-nav-item" onClick={() => onNavigate('home')}>
            <ArrowLeft size={18} /><span>Back to marketplace</span>
          </button>
          <button type="button" className="buyer-nav-item muted" onClick={signOut}>
            <LogOut size={18} /><span>Sign out</span>
          </button>
        </div>
      </aside>

      <section className="buyer-main">
        <header className="buyer-topbar">
          <div>
            <p className="buyer-kicker">Personal space</p>
            <h1>{activeSection === 'overview' ? `Welcome, ${profile.name}.` : navItems.find((item) => item.id === activeSection)?.label}</h1>
          </div>
          <div className="buyer-top-actions">
            {onToggleTheme && (
              <button
                type="button"
                className="buyer-icon-button"
                onClick={onToggleTheme}
                aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              >
                {darkMode ? <Sun size={18} /> : <Moon size={18} />}
              </button>
            )}
            <button type="button" className="buyer-icon-button" aria-label="Notifications" onClick={() => selectSection('messages')}>
              <Bell size={19} />
              {unreadMessages.length > 0 && <span>{unreadMessages.length}</span>}
            </button>
            <button type="button" className="buyer-cart-link" onClick={() => selectSection('orders')}>
              <ShoppingBag size={18} /><span>{cartCount} {cartCount === 1 ? 'item' : 'items'}</span>
            </button>
            <button className="dashboard-signout" type="button" onClick={signOut}>
              <LogOut size={16} /><span>Sign out</span>
            </button>
            <span className="buyer-avatar avatar">{initials(profile.name)}</span>
          </div>
        </header>

        {activeSection === 'overview' && (
          <Overview
            products={products}
            cart={cart}
            orders={orders}
            savedCount={savedProducts.length}
            dataLoading={dataLoading}
            onSelect={(item) => { setProductDetailNotice(''); setSelectedProduct(item) }}
            onSection={selectSection}
          />
        )}
        {activeSection === 'browse' && (
          <Browse
            products={filteredProducts}
            query={query}
            setQuery={setQuery}
            selectedCategory={selectedCategory}
            setSelectedCategory={setSelectedCategory}
            sortBy={sortBy}
            setSortBy={setSortBy}
            savedProducts={savedProducts}
            onToggleSaved={onToggleSaved}
            onSelect={(item) => { setProductDetailNotice(''); setSelectedProduct(item) }}
            onAddToCart={onAddToCart}
            cart={cart}
          />
        )}
        {activeSection === 'orders' && (
          <Orders
            cart={cart}
            cartTotal={cartTotal}
            orders={orders}
            dataLoading={dataLoading}
            onUpdateQty={onUpdateCartQuantity}
            onRemove={onRemoveFromCart}
            onBrowse={() => selectSection('browse')}
            onCheckout={handlePlaceOrder}
          />
        )}
        {activeSection === 'messages' && (
          <ChatWorkspace
            userId={userId}
            messages={messages}
            setMessages={setMessages}
            namesMapRef={namesMapRef}
            loading={dataLoading}
            errorMessage={messagesError}
            pendingTarget={messageTarget}
            onClearPendingTarget={() => setMessageTarget(null)}
            kicker="Stay connected"
            emptyTitle="No messages yet."
            emptyDescription="Open a product and message the business to start a conversation."
            roleSubtitle="Seller"
          />
        )}
        {activeSection === 'profile' && <Profile profile={profile} setProfile={setProfile} />}
      </section>

      {selectedProduct && (
        <ProductDetails
          product={selectedProduct}
          saved={savedProducts.includes(selectedProduct.id)}
          inCart={cart.some((item) => item.id === selectedProduct.id)}
          notice={productDetailNotice}
          onToggleSaved={onToggleSaved}
          onAddToCart={onAddToCart}
          onMessage={startConversation}
          onClose={() => { setSelectedProduct(null); setProductDetailNotice('') }}
        />
      )}
    </main>
  )
}

function Overview({ products, cart, orders, savedCount, dataLoading, onSelect, onSection }) {
  const latestOrder = orders[0]
  const cartTotal = cart.reduce((sum, product) => sum + parsePrice(product.price) * (product.quantity || 1), 0)
  const cartItemsCount = cart.reduce((sum, product) => sum + (product.quantity || 1), 0)
  const openOrdersCount = orders.filter((order) => !['delivered', 'cancelled'].includes(String(order.status).toLowerCase())).length

  return (
    <div className="buyer-content">
      <div className="buyer-welcome">
        <div>
          <span className="buyer-kicker">Your buyer workspace</span>
          <h2>Your local finds, all in one place.</h2>
          <p>Keep exploring trusted businesses and pick up where you left off.</p>
          <button type="button" className="buyer-primary" onClick={() => onSection('browse')}>
            Explore products <ArrowRight size={16} />
          </button>
        </div>
        <div className="welcome-art"><ShoppingBag size={68} /></div>
      </div>

      <div className="buyer-stats">
        <div>
          <span>Open orders</span>
          <strong>{dataLoading ? '...' : openOrdersCount}</strong>
          <small>From your account</small>
        </div>
        <div>
          <span>Saved items</span>
          <strong>{savedCount}</strong>
          <small>{savedCount ? 'Ready in your wishlist' : 'Save products as you browse'}</small>
        </div>
        <div>
          <span>Cart total</span>
          <strong>{formatPrice(cartTotal)}</strong>
          <small>{cartItemsCount} {cartItemsCount === 1 ? 'item' : 'items'} ready</small>
        </div>
      </div>

      <div className="buyer-section-heading">
        <div>
          <p className="buyer-kicker">Picked for you</p>
          <h2>Popular in the community</h2>
        </div>
        <button type="button" className="buyer-text-button" onClick={() => onSection('browse')}>
          View all <ChevronRight size={16} />
        </button>
      </div>

      <div className="buyer-product-row">
        {products.slice(0, 3).map((product) => (
          <MiniProduct key={product.id} product={product} onSelect={onSelect} />
        ))}
      </div>

      {latestOrder && (
        <>
          <div className="buyer-section-heading recent-heading">
            <div>
              <p className="buyer-kicker">Recent activity</p>
              <h2>Latest order</h2>
            </div>
            <button type="button" className="buyer-text-button" onClick={() => onSection('orders')}>
              View orders <ChevronRight size={16} />
            </button>
          </div>
          <button type="button" className="recent-order" style={{ width: '100%', textAlign: 'left' }} onClick={() => onSection('orders')}>
            <span className="order-icon"><Package size={20} /></span>
            <div>
              <strong>Order #{latestOrder.id.slice(0, 8).toUpperCase()}</strong>
              <p>{latestOrder.product_name || 'Product order'}</p>
            </div>
            <span className="order-status">{latestOrder.status}</span>
            <ChevronRight size={18} />
          </button>
        </>
      )}
    </div>
  )
}

function MiniProduct({ product, onSelect }) {
  return (
    <button type="button" className="mini-product" onClick={() => onSelect(product)}>
      <ProductImage src={product.imageUrl} alt={product.name} category={product.category} iconSize={20} />
      <span>
        <small>{product.category}</small>
        <strong>{product.name}</strong>
        <b>{formatPrice(product.price)}</b>
      </span>
      <ArrowRight size={16} />
    </button>
  )
}

function Browse({
  products,
  query,
  setQuery,
  selectedCategory,
  setSelectedCategory,
  sortBy,
  setSortBy,
  savedProducts,
  onToggleSaved,
  onSelect,
  onAddToCart,
  cart,
}) {
  return (
    <div className="buyer-content">
      <div className="browse-toolbar">
        <div>
          <p className="buyer-kicker">The marketplace</p>
          <h2>Find something useful.</h2>
        </div>
        <label className="buyer-search">
          <Search size={17} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search products or businesses" />
        </label>
      </div>

      <div className="filter-row" style={{ paddingBottom: 18 }}>
        {CATEGORIES.map(({ name, icon: Icon }) => (
          <button
            type="button"
            key={name}
            className={selectedCategory === name ? 'filter active' : 'filter'}
            onClick={() => setSelectedCategory(name)}
          >
            <Icon size={13} /> {name}
          </button>
        ))}
      </div>

      <div className="browse-meta">
        <span>{products.length} {products.length === 1 ? 'product' : 'products'} available</span>
        <select value={sortBy} onChange={(event) => setSortBy(event.target.value)} aria-label="Sort products">
          <option value="recommended">Recommended</option>
          <option value="newest">Newest first</option>
          <option value="price-asc">Price: low to high</option>
          <option value="price-desc">Price: high to low</option>
        </select>
      </div>

      {products.length ? (
        <div className="buyer-product-grid">
          {products.map((product) => {
            const isSaved = savedProducts.includes(product.id)
            const inCart = cart.some((item) => item.id === product.id)
            return (
              <article className="buyer-product-card" key={product.id}>
                <button type="button" className="buyer-product-image" onClick={() => onSelect(product)}>
                  <ProductImage src={product.imageUrl} alt={product.name} category={product.category} iconSize={30} />
                  {product.business?.verified && (
                    <span><BadgeCheck size={13} /> Verified</span>
                  )}
                </button>
                <div className="buyer-product-copy">
                  <div className="product-line">
                    <small>{product.category}</small>
                    <button
                      type="button"
                      className={isSaved ? 'saved' : ''}
                      onClick={() => onToggleSaved(product.id)}
                      aria-label={isSaved ? `Remove ${product.name} from saved` : `Save ${product.name}`}
                    >
                      <Heart size={17} fill={isSaved ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <button type="button" className="product-name" onClick={() => onSelect(product)}>{product.name}</button>
                  <p>{product.description}</p>
                  <div className="buyer-product-footer">
                    <div>
                      <strong>{formatPrice(product.price)}</strong>
                      <small>{product.business?.businessName}</small>
                    </div>
                    <button
                      type="button"
                      className={`add-to-cart ${inCart ? 'added' : ''}`}
                      onClick={() => onAddToCart(product)}
                      aria-label={`Add ${product.name} to cart`}
                      title={inCart ? 'Add another to cart' : 'Add to cart'}
                    >
                      {inCart ? <Check size={16} /> : <ShoppingBag size={16} />}
                    </button>
                  </div>
                  <small className="product-location"><MapPin size={12} /> {product.business?.location || 'Zambia'}</small>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="dashboard-empty">
          <Package size={32} />
          <h3>No matching products found.</h3>
          <p>Try clearing your search or switching category filters.</p>
          <button
            type="button"
            className="buyer-primary"
            onClick={() => { setQuery(''); setSelectedCategory('All Categories') }}
          >
            Reset filters
          </button>
        </div>
      )}
    </div>
  )
}

function Orders({ cart, cartTotal, orders, dataLoading, onUpdateQty, onRemove, onBrowse, onCheckout }) {
  const [tab, setTab] = useState('cart')
  const [checkoutBusy, setCheckoutBusy] = useState(false)
  const [orderNotice, setOrderNotice] = useState({ type: '', message: '' })

  const activeOrders = orders.filter((order) => !['delivered', 'cancelled'].includes(String(order.status).toLowerCase()))
  const pastOrders = orders.filter((order) => ['delivered', 'cancelled'].includes(String(order.status).toLowerCase()))
  const cartItemCount = cart.reduce((sum, item) => sum + (item.quantity || 1), 0)

  const submitOrder = async () => {
    setCheckoutBusy(true)
    setOrderNotice({ type: '', message: '' })
    const result = await onCheckout()
    setCheckoutBusy(false)
    if (result?.success) {
      setOrderNotice({ type: 'success', message: result.message || 'Order placed successfully.' })
      setTab('active')
    } else {
      setOrderNotice({ type: 'error', message: result?.message || 'Unable to place order right now.' })
    }
  }

  const visibleOrders = tab === 'past' ? pastOrders : activeOrders

  return (
    <div className="buyer-content">
      <div className="buyer-section-heading">
        <div>
          <p className="buyer-kicker">Your purchases</p>
          <h2>Cart and orders</h2>
        </div>
        <button type="button" className="buyer-primary compact" onClick={onBrowse}>
          <Search size={16} /> Continue shopping
        </button>
      </div>

      {orderNotice.message && (
        <div className={orderNotice.type === 'error' ? 'auth-status error' : 'auth-status success'} style={{ marginBottom: 18, maxWidth: 720 }}>
          {orderNotice.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{orderNotice.message}</span>
        </div>
      )}

      <div className="order-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'cart'} className={tab === 'cart' ? 'active' : ''} onClick={() => setTab('cart')}>
          Cart <b>{cartItemCount}</b>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'active'} className={tab === 'active' ? 'active' : ''} onClick={() => setTab('active')}>
          Active orders <b>{dataLoading ? '...' : activeOrders.length}</b>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'past'} className={tab === 'past' ? 'active' : ''} onClick={() => setTab('past')}>
          Past orders <b>{dataLoading ? '...' : pastOrders.length}</b>
        </button>
      </div>

      {tab === 'cart' ? (
        <div className="cart-panel">
          {cart.length ? (
            <>
              {cart.map((product) => {
                const qty = product.quantity || 1
                return (
                  <div className="dashboard-cart-item" key={product.id}>
                    <ProductImage src={product.imageUrl} alt={product.name} category={product.category} iconSize={20} />
                    <div>
                      <small>{product.business?.businessName || 'Local seller'}</small>
                      <strong>{product.name}</strong>
                      <b>{formatPrice(parsePrice(product.price) * qty)}</b>
                    </div>
                    <div className="qty-stepper">
                      <button type="button" onClick={() => onUpdateQty(product.id, qty - 1)} aria-label={`Decrease quantity of ${product.name}`}>
                        <Minus size={13} />
                      </button>
                      <span>{qty}</span>
                      <button type="button" onClick={() => onUpdateQty(product.id, qty + 1)} aria-label={`Increase quantity of ${product.name}`}>
                        <Plus size={13} />
                      </button>
                    </div>
                    <button type="button" onClick={() => onRemove(product.id)} aria-label={`Remove ${product.name}`}>
                      <X size={16} />
                    </button>
                  </div>
                )
              })}
              <div className="cart-panel-total">
                <span>Estimated total ({cartItemCount} {cartItemCount === 1 ? 'item' : 'items'})</span>
                <strong>{formatPrice(cartTotal)}</strong>
              </div>
              <button type="button" className="buyer-primary checkout" onClick={submitOrder} disabled={checkoutBusy}>
                {checkoutBusy ? 'Placing order...' : 'Place order'} <ArrowRight size={16} />
              </button>
            </>
          ) : (
            <div className="dashboard-empty">
              <ShoppingBag size={32} />
              <h3>Your cart is ready for something good.</h3>
              <p>Browse local products and add your first item.</p>
              <button type="button" className="buyer-primary" onClick={onBrowse}>
                Browse products <ArrowRight size={16} />
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          <h2 className="subheading">{tab === 'past' ? 'Completed and cancelled orders' : 'Active orders'}</h2>
          {visibleOrders.length ? (
            <div className="order-history">
              {visibleOrders.map((order) => {
                const statusMeta = getOrderStatusMeta(order.status)
                const StatusIcon = statusMeta.icon
                return (
                  <div key={order.id}>
                    <span className="order-icon"><Package size={18} /></span>
                    <p>
                      <strong>#{order.id.slice(0, 8).toUpperCase()}</strong>
                      <small>{order.product_name || 'Product order'} · {formatPrice(order.price)} · {new Date(order.created_at).toLocaleDateString()}</small>
                    </p>
                    <b className={statusMeta.tone} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <StatusIcon size={14} /> {statusMeta.label}
                    </b>
                    <ChevronRight size={17} />
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="dashboard-empty">
              <Package size={32} />
              <h3>{tab === 'past' ? 'No past orders yet.' : 'No active orders right now.'}</h3>
              <p>Your purchases and delivery updates will appear here.</p>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Profile({ profile, setProfile }) {
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState({ type: '', message: '' })

  const saveProfile = async (event) => {
    event.preventDefault()
    if (!supabase) {
      setStatus({ type: 'error', message: 'Supabase is not configured.' })
      return
    }
    setSaving(true)
    setStatus({ type: '', message: '' })
    const { error } = await supabase
      .from('profiles')
      .update({ full_name: profile.name, location: profile.location })
      .eq('email', profile.email)
    setSaving(false)
    if (error) {
      setStatus({ type: 'error', message: error.message })
    } else {
      setStatus({ type: 'success', message: 'Your profile details were updated.' })
    }
  }

  return (
    <div className="buyer-content">
      <div className="buyer-section-heading">
        <div>
          <p className="buyer-kicker">Your account</p>
          <h2>Profile and preferences</h2>
        </div>
      </div>

      <div className="profile-layout">
        <div className="profile-summary">
          <span className="profile-avatar">{initials(profile.name)}</span>
          <h3>{profile.name}</h3>
          <p>{profile.email}</p>
          <span className="verified-profile"><BadgeCheck size={14} /> Verified account</span>
        </div>
        <form className="profile-form" onSubmit={saveProfile}>
          <label>
            <span>Full name</span>
            <div className="profile-input">
              <UserRound size={16} />
              <input value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} required />
            </div>
          </label>
          <label>
            <span>Email address</span>
            <div className="profile-input">
              <Mail size={16} />
              <input type="email" value={profile.email} readOnly />
            </div>
          </label>
          <label>
            <span>Delivery location</span>
            <div className="profile-input">
              <MapPin size={16} />
              <input value={profile.location} onChange={(event) => setProfile({ ...profile, location: event.target.value })} />
            </div>
          </label>
          {status.message && (
            <p className={status.type === 'error' ? 'auth-status error' : 'auth-status success'}>
              {status.type === 'error' ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
              <span>{status.message}</span>
            </p>
          )}
          <button className="buyer-primary" type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save changes'} <ArrowRight size={16} />
          </button>
        </form>
      </div>
    </div>
  )
}

function ProductDetails({ product, saved, inCart, notice, onToggleSaved, onAddToCart, onMessage, onClose }) {
  return (
    <div className="product-detail-backdrop" onClick={onClose}>
      <article className="product-detail" onClick={(event) => event.stopPropagation()}>
        <button type="button" className="detail-close" onClick={onClose} aria-label="Close product details">
          <X size={19} />
        </button>
        <ProductImage
          src={product.imageUrl}
          alt={product.name}
          category={product.category}
          iconSize={48}
          placeholderClassName="detail-image-placeholder"
        />
        <div className="detail-copy">
          <small>{product.category}</small>
          <h2>{product.name}</h2>
          <div className="detail-business">
            <span className="conversation-avatar">{initials(product.business?.businessName || 'JV')}</span>
            <div>
              <strong>{product.business?.businessName || 'Local seller'}</strong>
              {product.business?.verified && <span><BadgeCheck size={13} /> Verified local business</span>}
            </div>
          </div>
          <p>{product.description}</p>
          <span className="detail-location"><MapPin size={14} /> {product.business?.location || 'Zambia'}</span>
          <strong className="detail-price">{formatPrice(product.price)}</strong>
          <div className="detail-actions">
            <button type="button" className="buyer-primary" onClick={() => onAddToCart(product)}>
              {inCart ? <Check size={16} /> : <ShoppingBag size={16} />}
              {inCart ? 'Add another to cart' : 'Add to cart'}
            </button>
            <button type="button" className={saved ? 'detail-save saved' : 'detail-save'} onClick={() => onToggleSaved(product.id)}>
              <Heart size={17} fill={saved ? 'currentColor' : 'none'} /> {saved ? 'Saved' : 'Save item'}
            </button>
          </div>
          <button type="button" className="detail-message" onClick={() => onMessage(product)}>
            <MessageCircle size={16} /> Message this business
          </button>
          {notice && (
            <p className="auth-status error" style={{ marginTop: 10 }}>
              <AlertCircle size={14} /> <span>{notice}</span>
            </p>
          )}
        </div>
      </article>
    </div>
  )
}

export default BuyerDashboard
