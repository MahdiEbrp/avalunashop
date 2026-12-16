# Storefront header auth drawer

## Scope and behavior

Guest header login now opens the existing RTL Radix-based Drawer on desktop and mobile. The trigger remains a real `/login` link: ordinary clicks/keyboard activation open the drawer, while modified clicks and no-JavaScript navigation retain the standalone destination. Member account-menu destinations and logout remain unchanged.

The drawer reuses the storefront OTP form and existing email/phone endpoints. Embedded mode keeps the login method in local component state, ignoring any host-page `method`/`next` query parameters and never rewriting the current page's URL or filters. The standalone `/login` page retains its method query and guarded `next` behavior.

Opening captures the current pathname, query, and fragment through `safeNextPath`. Successful verification still sends the guest cart to the server, clears the guest copy only after an OK response, then performs a **full navigation to the captured same-origin URL**. This intentionally reloads the authenticated server/cart state; it is not an in-place session refresh and does not promise to preserve unsaved page state or scroll position without a fragment.

Closing via Escape or the close control restores focus to the trigger. Drawer content is unmounted on close, discarding contact/code/method state. Requests carry an AbortSignal and ignore late responses after unmount, so stale client work cannot redirect or clear local cart storage. Cancellation does not undo an OTP already sent or a server-side verification already processed.

The reused form now exposes Persian request/verification/network errors and always unlocks its controls after network failures. No contact details or OTP are put in navigation URLs. The existing privacy-policy link is retained inside the drawer and closes it when followed.

No schema, auth endpoint, payment, order, or cart-merge logic was changed. The mobile bottom account link, checkout login links, and direct `/login` entry remain route-based; this slice converts the **header guest trigger** only.

## Verification

- Seven targeted suites passed: drawer, standalone login forms, layout components, storefront layout, shared session/cart, checkout page, and URL hardening.
- The final combined run passed **282 tests across seven files**.
- Ten new drawer integration cases exercise actual Drawer/form components with fake OTP responses: focus containment/Escape/restore, local method switching and reset, email/phone success with guest cart, rejected verification and retry, network/request retry, pending verification cancellation and ignored late success, modified-click fallback, pending code-request cancellation across reopen, and privacy link dismissal.
- Application and test TypeScript checks, changed-file ESLint, and `git diff --check` passed on the final code.
- Full repository lint was attempted but stopped after exceeding the targeted validation time budget. No full-repository lint/test or coverage success is claimed.
- jsdom emitted its existing unsupported full-document-navigation notice for real fallback/privacy links; tests passed. These tests do not establish real browser rendering or server OTP integration.

## Remaining acceptance gates

Before treating this as accepted UX, verify in a real browser/staging environment at mobile and desktop widths:

1. Header trigger opens a correctly placed, scrollable RTL drawer without URL/filter changes; text input and virtual keyboard fit on a small screen.
2. Focus remains inside; Escape, overlay and close control dismiss; focus returns to the correct header link; background scrolling is locked.
3. Test-account email and phone flows, invalid/expired code, rate-limit and offline recovery; closing while pending does not later redirect or clear guest storage.
4. Successful login restores the same path/query/fragment with server-authoritative account/cart data and an accurate header/mobile badge. Confirm checkout's independent `/login?next=/checkout` flow still works.
5. Standalone login and new-tab fallback, privacy navigation, signed-in menu/logout, and closing/reopening with fresh inputs.

No live OTP, real order/payment, production data write, or deployment was performed for local verification. No browser/staging acceptance is claimed.

## Follow-up: left edge, mobile account entry, and browser verification

This section supersedes the header-only scope above. Login now explicitly uses the **physical left edge** with matching slide-in/out animations; text remains RTL. The shared Drawer also retains its default right side for category navigation and its bottom-sheet variant. The title-only dialog explicitly omits an unbound description reference.

The bottom mobile account entry opens this same guest flow with the same real `/login` fallback. Its own trigger receives focus when closed. Authenticated users retain the `/profile` link and active state. The existing route-based checkout login path is unchanged.

### Bug found by the browser run

Assigning the already-current URL with a fragment can be a same-document navigation, not a reload. This left the UI in guest state after successful login on `/products?search=drawer#filters`. Verification now calls `location.reload()` when the safe target equals `location.href`; other targets still use `location.assign()`. The browser run then observed one profile read, the member account entry, and matching header/mobile cart counts. A unit regression covers the identical-URL reload branch.

### Local browser evidence

`auth-drawer-browser-report.json` records a local real-Chromium run against the real Next development app with a disposable PGlite socket database. Only the local installation marker was initialized in that temporary database; the catalog was empty. Browser dependencies were installed transiently without changing package manifests or lockfiles. Outbound font access was replaced with locally extracted Fontsource **Baloo Bhaijaan 2** files through Next's font-test response hook; the app's font configuration was not changed. The Next development indicator was hidden only in the browser harness so it did not cover the bottom account link.

| Viewport | Observed drawer bounds | Checks |
| --- | --- | --- |
| 375 × 812 | left 0, width 322.5 | RTL, no horizontal overflow, scroll lock, focus containment, Escape/restore, mobile account entry and overlay dismissal |
| 768 × 812 | left 0, width 384 | Same checks |
| 1280 × 812 | left 0, width 384 | RTL, no horizontal overflow, scroll lock, focus containment, Escape/restore |

Eight consecutive Tab presses stayed inside each dialog. No page errors occurred in the three geometry runs. Screenshots were captured locally under ignored `artifacts/auth-left/`.

At **375 × 520**, both email and phone flows were exercised with intercepted OTP and profile responses and a synthetic browser login marker. Invalid verification retained the guest cart, retry returned to the original path/query/fragment, the posted request contained the fixture cart, guest storage cleared only on success, and header/mobile badges both showed 2. This verifies UI integration and real browser navigation, **not** JWT issuance, OTP delivery, actual server-side cart merging, or a real customer session. Local browser/database processes were stopped afterward.

### Automated checks and limits

- 305 tests across eight targeted files passed.
- Statements, branches, functions, and lines reached **100% for four selected modules only**: storefront OTP form, auth drawer, mobile bottom navigation, and shared Drawer. No thresholds or ignore rules were weakened. The previous PR's quality job ultimately reported insufficient coverage; this follow-up covers the added cancellation and mobile branches locally, but no new remote CI result is claimed.
- Application/test TypeScript and changed-file ESLint passed. The first full-lint attempt encountered a plugin-configuration error while temporary browser-harness files were under the repository; those scratch files were moved into the excluded dependency cache. The clean retry was stopped for runtime cost before completion, so full-repository lint success is not claimed.
- Physical-device virtual keyboard/safe-area testing, staging with real test-account OTP delivery/session/cart merge, production build and full-repository test/coverage checks remain outstanding. No live OTP, payment, real order, production write, or deployment was performed.
