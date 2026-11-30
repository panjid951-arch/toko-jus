import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Bell, ChevronDown, CircleDollarSign, ClipboardList, Coffee, LoaderCircle, LogOut, PackageCheck, Plus, Save, Store, X } from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import type { Order, OrderItem, Product, ShopSettings } from './types'

const formatPrice = (price: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(price)
const statusNames: Record<Order['fulfillment_status'], string> = {
  awaiting_payment: 'Menunggu pembayaran',
  payment_received: 'Pembayaran diterima',
  preparing: 'Sedang diracik',
  ready: 'Siap diambil',
  delivering: 'Dalam pengantaran',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
}
const adminStatuses: Order['fulfillment_status'][] = ['payment_received', 'preparing', 'ready', 'delivering', 'completed']
const emptyProduct = { name: '', description: '', category: 'signature', price_regular: 15000, price_large: 20000, image_url: '', stock_available: true, slug: '' }

function Admin({ onHome }: { onHome: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [userEmail, setUserEmail] = useState('')
  const [authLoading, setAuthLoading] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)
  const [error, setError] = useState('')
  const [section, setSection] = useState<'orders' | 'menu'>('orders')
  const [orders, setOrders] = useState<Order[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [settings, setSettings] = useState<ShopSettings | null>(null)
  const [savingProduct, setSavingProduct] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [showNewProduct, setShowNewProduct] = useState(false)
  const [draftProduct, setDraftProduct] = useState({ ...emptyProduct })
  const [notification, setNotification] = useState('')

  const loadData = useCallback(async () => {
    if (!supabase) return
    const [orderResult, productResult, settingsResult] = await Promise.all([
      supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }).limit(100),
      supabase.from('products').select('*').order('created_at', { ascending: true }),
      supabase.from('shop_settings').select('*').eq('id', 1).maybeSingle(),
    ])
    if (orderResult.error || productResult.error || settingsResult.error) {
      setError('נתוני הניהול לא נטענו. Periksa kebijakan akses database.')
      return
    }
    setOrders((orderResult.data || []) as Order[])
    setProducts((productResult.data || []) as Product[])
    setSettings((settingsResult.data as ShopSettings | null) || null)
  }, [])

  const verifyUser = useCallback(async () => {
    if (!supabase) { setAuthLoading(false); return }
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setUserEmail('')
      setIsAdmin(false)
      setAuthLoading(false)
      return
    }
    setUserEmail(user.email || '')
    const { data: profile, error: profileError } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
    if (profileError) setError('Hak akses belum dapat diverifikasi. Periksa tabel profiles di Supabase.')
    setIsAdmin(profile?.role === 'admin')
    setAuthLoading(false)
  }, [])

  useEffect(() => { void verifyUser() }, [verifyUser])
  useEffect(() => {
    if (!supabase) return
    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => { void verifyUser() })
    return () => subscription.unsubscribe()
  }, [verifyUser])
  useEffect(() => {
    if (!isAdmin || !supabase) return
    void loadData()
    const channel = supabase.channel('admin-dashboard-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
        const incoming = payload.new as Partial<Order>
        if (payload.eventType === 'INSERT' && incoming.payment_status === 'paid') {
          setNotification(`Pesanan lunas baru: ${incoming.order_code}`)
          window.setTimeout(() => setNotification(''), 6000)
        }
        void loadData()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => void loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shop_settings' }, () => void loadData())
      .subscribe()
    return () => { void supabase?.removeChannel(channel) }
  }, [isAdmin, loadData])

  const login = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) return
    setError('')
    setAuthLoading(true)
    const { error: loginError } = await supabase.auth.signInWithPassword({ email, password })
    if (loginError) { setError('Email atau kata sandi tidak sesuai.'); setAuthLoading(false); return }
    await verifyUser()
  }

  const logout = async () => {
    await supabase?.auth.signOut()
    setIsAdmin(false)
    setUserEmail('')
  }

  const updateOrderStatus = async (order: Order, nextStatus: Order['fulfillment_status']) => {
    if (!supabase || order.payment_status !== 'paid') return
    setError('')
    const { error: updateError } = await supabase.from('orders').update({ fulfillment_status: nextStatus, updated_at: new Date().toISOString() }).eq('id', order.id)
    if (updateError) setError('Status belum dapat diperbarui. Coba lagi.')
    else void loadData()
  }

  const toggleStock = async (product: Product) => {
    if (!supabase) return
    const { error: updateError } = await supabase.from('products').update({ stock_available: !product.stock_available, updated_at: new Date().toISOString() }).eq('id', product.id)
    if (updateError) setError('Stok belum dapat diperbarui.')
    else void loadData()
  }

  const updateShop = async () => {
    if (!supabase || !settings) return
    const { error: updateError } = await supabase.from('shop_settings').update({ is_open: !settings.is_open, updated_at: new Date().toISOString() }).eq('id', 1)
    if (updateError) setError('Status toko belum dapat diperbarui.')
    else void loadData()
  }

  const saveProduct = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) return
    setSavingProduct(true)
    setError('')
    const product = editingProduct ? {
      name: draftProduct.name.trim(),
      description: draftProduct.description.trim(),
      category: draftProduct.category,
      price_regular: Number(draftProduct.price_regular),
      price_large: Number(draftProduct.price_large),
      image_url: draftProduct.image_url.trim(),
      stock_available: Boolean(draftProduct.stock_available),
      updated_at: new Date().toISOString(),
    } : {
      ...draftProduct,
      slug: draftProduct.slug.trim() || draftProduct.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      price_regular: Number(draftProduct.price_regular),
      price_large: Number(draftProduct.price_large),
      updated_at: new Date().toISOString(),
    }
    const { error: saveError } = editingProduct
      ? await supabase.from('products').update(product).eq('id', editingProduct.id)
      : await supabase.from('products').insert(product)
    if (saveError) setError('Menu belum dapat disimpan. Periksa isian dan izin admin.')
    else { setEditingProduct(null); setShowNewProduct(false); setDraftProduct({ ...emptyProduct }); void loadData() }
    setSavingProduct(false)
  }

  const beginEdit = (product: Product) => {
    setEditingProduct(product)
    setDraftProduct({
      name: product.name,
      description: product.description,
      category: product.category,
      price_regular: product.price_regular,
      price_large: product.price_large,
      image_url: product.image_url,
      stock_available: product.stock_available,
      slug: product.slug,
    })
  }

  if (!isSupabaseConfigured) return <main className="admin-page"><button className="back-button" onClick={onHome}><ArrowLeft size={17} /> Kembali ke toko</button><div className="admin-login-card"><span className="admin-icon"><Store size={23} /></span><span className="section-kicker">TOKO POKAT · PRINGSEWU</span><h1>Panel kasir.</h1><p>Konfigurasikan Supabase untuk membuka panel admin.</p></div></main>
  if (authLoading) return <main className="admin-page"><div className="track-loading"><LoaderCircle className="spinner" size={28} /><p>Memeriksa akses...</p></div></main>
  if (!userEmail || !isAdmin) return <main className="admin-page">
    <button className="back-button" onClick={onHome}><ArrowLeft size={17} /> Kembali ke toko</button>
    <section className="admin-login-card"><span className="admin-icon"><Store size={23} /></span><span className="section-kicker">TOKO POKAT · PRINGSEWU</span><h1>{userEmail ? 'Akses terbatas.' : 'Selamat datang.'}</h1><p>{userEmail ? `Akun ${userEmail} belum memiliki akses admin. Hubungi pemilik toko.` : 'Masuk menggunakan akun admin atau kasir yang terdaftar.'}</p>
      {!userEmail && <form onSubmit={login}><label className="field-label">Email<input required type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="admin@tokopokat.id" /></label><label className="field-label">Kata sandi<input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Masukkan kata sandi" /></label><button className="checkout-submit" disabled={authLoading}>{authLoading ? <LoaderCircle size={17} className="spinner" /> : <>Masuk ke panel <ArrowUpRight size={17} /></>}</button></form>}
      {userEmail && <button className="outline-button" onClick={() => void logout()}>Keluar dari akun</button>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  </main>

  const unpaidCount = orders.filter((order) => order.payment_status === 'paid' && order.fulfillment_status !== 'completed').length
  const setDraft = (key: keyof typeof emptyProduct, value: string | boolean | number) => setDraftProduct((current) => ({ ...current, [key]: value }))
  const closeProductModal = () => { setEditingProduct(null); setShowNewProduct(false); setDraftProduct({ ...emptyProduct }) }
  return <main className="admin-page dashboard-page">
    <header className="admin-topbar"><button type="button" className="back-button" onClick={onHome}><ArrowLeft size={17} /> Lihat toko</button><a className="brand" href="/" onClick={(event) => { event.preventDefault(); onHome() }}><span className="brand-mark"><span /></span><span className="brand-copy"><strong>pokat<span>.</span></strong><small>PANEL TOKO</small></span></a><button type="button" className="logout-button" onClick={() => void logout()}><LogOut size={15} /> Keluar</button></header>
    <div className="admin-content">
      <div className="admin-welcome"><div><span className="section-kicker">PANEL KASIR · PRINGSEWU</span><h1>Halo, <em>{userEmail.split('@')[0]}.</em></h1><p>Semua yang terjadi di tokomu, dalam satu tempat.</p></div><button type="button" className={`shop-toggle ${settings?.is_open ? 'shop-open' : 'shop-closed'}`} onClick={() => void updateShop()}><i /><span>{settings?.is_open ? 'Toko sedang buka' : 'Toko sedang tutup'}<small>Tekan untuk {settings?.is_open ? 'tutup toko' : 'buka toko'}</small></span><ChevronDown size={16} /></button></div>
      {notification && <div className="admin-notification"><Bell size={17} /><span><strong>Pembayaran terverifikasi.</strong> {notification}</span><button onClick={() => setNotification('')} aria-label="Tutup notifikasi"><X size={16} /></button></div>}
      {error && <div className="admin-error" role="alert">{error}<button onClick={() => setError('')} aria-label="Tutup"><X size={15} /></button></div>}
      <div className="admin-stats"><div><span className="stat-icon"><ClipboardList size={18} /></span><span><small>PESANAN AKTIF</small><strong>{unpaidCount}</strong></span></div><div><span className="stat-icon stat-paid"><CircleDollarSign size={18} /></span><span><small>SUDAH DIBAYAR</small><strong>{orders.filter((order) => order.payment_status === 'paid').length}</strong></span></div><div><span className="stat-icon"><Coffee size={18} /></span><span><small>MENU TERSEDIA</small><strong>{products.filter((product) => product.stock_available).length}<small> / {products.length}</small></strong></span></div></div>
      <div className="admin-tabs"><button className={section === 'orders' ? 'active' : ''} onClick={() => setSection('orders')}><ClipboardList size={16} /> Pesanan <span>{orders.length}</span></button><button className={section === 'menu' ? 'active' : ''} onClick={() => setSection('menu')}><Coffee size={16} /> Kelola menu <span>{products.length}</span></button><span className="admin-live"><i /> DATA REALTIME</span></div>
      {section === 'orders' ? <section className="admin-orders">
        {orders.length === 0 ? <div className="admin-empty"><span><PackageCheck size={24} /></span><strong>Belum ada pesanan.</strong><p>Pesanan baru akan muncul otomatis saat pelanggan checkout.</p></div> : orders.map((order) => {
          const orderItems = ((order as Order & { order_items?: OrderItem[] }).order_items || [])
          const nextStatus = adminStatuses[adminStatuses.indexOf(order.fulfillment_status) + 1]
          return <article className="admin-order-card" key={order.id}>
            <div className="order-card-top"><div><span className="order-id">{order.order_code}</span><span className={`order-payment ${order.payment_status === 'paid' ? 'paid' : ''}`}><i /> {order.payment_status === 'paid' ? 'LUNAS TERVERIFIKASI' : order.payment_status.toUpperCase()}</span></div><span className="order-time">{new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(order.created_at))}</span></div>
            <div className="order-card-body"><div className="order-customer"><strong>{order.customer_name}</strong><span>{order.customer_phone}</span><small>{order.fulfillment_type === 'pickup' ? 'Ambil di toko' : `Antar: ${order.delivery_address}`}</small>{order.delivery_notes && <small>Catatan: {order.delivery_notes}</small>}</div><div className="order-card-items">{orderItems.map((item, index) => <div key={item.id || index}><span>{item.quantity}× {item.product_name} ({item.size})</span><small>{item.note || `Manis ${item.sweetness.toLowerCase()} · Es ${item.ice.toLowerCase()}`}</small></div>)}</div><div className="order-card-total"><small>TOTAL</small><strong>{formatPrice(order.total)}</strong></div></div>
            <div className="order-card-bottom"><span className={`fulfillment-status status-${order.fulfillment_status}`}><i /> {statusNames[order.fulfillment_status]}</span>{order.payment_status === 'paid' && nextStatus && <button className="status-next-button" onClick={() => void updateOrderStatus(order, nextStatus)}>{nextStatus === 'preparing' ? 'Mulai meracik' : nextStatus === 'ready' ? 'Siap diambil / dikirim' : nextStatus === 'delivering' ? 'Dalam pengantaran' : 'Tandai selesai'} <ArrowUpRight size={14} /></button>}</div>
          </article>
        })}
      </section> : <section className="admin-menu-section"><div className="manage-menu-heading"><div><h2>Menu & stok</h2><p>Perubahan langsung terlihat di katalog pelanggan.</p></div><button className="add-menu-button" onClick={() => { setShowNewProduct(true); setEditingProduct(null) }}><Plus size={16} /> Tambah menu</button></div>
        <div className="manage-menu-list">{products.map((product) => <article className="manage-product" key={product.id}><img src={product.image_url} alt="" /><div className="manage-product-info"><strong>{product.name}</strong><span>{formatPrice(product.price_regular)} / {formatPrice(product.price_large)}</span></div><button className={`stock-toggle ${product.stock_available ? 'available' : ''}`} onClick={() => void toggleStock(product)}><i />{product.stock_available ? 'Tersedia' : 'Habis'}</button><button className="edit-product-button" onClick={() => beginEdit(product)}>Edit harga & menu</button></article>)}</div>
      </section>}
    </div>
    {(editingProduct || showNewProduct) && <div className="overlay product-modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) closeProductModal() }}><section className="product-edit-modal"><div className="drawer-heading"><div><span className="section-kicker">{editingProduct ? 'EDIT KATALOG' : 'TAMBAH MENU'}</span><h2>{editingProduct ? 'Perbarui menu.' : 'Menu baru.'}</h2></div><button className="icon-button" onClick={closeProductModal} aria-label="Tutup"><X size={20} /></button></div>
      <form onSubmit={saveProduct}><label className="field-label">Nama menu<input required minLength={2} maxLength={70} value={draftProduct.name} onChange={(event) => setDraft('name', event.target.value)} /></label><label className="field-label">Deskripsi<input required maxLength={180} value={draftProduct.description} onChange={(event) => setDraft('description', event.target.value)} /></label><label className="field-label">Kategori<select value={draftProduct.category} onChange={(event) => setDraft('category', event.target.value)}><option value="signature">Pokat Kocok Signature</option><option value="juice">Jus Buah Segar</option><option value="bundle">Paket Hemat</option></select></label><div className="price-input-row"><label className="field-label">Harga Regular<input type="number" min="1000" step="500" required value={draftProduct.price_regular} onChange={(event) => setDraft('price_regular', Number(event.target.value))} /></label><label className="field-label">Harga Large<input type="number" min="1000" step="500" required value={draftProduct.price_large} onChange={(event) => setDraft('price_large', Number(event.target.value))} /></label></div><label className="field-label">URL foto menu<input type="url" required value={draftProduct.image_url} onChange={(event) => setDraft('image_url', event.target.value)} placeholder="https://..." /></label>{!editingProduct && <label className="field-label">Slug (opsional)<input value={draftProduct.slug} onChange={(event) => setDraft('slug', event.target.value)} placeholder="dibuat-otomatis-dari-nama" /></label>}<label className="admin-stock-check"><input type="checkbox" checked={Boolean(draftProduct.stock_available)} onChange={(event) => setDraft('stock_available', event.target.checked)} /> Tersedia untuk dipesan</label><button className="checkout-submit" disabled={savingProduct}>{savingProduct ? <LoaderCircle size={17} className="spinner" /> : <><Save size={16} /> Simpan menu</>}</button></form>
    </section></div>}
  </main>
}

export default Admin
