# P7M Document Toolbox — design, release and growth experiment

Date: 2026-12-13. Status: released to production; production edge check in progress.
Parent asset: mainstreettoolbox.com. Do not register a separate domain for this experiment.

## Product and business design

Primary audience: Italian recipients of CAdES/P7M documents, accountants and small offices handling FatturaPA. Secondary audience: English-language users who receive signed documents.
Acquisition hypothesis: free local extraction plus genuinely free batch exports can win users who encounter paid export limits. This is a hypothesis, not an observed traffic or revenue result. The existing market includes strong free competitors. Do not claim unique capability or confirmed search volume.
No signup, subscription, paywall, daily quota, or server-side document storage. Resource bounds: 100 input files, 40 MiB per file, 150 MiB combined, five nested CMS layers; ordinary XML invoice parsing capped at 8 MiB. Device memory may impose lower practical limits. ZIP input, detached signatures, full eIDAS validation, simplified invoice rendering and offline PWA are not supported in this release.

## Information architecture and SEO

Existing homepage and URLs remain unchanged. English paths under /tools/p7m/; corresponding Italian paths under /it/tools/p7m/. Both languages have six task-oriented landing pages (reader, PDF, XML, invoice, integrity, batch). routes.ts is the single route/localization registry; both static page generators reuse P7MPage. Each page has a unique title, description, H1, distinct task FAQ and default export action; self-canonical, reciprocal en/it/x-default hreflang and sitemap entries. No fabricated FAQ claims, no auto-translated pages at scale, no new homepage or global language redirect. Existing homepage search and Tools index link to the suite.

## Runtime and privacy boundaries

engine.ts normalizes DER/BER, base64 and PEM; reads CMS SignedData; recursively flattens constructed OctetString; unwraps bounded nested layers. SignerInfo issuer/serial matching or PKI.js verification resolves the actual signer. Verification is cryptographic integrity only; valid, invalid and unknown are separate states. No certificate trust, revocation, timestamp, legal or eIDAS qualification claim. Original input and extracted payload SHA-256 are separately labeled.
XML parsing rejects DTD/entities, preserves identifier/amount text, handles multiple ordinary invoice bodies, and does not invent totals. Rendering is a reading copy with selected invoice fields, not an original legal invoice. Raw XML remains downloadable. PDF originals are extracted byte-for-byte; generated invoice PDFs and integrity reports use separate labels. Unsupported PDF font characters are disclosed; preserve original XML. No unsafe HTML interpolation of document values.
Parser worker processes sequentially, errors do not interrupt the remaining batch. Separate export worker generates ZIP, four-sheet Excel, invoice reading PDFs and integrity reports; only static bundled code is fetched, file payloads remain in browser memory. Clear/reset terminates workers and revokes preview URLs. Limits/timeouts guard resource use. No external scripts, analytics, ads, trackers, browser storage, or document upload in P7M pages. Strict page-level CSP and no-referrer policy. Native PDF opening is explicit; downloaded files remain on user's device.
Use exact source data for exports; filenames sanitized, ZIP collisions resolved, Excel strings not executable formulas.

## Verification evidence

OpenSSL-generated CMS fixtures, including actual RSA signatures and stream/BER encoding, have no private keys in the repository. Tests: original PDF bytes, Base64/PEM, BER XML, multi-body FatturaPA, nested layers, multiple signers, SKI, detached/malformed rejection, modified content, DTD rejection, ZIP collisions, multi-sheet Excel and PDF/report exports. 107 total tests passed; 96 static pages built. The static P7M pages passed all 12 title, H1, canonical, reciprocal hreflang and sitemap checks.
Browser test uses original OpenSSL-signed fixtures plus independent public XML example FatturaElettronica/FatturaElettronica.NET Test/Samples/IT01234567890_FPR02.xml (downloaded for validation only, not redistributed). Italian mobile-width page: 4 successful inputs and one correct detached rejection; all six export actions downloaded. Reopened ZIP, Excel and PDF outputs; verified original bytes, 3 invoice bodies, report. Browser network observed only 32 same-site static GET requests, no external requests or bodies, no errors. English integrity page also passed.
Known limits: not a qualified signature validation service; no production vendor certificate corpus or full eIDAS chain/revocation/timestamp verification; no iOS device/Safari physical test; 100-file cap is a resource policy, not a promise of 100 large files on every device. Existing Astro type-check diagnostics unrelated to P7M remain. Audit showed no reported advisories on new direct dependencies; pre-existing site dependencies including Astro and ExcelJS have audit advisories; review separately, do not perform a disruptive major-version upgrade as part of this release.

## Monetization and operating gates

1. Launch with no ads on private processing pages, keeping existing site ad-free promises accurate. Existing brand email remains a voluntary custom-work contact (no confidential attachments in initial message).
2. Track search discovery using GSC by English/Italian URL group, impressions, clicks, query and country; separate own visits, bots and actual usage. No document event telemetry in the processing UI. Use aggregated server-side page requests if legitimately available; never collect names, hashes, sizes, invoice amounts or document bytes.
3. Validate promotion with relevant Italian accounting/PEC/software-resource publishers, permitted community threads, and specific workflow feedback. No mass posts or fake testimonials. Seek backlinks from actual relevant resources, not paid or automated link schemes.
4. AdSense experiment gated on real approved site, publisher configuration, policy-compliant content and Google-certified consent management platform for EEA/UK/Switzerland as required. Use separate useful editorial content pages without document processing or uploaded sensitive data; no ad scripts on P7M processor pages. Do not publish ads.txt with invented publisher IDs, introduce Auto Ads globally or promise RPM. Before enabling ads, update any affected site's ad-free marketing and privacy/consent disclosures.
5. At 30 days compare impressions, clicks, qualified inquiries and external user feedback against cost. If no demand evidence, maintain the working free tools at low cost; do not expand to paid SaaS or new domains automatically. If traffic grows, test ad revenue based on actual eligible pageviews and measured RPM, not search impressions.

References: https://pkijs.org/docs/api/classes/SignedData/ ; https://developers.google.com/search/docs/specialty/international/localized-versions ; https://support.google.com/adsense/answer/13554116 ; https://github.com/FatturaElettronica/FatturaElettronica.NET/blob/master/Test/Samples/IT01234567890_FPR02.xml

Production release 580db0c: all six downloads succeeded on the live Italian page. Cloudflare Web Analytics attempted automatic beacon injection; the strict CSP blocked it. Added route-scoped Cache-Control: no-transform and explicit HTTP CSP for English and Italian P7M pages (Cloudflare documented automatic injection behavior: https://developers.cloudflare.com/web-analytics/get-started/). No global analytics configuration was changed.
