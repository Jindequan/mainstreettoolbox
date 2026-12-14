# Main Street Toolbox — SEO audit and first optimization wave

Date: 2026-12-14
Property: `sc-domain:mainstreettoolbox.com`
Production host: `https://mainstreettoolbox.com`

## 1. Search Console baseline

Fresh read-only Search Console API data pulled on Dec 14. Search performance date windows end Dec 13; the newest complete data is therefore not same-day.

| Market / window | Impressions | Clicks | CTR | Average position |
|---|---:|---:|---:|---:|
| Global · 28 days (Nov 16–Dec 13) | 1,870 | 3 | 0.160% | 36.72 |
| United States · 28 days | 1,467 | 2 | 0.136% | 42.2 |
| Global · 90 days (Sep 15–Dec 13) | 5,107 | 5 | 0.098% | 49.46 |
| United States · 90 days | 4,537 | 4 | 0.088% | 52.9 |

Interpretation:
- The user's “50+” is consistent with the US 90-day average position (52.9) and the global 90-day position (49.46). It is not the rank of one keyword. Search Console averages the topmost property position across impressions; compare like-for-like country and date windows, and prioritize clicks/impressions as well as position.
- The latest 28-day US average (42.2) is better than the 90-day baseline, but the site still has very low click volume and CTR. This is not yet a satisfactory acquisition channel.
- The US 28-day page-country rows show 984 visible impressions and no visible clicks; the country-level report shows 1,467 impressions and 2 clicks. Do not add page/query rows to reproduce property totals: privacy-filtered queries and different aggregation levels can create discrepancies.

### Most visible US pages in the latest 28 days

| Page | Impressions | Average position |
|---|---:|---:|
| `/construction/` | 311 | 47.5 |
| `/lawn/sprinkler-blowout-cost-calculator/` | 220 | 55.5 |
| `/construction/construction-cost-estimator/` | 91 | 64.8 |
| `/restaurant/menu-pricing-calculator/` | 87 | 67.0 |
| `/lawn/snow-removal-pricing-calculator/` | 57 | 63.6 |
| `/restaurant/tip-out-calculator/` | 51 | 66.9 |
| `/lawn/` | 39 | 36.7 |
| `/cleaning/pressure-washing-price-calculator/` | 25 | 49.4 |
| `/construction/painting-estimate-calculator/` | 24 | 77.4 |
| `/salon/booth-rent-commission-calculator/` | 24 | 65.0 |

The highest global page averages include a few near-page-one pages, but the air-duct page's strong global position is mainly overseas. Its US average is much lower. Do not use global rank as a proxy for US acquisition.

## 2. Google discovery and indexing status

- Live sitemap currently contains 104 public URLs. Twelve `/d/` delivery/thank-you pages are noindex and excluded.
- `robots.txt` allows public pages and declares `https://mainstreettoolbox.com/sitemap-index.xml`.
- Search Console's sitemap API record: `lastSubmitted=2026-09-06`, `lastDownloaded=2026-12-05`, `warnings=0`, `errors=0`, `submitted=82`, `indexed=0`.
- The sitemap record is stale relative to the current 104-URL sitemap. The `indexed=0` count conflicts with individual URL inspections where 7 of 8 sampled existing pages were explicitly `Submitted and indexed`; do not interpret it as proof that the whole site has zero indexed pages. Re-submit the sitemap and inspect the refreshed report in the UI.
- On Dec 14, URL Inspection returned `URL is unknown to Google` for `/homeowners/` and `/homeowners/sprinkler-winterization-cost/`. These new URLs have not yet been discovered/indexed at inspection time. Their pages are crawlable, canonicalized and present in the current sitemap.
- The other sampled legacy pages (construction hub, construction estimator, menu pricing, air duct, sprinkler tool, sod/hydroseeding, windshield) were indexed with successful fetch and matching Google/user canonical. One unrelated Amazon FBA URL was unknown.

## 3. Technical page audit

Static build audit:
- 116 static HTML pages, including 12 intentional `/d/` noindex delivery pages.
- 104 public indexable pages in the sitemap.
- All 104 public pages have a title, meta description, canonical and exactly one H1.
- No duplicate public titles or meta descriptions.
- No public-page canonical gaps detected.
- Noindex delivery pages are excluded from the sitemap.
- 37 public pages still have meta descriptions longer than 160 characters. This is not a Google indexing error or a fixed ranking penalty. Google primarily builds snippets from page content and may use the meta description when it better summarizes the query. Continue shortening high-impression pages first rather than mechanically truncating all 36.

## 4. Strategy decision

Primary cluster: **home-service cost guides for homeowners + job-pricing tools for the professionals who perform the same work**.

Why:
- The largest current US page-level signals are construction, sprinkler blowout, snow removal, pressure washing and home-improvement estimates.
- The new homeowner section can meet the consumer intent while the existing calculators serve contractors. Make the audience explicit in titles, descriptions, H1s and cross-links to avoid two pages competing for the same intent.
- Keep restaurant, salon, retail and other tools accessible as secondary clusters. Do not expand every category with more generic pages at the same time.
- Do not create city/state copies without real local pricing data. Do not publish more templated price pages simply to increase URL count.

