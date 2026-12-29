# BILLORA
**Smart Business. Simple Billing.**

A cloud-first multi-business billing and management application built with Next.js and Supabase. No payment gateway is included: distributors display/share their UPI QR code and manually confirm receipt before recording payments.

## Included
- Next.js responsive web app
- Supabase Auth connection
- SQL schema for Super Admin, Distributor and Customer roles
- Business profiles, customers, products, stock, orders, invoices, payments, ledger, campaigns and audit log tables
- RLS policies to isolate distributor business data
- Dashboard summary and basic customer/product listing screens
- QR/UPI ID fields in business profile schema

## Important status
This ZIP is a deployable project foundation, not a fully completed production SaaS. The current UI has working auth connection, dashboard reads, customer/product creation and stock decrement. Invoice/order creation workflows, PDF invoice generation, QR image upload/display, customer self-service portal, reminder automation, multilingual UI, admin distributor provisioning UI and exhaustive RLS penetration testing still need implementation before real customer/business use. Do not treat the UI as complete just because the database tables exist.

## Cloud-only setup (no VS Code required)
1. Create a Supabase project at https://supabase.com.
2. Open **SQL Editor** in Supabase, create a new query, paste `supabase/schema.sql`, and run it.
3. Create your first account from the deployed app signup page (or enable signup temporarily).
4. In Supabase **Authentication → Users**, copy your account UUID.
5. In SQL Editor run:
   ```sql
   update public.profiles
   set role = 'super_admin'
   where id = 'PASTE_YOUR_AUTH_USER_UUID';
   ```
6. Upload this ZIP to a new GitHub repository using **Add file → Upload files** on GitHub's website.
7. In Vercel, import the GitHub repository and add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   Values are in Supabase **Project Settings → API**. Use only the anon/public key.
8. Deploy. Open the Vercel URL in your phone/laptop browser.

## Role model
- Super Admin: creates/manages businesses and assigns distributor users.
- Distributor: manages only their own business data.
- Customer: default role on signup; must be linked to an approved customer record by a distributor/admin.

## QR payments (manual)
- Add the distributor's UPI ID in `businesses.upi_id`.
- Store a QR image in Supabase Storage and save its public URL in `businesses.qr_image_url` (create a private bucket and signed URL flow if privacy is needed).
- Customer scans QR and pays using their UPI app.
- Distributor verifies their bank/UPI receipt and records payment. Never mark a bill paid solely because a customer shows a screenshot.

## Environment variables
Copy `.env.example` values into Vercel Project Settings → Environment Variables. Do not commit `.env.local`.
Never use the Supabase `service_role` key in browser code.

## Production checklist
- Configure Supabase Auth email/phone verification and redirect URLs.
- Restrict public signup or add invitation/approval flow.
- Assign roles only from trusted admin SQL/server functions.
- Test every RLS policy with separate admin, distributor and customer accounts.
- Add server-side validation and transaction-safe invoice/payment functions.
- Configure backups, monitoring, custom domain and legal/privacy pages.
- Do not use real customer data until security review is complete.

## Folder structure
- `app/` Next.js UI
- `lib/` Supabase client
- `supabase/schema.sql` database and RLS
