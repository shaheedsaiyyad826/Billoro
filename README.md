# BILLORA — Version 2

Smart Business. Simple Billing.

BILLORA is a multi-business billing and customer management web app built with Next.js, TypeScript, Tailwind CSS and Supabase.

## Setup
- For the original first-time setup, see `DEPLOYMENT.md`.
- If you already run Version 1, follow `VERSION_2_SETUP.md` and run only `supabase/version2_upgrade.sql` against your existing database.
- Never expose the Supabase `service_role` key in browser code or GitHub.

## Version 2 additions
- Billing Studio at `/billing`: invoice creation with items, stock deduction, invoice list, print/save-to-PDF via browser, and manual payment recording.
- Distributor Admin at `/admin`: Super Admin can onboard an existing registered user into a distributor business.
- Atomic payment RPC writes payment, updates invoice balance/status, and creates ledger/audit entries.

## Current release status
This is an upgrade foundation and not yet a fully finished commercial SaaS. The customer self-service portal, complete multilingual UI, QR image upload UI, automatic WhatsApp/SMS sending, returns/purchases/credit notes, staff/branch permissions and full security audit remain future work. See `VERSION_2_SETUP.md` before deployment.