Competitive context:
- HomeGuide publishes $50–$150 for sprinkler winterization up to 12 zones and $5–$10 per extra zone.
- Angi's 2026 guide publishes $56–$133, a $91 average across 8,225 verified projects, and $10–$20 per extra zone.
- The homeowner page now shows these two samples separately and explains the scope difference instead of presenting a blended, invented average. The pro calculator is now clearly labeled for lawn-care professionals.

## 5. First optimization wave implemented

1. Homepage title, description and H1 now identify the primary job: home-service cost guides for homeowners and pricing tools for service pros. Other categories remain linked.
2. Homeowners hub and all eight service pages now have concise, distinct SEO titles and descriptions, explicit US audience, CollectionPage/ItemList and BreadcrumbList structured data where appropriate.
3. Sprinkler homeowner page now shows the HomeGuide vs Angi price comparison and explains that the checker uses the HomeGuide scenario basis; it does not average unlike sources.
4. Lawn, cleaning and construction hubs now have audience-specific titles/descriptions/H1s and contextual internal links to their matching homeowner cost guides.
5. Related service-provider tools now explicitly target professionals (sprinkler, snow, leaf, mowing, Christmas lights, gutters, pressure washing, dryer vents and air ducts). This separates pro pricing intent from homeowner cost intent.
6. Shortened high-impression snippets for menu pricing, tip-out, booth-rent/commission, painting estimate and construction estimate pages.
7. Existing reciprocal links from provider tools to homeowner cost pages remain in place.

## 6. Validation

- 109 automated tests passed.
- 105 Astro static pages built successfully.
- 104 public URLs remain in the sitemap; all public pages passed title/description/canonical/H1/uniqueness checks.
- All 8 homeowner pages passed quote-check scenario, below/within/above range, invalid-input, image-load and no-horizontal-overflow checks at 390px and 1366px (16 responsive page checks total).
- Homepage, three category hubs and seven high-impression tools passed 22 additional desktop/mobile checks. This caught and fixed a pre-existing mobile overflow in long result labels on the air-duct calculator.
- `git diff --check` passed.

## 7. Google Search Console actions after production deploy

The connected Search Console OAuth scope is read-only (`webmasters.readonly`). It can inspect reports and URLs, but cannot submit a sitemap or request indexing. Perform these two write actions in the Search Console UI:

### A. Resubmit the current sitemap

1. Open the verified Domain property `sc-domain:mainstreettoolbox.com`.
2. Open **Indexing → Sitemaps**.
3. Submit or re-submit `https://mainstreettoolbox.com/sitemap-index.xml` (do not submit a guessed sitemap path).
4. Confirm the status refreshes, errors/warnings remain zero, and Google sees the current 104 public URLs.

### B. Request indexing for the changed priority URLs

Use **URL Inspection** after the production deploy and choose **Test Live URL**, then **Request Indexing** for:

- `https://mainstreettoolbox.com/`
- `https://mainstreettoolbox.com/homeowners/`
- `https://mainstreettoolbox.com/homeowners/sprinkler-winterization-cost/`
- `https://mainstreettoolbox.com/homeowners/lawn-mowing-cost/`
- `https://mainstreettoolbox.com/lawn/`
- `https://mainstreettoolbox.com/lawn/sprinkler-blowout-cost-calculator/`
- `https://mainstreettoolbox.com/construction/`

The sitemap is for the full URL set; URL Inspection requests are for a handful of priority pages. Do not repeatedly request the same URL.

### C. Measure impact

- After 7–14 days, inspect URL Inspection and Page Indexing for the nine homeowner URLs. Look for `Discovered - currently not indexed`, `Crawled - currently not indexed`, duplicate canonical and fetch errors.
- Every 28 days, use Performance → Search results, Search type **Web**, Country **United States**, compare the last 28 days with the previous 28 days. Review property-level clicks/CTR and page/query rows separately. Split branded and non-branded queries when available.
- Track clicks, CTR, impressions and individual target-page/query positions; do not judge success by one sitewide average-position number.
- Google states that recrawling may take days to weeks, that sitemap submission does not guarantee indexing or improve ranking by itself, and that URL inspection requests do not guarantee inclusion.

## 8. Next optimization priorities

1. Once the new pages are indexed, add real first-party usage evidence to the highest-intent guides (anonymized aggregate quote-check completion, not user-entered prices or personal details).
2. Improve the top US pages currently around positions 35–65 using exact query-to-page alignment and original tool utility, starting with sprinkler, snow, construction/home improvement and menu pricing.
3. Review the remaining 36 long meta descriptions by GSC impressions, not all at once.
4. Build a small number of genuinely useful external references/partnerships for the home-service cluster; no paid backlink schemes or mass directory submissions.
5. Revisit the sitewide positioning only after another 28-day GSC comparison. The first wave is a testable focus, not a claim that Google has already rewarded it.
