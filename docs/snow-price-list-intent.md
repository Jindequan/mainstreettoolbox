# Snow shoveling & price list search-intent completion

Existing canonical routes only:
- /lawn/snow-removal-pricing-calculator/
- /salon/service-price-list-builder/
- /guides/price-list-templates/

Hand shoveling is a customer-price calculator, not an inferred market quote. Labor is estimated minutes × user-entered USD/hour ÷ 60, rounded half-up to cents. The additional minimum-fee amount is max(0, minimum visit charge – rounded labor). Add de-icing separately. The displayed total excludes tax; optional rectangular area = length × width, rounded to 0.01 sq ft, and never affects cost or time. Both dimensions are required if either is entered; 0/negative dimensions are invalid. Minutes must be positive and ≤1,440; each money input is nonnegative, ≤$100,000 and at most two decimal places. Optional minimum/de-icing default to zero. Optional dimensions ≤10,000 ft. All quote arithmetic uses decimal fractions and integer cents. Existing market and my-cost modes remain.

Hand and cost inputs are excluded from shared URLs. Copy/print/email/estimate use customer-facing quote values, never private cost fields. Browser draft storage remains local as before. Printing hand quotes and price lists suppresses sales/explanations and leaves one printable document.

Price list CSV downloads current rendered service rows locally without any server call; text cells are quoted, double quotes doubled and leading spreadsheet formulas neutralized (including control/whitespace and fullwidth prefixes). Price cells match rendered currency cents; the existing builder's row inclusion and pricing behavior is retained. The explicitly free static handyman CSV is generated from the existing **free builder** preset with sample business name, not from any paid deliverable. The paid 10-pack/price/checkout and files are unchanged.

Verification: `npm test`, `npm run check`, `npm run build`, `npm run preview -- --host 127.0.0.1 --port 4179` then `PLAYWRIGHT_MODULE=/path/to/playwright PREVIEW_PORT=4179 node scripts/e2e-snow-price-list.cjs`. Test opens public-path local static pages, uses isolated Chromium and WebKit, intercepts non-local requests, checks widths 320/375/390/768/1280 and copies, downloads, invalid states, print CSS, actual Chromium PDFs and estimate handoff. Physical paper output and live production traffic not tested.
