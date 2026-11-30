import type { Product } from '../types'

const photos = {
  avocado: 'https://images.unsplash.com/photo-1601039641847-7857b994d704?auto=format&fit=crop&w=900&q=85',
  chocolate: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=900&q=85',
  mango: 'https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=900&q=85',
  dragon: 'https://images.unsplash.com/photo-1527325678964-54921661f888?auto=format&fit=crop&w=900&q=85',
  guava: 'https://images.unsplash.com/photo-1536511132770-e5058c7e8c46?auto=format&fit=crop&w=900&q=85',
  orange: 'https://images.unsplash.com/photo-1547514701-42782101795e?auto=format&fit=crop&w=900&q=85',
  durian: 'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?auto=format&fit=crop&w=900&q=85',
  family: 'https://images.unsplash.com/photo-1525385133512-2f3bdd039054?auto=format&fit=crop&w=900&q=85',
}

export const demoProducts: Product[] = [
  { id: 'pokat-original', slug: 'pokat-original', name: 'Pokat Kocok Original', description: 'Alpukat mentega kental, susu creamy, gula aren asli.', category: 'signature', price_regular: 15000, price_large: 20000, stock_available: true, image_url: photos.avocado, featured: true },
  { id: 'pokat-milo', slug: 'pokat-milo', name: 'Pokat Kocok Milo', description: 'Lembutnya alpukat bertemu taburan Milo melimpah.', category: 'signature', price_regular: 18000, price_large: 24000, stock_available: true, image_url: photos.chocolate },
  { id: 'pokat-keju', slug: 'pokat-keju', name: 'Pokat Kocok Keju', description: 'Paduan creamy alpukat dan parutan keju gurih.', category: 'signature', price_regular: 18000, price_large: 24000, stock_available: true, image_url: photos.avocado },
  { id: 'pokat-cokelat', slug: 'pokat-cokelat', name: 'Pokat Cokelat Lumer', description: 'Saus cokelat pekat, alpukat lembut, manisnya pas.', category: 'signature', price_regular: 18000, price_large: 24000, stock_available: true, image_url: photos.chocolate },
  { id: 'pokat-durian', slug: 'pokat-durian', name: 'Pokat Durian Aren', description: 'Alpukat pilihan dengan durian harum dan gula aren.', category: 'signature', price_regular: 22000, price_large: 29000, stock_available: true, image_url: photos.durian, featured: true },
  { id: 'jus-alpukat', slug: 'jus-alpukat', name: 'Jus Alpukat', description: 'Alpukat mentega diblender halus, segar dan mengenyangkan.', category: 'juice', price_regular: 15000, price_large: 20000, stock_available: true, image_url: photos.avocado },
  { id: 'jus-mangga', slug: 'jus-mangga', name: 'Jus Mangga', description: 'Mangga matang manis alami, dingin menyegarkan.', category: 'juice', price_regular: 12000, price_large: 16000, stock_available: true, image_url: photos.mango, featured: true },
  { id: 'jus-naga', slug: 'jus-naga', name: 'Jus Naga Merah', description: 'Buah naga merah segar dengan rasa lembut yang khas.', category: 'juice', price_regular: 12000, price_large: 16000, stock_available: true, image_url: photos.dragon },
  { id: 'jus-jambu', slug: 'jus-jambu', name: 'Jus Jambu', description: 'Jambu merah pilihan, diblender fresh setiap pesanan.', category: 'juice', price_regular: 10000, price_large: 14000, stock_available: true, image_url: photos.guava },
  { id: 'jus-jeruk', slug: 'jus-jeruk', name: 'Jus Jeruk Peras', description: 'Jeruk segar diperas langsung, manis-asam alami.', category: 'juice', price_regular: 10000, price_large: 14000, stock_available: true, image_url: photos.orange },
  { id: 'paket-rame', slug: 'paket-rame', name: 'Paket Rame-Rame', description: '4 minuman favorit, cocok buat seru-seruan bareng.', category: 'bundle', price_regular: 52000, price_large: 68000, stock_available: true, image_url: photos.family, featured: true },
  { id: 'paket-keluarga', slug: 'paket-keluarga', name: 'Paket Keluarga Pringsewu', description: '6 minuman pilihan buat dinikmati sekeluarga.', category: 'bundle', price_regular: 78000, price_large: 96000, stock_available: true, image_url: photos.family },
]

export const categoryLabels = {
  all: 'Semua Menu',
  signature: 'Pokat Kocok Signature',
  juice: 'Jus Buah Segar',
  bundle: 'Paket Hemat',
} as const
