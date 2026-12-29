-- BILLORA database foundation
-- Run this entire file in Supabase SQL Editor.
create extension if not exists pgcrypto;

create type public.app_role as enum ('super_admin','distributor','customer');
create type public.invoice_status as enum ('draft','issued','partially_paid','paid','cancelled');
create type public.order_status as enum ('pending','accepted','processing','completed','rejected','cancelled');

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid references auth.users(id) on delete set null,
  phone text, address text, gst_number text, upi_id text, logo_url text, qr_image_url text,
  business_type text default 'general',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  role public.app_role not null default 'customer',
  business_id uuid references public.businesses(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete set null,
  full_name text not null,
  phone text,
  email text,
  address text,
  approved boolean not null default false,
  credit_limit numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  sku text,
  description text,
  category text,
  image_url text,
  price numeric(14,2) not null default 0 check(price >= 0),
  cost_price numeric(14,2) not null default 0 check(cost_price >= 0),
  stock_qty numeric(14,3) not null default 0,
  is_available boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique,
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  status public.order_status not null default 'pending',
  subtotal numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  notes text,
  created_at timestamptz not null default now()
);
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity numeric(14,3) not null check(quantity > 0),
  unit_price numeric(14,2) not null check(unit_price >= 0),
  line_total numeric(14,2) not null
);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_no text not null unique,
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  order_id uuid references public.orders(id) on delete set null,
  subtotal numeric(14,2) not null default 0,
  tax numeric(14,2) not null default 0,
  previous_due numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  paid numeric(14,2) not null default 0,
  due_date date,
  status public.invoice_status not null default 'issued',
  notes text,
  created_at timestamptz not null default now()
);
create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity numeric(14,3) not null,
  unit_price numeric(14,2) not null,
  line_total numeric(14,2) not null
);
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  invoice_id uuid references public.invoices(id) on delete set null,
  amount numeric(14,2) not null check(amount > 0),
  payment_mode text not null default 'UPI',
  reference_no text,
  received_at timestamptz not null default now(),
  notes text
);
create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  invoice_id uuid references public.invoices(id) on delete set null,
  payment_id uuid references public.payments(id) on delete set null,
  entry_type text not null check(entry_type in ('debit','credit','adjustment')),
  amount numeric(14,2) not null check(amount >= 0),
  description text,
  created_at timestamptz not null default now()
);
create table public.festival_campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text,
  background_url text,
  watermark text,
  active boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  business_id uuid references public.businesses(id) on delete set null,
  action text not null,
  entity_type text,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index customers_business_idx on public.customers(business_id);
create index products_business_idx on public.products(business_id);
create index invoices_business_created_idx on public.invoices(business_id,created_at desc);
create index orders_business_created_idx on public.orders(business_id,created_at desc);
create index payments_business_received_idx on public.payments(business_id,received_at desc);

create or replace function public.current_role()
returns public.app_role language sql stable security definer set search_path=public
as $$ select role from public.profiles where id=auth.uid() $$;

create or replace function public.current_business_id()
returns uuid language sql stable security definer set search_path=public
as $$ select business_id from public.profiles where id=auth.uid() $$;

create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select coalesce(public.current_role()='super_admin',false) $$;

create or replace function public.is_business_member(target_business uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select public.is_super_admin() or (public.current_role()='distributor' and public.current_business_id()=target_business) $$;

-- Profiles: users can read their own profile; admins can manage all. Role assignment is not self-service.
alter table public.profiles enable row level security;
create policy "profile self read" on public.profiles for select to authenticated using(id=auth.uid() or public.is_super_admin());
create policy "profile admin manage" on public.profiles for all to authenticated using(public.is_super_admin()) with check(public.is_super_admin());

alter table public.businesses enable row level security;
create policy "business visibility" on public.businesses for select to authenticated using(public.is_super_admin() or owner_id=auth.uid() or id=public.current_business_id());
create policy "business admin create" on public.businesses for insert to authenticated with check(public.is_super_admin());
create policy "business admin update" on public.businesses for update to authenticated using(public.is_super_admin()) with check(public.is_super_admin());
create policy "business owner update" on public.businesses for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());

