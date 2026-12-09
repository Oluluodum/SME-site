import { useState } from 'react'
import {
  ArrowLeft,
  BadgeCheck,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Filter,
  LayoutDashboard,
  LogOut,
  MapPin,
  Moon,
  Package,
  Search,
  ShieldCheck,
  Store,
  Sun,
  Users,
  XCircle,
} from 'lucide-react'
import BrandLogo from './components/BrandLogo.jsx'
import { formatPrice, initials } from './constants/marketplace'
import './admin-dashboard.css'

const TABS = [
  { id: 'Dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'Users', label: 'Users', icon: Users },
  { id: 'Businesses', label: 'Businesses', icon: Building2 },
  { id: 'Products', label: 'Products', icon: Package },
  { id: 'Reports', label: 'Reports', icon: BarChart3 },
]

function AdminDashboard({
  user,
  profile,
  products,
  applications = [],
  stats = {},
  onNavigate,
  onApproveSeller,
  onRejectSeller,
  onDownloadDocument,
  onSignOut,
}) {
  const [activeTab, setActiveTab] = useState('Dashboard')
  const [adminTheme, setAdminTheme] = useState(() => localStorage.getItem('sme-theme') || 'dark')
  const [searchText, setSearchText] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [busySellerId, setBusySellerId] = useState('')
  const [feedback, setFeedback] = useState({ type: '', message: '' })

  const isBusinessProfile = (entry = {}) => {
    const role = (entry.role || 'customer').toString().toLowerCase()
    return role === 'seller' || role === 'business' || !!entry.business_name || !!entry.business_type || !!entry.documents_url || !!entry.registration_number
  }

  const businessAccounts = Array.isArray(applications)
    ? applications.filter((entry) => isBusinessProfile(entry))
    : []
  const userAccounts = Array.isArray(applications)
    ? applications.filter((entry) => !isBusinessProfile(entry))
    : []
  const pendingApplications = businessAccounts.filter((entry) => !entry.verified && entry.documents_url)

  const filterList = (list) => {
    const normalized = searchText.trim().toLowerCase()
    return list.filter((entry) => {
      const matchesSearch = !normalized || JSON.stringify(entry).toLowerCase().includes(normalized)
      const matchesStatus = statusFilter === 'all'
        || (statusFilter === 'verified' && entry.verified)
        || (statusFilter === 'pending' && !entry.verified)
        || (statusFilter === 'active' && (entry.role === 'seller' || entry.role === 'business' || entry.business_name))
      return matchesSearch && matchesStatus
    })
  }

  const userTableRows = filterList(userAccounts)
  const businessTableRows = filterList(businessAccounts)

  const adminProducts = (Array.isArray(products) ? products : []).map((product, index) => ({
    id: product.id || index,
    name: product.name || `Product ${index + 1}`,
    category: product.category || 'General',
    seller: product.business?.businessName || 'Unassigned',
    status: product.status || 'available',
    price: formatPrice(product.price),
  }))

  const filteredProducts = adminProducts.filter((item) => {
    const normalized = searchText.trim().toLowerCase()
    return !normalized || `${item.name} ${item.seller} ${item.category}`.toLowerCase().includes(normalized)
  })

  const reports = [
    {
      title: 'Pending seller reviews',
      value: typeof stats.pendingReviews === 'number' ? `${stats.pendingReviews}` : '0',
      trend: 'Awaiting document check',
      icon: Clock,
    },
    {
      title: 'Verified businesses',
      value: typeof stats.activeBusinesses === 'number' ? String(stats.activeBusinesses) : '0',
      trend: 'Active on marketplace',
      icon: Building2,
    },
    {
      title: 'Live products',
      value: typeof stats.liveProducts === 'number' ? String(stats.liveProducts) : '0',
      trend: 'Available listings',
      icon: Package,
    },
    {
      title: 'Marketplace revenue',
      value: typeof stats.monthlyRevenue === 'string' && stats.monthlyRevenue ? stats.monthlyRevenue : 'ZMW 0',
      trend: 'Recorded order volume',
      icon: BarChart3,
    },
  ]

  const runSellerAction = async (actionFn, sellerId, successMsg) => {
    if (!actionFn || !sellerId) return
    setBusySellerId(sellerId)
    setFeedback({ type: '', message: '' })
    try {
      await actionFn(sellerId)
      setFeedback({ type: 'success', message: successMsg })
    } catch (error) {
      setFeedback({ type: 'error', message: error?.message || 'Action could not be completed.' })
    } finally {
      setBusySellerId('')
    }
  }

  const exportCsvReport = () => {
    const rows = [
      ['Type', 'Name', 'Category/Role', 'Location', 'Status'],
      ...businessAccounts.map((b) => ['Business', b.business_name || b.full_name || 'Unknown', b.business_type || 'Business', b.location || 'N/A', b.verified ? 'Verified' : 'Pending']),
      ...adminProducts.map((p) => ['Product', p.name, p.category, p.seller, p.status]),
    ]
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `javenza-report-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
    setFeedback({ type: 'success', message: 'Marketplace report exported as CSV.' })
  }

  const renderTabContent = () => {
    switch (activeTab) {
      case 'Users':
        return (
          <div className="admin-card">
            <div className="admin-toolbar">
              <h3>User directory ({userTableRows.length})</h3>
              <div className="admin-filters">
                <label className="admin-input-wrap">
                  <Search size={15} />
                  <input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Search users..." />
                </label>
                <select className="admin-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                  <option value="all">All statuses</option>
                  <option value="verified">Active</option>
                  <option value="pending">Standard</option>
                </select>
              </div>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Role</th>
                    <th>Email</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {userTableRows.length ? userTableRows.map((entry) => (
                    <tr key={entry.id || entry.email}>
                      <td><strong>{entry.full_name || entry.email || 'User account'}</strong></td>
                      <td>{(entry.role || 'customer').toString().toLowerCase() === 'admin' ? 'Admin' : 'Customer'}</td>
                      <td>{entry.email || 'Not provided'}</td>
                      <td>
                        <span className={`admin-pill ${entry.verified ? 'verified' : 'pending'}`}>
                          {entry.verified ? <CheckCircle2 size={13} /> : <Clock size={13} />}
                          {entry.verified ? 'Active' : 'Standard'}
                        </span>
                      </td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan="4">No customer or admin users matched your filter.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )

      case 'Businesses':
        return (
          <div className="admin-card">
            <div className="admin-toolbar">
              <h3>Business directory ({businessTableRows.length})</h3>
              <div className="admin-filters">
                <label className="admin-input-wrap">
                  <Search size={15} />
                  <input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Search businesses..." />
                </label>
                <div className="admin-input-wrap">
                  <Filter size={14} />
                  <select style={{ border: 0, background: 'transparent', color: 'inherit', outline: 0 }} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                    <option value="all">All</option>
                    <option value="verified">Verified</option>
                    <option value="pending">Pending</option>
                    <option value="active">Active</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="admin-business-grid">
              {businessTableRows.length ? businessTableRows.map((business) => (
                <article key={business.id || business.email} className="admin-business-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 8 }}>
                    <strong>{business.business_name || business.full_name || 'Unregistered seller'}</strong>
                    <span className={`admin-pill ${business.verified ? 'verified' : 'pending'}`}>
                      {business.verified ? <BadgeCheck size={13} /> : <Clock size={13} />}
                      {business.verified ? 'Verified' : 'Pending'}
                    </span>
                  </div>
                  <div className="admin-business-meta">
                    <span><Store size={13} /> {business.business_type || 'General business'}</span>
                    <span><MapPin size={13} /> {business.location || 'Location not set'}</span>
                    {business.registration_number && (
                      <span><FileText size={13} /> {business.registration_authority || 'Reg'}: {business.registration_number}</span>
                    )}
                  </div>
                  <div className="admin-card-actions">
                    {business.documents_url && (
                      <button
                        type="button"
                        className="admin-btn compact"
                        onClick={() => onDownloadDocument?.(business.documents_url)}
                      >
                        <Download size={14} /> Document
                      </button>
                    )}
                    {!business.verified && (
                      <button
                        type="button"
                        className="admin-btn compact success"
                        disabled={busySellerId === business.id}
                        onClick={() => runSellerAction(onApproveSeller, business.id, `${business.business_name || 'Seller'} verified.`)}
                      >
                        <CheckCircle2 size={14} /> Approve
                      </button>
                    )}
                    {business.documents_url && !business.verified && (
                      <button
                        type="button"
                        className="admin-btn compact danger"
                        disabled={busySellerId === business.id}
                        onClick={() => runSellerAction(onRejectSeller, business.id, 'Seller application rejected and document cleared.')}
                      >
                        <XCircle size={14} /> Reject
                      </button>
                    )}
                  </div>
                </article>
              )) : (
                <p style={{ margin: 0, color: 'var(--admin-muted)' }}>No businesses matched your search.</p>
              )}
            </div>
          </div>
        )

      case 'Products':
        return (
          <div className="admin-card">
            <div className="admin-toolbar">
              <h3>Marketplace products ({filteredProducts.length})</h3>
              <label className="admin-input-wrap">
                <Search size={15} />
                <input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Search products or sellers..." />
              </label>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Seller</th>
                    <th>Status</th>
                    <th>Price</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.length ? filteredProducts.map((item) => (
                    <tr key={item.id}>
                      <td><strong>{item.name}</strong></td>
                      <td>{item.category}</td>
                      <td>{item.seller}</td>
                      <td>
                        <span className={`admin-pill ${item.status === 'available' ? 'verified' : 'pending'}`}>
                          {item.status === 'sold_out' ? 'Sold out' : 'Available'}
                        </span>
                      </td>
                      <td><strong>{item.price}</strong></td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan="5">No products found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )

      case 'Reports':
        return (
          <div className="admin-kpi-grid">
            {reports.map((report) => {
              const Icon = report.icon
              return (
                <div key={report.title} className="admin-card">
                  <div className="admin-kpi-head">
                    <span>{report.title}</span>
                    <span className="admin-kpi-icon"><Icon size={17} /></span>
                  </div>
                  <div className="admin-kpi-value">{report.value}</div>
                  <div className="admin-kpi-foot">{report.trend}</div>
                </div>
              )
            })}
          </div>
        )

      default:
        return (
          <div style={{ display: 'grid', gap: 20 }}>
            <div className="admin-kpi-grid">
              <div className="admin-card">
                <div className="admin-kpi-head">
                  <span>Total customers</span>
                  <span className="admin-kpi-icon"><Users size={17} /></span>
                </div>
                <div className="admin-kpi-value">{typeof stats.totalUsers === 'number' ? stats.totalUsers : 0}</div>
                <div className="admin-kpi-foot">Registered buyer accounts</div>
              </div>
              <div className="admin-card">
                <div className="admin-kpi-head">
                  <span>Verified businesses</span>
                  <span className="admin-kpi-icon"><ShieldCheck size={17} /></span>
                </div>
                <div className="admin-kpi-value">{typeof stats.activeBusinesses === 'number' ? stats.activeBusinesses : 0}</div>
                <div className="admin-kpi-foot">Approved local sellers</div>
              </div>
              <div className="admin-card">
                <div className="admin-kpi-head">
                  <span>Live products</span>
                  <span className="admin-kpi-icon"><Package size={17} /></span>
                </div>
                <div className="admin-kpi-value">{typeof stats.liveProducts === 'number' ? stats.liveProducts : 0}</div>
                <div className="admin-kpi-foot">Active listings</div>
              </div>
              <div className="admin-card">
                <div className="admin-kpi-head">
                  <span>Pending reviews</span>
                  <span className="admin-kpi-icon"><Clock size={17} /></span>
                </div>
                <div className="admin-kpi-value">{typeof stats.pendingReviews === 'number' ? stats.pendingReviews : 0}</div>
                <div className="admin-kpi-foot">Awaiting verification</div>
              </div>
            </div>

            <div className="admin-card">
              <div className="admin-toolbar">
                <h3>Seller verification queue</h3>
                <button className="admin-btn compact" type="button" onClick={() => setActiveTab('Businesses')}>
                  <Building2 size={14} /> View all businesses
                </button>
              </div>
              {pendingApplications.length ? (
                <div className="admin-queue-list">
                  {pendingApplications.slice(0, 6).map((entry) => (
                    <div key={entry.id} className="admin-queue-row">
                      <div>
                        <strong>{entry.business_name || entry.full_name || 'Business'}</strong>
                        <div style={{ color: 'var(--admin-muted)', fontSize: '0.76rem', marginTop: 3 }}>
                          {entry.business_type || 'Business'} · {entry.location || 'Zambia'} · {entry.registration_authority || 'Authority'} {entry.registration_number || ''}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {entry.documents_url && (
                          <button type="button" className="admin-btn compact" onClick={() => onDownloadDocument?.(entry.documents_url)}>
                            <Download size={14} /> Document
                          </button>
                        )}
                        <button
                          type="button"
                          className="admin-btn compact success"
                          disabled={busySellerId === entry.id}
                          onClick={() => runSellerAction(onApproveSeller, entry.id, `${entry.business_name || 'Seller'} verified.`)}
                        >
                          <CheckCircle2 size={14} /> Approve
                        </button>
                        <button
                          type="button"
                          className="admin-btn compact danger"
                          disabled={busySellerId === entry.id}
                          onClick={() => runSellerAction(onRejectSeller, entry.id, 'Application rejected.')}
                        >
                          <XCircle size={14} /> Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ margin: 0, color: 'var(--admin-muted)', fontSize: '0.84rem' }}>
                  No seller applications are currently waiting for verification.
                </p>
              )}
            </div>
          </div>
        )
    }
  }

  return (
    <main className="admin-shell" data-admin-theme={adminTheme}>
      <aside className="admin-aside">
        <div className="admin-brand">
          <BrandLogo variant="admin" />
        </div>

        <div className="admin-identity">
          <span className="admin-identity-avatar">{initials(profile?.name || user?.email || 'Admin')}</span>
          <div>
            <strong>{profile?.name || 'Administrator'}</strong>
            {user?.email && <small>{user.email}</small>}
          </div>
        </div>

        <nav className="admin-nav" aria-label="Admin sections">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`admin-nav-btn ${activeTab === id ? 'active' : ''}`}
              onClick={() => setActiveTab(id)}
            >
              <Icon size={17} />
              <span>{label}</span>
              {id === 'Businesses' && pendingApplications.length > 0 && (
                <span className="admin-nav-badge">{pendingApplications.length}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="admin-aside-footer">
          <button
            type="button"
            className="admin-side-action"
            onClick={() => setAdminTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
          >
            {adminTheme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            <span>{adminTheme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
          </button>
          <button type="button" className="admin-side-action" onClick={() => onNavigate('home')}>
            <ArrowLeft size={16} />
            <span>Back to marketplace</span>
          </button>
          <button type="button" className="admin-side-action danger" onClick={onSignOut}>
            <LogOut size={16} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <section className="admin-main">
        <header className="admin-header">
          <div>
            <p className="admin-kicker"><ShieldCheck size={14} /> Administration</p>
            <h1>{TABS.find((t) => t.id === activeTab)?.label || activeTab}</h1>
          </div>
          <div className="admin-header-actions">
            <button className="admin-btn" type="button" onClick={() => onNavigate('home')}>
              <Store size={16} /> View Storefront
            </button>
            <button className="admin-btn primary" type="button" onClick={exportCsvReport}>
              <Download size={16} /> Export CSV
            </button>
          </div>
        </header>

        {feedback.message && (
          <div className={`admin-banner ${feedback.type}`}>
            {feedback.type === 'success' ? <CheckCircle2 size={17} /> : <XCircle size={17} />}
            <span>{feedback.message}</span>
          </div>
        )}

        {renderTabContent()}
      </section>
    </main>
  )
}

export default AdminDashboard
