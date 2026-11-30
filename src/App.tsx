import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUpRight, Check, Coffee, Leaf, MapPin, Menu, Minus, Plus, ShoppingBag, ShoppingCart, Sparkles, Truck, X } from 'lucide-react'
import Checkout from './Checkout'
import OrderTracking from './OrderTracking'
import Admin from './Admin'
import { categoryLabels, demoProducts } from './lib/catalog'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import type { CartItem, Category, Product, ShopSettings, Size } from './types'

const formatPrice = (price: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(price)
const defaultSettings: ShopSettings = { id: 1, is_open: true, opening_time: '10:00', closing_time: '21:00', address: 'Pringsewu, Lampung' }

function ProductCard({ product, add }: { product: Product; add: (product: Product, size: Size) => void }) {
  const [size, setSize] = useState<Size>('regular')
  const price = size === 'regular' ? product.price_regular : product.price_large
  return (
    <article className={`product-card ${!product.stock_available ? 'sold-out' : ''}`}>
      <div className="product-image-wrap">
        <img className="product-image" src={product.image_url} alt={product.name} loading="lazy" />
        {product.featured && product.stock_available && <span className="product-tag"><Sparkles size={12} /> Favorit</span>}
        <span className={`stock-pill ${product.stock_available ? 'available' : 'unavailable'}`}>
          <span />{product.stock_available ? 'Tersedia' : 'Habis'}
        </span>
      </div>
      <div className="product-info">
        <div className="product-heading">
          <h3>{product.name}</h3>
          <p>{product.description}</p>
        </div>
        <div className="product-buy-row">
          <div className="size-switch" aria-label="Pilih ukuran">
            <button type="button" className={size === 'regular' ? 'selected' : ''} onClick={() => setSize('regular')}>Reg</button>
            <button type="button" className={size === 'large' ? 'selected' : ''} onClick={() => setSize('large')}>Large</button>
          </div>
          <strong className="product-price">{formatPrice(price)}</strong>
        </div>
        <button type="button" className="add-button" disabled={!product.stock_available} onClick={() => add(product, size)}>
          <Plus size={16} /> Tambah
        </button>
      </div>
    </article>
  )
}

function App() {
  const [pathname, setPathname] = useState(window.location.pathname)
  const [products, setProducts] = useState<Product[]>(demoProducts)
  const [settings, setSettings] = useState<ShopSettings>(defaultSettings)
  const [connected, setConnected] = useState(false)
  const [catalogWarning, setCatalogWarning] = useState('')
  const [activeCategory, setActiveCategory] = useState<'all' | Category>('all')
  const [cart, setCart] = useState<CartItem[]>([])
  const [cartOpen, setCartOpen] = useState(false)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const goTo = useCallback((path: string) => {
    window.history.pushState({}, '', path)
    setPathname(path)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname)
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    const fetchCatalog = async () => {
      const [productsResult, settingsResult] = await Promise.all([
        client.from('products').select('*').order('created_at', { ascending: true }),
        client.from('shop_settings').select('*').eq('id', 1).maybeSingle(),
      ])
      if (!active) return
      if (productsResult.error) setCatalogWarning('Katalog belum dapat dimuat dari database. Periksa setup Supabase.')
      else if (productsResult.data?.length) setProducts(productsResult.data as Product[])
      if (settingsResult.error) setCatalogWarning('Pengaturan toko belum dapat dimuat dari database.')
      else if (settingsResult.data) setSettings(settingsResult.data as ShopSettings)
    }
    void fetchCatalog()
    const channel = client.channel('storefront-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => void fetchCatalog())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shop_settings', filter: 'id=eq.1' }, () => void fetchCatalog())
      .subscribe((status) => setConnected(status === 'SUBSCRIBED'))
    return () => {
      active = false
      void client.removeChannel(channel)
    }
  }, [])

  const categoryProducts = useMemo(
    () => products.filter((item) => activeCategory === 'all' || item.category === activeCategory),
    [products, activeCategory],
  )
  const cartCount = cart.reduce((total, item) => total + item.quantity, 0)
  const subtotal = cart.reduce((total, item) => total + (item.size === 'regular' ? item.product.price_regular : item.product.price_large) * item.quantity, 0)

  const addToCart = (product: Product, size: Size = 'regular') => {
    const key = `${product.id}-${size}`
    setCart((items) => {
      const existing = items.find((item) => item.key === key)
      if (existing) return items.map((item) => item.key === key ? { ...item, quantity: item.quantity + 1 } : item)
      return [...items, { key, product, size, sweetness: 'Normal', ice: 'Normal', quantity: 1, note: '' }]
    })
    setCartOpen(true)
  }
  const updateCartItem = (key: string, patch: Partial<CartItem>) => setCart((items) => items.map((item) => item.key === key ? { ...item, ...patch } : item))
  const removeFromCart = (key: string) => setCart((items) => items.filter((item) => item.key !== key))
  const openCheckout = () => {
    setCartOpen(false)
    setCheckoutOpen(true)
  }
  const goToTracking = (orderCode: string, phone: string) => {
    sessionStorage.setItem('tracking_phone', phone)
    goTo(`/pesanan/${encodeURIComponent(orderCode)}`)
    setCheckoutOpen(false)
    setCart([])
  }

  if (pathname === '/admin') return <Admin onHome={() => goTo('/')} />
  const trackingMatch = pathname.match(/^\/pesanan\/([^/]+)$/)
  if (trackingMatch) return <OrderTracking orderCode={decodeURIComponent(trackingMatch[1])} onHome={() => goTo('/')} />

  return (
    <div className="site-shell">
      <div className="announcement">
        <span className="announcement-dot" /> Fresh dibuat saat dipesan <span className="announcement-divider">✳</span> Gratis ongkir* untuk pesanan tertentu
      </div>
      <header className="site-header">
        <a className="brand" href="/" onClick={(event) => { event.preventDefault(); goTo('/') }}>
          <span className="brand-mark"><span /></span>
          <span className="brand-copy"><strong>pokat<span>.</span></strong><small>PRINGSEWU, LAMPUNG</small></span>
        </a>
        <nav className={`main-nav ${mobileMenuOpen ? 'menu-open' : ''}`}>
          <a href="#menu" onClick={() => setMobileMenuOpen(false)}>Menu</a>
          <a href="#cerita" onClick={() => setMobileMenuOpen(false)}>Cerita Kami</a>
          <a href="#lokasi" onClick={() => setMobileMenuOpen(false)}>Lokasi</a>
          <a href="/admin" onClick={(event) => { event.preventDefault(); setMobileMenuOpen(false); goTo('/admin') }} className="admin-link">Kasir / Admin <ArrowUpRight size={13} /></a>
        </nav>
        <div className="header-actions">
          <button type="button" className="cart-button" onClick={() => setCartOpen(true)} aria-label={`Keranjang, ${cartCount} item`}>
            <ShoppingBag size={18} /><span>Keranjang</span>{cartCount > 0 && <b>{cartCount}</b>}
          </button>
          <button type="button" className="mobile-menu-button" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label="Buka menu"><Menu size={21} /></button>
        </div>
      </header>

      <main>
        {!isSupabaseConfigured && <div className="setup-notice"><span>Mode pratinjau katalog.</span> Sambungkan Supabase dan Midtrans di konfigurasi untuk mengaktifkan pesanan dan pembayaran.</div>}
        {catalogWarning && <div className="setup-notice warning-notice">{catalogWarning}</div>}
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-line" /> RASA ALPUKAT ASLI PRINGSEWU</div>
            <h1>Segarnya alpukat.<br /><em>Selembut</em> harimu.</h1>
            <p className="hero-description">Alpukat mentega pilihan dikocok kental, dipadu es serut dan topping melimpah. Satu teguk, langsung jatuh hati.</p>
            <div className="hero-actions">
              <a className="primary-button" href="#menu">Pesan Sekarang <ArrowRight size={17} /></a>
              <div className="hero-rating"><div className="avatar-stack"><span>🥑</span><span>🥭</span><span>🧋</span></div><span><strong>Fresh setiap hari</strong><small>Diracik khusus untukmu</small></span></div>
            </div>
            <div className="hero-location"><MapPin size={15} /> Pringsewu, Lampung <span>·</span><span className={`open-indicator ${settings.is_open ? '' : 'closed'}`} /> {settings.is_open ? `Buka ${settings.opening_time}–${settings.closing_time}` : 'Toko sedang tutup'}</div>
          </div>
          <div className="hero-visual">
            <div className="hero-image-frame">
              <img src="https://images.unsplash.com/photo-1601039641847-7857b994d704?auto=format&fit=crop&w=1200&q=90" alt="Alpukat mentega segar pilihan" />
              <div className="hero-image-overlay" />
              <div className="image-label"><span>01</span><span>THE ORIGINAL<br />POKAT KOCOK</span></div>
            </div>
            <div className="floating-badge"><span>100%</span><small>alpukat<br />mentega</small><Leaf size={17} /></div>
            <div className="hero-sticker">DIBUAT<br />FRESH<br /><b>♡</b></div>
            <div className="hero-seed seed-one" /><div className="hero-seed seed-two" />
          </div>
          <div className="hero-scroll"><span>01</span><span className="scroll-rule" /><span>SCROLL UNTUK JELAJAH</span></div>
        </section>

        <section className="promise-strip" id="cerita">
          <div className="promise-item"><span className="promise-icon"><Leaf size={19} /></span><span><strong>Alpukat mentega pilihan</strong><small>100% buah segar berkualitas</small></span></div>
          <div className="promise-item"><span className="promise-icon"><Sparkles size={19} /></span><span><strong>Gula aren asli</strong><small>Manis alami, bukan pemanis buatan</small></span></div>
          <div className="promise-item"><span className="promise-icon"><Coffee size={19} /></span><span><strong>Fresh made to order</strong><small>Dikocok dadakan, selalu fresh</small></span></div>
          <div className="promise-item"><span className="promise-icon"><Truck size={19} /></span><span><strong>Antar cepat</strong><small>Pringsewu & area sekitarnya</small></span></div>
        </section>

        <section className="menu-section" id="menu">
          <div className="section-kicker">DARI DAPUR KAMI, UNTUK KAMU</div>
          <div className="menu-title-row">
            <div><h2>Segar yang <em>selalu dirindukan.</em></h2><p>Pilih favoritmu, biar kami siapkan dengan sepenuh hati.</p></div>
            <div className="fresh-note"><span className={`live-dot ${connected ? 'online' : ''}`} /> {connected ? 'Stok diperbarui langsung' : 'Pilihan favorit hari ini'} <ArrowDown size={14} /></div>
          </div>
          <div className="category-tabs" role="tablist">
            {(Object.keys(categoryLabels) as Array<'all' | Category>).map((category) => (
              <button key={category} type="button" role="tab" aria-selected={activeCategory === category} className={activeCategory === category ? 'active' : ''} onClick={() => setActiveCategory(category)}>
                {categoryLabels[category]}{category === 'all' && <span>{products.length}</span>}
              </button>
            ))}
          </div>
          {categoryProducts.length > 0 ? (
            <div className="product-grid">
              {categoryProducts.map((product) => <ProductCard key={product.id} product={product} add={addToCart} />)}
            </div>
          ) : <div className="empty-products">Menu di kategori ini akan segera hadir.</div>}
        </section>

        <section className="bottom-cta" id="lokasi">
          <div className="cta-decoration">🥑</div>
          <div className="cta-copy"><span>GOOD MOOD, GOOD FOOD</span><h2>Satu gelas kecil,<br /><em>bahagia besar.</em></h2><p>Kami di Pringsewu, siap menemani hari kamu dengan yang segar-segar.</p></div>
          <a className="cta-button" href="#menu">Cari favoritmu <ArrowRight size={17} /></a>
          <div className="cta-address"><MapPin size={15} /><span>Pringsewu, Lampung<small>Setiap hari · {settings.opening_time}–{settings.closing_time}</small></span></div>
        </section>
      </main>
      <footer className="site-footer"><a className="footer-brand" href="#" onClick={(event) => event.preventDefault()}>pokat<span>.</span></a><span>Alpukat pilihan. Dibuat dengan hati. © {new Date().getFullYear()} Toko Jus Pokat Kocok Pringsewu</span><span className={`connection-status ${connected ? 'online' : ''}`}><i /> {connected ? 'LIVE' : isSupabaseConfigured ? 'MENGHUBUNGKAN' : 'PRINGSEWU, ID'}</span></footer>

      {cartOpen && <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setCartOpen(false) }}>
        <aside className="cart-drawer">
          <div className="drawer-heading"><div><span className="section-kicker">KERANJANG KAMU</span><h2>Yang segar-segar.</h2></div><button type="button" className="icon-button" onClick={() => setCartOpen(false)} aria-label="Tutup keranjang"><X size={21} /></button></div>
          {cart.length === 0 ? <div className="empty-cart"><span><ShoppingCart size={26} /></span><strong>Keranjangmu masih kosong</strong><p>Yuk pilih yang segar-segar dulu.</p><button className="primary-button" onClick={() => setCartOpen(false)}>Lihat menu <ArrowRight size={16} /></button></div> : <>
            <div className="cart-items">{cart.map((item) => {
              const unitPrice = item.size === 'regular' ? item.product.price_regular : item.product.price_large
              return <article className="cart-item" key={item.key}>
                <img src={item.product.image_url} alt="" />
                <div className="cart-item-content">
                  <div className="cart-item-top"><div><h3>{item.product.name}</h3><span>{item.size === 'regular' ? 'Regular' : 'Large'} · {formatPrice(unitPrice)}</span></div><button type="button" className="remove-item" onClick={() => removeFromCart(item.key)} aria-label={`Hapus ${item.product.name}`}><X size={16} /></button></div>
                  <div className="cart-options">
                    <label>Ukuran<select value={item.size} onChange={(event) => updateCartItem(item.key, { size: event.target.value as Size })}><option value="regular">Regular</option><option value="large">Large</option></select></label>
                    <label>Manis<select value={item.sweetness} onChange={(event) => updateCartItem(item.key, { sweetness: event.target.value as CartItem['sweetness'] })}><option>Normal</option><option>Sedikit</option><option>Tanpa gula</option></select></label>
                    <label>Es<select value={item.ice} onChange={(event) => updateCartItem(item.key, { ice: event.target.value as CartItem['ice'] })}><option>Normal</option><option>Sedikit</option><option>Tanpa es</option></select></label>
                  </div>
                  <input className="item-note" placeholder="Catatan khusus, mis. tanpa SKM" value={item.note} maxLength={120} onChange={(event) => updateCartItem(item.key, { note: event.target.value })} />
                  <div className="cart-item-bottom"><div className="quantity-control"><button type="button" onClick={() => item.quantity <= 1 ? removeFromCart(item.key) : updateCartItem(item.key, { quantity: item.quantity - 1 })} aria-label="Kurangi jumlah"><Minus size={13} /></button><span>{item.quantity}</span><button type="button" onClick={() => updateCartItem(item.key, { quantity: item.quantity + 1 })} aria-label="Tambah jumlah"><Plus size={13} /></button></div><strong>{formatPrice(unitPrice * item.quantity)}</strong></div>
                </div>
              </article>
            })}</div>
            <div className="cart-summary"><div><span>Subtotal menu</span><strong>{formatPrice(subtotal)}</strong></div><small>Ongkir dihitung setelah pilihan pengambilan.</small><button type="button" className="checkout-button" onClick={openCheckout}>Lanjut ke pembayaran <ArrowRight size={17} /></button><p><Check size={13} /> Pembayaran aman melalui Midtrans</p></div>
          </>}
        </aside>
      </div>}
      {checkoutOpen && <Checkout cart={cart} onClose={() => setCheckoutOpen(false)} onTracking={goToTracking} />}
      <a className="mobile-cart-fab" href="#cart" onClick={(event) => { event.preventDefault(); setCartOpen(true) }}><ShoppingBag size={18} /> Keranjang {cartCount > 0 && <b>{cartCount}</b>}</a>
    </div>
  )
}

export default App