alter table public.customers enable row level security;
create policy "customers scoped read" on public.customers for select to authenticated using(public.is_business_member(business_id) or profile_id=auth.uid());
create policy "distributor add customers" on public.customers for insert to authenticated with check(public.is_super_admin() or (public.current_role()='distributor' and business_id=public.current_business_id()));
create policy "distributor update customers" on public.customers for update to authenticated using(public.is_business_member(business_id)) with check(public.is_business_member(business_id));
create policy "distributor delete customers" on public.customers for delete to authenticated using(public.is_business_member(business_id));

alter table public.products enable row level security;
create policy "products read" on public.products for select to authenticated using(public.is_business_member(business_id) or (is_available=true and stock_qty>0));
create policy "products insert" on public.products for insert to authenticated with check(public.is_business_member(business_id));
create policy "products update" on public.products for update to authenticated using(public.is_business_member(business_id)) with check(public.is_business_member(business_id));
create policy "products delete" on public.products for delete to authenticated using(public.is_business_member(business_id));

alter table public.orders enable row level security;
create policy "orders read" on public.orders for select to authenticated using(public.is_business_member(business_id) or customer_id in (select id from public.customers where profile_id=auth.uid() and approved=true));
create policy "orders create" on public.orders for insert to authenticated with check(public.is_super_admin() or (public.current_role()='customer' and customer_id in (select id from public.customers where profile_id=auth.uid() and approved=true)) or (public.current_role()='distributor' and business_id=public.current_business_id()));
create policy "orders update" on public.orders for update to authenticated using(public.is_business_member(business_id)) with check(public.is_business_member(business_id));
create policy "orders delete" on public.orders for delete to authenticated using(public.is_business_member(business_id));

alter table public.order_items enable row level security;
create policy "order items scoped" on public.order_items for all to authenticated using(order_id in (select id from public.orders)) with check(order_id in (select id from public.orders));

alter table public.invoices enable row level security;
create policy "invoices scoped read" on public.invoices for select to authenticated using(public.is_business_member(business_id) or customer_id in (select id from public.customers where profile_id=auth.uid() and approved=true));
create policy "invoices create" on public.invoices for insert to authenticated with check(public.is_business_member(business_id));
create policy "invoices update" on public.invoices for update to authenticated using(public.is_business_member(business_id)) with check(public.is_business_member(business_id));
create policy "invoices delete" on public.invoices for delete to authenticated using(public.is_super_admin());

alter table public.invoice_items enable row level security;
create policy "invoice items scoped" on public.invoice_items for select to authenticated using(invoice_id in (select id from public.invoices));
create policy "invoice items write" on public.invoice_items for all to authenticated using(invoice_id in (select id from public.invoices where public.is_business_member(business_id))) with check(invoice_id in (select id from public.invoices where public.is_business_member(business_id)));

alter table public.payments enable row level security;
create policy "payments scoped read" on public.payments for select to authenticated using(public.is_business_member(business_id) or customer_id in (select id from public.customers where profile_id=auth.uid() and approved=true));
create policy "payments insert" on public.payments for insert to authenticated with check(public.is_business_member(business_id));
create policy "payments update" on public.payments for update to authenticated using(public.is_business_member(business_id)) with check(public.is_business_member(business_id));

alter table public.ledger_entries enable row level security;
create policy "ledger scoped" on public.ledger_entries for select to authenticated using(public.is_business_member(business_id) or customer_id in (select id from public.customers where profile_id=auth.uid() and approved=true));
create policy "ledger write" on public.ledger_entries for all to authenticated using(public.is_business_member(business_id)) with check(public.is_business_member(business_id));

alter table public.festival_campaigns enable row level security;
create policy "campaign read active" on public.festival_campaigns for select to authenticated using(active=true or public.is_super_admin());
create policy "campaign admin manage" on public.festival_campaigns for all to authenticated using(public.is_super_admin()) with check(public.is_super_admin());

alter table public.audit_logs enable row level security;
create policy "audit admin read" on public.audit_logs for select to authenticated using(public.is_super_admin());
create policy "audit scoped insert" on public.audit_logs for insert to authenticated with check(actor_id=auth.uid() and (business_id is null or public.is_business_member(business_id)));

-- Create a profile automatically after signup. New users are customers by default.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
  insert into public.profiles(id,full_name,phone,role)
  values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''),new.raw_user_meta_data->>'phone','customer');
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

-- NOTE: first Super Admin must be assigned manually in SQL Editor after signing up:
-- update public.profiles set role='super_admin' where id='YOUR_AUTH_USER_UUID';
-- Do not expose service_role key in client code.
