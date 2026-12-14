# Homeowners — US residential price guides

Reviewed December 14, 2026. Consumer acquisition experiment alongside the existing business tools. No existing URL removed or redirected.

## Product

/homeowners/ and eight independent service pages. The first screen shows a locally hosted, licensed scene image, a clearly scoped published price range, and a quote-check entry point. The checker compares the user's selected service scope and unit (visit/job/season/plan) against the source-based range. It never asserts a quote is fair or fraudulent; a range is not a local contractor offer. Follow with example prices, three price drivers, inclusions/extras, questions to copy, concise FAQ and the original sources. No registration, personal data, quote amount or booking request is required. No claim of a provider network, booking or paid lead service.

## Data and search strategy

The single data registry src/data/homeowner-prices.ts contains each service's source URLs, scope, rates, scenario, date and search phrase hypothesis. HomeGuide and Angi are public US price-guide sources, not our own transaction data. Do not average unlike populations. Direct price tiers use their stated scope; calculated prices use explicit rate multiplication or addition. Check linked source again before updating. In particular, inconsistent generic headline/chart values on sprinkler and pressure washing source pages were excluded in favor of explicit service rates. No fictional "most homeowners pay" or city-level benchmark.

| Service | Landing-page focus | Reference scope |
|---|---|---|
| Sprinkler | blowout cost 6–12 zones / extra zone charges | $50–$150 standard, $5–$10 extra zone |
| Snow | driveway per push vs seasonal | $30–$70 basic driveway |
| Mowing | yard size and visit frequency | $45–$65 quarter acre weekly |
| Leaves | yard size / disposal | $200–$400 quarter acre |
| Gutters | one-, two-, three-story houses | $119–$234 national range, scope-specific comparison |
| House cleaning | rooms and standard vs deep cleaning | $135–$180 standard 3-bed 2-bath |
| Driveway washing | 600 sq ft / per square foot | $180–$330 at $0.30–$0.55/sq ft |
| Dryer vent | wall vs roof outlet | $80–$185 standard |

The long-tail phrases above are research hypotheses, based on real service-specific SERP results and scope, not measured Google monthly search volumes or KD. Existing GSC sprinkler queries supply an initial signal; other categories have no proven traffic yet. One URL per service, distinct consumer scope vs business pricing calculators, no programmatic city pages. Canonical/title/description, semantic scenario tables, internal navigation, links from corresponding business tools where available, local WebP images with descriptive alt and social image metadata, and sitemap. Use the 28/90-day GSC consumer path group and compare actual impressions, clicks, position and query intent before expanding.

Photo sources and individual CC licenses are recorded in src/data/homeowner-images.json and visible on the pages. Files are resized and converted to WebP; original source and license links are preserved. These are illustrative photos, not a customer or partner portfolio.

## Measurement and growth

GA4 homeowner_estimate_completed is emitted on explicit scenario selection; homeowner_quote_check_completed on valid compare; homeowner_questions_copied on successful clipboard copy. Only the service slug is included by these events (no quote amount, address or customer information). Confirm collection in production GA4 after real visits. Use the existing commercial operation to validate search demand and provider cooperation separately; only activate matching in service areas with verified willing partners and explicit consumer consent. No advertising or paid listing launch in this release.

## Acceptance

109 tests passed (2 new catalog/quote tests). 105 static pages built. Local Chromium viewport 390 and 1366: eight pages each passed correct scenario selection, below/within/above benchmark checks, invalid input, image load, source count, no horizontal overflow and no runtime errors. The nine pages exist in sitemap. No dependency changes.
