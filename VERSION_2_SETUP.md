# BILLORA Version 2 — upgrade instructions

This package is an upgrade of the Version 1 project, not a separate blank project. Keep your existing GitHub repository and Supabase project.

## Before changing anything
1. Download/export a Supabase database backup if you have real records.
2. Do not delete the existing tables or run `schema.sql` again on the live Version 1 database.
3. Upload/replace the files from this ZIP in the same GitHub `billora` repository. Preserve your existing `.env` values in Vercel; never put a service-role key in GitHub.

## Database upgrade
1. Open Supabase → SQL Editor.
2. Create a new query and paste the complete contents of `supabase/version2_upgrade.sql`.
3. Run it once. It adds two protected database functions: `admin_create_distributor` and `record_invoice_payment`.
4. Do not rerun the original `supabase/schema.sql` on the existing project.

## Deploy
1. Commit/push the updated project to the same GitHub repository.
2. Vercel should redeploy automatically. If not, open the project in Vercel and select Redeploy.
3. Keep `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` as existing environment variables.
4. Open `/billing` for Billing Studio and `/admin` for Distributor Admin. Links are also added to the dashboard sidebar.

## New Version 2 functions
- Distributor Admin: Super Admin can link an already registered user to a new business and assign distributor role through a protected SQL function.
- Billing Studio: create an invoice with line items, deduct stock, print/save invoice using the browser's Print → Save as PDF, and record a verified manual payment.
- Payment recording is atomic in PostgreSQL: it updates invoice paid/status and writes payment + ledger + audit rows together.
- QR/UPI is still manual. Customer pays by scanning the distributor's QR; distributor verifies the transaction in their bank/UPI app before recording it.

## Important limitations — do not treat this as a finished commercial SaaS yet
This is a Version 2 upgrade foundation, not a fully production-certified product. The current release does not yet include a finished customer self-service portal/order cart, full multilingual translation coverage, QR image upload UI, automatic WhatsApp/SMS delivery, purchase/returns/credit-note workflows, branch/staff permissions, or a complete security audit. Invoice print uses the browser print dialog rather than a branded server-generated PDF. Test with dummy records first and review RLS policies before real customer data.

## Distributor onboarding
A distributor must first sign up through the BILLORA login page. Then Super Admin opens Distributor Admin and selects the registered user to create/link their business. Never let a user change their own role manually.

## Build check
Run `npm install` and `npm run lint` (TypeScript check) in a Node environment or your CI. Vercel build output is the final check after pushing. This ZIP has not been validated against your live Supabase project; test in a safe project first.
