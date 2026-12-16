# Club Business by Salah website

Standalone multilingual marketing website added under `website/` to preserve the existing FocusOS application at the repository root.

## Routes
- `/fr/` — French primary landing page, SEO and registration form
- `/ar/` — Arabic landing page
- `/en/` — English landing page

## Deployment
Configure Vercel with **Root Directory = website** and Framework Preset = Other (static). The site uses relative static assets under `/assets`.

## Required before launch
1. The current Vercel production URL is `https://salah-steel.vercel.app`. Canonical URLs, hreflang links, sitemap and robots.txt are configured for this domain. If you later connect a custom domain, update these URLs together.
2. Set `window.SALAH_COACH_WHATSAPP` to the real WhatsApp number in international digits (country code, no + or spaces), for example by adding it before `script.js` in each page. The form intentionally does not send to a placeholder number.
3. Add the trainer's real portrait and only verified student testimonials/results.
4. Connect a real lead storage endpoint or CRM if registrations must be saved automatically. Currently, form submission prepares a WhatsApp message once the number is configured.

No fabricated testimonials, student counts, or guaranteed outcomes are included.
