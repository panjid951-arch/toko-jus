import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2, CreditCard, LoaderCircle, MapPin, Store, X } from 'lucide-react'
import type { CartItem, Fulfillment, Order } from './types'

declare global {
  interface Window {
    snap?: {
      pay: (token: string, callbacks: {
        onSuccess: () => void
        onPending: () => void
        onError: () => void
        onClose: () => void
      }) => void
    }
  }
}

const formatPrice = (price: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(price)
const clientKey = import.meta.env.VITE_MIDTRANS_CLIENT_KEY as string | undefined

interface CheckoutProps {
  cart: CartItem[]
  onClose: () => void
  onTracking: (orderCode: string, phone: string) => void
}

function Checkout({ cart, onClose, onTracking }: CheckoutProps) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [fulfillment, setFulfillment] = useState<Fulfillment>('pickup')
  const [address, setAddress] = useState('')
  const [deliveryNotes, setDeliveryNotes] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null)
  const [snapReady, setSnapReady] = useState(false)

  const subtotal = useMemo(() => cart.reduce((total, item) => {
    const price = item.size === 'regular' ? item.product.price_regular : item.product.price_large
    return total + price * item.quantity
  }, 0), [cart])
  const shipping = fulfillment === 'delivery' ? Number(import.meta.env.VITE_DELIVERY_FEE_IDR || 5000) : 0

  useEffect(() => {
    if (!clientKey) return
    const isProduction = !clientKey.startsWith('SB-')
    const scriptUrl = isProduction ? 'https://app.midtrans.com/snap/snap.js' : 'https://app.sandbox.midtrans.com/snap/snap.js'
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${scriptUrl}"]`)
    if (existing) {
      if (window.snap) setSnapReady(true)
      else existing.addEventListener('load', () => setSnapReady(true), { once: true })
      return
    }
    const script = document.createElement('script')
    script.src = scriptUrl
    script.async = true
    script.dataset.clientKey = clientKey
    script.onload = () => setSnapReady(true)
    script.onerror = () => setError('Halaman pembayaran belum dapat dimuat. Silakan coba lagi.')
    document.body.appendChild(script)
    return () => { script.onload = null; script.onerror = null }
  }, [])

  const launchPayment = (order: Order) => {
    if (!order.snap_token || !window.snap) return
    window.snap.pay(order.snap_token, {
      onSuccess: () => onTracking(order.order_code, phone),
      onPending: () => onTracking(order.order_code, phone),
      onError: () => { setError('Pembayaran belum berhasil diproses. Status pesanan tetap menunggu konfirmasi gateway.'); onTracking(order.order_code, phone) },
      onClose: () => onTracking(order.order_code, phone),
    })
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    if (!cart.length) return
    if (!clientKey) {
      setError('Pembayaran belum dikonfigurasi. Admin toko perlu memasang Client Key Midtrans.')
      return
    }
    const normalizedPhone = phone.replace(/[\s()+-]/g, '')
    if (!/^0?\d{9,14}$/.test(normalizedPhone)) {
      setError('Masukkan nomor WhatsApp yang aktif dengan format yang benar.')
      return
    }
    if (fulfillment === 'delivery' && address.trim().length < 10) {
      setError('Masukkan alamat pengantaran lengkap di area Pringsewu.')
      return
    }
    setSubmitting(true)
    try {
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL || ''}/api/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: name.trim(),
          customer_phone: normalizedPhone,
          fulfillment_type: fulfillment,
          delivery_address: fulfillment === 'delivery' ? address.trim() : null,
          delivery_notes: deliveryNotes.trim(),
          items: cart.map((item) => ({
            product_id: item.product.id,
            size: item.size,
            quantity: item.quantity,
            sweetness: item.sweetness,
            ice: item.ice,
            note: item.note.trim(),
          })),
        }),
      })
      const payload = await response.json() as { order?: Order; error?: string }
      if (!response.ok || !payload.order) throw new Error(payload.error || 'Pesanan belum dapat dibuat.')
      setCreatedOrder(payload.order)
      sessionStorage.setItem('tracking_phone', normalizedPhone)
      if (payload.order.snap_token && window.snap && snapReady) launchPayment({ ...payload.order, customer_phone: normalizedPhone })
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Terjadi kendala saat membuat pesanan.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="overlay checkout-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="checkout-modal">
        <div className="checkout-top"><button type="button" className="back-button" onClick={onClose}><ArrowLeft size={17} /> Kembali ke menu</button><button type="button" className="icon-button" onClick={onClose} aria-label="Tutup checkout"><X size={20} /></button></div>
        {!createdOrder ? <>
          <div className="checkout-title"><span className="section-kicker">TINGGAL SELANGKAH LAGI</span><h2>Pesanan enakmu<br /><em>dimulai di sini.</em></h2></div>
          <form onSubmit={submit}>
            <div className="checkout-form-grid">
              <div className="checkout-fields">
                <label className="field-label">Nama lengkap<input required minLength={2} maxLength={80} autoComplete="name" placeholder="Nama kamu" value={name} onChange={(event) => setName(event.target.value)} /></label>
                <label className="field-label">Nomor WhatsApp<input required inputMode="tel" autoComplete="tel" placeholder="08xx xxxx xxxx" value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
                <fieldset className="fulfillment-field"><legend>Cara menikmati</legend>
                  <div className="fulfillment-options">
                    <button type="button" className={fulfillment === 'pickup' ? 'selected' : ''} onClick={() => setFulfillment('pickup')}><Store size={18} /><span>Ambil di toko<small>Tanpa ongkir</small></span></button>
                    <button type="button" className={fulfillment === 'delivery' ? 'selected' : ''} onClick={() => setFulfillment('delivery')}><MapPin size={18} /><span>Kurir lokal<small>Area Pringsewu</small></span></button>
                  </div>
                </fieldset>
                {fulfillment === 'delivery' && <>
                  <label className="field-label">Alamat pengantaran<input required minLength={10} maxLength={300} autoComplete="street-address" placeholder="Jalan, nomor rumah, kelurahan, kecamatan" value={address} onChange={(event) => setAddress(event.target.value)} /></label>
                  <label className="field-label">Catatan pengiriman <span className="optional">(opsional)</span><textarea maxLength={250} rows={2} placeholder="Patokan rumah, titip ke..." value={deliveryNotes} onChange={(event) => setDeliveryNotes(event.target.value)} /></label>
                </>}
              </div>
              <div className="checkout-order-summary">
                <h3>Ringkasan pesanan</h3>
                <div className="summary-items">{cart.map((item) => {
                  const unitPrice = item.size === 'regular' ? item.product.price_regular : item.product.price_large
                  return <div className="summary-item" key={item.key}><span><b>{item.quantity}×</b> {item.product.name}<small>{item.size === 'regular' ? 'Regular' : 'Large'} · Manis {item.sweetness.toLowerCase()} · Es {item.ice.toLowerCase()}{item.note && ` · ${item.note}`}</small></span><strong>{formatPrice(unitPrice * item.quantity)}</strong></div>
                })}</div>
                <div className="summary-total"><span>Subtotal</span><strong>{formatPrice(subtotal)}</strong></div>
                <div className="summary-total"><span>Ongkir {fulfillment === 'pickup' ? '(ambil di toko)' : '(Pringsewu)'}</span><strong>{fulfillment === 'pickup' ? 'Gratis' : formatPrice(shipping)}</strong></div>
                <div className="summary-grand"><span>Total pembayaran</span><strong>{formatPrice(subtotal + shipping)}</strong></div>
                <div className="secure-payment"><CreditCard size={16} /><span>Pembayaran aman oleh <b>Midtrans</b><small>QRIS · E-wallet · Transfer bank · Kartu</small></span></div>
              </div>
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button type="submit" className="checkout-submit" disabled={submitting || !clientKey}>
              {submitting ? <><LoaderCircle size={17} className="spinner" /> Menyiapkan pesanan...</> : <>Buat pesanan & bayar <ArrowRight size={17} /></>}
            </button>
            {!clientKey && <p className="integration-hint">Checkout aktif setelah Client Key Midtrans dan konfigurasi server dipasang.</p>}
          </form>
        </> : <div className="payment-created">
          <span className="created-icon"><CheckCircle2 size={30} /></span>
          <span className="section-kicker">PESANAN TERCATAT</span>
          <h2>Hampir siap<br /><em>dinikmati.</em></h2>
          <p>Order ID <strong>{createdOrder.order_code}</strong>. Status pembayaran akan berubah hanya setelah notifikasi resmi Midtrans terverifikasi.</p>
          {createdOrder.redirect_url && <a className="checkout-submit payment-link" href={createdOrder.redirect_url} target="_blank" rel="noreferrer">Lanjutkan ke pembayaran Midtrans <ArrowRight size={17} /></a>}
          {createdOrder.snap_token && snapReady && <button type="button" className="checkout-submit" onClick={() => launchPayment({ ...createdOrder, customer_phone: phone })}>Buka pembayaran <ArrowRight size={17} /></button>}
          <button type="button" className="track-link" onClick={() => onTracking(createdOrder.order_code, phone)}>Lihat invoice & lacak pesanan <ArrowRight size={16} /></button>
          {error && <p className="form-error" role="alert">{error}</p>}
        </div>}
      </section>
    </div>
  )
}

export default Checkout
