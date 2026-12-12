# Deploying FinLedger to Netlify

This project is pre-configured for **Netlify** (`netlify.toml` + `netlify/functions/api.ts`) with:
- Static frontend built to `dist/` via `npm run build` (`vite build`)
- Full backend API routes (`/api/*`) served via Netlify Functions (`esbuild` bundler)
- SPA fallback routing (`/* -> /index.html`)
- Supabase Auth + PostgreSQL storage

## 1. Add Environment Variables in Netlify
In **Netlify Dashboard -> Site configuration -> Environment variables**, add:

| Key | Purpose |
| :--- | :--- |
| `VITE_SUPABASE_URL` | Your Supabase project URL (used at build time by Vite) |
| `VITE_SUPABASE_ANON_KEY` | Your Supabase publishable key (used at build time by Vite) |
| `SUPABASE_URL` | Same Supabase project URL (used by Netlify Functions) |
| `SUPABASE_ANON_KEY` | Same Supabase publishable key (used by Netlify Functions) |
| `GEMINI_API_KEY` | Your Gemini API key (used server-side for AI Assistant & Receipt OCR) |
| `JWT_SECRET` | Any random secret string for demo session signing |

## 2. Configure Supabase Redirect URLs
In **Supabase Dashboard -> Authentication -> URL Configuration**:
- Set **Site URL** to your Netlify site URL (e.g., `https://your-site.netlify.app`).
- Add `https://your-site.netlify.app/**` to **Redirect URLs** so email confirmations and password reset links return to your deployed site.

## 3. Deploy
- **Git-connected deploy:** Push this repo to GitHub/GitLab/Bitbucket and import it in Netlify — Netlify automatically reads `netlify.toml` (`npm run build`, publish `dist`, functions `netlify/functions`).
- **CLI deploy:** Run `npm run build` and `npx netlify deploy --prod`.
