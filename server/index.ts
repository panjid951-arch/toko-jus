import 'dotenv/config'
import crypto from 'node:crypto'
import express from 'express'
import cors from 'cors'
import jwt from 'jsonwebtoken'

const app = express()
app.use(cors())
app.use(express.json())

const supabaseUrl = process.env.SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const midtransServerKey = process.env.MIDTRANS_SERVER_KEY
const isProduction = process.env.MIDTRANS_IS_PRODUCTION === 'true'
const deliveryFee = Number(process.env.DELIVERY_FEE_IDR || 5000)

function configured() {
  return Boolean(supabaseUrl && serviceRoleKey)
}

async function db(path: string, init: RequestInit = {}) {
  if (!configured()) throw new Error('Supabase belum dikonfigurasi')
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: serviceRoleKey!,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(init.headers || {}),
    },
  })
  if (!response.ok) throw new Error(`Database error (${response.status})`)
  const text = await response.text()
  return text ? JSON.parse(text) : null
}

app.get('/api/health', (_req, res) => res.json({ ok: configured(), paymentConfigured: Boolean(midtransServerKey) }))

app.post('/api/checkout', async (req, res) => {
  try {
    if (!configured()) return res.status(503).json({ error: 'Database Supabase belum dikonfigurasi.' })
    if (!midtransServerKey) return res.status(503).json({ error: 'Midtrans Server Key belum dikonfigurasi.' })

    const body = req.body as {
      customer_name?: string
      customer_phone?: string
      fulfillment_type?: 'pickup' | 'delivery'
      delivery_address?: string | null
      delivery_notes?: string
      items?: Array<{ product_id: string; size: 'regular' | 'large'; quantity: number; sweetness: string; ice: string; note: string }>
    }
    if (!body.customer_name?.trim() || !/^0?\d{9,14}$/.test((body.customer_phone || '').replace(/\D/g, ''))) {
      return res.status(400).json({ error: 'Nama dan nomor WhatsApp wajib diisi dengan benar.' })
    }
    if (!body.items?.length) return res.status(400).json({ error: 'Keranjang kosong.' })
    if (body.fulfillment_type === 'delivery' && (body.delivery_address || '').trim().length < 10) {
      return res.status(400).json({ error: 'Alamat pengantaran wajib diisi.' })
    }

    const productIds = [...new Set(body.items.map((item) => item.product_id))]
    const products = await db(`products?id=in.(${productIds.map((id) => encodeURIComponent(id)).join(',')})`) as Array<Record<string, any>>
    let subtotal = 0
    const orderItems = body.items.map((item) => {
      if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) throw new Error('Jumlah produk tidak valid.')
      const product = products.find((candidate) => candidate.id === item.product_id)
      if (!product) throw new Error('Satu produk tidak ditemukan.')
      if (!product.stock_available) throw new Error(`${product.name} sedang habis.`)
      if (!['regular', 'large'].includes(item.size)) throw new Error('Ukuran produk tidak valid.')
      const unitPrice = item.size === 'regular' ? product.price_regular : product.price_large
      const lineSubtotal = unitPrice * item.quantity
      subtotal += lineSubtotal
      return {
        product_name: product.name,
        size: item.size,
        unit_price: unitPrice,
        quantity: item.quantity,
        sweetness: item.sweetness || 'Normal',
        ice: item.ice || 'Normal',
        note: (item.note || '').slice(0, 120),
        subtotal: lineSubtotal,
      }
    })

    const shipping = body.fulfillment_type === 'delivery' ? deliveryFee : 0
    const total = subtotal + shipping
    const orderCode = `PKT-${crypto.randomBytes(5).toString('hex').toUpperCase()}`
    const orderRows = await db('orders', {
      method: 'POST',
      body: JSON.stringify({
        order_code: orderCode,
        customer_name: body.customer_name.trim(),
        customer_phone: (body.customer_phone || '').replace(/[\s()+-]/g, ''),
        fulfillment_type: body.fulfillment_type,
        delivery_address: body.fulfillment_type === 'delivery' ? body.delivery_address?.trim() : null,
        delivery_notes: (body.delivery_notes || '').slice(0, 250),
        subtotal,
        shipping_fee: shipping,
        total,
        payment_status: 'pending',
        fulfillment_status: 'awaiting_payment',
      }),
    }) as Array<Record<string, any>>
    const order = orderRows[0]

    await db('order_items', {
      method: 'POST',
      body: JSON.stringify(orderItems.map((item) => ({ ...item, order_id: order.id }))),
    })

    const snapBase = isProduction ? 'https://app.midtrans.com' : 'https://app.sandbox.midtrans.com'
    const snapResponse = await fetch(`${snapBase}/snap/v1/transactions`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${midtransServerKey}:`).toString('base64')}`,
      },
      body: JSON.stringify({
        transaction_details: { order_id: orderCode, gross_amount: total },
        customer_details: { first_name: body.customer_name.trim(), phone: (body.customer_phone || '').replace(/[\s()+-]/g, '') },
        item_details: [
          ...orderItems.map((item) => ({ id: item.product_name, name: item.product_name.slice(0, 50), price: item.unit_price, quantity: item.quantity })),
          ...(shipping ? [{ id: 'ONGKIR', name: 'Ongkir Pringsewu', price: shipping, quantity: 1 }] : []),
        ],
        enabled_payments: ['credit_card', 'bca_va', 'bni_va', 'bri_va', 'mandiri_va', 'permata_va', 'gopay', 'shopeepay', 'qris'],
      }),
    })
    const snap = await snapResponse.json() as { token?: string; redirect_url?: string; error_messages?: string[] }
    if (!snapResponse.ok || !snap.token) {
      await db(`orders?id=eq.${order.id}`, { method: 'PATCH', body: JSON.stringify({ payment_status: 'failed', fulfillment_status: 'cancelled' }) })
      return res.status(502).json({ error: snap.error_messages?.join(', ') || 'Midtrans gagal membuat transaksi.' })
    }

    await db(`orders?id=eq.${order.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ midtrans_transaction_id: snap.token }),
    })
    res.status(201).json({ order: { ...order, snap_token: snap.token, redirect_url: snap.redirect_url } })
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Pesanan belum dapat dibuat.' })
  }
})

app.post('/api/midtrans/webhook', async (req, res) => {
  try {
    if (!configured() || !midtransServerKey) return res.status(503).send('not configured')
    const notification = req.body as Record<string, any>
    const signature = crypto.createHash('sha512')
      .update(`${notification.order_id}${notification.status_code}${notification.gross_amount}${midtransServerKey}`)
      .digest('hex')
    if (signature !== notification.signature_key) return res.status(403).json({ error: 'Invalid signature' })

    const orderRows = await db(`orders?order_code=eq.${encodeURIComponent(notification.order_id)}&limit=1`) as Array<Record<string, any>>
    const order = orderRows[0]
    if (!order) return res.status(404).json({ error: 'Order not found' })
    if (Number(notification.gross_amount) !== Number(order.total)) return res.status(400).json({ error: 'Invalid amount' })

    const transactionStatus = notification.transaction_status
    const fraudStatus = notification.fraud_status
    let paymentStatus = order.payment_status
    let fulfillmentStatus = order.fulfillment_status
    if (transactionStatus === 'capture' || transactionStatus === 'settlement') {
      if (fraudStatus === 'accept' || !fraudStatus) {
        paymentStatus = 'paid'
        if (fulfillmentStatus === 'awaiting_payment') fulfillmentStatus = 'payment_received'
      }
    } else if (transactionStatus === 'pending') {
      paymentStatus = 'pending'
    } else if (transactionStatus === 'deny' || transactionStatus === 'cancel') {
      paymentStatus = 'failed'
      fulfillmentStatus = 'cancelled'
    } else if (transactionStatus === 'expire') {
      paymentStatus = 'expired'
      fulfillmentStatus = 'cancelled'
    } else if (transactionStatus === 'refund' || transactionStatus === 'partial_refund') {
      paymentStatus = 'refunded'
      fulfillmentStatus = 'cancelled'
    }

    await db(`orders?id=eq.${order.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        payment_status: paymentStatus,
        fulfillment_status: fulfillmentStatus,
        midtrans_transaction_id: notification.transaction_id || order.midtrans_transaction_id,
        payment_method: notification.payment_type || null,
        updated_at: new Date().toISOString(),
      }),
    })
    res.status(200).json({ status: 'ok' })
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Webhook failed' })
  }
})

app.post('/api/orders/:orderCode/access', async (req, res) => {
  try {
    const orderCode = req.params.orderCode
    const phone = String(req.body?.customer_phone || '').replace(/\D/g, '')
    if (!phone) return res.status(400).json({ error: 'Nomor WhatsApp wajib diisi.' })
    const orders = await db(`orders?order_code=eq.${encodeURIComponent(orderCode)}&customer_phone=eq.${phone}&limit=1`) as Array<Record<string, any>>
    const order = orders[0]
    if (!order) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' })
    const items = await db(`order_items?order_id=eq.${order.id}&order=created_at.asc`) as Array<Record<string, any>>
    const secret = process.env.SUPABASE_JWT_SECRET
    const accessToken = secret
      ? jwt.sign({ role: 'authenticated', order_code: orderCode, exp: Math.floor(Date.now() / 1000) + 3600 }, secret)
      : ''
    res.json({ order, items, access_token: accessToken })
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Pesanan belum dapat dimuat.' })
  }
})

const port = Number(process.env.PORT || 3000)
if (!process.env.VERCEL) {
  app.listen(port, '0.0.0.0', () => console.log(`Toko Jus API listening on http://0.0.0.0:${port}`))
}

export default app

