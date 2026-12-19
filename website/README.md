# Salah Coach website

The active public landing page is `website/index.html`. The site uses French as its default language, with a client-side French / English / Arabic text selector.

## Deployment architecture

The repository is built from its root with Vite. The Vite build hook copies the active files from `website/` into `dist/`, including the homepage, `assets/`, `robots.txt` and `sitemap.xml`. It also preserves the FocusOS app at `/focusos`.

Expected Vercel configuration for this architecture (confirm in project settings):
- **Root Directory:** repository root (`.`)
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

Do not set the Vercel Root Directory to `website` while relying on the repository-root Vite build hook.

## SEO and locale routes

- `/` — active Salah Coach landing page and current canonical URL.
- `/robots.txt` — crawler policy and sitemap reference.
- `/sitemap.xml` — currently lists only the active canonical homepage.
- `/fr/`, `/ar/`, `/en/` — legacy Club Business pages. These are intentionally excluded from the production build until they are rewritten with consistent Salah Coach branding, localized unique content, correct pricing and a complete canonical / hreflang strategy.

The language selector on the root page changes visible copy in the browser; it does not currently provide separate indexable language URLs. The default crawlable page is French. Do not add hreflang entries until real language-specific URLs exist.

## Current offer

- Group training: 429 DH per month.
- Duration: two months.
- Total: 858 DH.
- Next cohort dates: to be confirmed.

Keep the price in the page, registration flow and structured data synchronized.

## Registration integration

The registration form posts to the configured Google Apps Script Web App URL in `assets/script.js`. Preserve the existing endpoint and payload compatibility when changing the form. The form currently sends lead information to the configured Google Sheets integration; verify the sheet schema and test a submission after deployment.

## Trust and content

- Add the trainer's real portrait when available.
- Replace illustrative external images with authentic, authorized programme photos.
- Publish only verified testimonials and case studies.
- Do not claim guaranteed results, employment, income or unsupported credentials.

## Editing rules for SEO

- French copy lives in `index.html`. When you change a French text, update the matching `fr` key in `assets/script.js` too, so both stay identical.
- The FAQ appears twice: in the visible FAQ and in the JSON-LD `FAQPage`. Change both together.
- WhatsApp contact: 07 17 62 69 67, pre-filled message "Inscription formation".
- After a content change, update `<lastmod>` in `sitemap.xml` and the offer details in `llms.txt` if they changed.

## Offer details (Club Business by Salah)

The current offer is the "Formation initiale": 5 semaines, 22 heures, 1500 Dhs, en salle à Rabat Agdal ou en ligne partout au Maroc. If it changes, update every place together:
- `index.html`: hero price, proof strip, offer card, programme CTA card, Infos pratiques, enrollment block and form, FAQ q2/q3/q5, JSON-LD `makesOffer` (and the FAQ JSON-LD, which must match the visible FAQ).
- `assets/script.js`: `PROGRAM_TOTAL_PRICE` / `PROGRAM_LABEL` (sent to Google Sheets) and the fr/en/ar dictionaries.
- `llms.txt` and the share image `assets/images/og-club-business.jpg`.
Testimonials only state what each person learned or worked on. Add a quote, number or result only with the person's written agreement.
