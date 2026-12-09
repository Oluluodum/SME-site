import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Bell,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Moon,
  Package,
  Pencil,
  Phone,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  Store,
  Sun,
  Tag,
  Trash2,
  Truck,
  UploadCloud,
  UserRound,
  X,
  XCircle,
} from 'lucide-react'
import BrandLogo from './components/BrandLogo.jsx'
import ChatWorkspace from './components/ChatWorkspace.jsx'
import ProductImage from './components/ProductImage.jsx'
import { PRODUCT_CATEGORIES, formatPrice, initials, parsePrice } from './constants/marketplace'
import { fetchParticipantNames, fetchUserMessages } from './lib/messaging'
import { supabase } from './lib/supabase'
import './buyer-dashboard.css'

const navItems = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'products', label: 'My Products', icon: Store },
  { id: 'add-product', label: 'Add Product', icon: Plus },
  { id: 'orders', label: 'Orders', icon: ShoppingBag },
  { id: 'customers', label: 'Customers', icon: UserRound },
  { id: 'messages', label: 'Messages', icon: MessageCircle },
  { id: 'profile', label: 'Business Profile', icon: Settings },
]

function SellerDashboard({
  products,
  profileData,
  userId,
  darkMode,
  onToggleTheme,
  onNavigate,
  onCreateProduct,
  onUpdateProduct,
  onUpdateProductStatus,
  onDeleteProduct,
  onUpdateProfile,
}) {
  const [activeSection, setActiveSection] = useState('overview')
  const [query, setQuery] = useState('')
  const [sellerOrders, setSellerOrders] = useState([])
  const [ordersLoading, setOrdersLoading] = useState(Boolean(supabase && userId))
  const [messages, setMessages] = useState([])
  const [messagesLoading, setMessagesLoading] = useState(Boolean(supabase && userId))
  const [messagesError, setMessagesError] = useState('')
  const [messageTarget, setMessageTarget] = useState(null)
  const namesMapRef = useRef(new Map())

  const businessProducts = useMemo(
    () => products.filter((product) => product.business?.id === userId || product.seller_id === userId || (profileData?.businessName && product.business?.businessName === profileData.businessName)),
    [products, userId, profileData],
  )

  useEffect(() => {
    if (!supabase || !userId) return undefined
    let mounted = true

    const loadOrders = async () => {
      const { data, error } = await supabase
        .from('orders')
        .select('id, buyer_id, seller_id, product_id, product_name, price, status, created_at')
        .eq('seller_id', userId)
        .order('created_at', { ascending: false })

      if (!mounted) return
      if (error || !data) {
        setSellerOrders([])
        setOrdersLoading(false)
        return
      }

      const buyerIds = [...new Set(data.map((order) => order.buyer_id).filter(Boolean))]
      const buyerProfiles = buyerIds.length
        ? await supabase.from('profiles').select('id, full_name, email, location').in('id', buyerIds)
        : { data: [] }

      if (!mounted) return
      const buyerMap = new Map((buyerProfiles.data || []).map((buyer) => [buyer.id, buyer]))
      setSellerOrders(
        data.map((order) => ({
          ...order,
          buyerName: buyerMap.get(order.buyer_id)?.full_name || buyerMap.get(order.buyer_id)?.email || 'Marketplace Buyer',
          buyerEmail: buyerMap.get(order.buyer_id)?.email || '',
          buyerLocation: buyerMap.get(order.buyer_id)?.location || 'Zambia',
        })),
      )
      setOrdersLoading(false)
    }

    const loadMessages = async () => {
      const result = await fetchUserMessages(userId)
      if (!mounted) return
      namesMapRef.current = result.names
      setMessages(result.messages)
      setMessagesError(result.error ? `Could not load messages: ${result.error.message}` : '')
      setMessagesLoading(false)
    }

    loadOrders()
    loadMessages()
    return () => { mounted = false }
  }, [userId])

  useEffect(() => {
    if (!supabase || !userId) return undefined
    const channel = supabase
      .channel(`seller-messages-${userId}`)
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
          resolvedName = fetched.get(otherId) || 'Customer'
          namesMapRef.current.set(otherId, resolvedName)
        }

        setMessages((current) => {
          const nextMessage = {
            ...record,
            participantId: otherId,
            participantName: resolvedName || 'Customer',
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

  const openCustomerChat = ({ participantId, participantName, productId = null, productName = 'Order enquiry' }) => {
    if (!participantId || participantId === userId) return
    namesMapRef.current.set(participantId, participantName || 'Customer')
    setMessageTarget({
      participantId,
      participantName: participantName || 'Customer',
      productId,
      productName,
    })
    setActiveSection('messages')
  }

  const handleUpdateOrderStatus = async (orderId, nextStatus) => {
    if (!supabase || !userId) return { success: false, message: 'Sign in to update orders.' }
    const { error } = await supabase
      .from('orders')
      .update({ status: nextStatus })
      .eq('id', orderId)
      .eq('seller_id', userId)

    if (error) return { success: false, message: error.message }
    setSellerOrders((current) => current.map((order) => (order.id === orderId ? { ...order, status: nextStatus } : order)))
    return { success: true, message: `Order updated to ${nextStatus}.` }
  }

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut()
    onNavigate('login')
  }

  const openOrdersCount = sellerOrders.filter((order) => !['delivered', 'cancelled'].includes(String(order.status).toLowerCase())).length
  const unreadMessagesCount = messages.filter((message) => message.receiver_id === userId && !message.is_read).length

  return (
    <main className="buyer-dashboard">
      <aside className="buyer-sidebar">
        <a className="buyer-brand" href="#dashboard" onClick={(event) => { event.preventDefault(); setActiveSection('overview') }}>
          <BrandLogo variant="sidebar" />
        </a>
        <div className="buyer-profile-mini">
          <span className="avatar">{initials(profileData?.businessName || profileData?.name || 'Business')}</span>
          <div>
            <strong>{profileData?.businessName || profileData?.name || 'Business account'}</strong>
            <small>Seller workspace</small>
          </div>
          <button type="button" aria-label="Business settings" onClick={() => setActiveSection('profile')}><Settings size={16} /></button>
        </div>

        <nav className="buyer-nav" aria-label="Business dashboard navigation">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              className={activeSection === id ? 'buyer-nav-item active' : 'buyer-nav-item'}
              key={id}
              onClick={() => setActiveSection(id)}
            >
              <Icon size={18} />
              <span>{label}</span>
              {id === 'orders' && openOrdersCount > 0 && <b>{openOrdersCount}</b>}
              {id === 'messages' && unreadMessagesCount > 0 && <b>{unreadMessagesCount}</b>}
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
            <p className="buyer-kicker">Business space</p>
            <h1>{activeSection === 'overview' ? `Welcome, ${profileData?.businessName || profileData?.name}.` : navItems.find((item) => item.id === activeSection)?.label}</h1>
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
            <button type="button" className="buyer-icon-button" aria-label="Messages" onClick={() => setActiveSection('messages')}>
              <Bell size={19} />
              {unreadMessagesCount > 0 && <span>{unreadMessagesCount}</span>}
            </button>
            <button type="button" className="buyer-cart-link" onClick={() => setActiveSection('products')}>
              <Package size={18} /><span>{businessProducts.length} listings</span>
            </button>
            <button className="dashboard-signout" type="button" onClick={signOut}>
              <LogOut size={16} /><span>Sign out</span>
            </button>
            <span className="buyer-avatar avatar">{initials(profileData?.businessName || profileData?.name || 'Business')}</span>
          </div>
        </header>

        {activeSection === 'overview' && (
          <SellerOverview
            products={businessProducts}
            orders={sellerOrders}
            ordersLoading={ordersLoading}
            businessName={profileData?.businessName || profileData?.name}
            onSection={setActiveSection}
          />
        )}
        {activeSection === 'products' && (
          <SellerProducts
            products={businessProducts}
            query={query}
            setQuery={setQuery}
            onUpdateProduct={onUpdateProduct}
            onUpdateProductStatus={onUpdateProductStatus}
            onDeleteProduct={onDeleteProduct}
          />
        )}
        {activeSection === 'add-product' && <AddProduct onCreateProduct={onCreateProduct} onDone={() => setActiveSection('products')} />}
        {activeSection === 'orders' && (
          <SellerOrders
            orders={sellerOrders}
            loading={ordersLoading}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onMessageBuyer={(order) => openCustomerChat({
              participantId: order.buyer_id,
              participantName: order.buyerName,
              productId: order.product_id,
              productName: order.product_name,
            })}
          />
        )}
        {activeSection === 'customers' && (
          <SellerCustomers
            orders={sellerOrders}
            loading={ordersLoading}
            onMessageCustomer={(customer) => openCustomerChat({
              participantId: customer.id,
              participantName: customer.name,
              productName: 'Customer enquiry',
            })}
          />
        )}
        {activeSection === 'messages' && (
          <ChatWorkspace
            userId={userId}
            messages={messages}
            setMessages={setMessages}
            namesMapRef={namesMapRef}
            loading={messagesLoading}
            errorMessage={messagesError}
            pendingTarget={messageTarget}
            onClearPendingTarget={() => setMessageTarget(null)}
            kicker="Inbox"
            emptyTitle="No business messages yet."
            emptyDescription="Customer conversations will appear here."
            roleSubtitle="Customer enquiry"
          />
        )}
        {activeSection === 'profile' && <SellerProfile key={profileData?.email || 'seller'} profile={profileData} onUpdateProfile={onUpdateProfile} />}
      </section>
    </main>
  )
}

function SellerOverview({ products, orders, ordersLoading, businessName, onSection }) {
  const orderRevenue = orders
    .filter((order) => String(order.status).toLowerCase() !== 'cancelled')
    .reduce((sum, order) => sum + parsePrice(order.price), 0)
  const catalogValue = products.reduce((sum, product) => sum + parsePrice(product.price), 0)

  return (
    <div className="buyer-content">
      <div className="buyer-welcome">
        <div>
          <span className="buyer-kicker">Your seller workspace</span>
          <h2>Manage your business from one place.</h2>
          <p>Track products, respond to orders, and keep your storefront growing.</p>
          <button type="button" className="buyer-primary" onClick={() => onSection('add-product')}>
            Add product <ArrowRight size={16} />
          </button>
        </div>
        <div className="welcome-art"><BriefcaseBusiness size={72} /></div>
      </div>

      <div className="buyer-stats">
        <div>
          <span>Listed products</span>
          <strong>{products.length}</strong>
          <small>{businessName || 'Your store'}</small>
        </div>
        <div>
          <span>Order revenue</span>
          <strong>{ordersLoading ? '...' : formatPrice(orderRevenue)}</strong>
          <small>{orders.length ? `${orders.length} total orders` : `Catalog value: ${formatPrice(catalogValue)}`}</small>
        </div>
        <div>
          <span>Incoming orders</span>
          <strong>{ordersLoading ? '...' : orders.length}</strong>
          <small>{orders.filter((o) => !['delivered', 'cancelled'].includes(String(o.status).toLowerCase())).length} open</small>
        </div>
      </div>

      <div className="buyer-section-heading">
        <div>
          <p className="buyer-kicker">Your storefront</p>
          <h2>Products on sale</h2>
        </div>
        <button type="button" className="buyer-text-button" onClick={() => onSection('products')}>
          View all <ChevronRight size={16} />
        </button>
      </div>

      <div className="buyer-product-row">
        {products.length ? (
          products.slice(0, 3).map((product) => (
            <button type="button" className="mini-product" key={product.id} onClick={() => onSection('products')}>
              <ProductImage src={product.imageUrl} alt={product.name} category={product.category} iconSize={20} />
              <span>
                <small>{product.category}</small>
                <strong>{product.name}</strong>
                <b>{formatPrice(product.price)}</b>
              </span>
              <ArrowRight size={16} />
            </button>
          ))
        ) : (
          <div className="dashboard-empty" style={{ gridColumn: '1 / -1' }}>
            <Store size={32} />
            <h3>No products yet.</h3>
            <p>Add your first item to start selling.</p>
          </div>
        )}
      </div>
    </div>
  )
}

function SellerProducts({ products, query, setQuery, onUpdateProduct, onUpdateProductStatus, onDeleteProduct }) {
  const [feedback, setFeedback] = useState({ type: '', message: '' })
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [editingProduct, setEditingProduct] = useState(null)
  const [editForm, setEditForm] = useState({ name: '', category: 'Electronics', price: '', description: '' })
  const [savingEdit, setSavingEdit] = useState(false)

  const filteredProducts = useMemo(
    () => products.filter((product) => `${product.name} ${product.category}`.toLowerCase().includes(query.toLowerCase())),
    [products, query],
  )

  const handleStatusToggle = async (productId, currentStatus) => {
    setFeedback({ type: '', message: '' })
    const nextStatus = currentStatus === 'sold_out' ? 'available' : 'sold_out'
    const result = await onUpdateProductStatus(productId, nextStatus)
    setFeedback({
      type: result?.success ? 'success' : 'error',
      message: result?.message || 'Unable to update product status.',
    })
  }

  const handleDelete = async (productId) => {
    setFeedback({ type: '', message: '' })
    const result = await onDeleteProduct(productId)
    setConfirmDeleteId(null)
    setFeedback({
      type: result?.success ? 'success' : 'error',
      message: result?.message || 'Unable to remove this product.',
    })
  }

  const openEditor = (product) => {
    setEditingProduct(product)
    setEditForm({
      name: product.name || '',
      category: product.category || 'Electronics',
      price: String(parsePrice(product.price) || ''),
      description: product.description || '',
    })
  }

  const saveEdit = async (event) => {
    event.preventDefault()
    if (!editingProduct || !onUpdateProduct) return
    setSavingEdit(true)
    const result = await onUpdateProduct(editingProduct.id, editForm)
    setSavingEdit(false)
    if (result?.success) {
      setEditingProduct(null)
      setFeedback({ type: 'success', message: result.message || 'Product updated.' })
    } else {
      setFeedback({ type: 'error', message: result?.message || 'Unable to update product.' })
    }
  }

  return (
    <div className="buyer-content">
      <div className="browse-toolbar">
        <div>
          <p className="buyer-kicker">Inventory</p>
          <h2>My products</h2>
        </div>
        <label className="buyer-search">
          <Search size={17} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search your products" />
        </label>
      </div>

      {feedback.message && (
        <div className={feedback.type === 'error' ? 'auth-status error' : 'auth-status success'} style={{ marginBottom: 18 }}>
          {feedback.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="buyer-product-grid">
        {filteredProducts.length ? (
          filteredProducts.map((product) => (
            <article className="buyer-product-card" key={product.id}>
              <div className="buyer-product-image">
                <ProductImage src={product.imageUrl} alt={product.name} category={product.category} iconSize={30} />
                {product.business?.verified && <span><BadgeCheck size={13} /> Verified</span>}
              </div>
              <div className="buyer-product-copy">
                <div className="product-line"><small>{product.category}</small></div>
                <div className="product-name">{product.name}</div>
                <p>{product.description}</p>
                <div className="buyer-product-footer">
                  <div>
                    <strong>{formatPrice(product.price)}</strong>
                    <small>{product.status === 'sold_out' ? 'Sold out' : 'Available'}</small>
                  </div>
                  <button
                    type="button"
                    className="add-to-cart"
                    aria-label={`Edit ${product.name}`}
                    onClick={() => openEditor(product)}
                    title="Edit product"
                  >
                    <Pencil size={15} />
                  </button>
                </div>

                {confirmDeleteId === product.id ? (
                  <div className="detail-actions" style={{ marginTop: 12 }}>
                    <button className="buyer-primary compact" type="button" onClick={() => handleDelete(product.id)}>
                      <Trash2 size={14} /> Confirm delete
                    </button>
                    <button className="detail-save" type="button" onClick={() => setConfirmDeleteId(null)}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="detail-actions" style={{ marginTop: 12 }}>
                    <button className="buyer-primary compact" type="button" onClick={() => handleStatusToggle(product.id, product.status)}>
                      {product.status === 'sold_out' ? 'Mark available' : 'Mark sold out'}
                    </button>
                    <button className="detail-save" type="button" onClick={() => setConfirmDeleteId(product.id)}>
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))
        ) : (
          <div className="dashboard-empty" style={{ gridColumn: '1 / -1' }}>
            <Package size={32} />
            <h3>No products match your search.</h3>
            <p>Use the add product view to list your first item.</p>
          </div>
        )}
      </div>

      {editingProduct && (
        <div className="product-detail-backdrop" onClick={() => setEditingProduct(null)}>
          <div className="edit-modal" onClick={(event) => event.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <p className="buyer-kicker">Edit listing</p>
                <h2 style={{ margin: 0, fontSize: '1.35rem' }}>{editingProduct.name}</h2>
              </div>
              <button type="button" className="detail-close" style={{ position: 'static' }} onClick={() => setEditingProduct(null)} aria-label="Close editor">
                <X size={18} />
              </button>
            </div>
            <form className="profile-form" style={{ padding: 0 }} onSubmit={saveEdit}>
              <label>
                <span>Product name</span>
                <input value={editForm.name} onChange={(event) => setEditForm({ ...editForm, name: event.target.value })} required />
              </label>
              <div className="form-row">
                <label>
                  <span>Category</span>
                  <select value={editForm.category} onChange={(event) => setEditForm({ ...editForm, category: event.target.value })} style={{ minHeight: 42, border: '1px solid var(--line)', padding: '0 10px', background: 'var(--white)', color: 'var(--ink)' }}>
                    {PRODUCT_CATEGORIES.map((cat) => <option key={cat}>{cat}</option>)}
                  </select>
                </label>
                <label>
                  <span>Price (ZMW)</span>
                  <input type="number" min="0" value={editForm.price} onChange={(event) => setEditForm({ ...editForm, price: event.target.value })} required />
                </label>
              </div>
              <label>
                <span>Description</span>
                <textarea
                  value={editForm.description}
                  onChange={(event) => setEditForm({ ...editForm, description: event.target.value })}
                  style={{ minHeight: 90, border: '1px solid var(--line)', padding: 11, background: 'var(--white)', color: 'var(--ink)', font: 'inherit', fontSize: '.78rem' }}
                  required
                />
              </label>
              <button className="buyer-primary" type="submit" disabled={savingEdit}>
                {savingEdit ? 'Saving...' : 'Save product'} <Check size={16} />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

function AddProduct({ onCreateProduct, onDone }) {
  const [form, setForm] = useState({ name: '', category: 'Electronics', price: '', description: '' })
  const [status, setStatus] = useState({ type: '', message: '' })
  const [submitting, setSubmitting] = useState(false)
  const [imageFile, setImageFile] = useState(null)

  const submit = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    setStatus({ type: '', message: '' })

    const result = await onCreateProduct({
      name: form.name,
      category: form.category,
      price: form.price,
      description: form.description,
      imageFile,
    })

    if (result?.success) {
      setStatus({ type: 'success', message: result.message })
      setForm({ name: '', category: 'Electronics', price: '', description: '' })
      setImageFile(null)
      setTimeout(() => onDone?.(), 600)
    } else {
      setStatus({ type: 'error', message: result?.message || 'Something went wrong.' })
    }

    setSubmitting(false)
  }

  return (
    <div className="buyer-content">
      <div className="buyer-section-heading">
        <div>
          <p className="buyer-kicker">Create listing</p>
          <h2>Add product</h2>
        </div>
      </div>

      <div className="profile-layout" style={{ gridTemplateColumns: '1fr', maxWidth: 680 }}>
        <form className="profile-form" onSubmit={submit}>
          <label>
            <span>Product name</span>
            <div className="profile-input">
              <Package size={16} />
              <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Solar lantern" required />
            </div>
          </label>
          <div className="form-row">
            <label>
              <span>Category</span>
              <div className="profile-input">
                <Tag size={16} />
                <select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} style={{ width: '100%', minHeight: 40, border: 0, background: 'transparent', color: 'var(--ink)', outline: 0 }}>
                  {PRODUCT_CATEGORIES.map((categoryName) => (
                    <option key={categoryName}>{categoryName}</option>
                  ))}
                </select>
              </div>
            </label>
            <label>
              <span>Price (ZMW)</span>
              <input type="number" min="0" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} placeholder="500" required />
            </label>
          </div>
          <label>
            <span>Description</span>
            <textarea
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="Describe the product, materials, and benefits"
              style={{ minHeight: 92, border: '1px solid var(--line)', borderRadius: 10, padding: 12, background: 'var(--white)', color: 'var(--ink)', font: 'inherit', fontSize: '.78rem', outline: 0 }}
              required
            />
          </label>
          <label className="document-upload">
            <span>Product image</span>
            <div className="upload-box" style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}>
              <UploadCloud size={20} style={{ color: 'var(--coral)' }} />
              <input type="file" accept="image/*" onChange={(event) => setImageFile(event.target.files?.[0] || null)} />
              <small>{imageFile ? `${imageFile.name} (${Math.max(1, Math.round(imageFile.size / 1024))} KB)` : 'Upload a clear photo of your product (JPG, PNG, WebP)'}</small>
            </div>
          </label>
          {status.message && (
            <p className={status.type === 'error' ? 'auth-status error' : 'auth-status success'}>
              {status.type === 'error' ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
              <span>{status.message}</span>
            </p>
          )}
          <button className="buyer-primary" type="submit" disabled={submitting}>
            {submitting ? 'Publishing...' : 'Publish product'} <ArrowRight size={16} />
          </button>
        </form>
      </div>
    </div>
  )
}

function SellerOrders({ orders, loading, onUpdateOrderStatus, onMessageBuyer }) {
  const [tab, setTab] = useState('open')
  const [updatingId, setUpdatingId] = useState('')
  const [feedback, setFeedback] = useState({ type: '', message: '' })

  const openOrders = orders.filter((order) => !['delivered', 'cancelled'].includes(String(order.status).toLowerCase()))
  const fulfilledOrders = orders.filter((order) => String(order.status).toLowerCase() === 'delivered')
  const cancelledOrders = orders.filter((order) => String(order.status).toLowerCase() === 'cancelled')

  const displayedOrders = tab === 'fulfilled' ? fulfilledOrders : tab === 'cancelled' ? cancelledOrders : openOrders

  const changeStatus = async (orderId, nextStatus) => {
    setUpdatingId(orderId)
    setFeedback({ type: '', message: '' })
    const result = await onUpdateOrderStatus(orderId, nextStatus)
    setUpdatingId('')
    setFeedback({
      type: result?.success ? 'success' : 'error',
      message: result?.message || 'Unable to update order.',
    })
  }

  return (
    <div className="buyer-content">
      <div className="buyer-section-heading">
        <div>
          <p className="buyer-kicker">Sales</p>
          <h2>Orders</h2>
        </div>
      </div>

      {feedback.message && (
        <div className={feedback.type === 'error' ? 'auth-status error' : 'auth-status success'} style={{ marginBottom: 18, maxWidth: 780 }}>
          {feedback.type === 'error' ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="order-tabs" role="tablist">
        <button type="button" className={tab === 'open' ? 'active' : ''} onClick={() => setTab('open')}>Open <b>{openOrders.length}</b></button>
        <button type="button" className={tab === 'fulfilled' ? 'active' : ''} onClick={() => setTab('fulfilled')}>Fulfilled <b>{fulfilledOrders.length}</b></button>
        <button type="button" className={tab === 'cancelled' ? 'active' : ''} onClick={() => setTab('cancelled')}>Cancelled <b>{cancelledOrders.length}</b></button>
      </div>

      <div className="cart-panel" style={{ maxWidth: 780 }}>
        {loading ? (
          <div className="dashboard-empty">
            <Clock size={30} />
            <h3>Loading incoming orders...</h3>
          </div>
        ) : displayedOrders.length ? (
          displayedOrders.map((order) => {
            const currentStatus = String(order.status || 'pending').toLowerCase()
            return (
              <div className="dashboard-cart-item" key={order.id} style={{ gridTemplateColumns: '44px 1fr auto' }}>
                <span className="order-icon"><Package size={18} /></span>
                <div>
                  <small>#{order.id.slice(0, 8).toUpperCase()} · {order.buyerName}</small>
                  <strong>{order.product_name || 'Product order'}</strong>
                  <b>{formatPrice(order.price)} · {currentStatus}</b>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {order.buyer_id && (
                    <button
                      type="button"
                      className="detail-save"
                      style={{ minHeight: 34 }}
                      onClick={() => onMessageBuyer(order)}
                      title="Message buyer"
                    >
                      <MessageCircle size={14} /> Message
                    </button>
                  )}
                  {currentStatus === 'pending' && (
                    <button
                      type="button"
                      className="buyer-primary compact"
                      disabled={updatingId === order.id}
                      onClick={() => changeStatus(order.id, 'shipped')}
                    >
                      <Truck size={14} /> Mark shipped
                    </button>
                  )}
                  {(currentStatus === 'pending' || currentStatus === 'processing' || currentStatus === 'shipped') && (
                    <button
                      type="button"
                      className="detail-save"
                      style={{ minHeight: 34 }}
                      disabled={updatingId === order.id}
                      onClick={() => changeStatus(order.id, 'delivered')}
                    >
                      <CheckCircle2 size={14} /> Delivered
                    </button>
                  )}
                  {currentStatus === 'pending' && (
                    <button
                      type="button"
                      className="detail-save"
                      style={{ minHeight: 34 }}
                      disabled={updatingId === order.id}
                      onClick={() => changeStatus(order.id, 'cancelled')}
                      aria-label="Cancel order"
                    >
                      <XCircle size={14} />
                    </button>
                  )}
                </div>
              </div>
            )
          })
        ) : (
          <div className="dashboard-empty">
            <ShoppingBag size={32} />
            <h3>No orders in this tab.</h3>
            <p>Incoming customer orders will appear here when buyers check out.</p>
          </div>
        )}
      </div>
    </div>
  )
}

function SellerCustomers({ orders, loading, onMessageCustomer }) {
  const customers = useMemo(() => {
    const map = new Map()
    orders.forEach((order) => {
      const key = order.buyer_id || order.buyerName
      if (!key) return
      if (!map.has(key)) {
        map.set(key, {
          id: order.buyer_id || key,
          hasAccountId: Boolean(order.buyer_id),
          name: order.buyerName || 'Marketplace Buyer',
          email: order.buyerEmail || 'Verified buyer',
          location: order.buyerLocation || 'Zambia',
          ordersCount: 0,
          totalSpend: 0,
        })
      }
      const entry = map.get(key)
      entry.ordersCount += 1
      if (String(order.status).toLowerCase() !== 'cancelled') {
        entry.totalSpend += parsePrice(order.price)
      }
    })
    return [...map.values()]
  }, [orders])

  return (
    <div className="buyer-content">
      <div className="buyer-section-heading">
        <div>
          <p className="buyer-kicker">Relationships</p>
          <h2>Customers</h2>
        </div>
      </div>

      {loading ? (
        <div className="dashboard-empty">
          <UserRound size={32} />
          <h3>Loading customer history...</h3>
        </div>
      ) : customers.length ? (
        <div className="order-history" style={{ maxWidth: 780 }}>
          {customers.map((customer) => (
            <div key={customer.id} style={{ gridTemplateColumns: '42px 1fr auto auto' }}>
              <span className="conversation-avatar">{initials(customer.name)}</span>
              <p>
                <strong>{customer.name}</strong>
                <small>{customer.location} · {customer.ordersCount} {customer.ordersCount === 1 ? 'order' : 'orders'}</small>
              </p>
              <b>{formatPrice(customer.totalSpend)}</b>
              {customer.hasAccountId && (
                <button type="button" className="detail-save" style={{ minHeight: 32 }} onClick={() => onMessageCustomer(customer)}>
                  <MessageCircle size={14} /> Message
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="profile-layout" style={{ gridTemplateColumns: '1fr', maxWidth: 680 }}>
          <div className="dashboard-empty">
            <UserRound size={32} />
            <h3>No repeat buyers yet.</h3>
            <p>Customers who place orders with your store will appear here automatically.</p>
          </div>
        </div>
      )}
    </div>
  )
}

function SellerProfile({ profile, onUpdateProfile }) {
  const [form, setForm] = useState({
    name: profile?.name || '',
    businessName: profile?.businessName || '',
    email: profile?.email || '',
    location: profile?.location || '',
    phone: profile?.phone || '',
    description: profile?.description || '',
  })
  const [status, setStatus] = useState({ type: '', message: '' })
  const [saving, setSaving] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setStatus({ type: '', message: '' })

    const result = await onUpdateProfile({
      ...form,
      name: form.name,
      businessName: form.businessName,
      email: form.email,
      location: form.location,
      phone: form.phone,
      description: form.description,
    })

    if (result?.success) {
      setStatus({ type: 'success', message: result.message })
    } else {
      setStatus({ type: 'error', message: result?.message || 'Unable to save business details.' })
    }
    setSaving(false)
  }

  return (
    <div className="buyer-content">
      <div className="buyer-section-heading">
        <div>
          <p className="buyer-kicker">Brand details</p>
          <h2>Business profile</h2>
        </div>
      </div>

      <div className="profile-layout">
        <div className="profile-summary">
          <span className="profile-avatar">{initials(form.businessName || form.name || 'Business')}</span>
          <h3>{form.businessName || form.name || 'Business account'}</h3>
          <p>{form.email || 'seller@example.com'}</p>
          <span className="verified-profile">
            <BadgeCheck size={14} /> {profile?.verified ? 'Verified business' : 'Pending verification'}
          </span>
        </div>

        <form className="profile-form" onSubmit={submit}>
          <label>
            <span>Account holder name</span>
            <div className="profile-input">
              <UserRound size={16} />
              <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </div>
          </label>
          <label>
            <span>Business name</span>
            <div className="profile-input">
              <BriefcaseBusiness size={16} />
              <input value={form.businessName} onChange={(event) => setForm({ ...form, businessName: event.target.value })} />
            </div>
          </label>
          <label>
            <span>Email address</span>
            <div className="profile-input">
              <Mail size={16} />
              <input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
            </div>
          </label>
          <label>
            <span>Phone</span>
            <div className="profile-input">
              <Phone size={16} />
              <input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
            </div>
          </label>
          <label>
            <span>Location</span>
            <div className="profile-input">
              <MapPin size={16} />
              <input value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} />
            </div>
          </label>
          <label>
            <span>Business description</span>
            <textarea
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              style={{ minHeight: 84, border: '1px solid var(--line)', borderRadius: 10, padding: 11, background: 'var(--white)', color: 'var(--ink)', font: 'inherit', fontSize: '.78rem', outline: 0 }}
            />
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

export default SellerDashboard
