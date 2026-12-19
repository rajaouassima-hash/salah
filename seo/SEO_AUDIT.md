# Salah Coach SEO Audit

**Audit date:** 2026-12-19  
**Live URL inspected:** https://salah-steel.vercel.app/  
**Repository inspected:** https://github.com/rajaouassima-hash/salah (main)  
**Method:** Rendered-page extraction, HTTP endpoint checks, source inspection, repository configuration review and Morocco-targeted SERP sampling.

## Executive summary

The website has a relevant commercial theme: practical digital marketing, Meta Ads, e-commerce, business development and applied AI training. The strongest positioning opportunity is to connect these skills to practical business execution rather than present a generic list of courses.

The highest-priority technical issue is the publishing path for static website files. The repository stores the public site under `website/`, while the Vite build currently copies that directory into `dist/website/`. In a repository-root Vercel build, this leaves the language routes and SEO files nested instead of publishing them at the domain root. The public checks performed on 2026-12-19 returned 404 for `/robots.txt`, `/sitemap.xml`, `/fr/`, `/ar/` and `/en/`. The SEO branch is designed to publish only the root homepage, robots and sitemap; legacy locale routes remain excluded pending a proper rebuild.

A code change was prepared on branch `seo/fix-public-routes-and-seo-baseline` to copy the contents of `website/` into the build output root while retaining the FocusOS app at `/focusos`. The active root landing page metadata, Course schema, registration price and form payload have also been updated on this branch. All changes still require a successful build and deployment verification.

## Verified live-page facts

- Document title returned by the live page: `Salah Coach — Maîtrise le marketing. Construis avec l'IA.`
- Meta description: `Une formation pratique pour développer tes compétences et faire avancer ton projet.`
- Document language: French.
- Canonical observed: `https://salah-steel.vercel.app/`
- H1 theme: marketing digital, AI and business development.
- The rendered page describes a group programme at 429 DH/month for two months (858 DH total).
- It describes one-to-one coaching with price on request.
- It describes two live sessions per week, two hours each.
- It describes online delivery and a Rabat Agdal in-person option.
- The source registration section previously displayed an obsolete 1,200 DH / five-week offer, a 500 DH editing add-on, Casablanca and dates 13–27 December 2026. These were confirmed as inconsistent with the current official offer and removed from the active registration flow on the SEO branch.
- The page explicitly avoids presenting invented student testimonials as real reviews; preserve this trust signal.
- Two externally hosted image URLs were observed, one from a Manchester University resource domain and one from a CCI Nantes domain. Confirm usage rights and relevance; replace with original or properly licensed images if they do not accurately represent the programme.

## Repository facts

- The connected repository is a Vite + React project with a separate static website in `website/`.
- `website/fr/index.html`, `website/ar/index.html` and `website/en/index.html` contain language-specific page metadata and alternate hreflang links.
- The older nested French page includes Course JSON-LD, but it belongs to the legacy Club Business page and is excluded from the active production output on the SEO branch. The active root Salah Coach page uses WebSite structured data for the site name.
- `website/robots.txt` exists and references the root sitemap URL.
- `website/sitemap.xml` originally listed `/fr/`, `/ar/` and `/en/`; the SEO branch now limits it to the active canonical root page because those legacy routes use a different brand.
- The Vite build previously copied the website to `dist/website/`, while only copying its assets and homepage to the output root. The SEO branch now copies root SEO files and assets while excluding legacy locale directories.
- `vercel.json` preserves a rewrite for the FocusOS application at `/focusos`.
- `website/README.md` recommends setting the Vercel Root Directory to `website`; the active Vercel project settings were not accessible during this audit.

## Issues and priorities

| Priority | Finding | Evidence | Action |
|---|---|---|---|
| P0 | SEO files and language routes return 404 on the live domain | Public checks of robots, sitemap and language paths | Correct deployment output and verify after deploy |
| P0 | Active Vercel Root Directory is unknown | Repository README and live route mismatch | Confirm project build/root-directory settings in Vercel |
| P1 | Conflicting commercial offers | Source registration markup contained 1,200 DH / five weeks and a 500 DH add-on while the current programme is 429 DH/month for two months | Updated active registration UI, form payload and Course schema to 858 DH total; next dates marked to be confirmed |
| P1 | Brand naming is inconsistent | Live page uses Salah Coach; repository language pages use Club Business by Salah | Confirm the public-facing brand name and align titles, copy and structured data |
| P1 | Canonical and sitemap architecture needs one source of truth | Root homepage canonical is root; sitemap lists /fr, /ar, /en | Decide whether French canonical is / or /fr/ and align redirects, canonicals and sitemap |
| P1 | Language routes are not publicly reachable | /fr/, /ar/, /en/ return 404 | Publish static routes at root and validate hreflang |
| P2 | Search intent is broad on the live homepage | Main H1 targets marketing, AI and business together | Assign one primary intent to the main page and separate distinct course intents only where justified |
| P2 | External image relevance and rights need confirmation | External image URLs observed in rendered page | Use authentic programme imagery or licensed, relevant visuals |
| P2 | No first-party analytics baseline was available | No Search Console / GA4 account data provided | Connect Search Console and GA4 before claiming rankings or conversions |

## What was not measured

- No keyword search volumes, CPCs or difficulty scores were available from a connected Keyword Planner, Ahrefs or Semrush account.
- No Search Console impressions, clicks, CTR, indexed-page counts or query data were available.
- No GA4 traffic or conversion baseline was available.
- No Lighthouse or Core Web Vitals lab/field report was generated in this pass.
- Search-result positions are a dated SERP sample, not guaranteed nationwide rankings.

## Sources

- Live site: https://salah-steel.vercel.app/
- Repository: https://github.com/rajaouassima-hash/salah
- Google Search Central SEO Starter Guide: https://developers.google.com/search/docs/fundamentals/seo-starter-guide
- Google Search Console: https://search.google.com/search-console
- Google Trends: https://trends.google.com/trends/
- Google Keyword Planner: https://ads.google.com/home/tools/keyword-planner/
