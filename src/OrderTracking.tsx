import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Check, CircleCheck, Clock3, Coffee, LoaderCircle, LockKeyhole, MapPin, PackageCheck, RefreshCw, ShieldCheck, Truck } from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import type { Order, OrderItem } from './types'

const formatPrice = (price: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(price)
const paymentLabels: Record<Order['payment_status'], string> = {
  pending: 'Menunggu pembayaran',
  paid: 'Pembayaran diterima',
  failed: 'Pembayaran gagal',
  expired: 'Pembayaran kedaluwarsa',
  refunded: 'Pembayaran dikembalikan',
}
const statusLabels: Record<Order['fulfillment_status'], string> = {
  awaiting_payment: 'Menunggu pembayaran',
  payment_received: 'Pembayaran diterima',
  preparing: 'Sedang dikocok / diracik',
  ready: 'Siap diambil',
  delivering: 'Dalam pengantaran',
  completed: 'Selesai',
  cancelled: 'Pesanan dibatalkan',
}

function OrderTracking({ orderCode, onHome }: { orderCode: string; onHome: () => void }) {
  const [phone, setPhone] = useState(sessionStorage.getItem('tracking_phone') || '')
  const [phoneInput, setPhoneInput] = useState('')
  const [order, setOrder] = useState<Order | null>(null)
  const [items, setItems] = useState<OrderItem[]>([])
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(Boolean(phone))
  const [live, setLive] = useState(false)

  const loadOrder = async (customerPhone: string) => {
    setError('')
    setLoading(true)
    try {
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL || ''}/api/orders/${encodeURIComponent(orderCode)}/access`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer_phone: customerPhone.replace(/[\s()+-]/g, '') }),
      })
      const result = await response.json() as { order?: Order; items?: OrderItem[]; access_token?: string; error?: string }
      if (!response.ok || !result.order || !result.access_token) throw new Error(result.error || 'Pesanan tidak ditemukan. Periksa Order ID dan nomor WhatsApp.')
      setOrder(result.order)
      setItems(result.items || [])
      setToken(result.access_token)
      setPhone(customerPhone)
      sessionStorage.setItem('tracking_phone', customerPhone)
      if (supabase) supabase.realtime.setAuth(result.access_token)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Pesanan belum dapat dimuat.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (phone) void loadOrder(phone)
  }, [orderCode])

  useEffect(() => {
    if (!supabase || !token || !order) return
    const channel = supabase.channel(`order-track-${orderCode}`)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'orders', filter: `order_code=eq.${orderCode}`,
      }, (payload) => setOrder((current) => current ? { ...current, ...(payload.new as Partial<Order>) } : current))
      .subscribe((status) => setLive(status === 'SUBSCRIBED'))
    return () => { void supabase?.removeChannel(channel) }
  }, [token, orderCode, Boolean(order)])

  const submitPhone = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void loadOrder(phoneInput)
  }

  if (!phone) return (
    <main className="track-page">
      <button type="button" className="back-button" onClick={onHome}><ArrowLeft size={17} /> Kembali ke toko</button>
      <section className="track-access-card">
        <span className="track-access-icon"><LockKeyhole size={23} /></span>
        <span className="section-kicker">PELACAKAN PESANAN</span>
        <h1>Invoice & status<br /><em>pesananmu.</em></h1>
        <p>Masukkan nomor WhatsApp yang digunakan saat memesan untuk melihat detail dan status pesanan dengan aman.</p>
        <form onSubmit={submitPhone}><label className="field-label">Nomor WhatsApp<input required inputMode="tel" placeholder="08xx xxxx xxxx" value={phoneInput} onChange={(event) => setPhoneInput(event.target.value)} /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="checkout-submit" disabled={loading}>{loading ? <LoaderCircle className="spinner" size={17} /> : <>Cari pesanan <ArrowUpRight size={17} /></>}</button>
        </form>
        <div className="secure-caption"><ShieldCheck size={14} /> Data pesananmu terlindungi.</div>
      </section>
    </main>
  )

  if (loading && !order) return <main className="track-page"><div className="track-loading"><LoaderCircle className="spinner" size={28} /><p>Memuat invoice...</p></div></main>
  if (error && !order) return <main className="track-page"><section className="track-access-card"><button type="button" className="back-button" onClick={onHome}><ArrowLeft size={17} /> Kembali ke toko</button><span className="track-access-icon"><Clock3 size={23} /></span><span className="section-kicker">PELACAKAN PESANAN</span><h1>Belum ketemu.</h1><p>{error}</p><form onSubmit={submitPhone}><label className="field-label">Nomor WhatsApp<input required inputMode="tel" placeholder="08xx xxxx xxxx" value={phoneInput} onChange={(event) => setPhoneInput(event.target.value)} /></label><button className="checkout-submit" disabled={loading}>Coba lagi <RefreshCw size={16} /></button></form></section></main>

  if (!order) return null

  const isPaid = order.payment_status === 'paid'
  const stage = !isPaid ? 0 : order.fulfillment_status === 'payment_received' ? 1 : order.fulfillment_status === 'preparing' ? 2 : ['ready', 'delivering'].includes(order.fulfillment_status) ? 3 : order.fulfillment_status === 'completed' ? 4 : -1
  const phoneNumber = (import.meta.env.VITE_STORE_WHATSAPP as string | undefined || '6281234567890').replace(/\D/g, '')
  const whatsappText = encodeURIComponent(`Halo, saya ingin bertanya tentang pesanan ${order.order_code}.`)
  const date = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(order.created_at))
  return (
    <main className="track-page">
      <div className="track-topbar"><button type="button" className="back-button" onClick={onHome}><ArrowLeft size={17} /> Kembali ke toko</button><span className={`live-badge ${live ? 'online' : ''}`}><i /> {live ? 'STATUS LIVE' : 'STATUS PESANAN'}</span></div>
      <div className="invoice-layout">
        <section className="invoice-main">
          <div className="invoice-welcome"><span className="section-kicker">TERIMA KASIH SUDAH MEMESAN</span><h1>{isPaid ? <>Pesananmu segera<br /><em>dibuat fresh.</em></> : <>Satu teguk lagi<br /><em>menuju bahagia.</em></>}</h1><p>Order ID <strong>{order.order_code}</strong> · {date}</p></div>
          <div className={`payment-status-card ${isPaid ? 'is-paid' : ''}`}>
            <span className="payment-status-icon">{isPaid ? <CircleCheck size={22} /> : <Clock3 size={22} />}</span>
            <div><small>STATUS PEMBAYARAN</small><strong>{paymentLabels[order.payment_status]}</strong><p>{isPaid ? 'Pembayaran berhasil diverifikasi oleh Midtrans.' : 'Selesaikan pembayaran di halaman Midtrans. Status akan diperbarui otomatis setelah terverifikasi.'}</p></div>
            <span className="payment-status-pill">{isPaid ? 'TERVERIFIKASI' : order.payment_status.toUpperCase()}</span>
          </div>
          {order.payment_status === 'pending' && <div className="pending-note"><ShieldCheck size={16} /> Jangan khawatir, kami baru mulai meracik setelah pembayaran terkonfirmasi.</div>}
          {(order.payment_status === 'failed' || order.payment_status === 'expired') && <div className="pending-note payment-failed">Pembayaran belum berhasil. Hubungi toko melalui WhatsApp untuk bantuan.</div>}
          <div className="timeline-card">
            <div className="timeline-heading"><span className="section-kicker">LANGKAH PESANAN</span><strong>{order.fulfillment_status === 'delivering' ? 'Dalam pengantaran' : statusLabels[order.fulfillment_status]}</strong></div>
            {order.fulfillment_status === 'cancelled' ? <div className="cancelled-message">Pesanan dibatalkan. Hubungi toko jika ini tidak sesuai.</div> : <div className="order-timeline">
              {[
                { label: 'Menunggu pembayaran', icon: Clock3 },
                { label: 'Pembayaran diterima', icon: Check },
                { label: 'Sedang dikocok / diracik', icon: Coffee },
                { label: order.fulfillment_type === 'pickup' ? 'Siap diambil' : order.fulfillment_status === 'delivering' ? 'Dalam pengantaran' : 'Siap diambil / dikirim', icon: order.fulfillment_type === 'pickup' ? PackageCheck : Truck },
                { label: 'Selesai', icon: CircleCheck },
              ].map((step, index) => {
                const Icon = step.icon
                const completed = stage >= index
                const current = stage === index
                return <div key={step.label} className={`timeline-step ${completed ? 'complete' : ''} ${current ? 'current' : ''}`}><span className="timeline-icon"><Icon size={16} /></span><span className="timeline-label">{step.label}</span></div>
              })}
            </div>}
          </div>
          <div className="invoice-card">
            <div className="invoice-card-heading"><h2>Rincian pesanan</h2><span>{items.length} item</span></div>
            <div className="invoice-items">{items.map((item, index) => <div className="invoice-item" key={item.id || `${item.product_name}-${index}`}><div><strong>{item.quantity}× {item.product_name}</strong><small>{item.size === 'regular' ? 'Regular' : 'Large'} · Manis {item.sweetness.toLowerCase()} · Es {item.ice.toLowerCase()}{item.note && ` · ${item.note}`}</small></div><strong>{formatPrice(item.subtotal)}</strong></div>)}</div>
            <div className="invoice-price-row"><span>Subtotal menu</span><strong>{formatPrice(order.subtotal)}</strong></div><div className="invoice-price-row"><span>Ongkir {order.fulfillment_type === 'pickup' ? '(ambil di toko)' : ''}</span><strong>{order.shipping_fee === 0 ? 'Gratis' : formatPrice(order.shipping_fee)}</strong></div>
            <div className="invoice-grand-total"><span>Total pembayaran</span><strong>{formatPrice(order.total)}</strong></div>
          </div>
        </section>
        <aside className="invoice-side">
          <div className="invoice-side-card"><span className="section-kicker">INFO PENGAMBILAN</span><div className="fulfillment-summary"><span>{order.fulfillment_type === 'pickup' ? <Coffee size={18} /> : <MapPin size={18} />}</span><div><strong>{order.fulfillment_type === 'pickup' ? 'Ambil di toko' : 'Kurir lokal Pringsewu'}</strong><p>{order.fulfillment_type === 'pickup' ? 'Tunjukkan invoice ini saat mengambil pesanan.' : order.delivery_address}</p></div></div>{order.delivery_notes && <p className="delivery-notes">Catatan: {order.delivery_notes}</p>}<a className="whatsapp-button" href={`https://wa.me/${phoneNumber}?text=${whatsappText}`} target="_blank" rel="noreferrer">Hubungi toko di WhatsApp <ArrowUpRight size={15} /></a></div>
          <div className="invoice-side-card reassurance"><span>🥑</span><div><strong>Dibuat fresh, khusus untukmu.</strong><p>Terima kasih sudah mendukung usaha lokal Pringsewu.</p></div></div>
          {!isSupabaseConfigured && <div className="setup-notice warning-notice">Koneksi realtime belum dikonfigurasi.</div>}
        </aside>
      </div>
    </main>
  )
}

export default OrderTracking
