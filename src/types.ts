export type Category = 'signature' | 'juice' | 'bundle'
export type Size = 'regular' | 'large'
export type Fulfillment = 'pickup' | 'delivery'
export type Sweetness = 'Normal' | 'Sedikit' | 'Tanpa gula'
export type IceLevel = 'Normal' | 'Sedikit' | 'Tanpa es'

export interface Product {
  id: string
  slug: string
  name: string
  description: string
  category: Category
  price_regular: number
  price_large: number
  stock_available: boolean
  image_url: string
  featured?: boolean
}

export interface CartItem {
  key: string
  product: Product
  size: Size
  sweetness: Sweetness
  ice: IceLevel
  quantity: number
  note: string
}

export interface ShopSettings {
  id: number
  is_open: boolean
  opening_time: string
  closing_time: string
  address: string
  updated_at?: string
}

export interface OrderItem {
  id?: string
  product_name: string
  size: Size
  unit_price: number
  quantity: number
  sweetness: string
  ice: string
  note: string
  subtotal: number
}

export interface Order {
  id: string
  order_code: string
  customer_name: string
  customer_phone: string
  fulfillment_type: Fulfillment
  delivery_address: string | null
  delivery_notes: string | null
  subtotal: number
  shipping_fee: number
  total: number
  payment_status: 'pending' | 'paid' | 'failed' | 'expired' | 'refunded'
  fulfillment_status: 'awaiting_payment' | 'payment_received' | 'preparing' | 'ready' | 'delivering' | 'completed' | 'cancelled'
  created_at: string
  items?: OrderItem[]
  xendit_invoice_id?: string
  redirect_url?: string
}
