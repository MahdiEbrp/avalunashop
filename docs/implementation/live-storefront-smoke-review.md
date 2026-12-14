# Live storefront — read-only smoke review

Target: https://www.avalunashop.ir

## Scope and limitations

User authorized site testing. This pass used low-volume public page retrieval
and text extraction only. No order, payment, account, OTP/SMS/email, upload,
inventory write, load test or infrastructure change was performed. No browser
automation, screenshot, Lighthouse score, HTTP status/header capture or network
waterfall was available from these fetch results. This is not visual,
authenticated, performance or security acceptance. Deployed commit unverified.

## Observations

| Check | Result | Evidence / limitation |
| --- | --- | --- |
| Guest checkout | Observed expected content | `/checkout` shows login prompt and `/login?next=%2Fcheckout` link. Post-login return was not exercised. |
| Login destination | Content retrieved | `/login?next=%2Fcheckout` shows login form and privacy link; no credentials or OTP submitted. |
| Guest account route | Observed login destination | `/profile` fetch resolved to `/login`; authenticated account behavior untested. |
| Search no results | Observed expected content | `/products?q=ناموجودآزمون` shows zero products and no-results guidance. An initial request with `search=` used the wrong parameter; its unfiltered result is not a search defect. Repository confirms `q` is the supported parameter. |
| Product detail | Content retrieved, issues below | Product id `cmxmy22ds000d08lg0isjn3mf`; title جوراب ساقدار فانتزی زنانه طرح پاییز. |
| Shipping, returns, contact, privacy | Content retrieved | `/shipping`, `/returns`, `/contact`, `/privacy`; legal/business accuracy not verified. |
| Missing route | Inconclusive | `/acceptance-check-nonexistent-page` fetch failed. No status/body available; cannot assert correct 404 handling or a site failure. |
| Reviews endpoint | Inconclusive direct fetch | `/api/products/cmxmy22ds000d08lg0isjn3mf/reviews` fetch failed without HTTP detail. Product-page error is observable, but endpoint cause/status is not established. |

## Findings for follow-up

1. **Product review load error (functional investigation):** extracted product
   content displays «دریافت نظرات انجام نشد.». Reproduce in a real browser,
   inspect request status and server logs; do not infer an empty review list or
   a specific database/authentication error from this alone.
2. **Conflicting product brand data:** summary says «بدون برند» while other
   specifications say «برند پادورا» and description names پادورا. Operator should
   reconcile the catalog fields; no business data was changed in this review.
3. **Shipping/returns copy needs reconciliation:** product says «ارسال عادی»
   alongside «ارسال سریع به سراسر کشور». It also promises «۷ روز مهلت تست و
   مرجوعی», while `/returns` restricts withdrawal to unused items. Review the
   generic guarantees against actual fulfillment and approved policy. This
   observation does not establish that the business cannot fulfill a promise.
4. **Campaign copy needs operator evidence:** checkout content includes
   «پیشنهاد شگفت‌انگیز تا پایان امروز». No campaign deadline was validated in this
   test. Verify it is backed by an active campaign rather than evergreen copy.
5. **Contact data requires owner confirmation:** contact page publishes a
   phone, office address and support email. Their ownership/reachability was
   not tested; no calls or messages sent. Do not assume placeholders or valid
   contact channels merely from page text.

## Next acceptance gates

Use a real browser for mobile/desktop geometry, RTL, keyboard/focus, image
loading, guest local-cart interactions and review-request diagnosis. Validate
security headers and private response caching separately. Measure production
build performance with comparable cold/warm traces; no speed claim is supported
by this review. Use disposable staging accounts/orders for authenticated flows,
payment callbacks, concurrency and reservation restoration. Production payment
or stress testing is not part of this report.

No application code or production data was changed. This document is a test
record, not a release signoff or a new implementation phase.
