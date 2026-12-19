# SEO Validation Report

**Date:** 2026-12-19  
**Branch:** `seo/fix-public-routes-and-seo-baseline`

## Source-level checks performed

| Check | Result | Evidence |
|---|---|---|
| Exactly one H1 | Pass | One `<h1 data-i18n="hero_title">` in active homepage source |
| Canonical tag | Pass | One canonical pointing to `https://salah-steel.vercel.app/` |
| Open Graph URL | Pass | One `og:url` pointing to canonical root |
| Title updated | Pass | Targets formation marketing digital au Maroc |
| Meta description updated | Pass | Describes two-month programme and confirmed price |
| WebSite JSON-LD present | Pass | Valid JSON-LD with site name Salah Coach and canonical root URL |
| Old 1,200 DH / 1,700 DH values removed from active HTML/JS | Pass | String scan of active homepage and registration script |
| Old five-week cohort dates removed from active HTML/JS | Pass | String scan |
| Old 500 DH editing add-on removed from active registration UI | Pass | No add-on field or price calculation remains |
| Form payload price | Pass | 858 total, 429 monthly, two-month duration |
| Google Sheets integration | Preserved | Existing web app endpoint and field names retained |
| Root sitemap | Updated | Only active canonical homepage included |
| Legacy language pages | Excluded from Vite publication | Vite plugin skips old `fr`, `ar`, `en` directories |
| FocusOS path | Preserved in source logic | Existing copy to `dist/focusos/index.html` retained |

## Production checks

The live production page was re-fetched before these branch changes. It still showed the obsolete 1,200 DH / five-week registration section. Production also returned 404 for `/robots.txt`, `/sitemap.xml`, `/fr/`, `/ar/` and `/en/` during the same check.

These results describe the currently deployed production version, not the updated branch.

## Not yet validated

- No full Vite build has been run from the connected environment.
- No TypeScript/lint run has been completed.
- No branch preview URL has been confirmed after the latest changes.
- No production deployment has occurred from this branch.
- No Search Console, GA4, Keyword Planner, Ahrefs or Semrush account data was available.
- No Core Web Vitals or Lighthouse scores have been measured.
- Google Sheets delivery has not been end-to-end tested.

## Release gate

Do not call the SEO fix live until the PR is merged, Vercel deploys successfully, and the public page shows the confirmed offer. Then verify HTTP 200 for the homepage, robots.txt, sitemap.xml and static assets, and check that FocusOS still works.
