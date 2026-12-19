# Technical SEO Implementation — Branch Notes

**Branch:** `seo/fix-public-routes-and-seo-baseline`  
**Updated:** 2026-12-19

## Active site architecture

The live root page is the Salah Coach site stored in `website/index.html`. The repository also contains older nested pages under `website/fr/`, `website/ar/` and `website/en/` branded as Club Business by Salah. These are not equivalent to the active root page.

The root page's language selector changes visible text using client-side JavaScript and localStorage; it does not create distinct indexable URLs. Until localized pages are rebuilt with consistent branding and content, the sitemap should list only the canonical root page.

## Changes prepared

### `vite.config.ts`
- Copies the active website root files into Vite's `dist/` output.
- Preserves the existing FocusOS app copy at `/focusos`.
- Excludes legacy `fr`, `ar`, and `en` folders from publication until they are rebuilt as Salah Coach language pages.
- This should make root `/robots.txt` and `/sitemap.xml` available when Vercel builds from the repository root.

### `website/index.html`
- Updated title to target `formation marketing digital au Maroc`.
- Rewrote the meta description around the real programme and price.
- Updated Open Graph title, description, URL and locale.
- Removed the obsolete meta keywords tag (Google does not use it for ranking).
- Added Google-supported `WebSite` JSON-LD with the preferred site name `Salah Coach`, and added `og:site_name`.\n- Did not add `Course` rich-result markup: the current offer is one group programme, while Google's Course list rich result requires at least three courses and an ItemList.
- Preserved the existing canonical root URL and one H1.
- Replaced the stale five-week registration heading, dates and 1,200 DH price with the confirmed two-month offer.

### `website/assets/script.js`
- Replaced old 1,200 / 1,700 DH calculations with a single source of truth: 429 DH × 2 months = 858 DH.
- Removed the old optional 500 DH editing add-on from the active registration form.
- Updated the submitted Google Sheets payload to reflect the new programme price, duration and dates-to-be-confirmed.
- Preserved the existing Google Sheets endpoint and payload fields for compatibility, setting the old add-on fields to `Non` and `0`.

### `website/sitemap.xml`
- Lists only the active canonical root page.
- Does not advertise legacy locale routes that are not currently part of the active Salah Coach architecture.

### `website/robots.txt`
- Allows crawling and points to the root sitemap.

## Deployment configuration to verify

Expected repository-root Vercel configuration for this architecture:
- Root Directory: repository root (`.`)
- Build command: `npm run build`
- Output directory: `dist`

The connected Vercel project settings were not directly inspected. Confirm these values before merging or deploying. If Vercel is configured with Root Directory = `website`, the Vite plugin change will not run and the deployment plan must be adjusted.

## Structured data decision\n\nGoogle retired the old Course Info search feature in 2025. The current Course list feature has separate eligibility requirements, including at least three genuine courses and an ItemList. Salah Coach currently presents one group programme with modules, not three separate courses. Keep Course list markup out until there are three distinct courses with their own content and URLs. Use WebSite structured data for the homepage site name instead.\n\n## Google Search documentation used

- Site names and WebSite structured data: https://developers.google.com/search/docs/appearance/site-names
- Course list structured data requirements (at least three distinct courses and an ItemList): https://developers.google.com/search/docs/appearance/structured-data/course
- Google's 2025 retirement of the old Course Info search feature: https://developers.google.com/search/blog/2025/06/simplifying-search-results
- Sitemap creation and submission: https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap
- Title links: https://developers.google.com/search/docs/appearance/title-link
- Snippets and meta descriptions: https://developers.google.com/search/docs/appearance/snippet

## Remaining technical work

- Run `npm run build` and `npm run lint` in the repository environment.
- Verify `dist/index.html`, `dist/robots.txt`, `dist/sitemap.xml`, `dist/assets/script.js` exist after build.
- Verify `dist/focusos/index.html` still exists.
- Deploy a preview and confirm public HTTP 200 for root, robots, sitemap and static assets.
- Check JSON-LD with Schema Markup Validator / Rich Results Test.
- Run Lighthouse and PageSpeed Insights on the deployed page.
- Replace externally hosted illustrative images with authentic, authorized programme photos when available.
- Consider dedicated /en/ and /ar/ pages only after unique localized content and a stable URL strategy are ready.

## Update 2026-12-19

- **Language copy.** French text is served in the HTML and is what crawlers and link previews read. `setLanguage()` now keeps the French HTML untouched and restores it when the visitor switches back to FR; EN and AR still come from the dictionaries. Before this change the French dictionary replaced the H1 and 11 other strings after load, so raw HTML and rendered DOM disagreed.
- **Structured data.** One JSON-LD `@graph`: `WebSite`, `EducationalOrganization` (telephone, Rabat, `makesOffer` 858 MAD), `Person` (Salah Habchi) and `FAQPage`. Course list markup is still deferred for the reasons above. FAQ rich results are limited by Google to authoritative government and health sites, so `FAQPage` is there for machine understanding, not for a rich result. Keep the FAQ JSON-LD identical to the visible FAQ when either changes.
- **Images.** The two training-format photos were hot-linked from third-party sites (one returned 403). They are replaced by local CSS visuals until authorised session photos exist.
- **AI crawlers.** `llms.txt` summarises the offer, the programme, limits (not a diploma, no income guarantee) and contact links.
- **FocusOS.** `/focusos` serves an unrelated app from the same build; its HTML now carries `noindex, nofollow`.
