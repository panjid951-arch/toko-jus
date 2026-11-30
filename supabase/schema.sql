create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'customer' check (role in ('customer','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  description text not null default '',
  category text not null check (category in ('signature','juice','bundle')),
  price_regular integer not null check (price_regular >= 0),
  price_large integer not null check (price_large >= 0),
  stock_available boolean not null default true,
  image_url text not null default '',
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.shop_settings (
  id smallint primary key check (id = 1),
  is_open boolean not null default true,
  opening_time text not null default '10:00',
  closing_time text not null default '21:00',
  address text not null default 'Pringsewu, Lampung',
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text unique not null,
  customer_name text not null,
  customer_phone text not null,
  fulfillment_type text not null check (fulfillment_type in ('pickup','delivery')),
  delivery_address text,
  delivery_notes text,
  subtotal integer not null,
  shipping_fee integer not null default 0,
  total integer not null,
  payment_status text not null default 'pending' check (payment_status in ('pending','paid','failed','expired','refunded')),
  fulfillment_status text not null default 'awaiting_payment' check (fulfillment_status in ('awaiting_payment','payment_received','preparing','ready','delivering','completed','cancelled')),
  xendit_invoice_id text,
  payment_method text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_name text not null,
  size text not null check (size in ('regular','large')),
  unit_price integer not null,
  quantity integer not null check (quantity > 0),
  sweetness text not null default 'Normal',
  ice text not null default 'Normal',
  note text not null default '',
  subtotal integer not null,
  created_at timestamptz not null default now()
);

alter table public.orders add column if not exists xendit_invoice_id text;
alter table public.orders drop column if exists midtrans_transaction_id;

alter table public.products enable row level security;
alter table public.shop_settings enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.profiles enable row level security;

drop policy if exists "Public can read products" on public.products;
create policy "Public can read products" on public.products for select using (true);
drop policy if exists "Admins can manage products" on public.products;
create policy "Admins can manage products" on public.products for all using (
  exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
) with check (
  exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
);

drop policy if exists "Public can read settings" on public.shop_settings;
create policy "Public can read settings" on public.shop_settings for select using (true);
drop policy if exists "Admins can manage settings" on public.shop_settings;
create policy "Admins can manage settings" on public.shop_settings for all using (
  exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
) with check (
  exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
);

drop policy if exists "Admin can read orders" on public.orders;
create policy "Admin can read orders" on public.orders for select using (
  exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
);
drop policy if exists "Admin can update orders" on public.orders;
create policy "Admin can update orders" on public.orders for update using (
  exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
) with check (
  exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
);
drop policy if exists "Admin can read order items" on public.order_items;
create policy "Admin can read order items" on public.order_items for select using (
  exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
);
drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile" on public.profiles for select using (auth.uid() = id);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, role) values (new.id, 'customer') on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

insert into public.shop_settings(id, is_open, opening_time, closing_time, address)
values (1, true, '10:00', '21:00', 'Pringsewu, Lampung')
on conflict (id) do nothing;

insert into public.products (
  slug, name, description, category, price_regular, price_large,
  stock_available, image_url, featured
) values
  ('pokat-original', 'Pokat Kocok Original', 'Alpukat mentega kental, susu creamy, gula aren asli.', 'signature', 15000, 20000, true, 'https://images.unsplash.com/photo-1601039641847-7857b994d704?auto=format&fit=crop&w=900&q=85', true),
  ('pokat-milo', 'Pokat Kocok Milo', 'Lembutnya alpukat bertemu taburan Milo melimpah.', 'signature', 18000, 24000, true, 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=900&q=85', false),
  ('pokat-keju', 'Pokat Kocok Keju', 'Paduan creamy alpukat dan parutan keju gurih.', 'signature', 18000, 24000, true, 'https://images.unsplash.com/photo-1601039641847-7857b994d704?auto=format&fit=crop&w=900&q=85', false),
  ('pokat-cokelat', 'Pokat Cokelat Lumer', 'Saus cokelat pekat, alpukat lembut, manisnya pas.', 'signature', 18000, 24000, true, 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=900&q=85', false),
  ('pokat-durian', 'Pokat Durian Aren', 'Alpukat pilihan dengan durian harum dan gula aren.', 'signature', 22000, 29000, true, 'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?auto=format&fit=crop&w=900&q=85', true),
  ('jus-alpukat', 'Jus Alpukat', 'Alpukat mentega diblender halus, segar dan mengenyangkan.', 'juice', 15000, 20000, true, 'https://images.unsplash.com/photo-1601039641847-7857b994d704?auto=format&fit=crop&w=900&q=85', false),
  ('jus-mangga', 'Jus Mangga', 'Mangga matang manis alami, dingin menyegarkan.', 'juice', 12000, 16000, true, 'https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=900&q=85', true),
  ('jus-naga', 'Jus Naga Merah', 'Buah naga merah segar dengan rasa lembut yang khas.', 'juice', 12000, 16000, true, 'https://images.unsplash.com/photo-1527325678964-54921661f888?auto=format&fit=crop&w=900&q=85', false),
  ('jus-jambu', 'Jus Jambu', 'Jambu merah pilihan, diblender fresh setiap pesanan.', 'juice', 10000, 14000, true, 'https://images.unsplash.com/photo-1536511132770-e5058c7e8c46?auto=format&fit=crop&w=900&q=85', false),
  ('jus-jeruk', 'Jus Jeruk Peras', 'Jeruk segar diperas langsung, manis-asam alami.', 'juice', 10000, 14000, true, 'https://images.unsplash.com/photo-1547514701-42782101795e?auto=format&fit=crop&w=900&q=85', false),
  ('paket-rame', 'Paket Rame-Rame', '4 minuman favorit, cocok buat seru-seruan bareng.', 'bundle', 52000, 68000, true, 'https://images.unsplash.com/photo-1525385133512-2f3bdd039054?auto=format&fit=crop&w=900&q=85', true),
  ('paket-keluarga', 'Paket Keluarga Pringsewu', '6 minuman pilihan buat dinikmati sekeluarga.', 'bundle', 78000, 96000, true, 'https://images.unsplash.com/photo-1525385133512-2f3bdd039054?auto=format&fit=crop&w=900&q=85', false)
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  category = excluded.category,
  price_regular = excluded.price_regular,
  price_large = excluded.price_large,
  stock_available = excluded.stock_available,
  image_url = excluded.image_url,
  featured = excluded.featured,
  updated_at = now();

drop policy if exists "Tracking token can read matching order" on public.orders;
create policy "Tracking token can read matching order" on public.orders for select using (
  coalesce(auth.jwt()->>'order_code', '') = order_code
);

do $$
begin
  alter publication supabase_realtime add table public.products;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.shop_settings;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null;
end $$;

