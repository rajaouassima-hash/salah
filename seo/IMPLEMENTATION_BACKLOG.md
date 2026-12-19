# SEO Implementation Backlog

## P0 — Crawlability and deployment

- [x] Identify that website files are nested under `website/` in the source repository.
- [x] Prepare a Vite build change to publish the contents of `website/` at the output root.
- [ ] Run production build and TypeScript checks.
- [ ] Deploy the branch after review.
- [ ] Verify public HTTP 200 for `/`, `/robots.txt`, `/sitemap.xml` and `/assets/*`.
- [ ] Verify `/focusos` still serves the FocusOS app.\n- [x] Exclude legacy `/fr/`, `/ar/` and `/en/` pages from sitemap/build until brand and language architecture are corrected.
- [ ] Confirm Vercel Root Directory and output configuration.

## P1 — Canonical and commercial consistency

- [ ] Confirm Salah Coach vs Club Business by Salah brand naming.
- [x] Confirm official group programme: 429 DH/month × 2 months = 858 DH total.\n- [x] Remove obsolete 1,200 DH / five-week price and 500 DH add-on from active registration flow.\n- [x] Remove stale cohort dates from registration and use dates to be confirmed.
- [ ] Confirm Rabat / Casablanca in-person delivery.
- [ ] Review language architecture: root page uses client-side language switching; nested pages are older separate pages and should not be published without a canonical/brand migration decision.
- [ ] Align sitemap URLs with canonical URLs and hreflang alternates.
- [x] Add WebSite structured data for the canonical Salah Coach site name.\n- [x] Defer Course list markup until at least three distinct courses and a compliant ItemList exist.

## P2 — On-page SEO

- [x] Set homepage primary intent to formation marketing digital au Maroc.
- [x] Update title, meta description, Open Graph metadata and Course structured data for the confirmed Salah Coach offer.
- [ ] Ensure one descriptive H1 and logical heading hierarchy per language.
- [x] Add descriptive alt text to meaningful images.
- [x] Replace irrelevant or unlicensed external images.
- [ ] Add contextual internal links between course and coaching pages.
- [ ] Review FAQ content for accuracy and usefulness.

## P3 — Content and authority

- [ ] Validate search demand using Keyword Planner and Google Trends.
- [ ] Build a keyword-to-page map from Search Console and keyword research.
- [ ] Publish practical educational articles with first-hand examples.
- [ ] Add real programme images and authorized case studies.
- [ ] Develop relevant partnerships and legitimate editorial mentions; do not buy artificial links.

## P4 — Measurement

- [ ] Connect Google Search Console.
- [ ] Verify domain/property ownership and sitemap submission.
- [ ] Connect or inspect GA4.
- [ ] Track form submissions, WhatsApp clicks and confirmed enrolments.
- [ ] Establish a baseline before setting traffic or conversion targets.

## Done on 2026-12-19

- [x] French copy now has one source: the HTML. The script no longer rewrites French on load (it used to replace the H1 and 11 other texts and strip the ↗ icons).
- [x] Structured data: WebSite + EducationalOrganization (phone, Rabat, 858 MAD offer) + Person (Salah Habchi) + FAQPage, all from visible content.
- [x] Replaced the two hot-linked third-party training photos (one returned 403) with local decorative visuals.
- [x] Added `llms.txt`, a sitemap `lastmod` and the coach photo as a sitemap image.
- [x] Added `noindex, nofollow` to the FocusOS app served at `/focusos`.
- [ ] Move to a custom domain, then update canonical, `og:url`, sitemap, robots and JSON-LD URLs together.
- [ ] Submit the sitemap in Google Search Console and request indexing of `/`.
