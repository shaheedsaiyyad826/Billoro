# Browser-based deployment guide

## GitHub
Create a repository named `billora`. Use GitHub website → Add file → Upload files. Upload the extracted project contents (not the parent folder). Commit to `main`.

## Supabase
Create a project. Run `supabase/schema.sql` in SQL Editor. Copy Project URL and anon/public key from Project Settings → API.

## Vercel
Import the GitHub repository. Add environment variables from `.env.example`. Deploy.

## Admin bootstrap
Create an account through the app. Find its UUID under Supabase Authentication → Users. Run the `update public.profiles ... role='super_admin'` SQL shown in README.

## Create distributor
The current starter database schema supports distributor/business records, but a secure admin UI for provisioning distributors is not included yet. Until implemented, create a business and distributor profile through trusted Supabase SQL only. Never allow public users to update their own role.
