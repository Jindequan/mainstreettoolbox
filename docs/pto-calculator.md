# PTO calculator
Canonical route: `/tools/pto-calculator/`.

## Calculation contract
- Amounts use one user-selected unit (hours or days); when in days, optional hours-equivalent uses the entered workday length. An hourly accrual rate is PTO units earned per eligible hour worked.
- Opening can be negative, used and earned are nonnegative, adjustments signed. No statutory assumptions. The user selects annual allowance divided by stated periods/year, fixed amount per completed pay period, or amount per eligible hour. No tenure, cap, carryover, proration, vesting, or cash-out inference.
- Manual count is supplied by the user. Date-derived count includes the first stated period end and subsequent ends on or before the through date. Weekly and biweekly have fixed day intervals; monthly retains original day (short months clamp), or month-end if anchored at month-end. Twice-monthly ends must be the 15th or month-end. Dates are date-only and not affected by timezone or DST. A future through date requires explicit forecast.
- Decimal inputs permit four places; exact integer arithmetic with a rational annual rate avoids floating-point drift. Accrual rounding is half-up, either once at the end or each completed period at the stated precision; hourly cumulative input cannot infer individual periods. Balance retains exact submitted arithmetic.

## Reconciliation contract
CSV UTF-8, comma separated, template header: `period_start,period_end,opening,earned,used,adjustment,closing`. One person's or aggregate ledger's continuous, inclusive periods, same unit and no names/IDs. Quotes/BOM/CRLF accepted, malformed data flagged or rejected. Each valid row calculates opening + earned - used + adjustment, then reported closing minus expected. A configurable tolerance is inclusive. Duplicate ranges/overlaps/gaps are flagged; compare opening against preceding reported close only for contiguous unambiguous ranges. No payroll policy validity assertion or write-back. Export only source row number, validated dates/numbers and fixed issue messages. No raw invalid field is included.

This route opts into the private BaseLayout: no third-party script or font, no stats fetch, a local-only restrictive CSP and no referrer. Nothing is stored, uploaded, or put in a URL. SEO uses the ordinary canonical, sitemap, static text and directory entry.

## Reproduce
`npm ci && npm test && npm run check && npm run build`. The independent-browser script uses Playwright Chromium and WebKit (their isolated installation; no personal Chrome profile). With Playwright installed separately, `PLAYWRIGHT_MODULE=/absolute/path/to/playwright node scripts/e2e-pto.cjs`. The test blocks external network and checks the local preview, date/rounding, uploads/downloads, keyboard, input reset, no data requests, and 320/375/390/768/1280 widths. To verify analytics isolation even with site tracking configured, build with dummy values `PUBLIC_GA_ID=G-PTO-OFFLINE-TEST PUBLIC_PLAUSIBLE_DOMAIN=example.invalid PUBLIC_STATS_API=https://example.invalid npm run build`; never deploy that test build.
