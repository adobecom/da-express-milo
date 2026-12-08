# Adobe Color Template Row: Production Implementation Plan

Status: proposed production work, based on the locally verified integration. Updated: 25 November 2026. Owners below are proposed team responsibilities, not assigned individuals or committed dates.

## Scope and Recommendation

Deliver color-ranked Express templates on color.adobe.com using authored color hex values. TES owns color candidate retrieval and ranking; Content Search Service (XCS) owns collection validation, eligibility, hydration and the public response; Color owns authoring and rendering. The browser must not call TES directly or receive service credentials.

Production should use native production USS hydration inside production XCS. Do not ship the local stage-to-production XCS hydration bridge as the production architecture. Deploy and validate service dependencies before enabling Color pages. Use the existing TES endpoint and collection allowlist controls for service rollout and rollback; do not restore the removed browser feature flag.

## Verified Baseline, Not Production Readiness

The working local path is:

```text
Color localhost:3001
  -> local proxy localhost:3002
  -> local XCS localhost:8080 with stage collection and stage authentication
  -> authenticated stage TES: POST /search/color
  -> TestXcsHydrator calls production XCS for exact candidate IDs
  -> XCS restores TES order and returns eligible template cards
```

Dark Red returned all 30 saved template IDs in the same order. Indigo returned 30 templates and rendered in Chrome. Both returned HTTP 200 and `X-Color-Search: tes;tolerance=balanced`; these were not keyword fallbacks. This proves the tested colors and local bridge, not production corpus coverage, production-native authentication, capacity or deployment readiness.

Existing implementation:

- The hero retains authored color name and hex in its dataset before removing the authoring row. The helper also reads the undecorated row, allowing either decoration order.
- `template-x` adds color only when its query matches the authored color name and the hex is valid. Other queries keep the existing search path.
- XCS validates hex or color-name input and tolerance. Its dispatcher selects color search for eligible ACP search collections, after the existing favorites/mixed-types/ideas branches.
- TES receives color, optional tolerance, single-valued language/licensing filters, `auto_widen=true`, and a bounded overfetch limit. The default overfetch factor is 1.5.
- XCS deduplicates TES URNs, clears keyword/color/start for hydration, adds an ID filter, preserves the original request filters, restores TES ordering, and takes the requested limit.
- Keyword fallback exists for TES exceptions, empty TES results and no eligible hydrated candidates. Native hydration exceptions are outside that TES catch block; they are not covered by the same fallback handling.
- Safe frontend cursor extraction exists. It does not establish a valid color pagination contract.

## Target Production Flow and Contract

```text
color.adobe.com authored hex + template row
  -> approved public Express search gateway
  -> production XCS /v3/content
     -> resolve approved production collection and user/filter context
     -> production TES /search/color: ordered candidate URNs
     -> production USS: hydrate eligible candidates within that collection
     -> restore agreed rank, trim, construct truthful result metadata
  -> public gateway -> Color template cards and existing remix links
```

The exact production TES host, gateway routing configuration, service identity and index deployment must be confirmed by their owners. The local successful TES host is stage; it is not a production endpoint recommendation.

Example public request, retaining the query for keyword fallback:

```http
GET /v3/content?collectionId=urn:aaid:sc:VA6C2:25a82757-01de-4dd9-b0ee-bde51dd3b418&queryType=search&q=Indigo&color=4b0082&colorTolerance=balanced&limit=30&filters=language%3D%3Den-US&filters=licensingCategory%3D%3Dfree
```

The browser uses the approved public gateway rather than this internal route directly. Confirm that this production collection is the intended Color collection and its specification has the required source and eligibility rules before allowlisting it.

Example XCS-to-TES body after normalization, for an initial page of 30:

```json
{
  "color": "#4b0082",
  "tolerance": "balanced",
  "auto_widen": true,
  "locale": "en-US",
  "licensing_category": "free",
  "limit": 45
}
```

TES returns ordered `results` containing `urn` and optional `score`, `coverage`, `matched_hex`, and `distance`, plus response-level `tolerance` and `resolved_name`. Confirm compatibility and response validation with TES; do not assume every optional field is populated. XCS returns the existing template-card response shape, not raw TES documents. `X-Color-Search` and the request ID must survive the gateway for diagnostics.

## Work Package 1: TES Catalog, Ranking and Serving

Proposed owner: TES/search relevance team. These are requirements to verify or implement; the TES repository and deployment were not inspected.

1. Establish production ingestion and refresh for the same template catalog and stable URNs that production USS can hydrate. Document source, index/version ownership, update latency, monitoring, backfill, deletion/unpublish propagation and reindex rollback. Prove catalog alignment with sampled ID joins, not only endpoint availability.
2. Confirm indexed metadata supports the selected language and licensing behavior. Treat TES filtering as candidate reduction, not authorization; XCS/USS remains the final eligibility boundary. Define behavior for missing metadata and multi-language requests.
3. Specify color extraction/ranking semantics: representative colors and coverage, distance metric, stable tie-breaking, tolerance values, default tolerance, and automatic widening. Agree whether auto-widening can relax only color distance while never relaxing licensing or locale constraints.
4. Version and test the `POST /search/color` contract above. Validate input and limits, define malformed/empty/error responses, bound result sizes, deduplicate or document duplicates, and establish whether cursor-based retrieval is available. Do not assume a pagination API already exists.
5. Provision the approved production endpoint, TLS/network access from XCS, service identity, gateway/API-key policy and secret rotation. Test actual production service-token acceptance; stage credentials were rejected by production USS during local testing and must not be reused as production credentials.
6. Establish latency/availability targets, capacity for expected Color traffic, rate limits, overload behavior and recovery. Add metrics for requests, failures, latency, zero hits, widening, index freshness and deployment/index version; correlate with XCS request IDs without logging credentials.
7. Build a relevance evaluation set across light/dark/neutral colors, neighboring hues, sparse colors, localized pages and free/premium catalogs. Agree acceptance thresholds and human review before launch. Exact local saved ordering is a regression fixture, not a universal production relevance requirement.

Deliverable: a production TES deployment with verified catalog alignment, API/auth contract, operating targets and relevance sign-off.

## Work Package 2: XCS and Native USS Hydration

Proposed owner: Content Services/XCS team, with USS and collection owners.

1. Configure the approved production TES endpoint, authentication and exact collection allowlist through deployment configuration and managed secrets. Verify the running artifact/profile/configuration; rebuilding the JAR was necessary locally because the old artifact did not contain the current hydration helper.
2. Use the native `USSService.queryCollection` hydration branch in production. Verify production collection resolution and production template USS authentication with the deployed service identity. Do not replace only the USS hostname while keeping stage IMS credentials.
3. Remove `TestXcsHydrator` from the production artifact, or enforce an explicit local/test-only registration and reject test hydration settings at production startup. Its current enablement depends on a nonblank endpoint, not a local-profile annotation. Never deploy the local proxy token or test hydration API key.
4. Verify collection-enforced publication, entitlement/licensing, availability, organization-policy and other applicable eligibility rules with native hydration. Preserve client filters and user context; an ID filter must narrow an authorized collection, never bypass it. Reject or safely intersect conflicting client ID filters and document select/facet behavior.
5. Preserve TES ranking after hydration and deterministic deduplication. Handle missing/stale/ineligible URNs and partial batches. Measure the eligible-candidate yield; tune or boundedly expand the overfetch budget if 1.5 is insufficient. Do not broaden licensing or authorization rules to fill a row.
6. Define a single request deadline covering token acquisition, TES, hydration and optional keyword fallback. Token acquisition currently occurs before the TES WebClient timeout. The local 15-second TES timeout cannot reliably fit inside the local proxy's 14-second and browser's 15-second limits. Set production budgets inside gateway/browser limits with explicit fallback headroom; numbers require agreed SLOs.
7. Define error policy separately for TES timeout/error, empty results, malformed data, hydration failure and no eligible candidates. Catch only recoverable failures; preserve coroutine cancellation. Add bounded resilience/circuit breaking and avoid unbounded retries. A hydration authorization failure should alert operators, not disappear as an apparently healthy color match.
8. Rebuild color-response metadata and links rather than copying unrelated ID-hydration pagination. Current `totalHits` is the returned page count, not the searchable color corpus. Handle `limit=0` deliberately and define non-default sorting, start offsets and totals consistently with the chosen contract below.
9. Expose stable diagnostic outcome/reason values and request correlation. Add separate TES, hydration, fallback and end-to-end latency metrics; candidate count, eligible count, returned count, short rows, fallback rate and auth failures. A successful HTTP 200 alone is not the color-search success metric.
10. Define caching for genuine results, transient fallbacks and personalized responses. TES exceptions already mark no-cache; agree handling for other fallback reasons. Verify full cache-key coverage and avoid cross-user/cross-policy reuse where context affects eligibility. Publish API schema and compatibility tests.

Deliverable: production XCS can hydrate TES URNs through production USS with no test bridge, truthful response semantics, safe failure handling and operational visibility.

## Work Package 3: Public Gateway and Cache

Proposed owner: Express search gateway/CDN team with XCS.

1. Verify forwarding/allowlisting of `color`, `colorTolerance`, `q`, collection, repeated filters, limit and supported paging/sort fields. Preserve preference headers and request IDs; keep all service credentials server-side.
2. Verify the actual route taken by `https://www.adobe.com/express-search-api-v3` for Color production. The current frontend adds `ax-env=stage` on cross-host requests as a cache/CORS workaround. Determine its routing and caching effect before changing it; do not assume it selects production or remove it without regression checks for Express consumers.
3. Confirm allowed origins and preflight behavior for color.adobe.com, required localized hosts, approved preview environments and permitted preference headers. Expose `X-Color-Search` and request ID response headers where diagnostics need browser access.
4. Include color, tolerance, collection, filters, locale/preference context, query, limit, pagination and relevant sort/context in cache separation. Define variation/bypass for authorization-sensitive responses. Prevent color results, keyword results and stage results from polluting each other's cache.
5. Align gateway deadlines, response-size limits, rate limiting and error mapping with XCS budgets. Prove that diagnostics and no-cache directives survive the gateway and that repeated requests do not mix environments.

Deliverable: the actual Color public URL reaches the approved production path, with correct forwarding, CORS, caching and diagnostics.

## Work Package 4: color.adobe.com Authoring and Frontend

Proposed owner: Color web team and content authors.

1. Ship the authored-color helper and hero dataset persistence with decoration-order tests. Audit the intended pages for valid authored six-digit hex, color names and matching template-row queries. Localized spelling mismatches currently leave a row on keyword search; agree explicit row association if name matching is insufficient. Test multiple heroes/rows before relying on the first matching document hero.
2. Keep hex as the color identifier and retain the authored query for fallback. Agree where `balanced` is selected: the production frontend currently sends color but not explicit tolerance; the local proxy supplies balanced. Make the production default explicit in the service contract or frontend, not dependent on that proxy.
3. Preserve language, licensing, task/topic/behavior and other authored filters. Define color ranking versus locale preference: the existing API client can regroup items by language and make preferred/backup locale requests. If strict TES ordering is required, adapt those color-specific paths and test without changing ordinary Express searches.
4. Verify how color ranking interacts with non-default sort, load-more, TAAS-backed rows and row variants. Do not claim the TAAS producer accepts color solely because its cursor reader is safe; validate that path if it is in the intended page set.
5. Handle genuine results, short rows, empty results, fallback, timeout and render failures without broken loading states. Use authored content/placeholders for visible or accessibility text. Keep existing template thumbnails, remix links and analytics behavior; do not add hardcoded color-specific UI strings.
6. Add diagnostic/analytics differentiation for color versus keyword fallback and result impressions/clicks, respecting the existing consent flow. The current fetch helper returns parsed JSON without diagnostic headers; agree a compatible way to retain response outcome for instrumentation.
7. Validate mobile/desktop rendering, keyboard access, loading and CLS/LCP against the existing Color row. Scope shared `template-x`, template API and cursor-helper regressions across Express consumers; check block lifecycle status and affected-page inventory before subsequent shared code edits.
8. Exclude the local proxy from the production runtime. Localhost routing may remain a development-only path if explicitly supported, but production must not require ports 3002/8080, private test credentials or a stage gateway token.

Deliverable: authored Color pages request production color search and render the agreed results without regressions to normal template search.

## Launch Decisions Requiring Sign-Off

| Decision | Recommended initial scope | Required confirmation |
| --- | --- | --- |
| Pagination | Fixed first-page color row, no color next cursor, unless paging is a launch requirement | Color UX and XCS API owners. Omit inherited hydration next links and hide/disable relevant controls. If paging is required, implement stable TES retrieval and XCS reconstruction before launch. |
| Tolerance | Explicit balanced with documented auto-widen policy | TES relevance and Color product owners; return the effective tolerance for diagnostics. |
| Rank and locale | TES ordering within the agreed eligible locale scope | Decide whether locale preference can reorder or interleave candidates and how backup languages work. |
| Sort | Color relevance only for the initial row | Define rejection or an explicitly documented alternative for non-default sorts; do not silently advertise unsupported ordering. |
| Empty/short rows | Never relax authorization or authored licensing | Decide whether to show fewer cards or use a clearly instrumented keyword fallback; define a short-row threshold if needed. |
| Rollout controls | Existing XCS endpoint/collection allowlist plus content deployment sequencing | Confirm runtime propagation/restart requirements and rollback procedure; no new browser feature flag. |
| Operating targets | Agree measured SLOs and launch thresholds | TES/XCS/gateway owners provide p95/p99 latency, error/fallback limits, minimum eligible yield and alert thresholds before release. |

## Acceptance Tests and Release Gates

1. TES contract tests: normalization, each tolerance, default/widening, locale/licensing, capped limits, duplicate/malformed/empty results, authentication errors, timeouts, stable ranking and catalog updates/deletions. Use fixtures/stubs for automated test data, not real production/staging URLs.
2. XCS unit tests: eligibility/dispatch, preserved filters/context, TES-to-URN hydration, deduplication/order, partial hydration, no eligible results and fallback reason. Existing `ColorSearchServiceTest` covers mapping/order and several fallback cases; extend for cancellation, hydration exceptions, malformed input, limit zero, conflicting ID filters and selected page/sort/metadata semantics. Extend `TESServiceTest` for the production auth/timeout contract.
3. Native integration tests: resolve the intended production collection, call production TES and hydrate through production USS with the deployed service identity. Assert no test helper is enabled. Compare hydrated IDs with TES IDs in the agreed order and prove ineligible/unpublished/premium items are excluded where required. Treat live smoke checks separately from fixture-based unit tests.
4. Gateway tests: real public Color route, query/header forwarding, allowed-origin preflight, diagnostics, cache separation across colors/locales/environments and error/no-cache behavior. Require `tes;...` for genuine color success, not just HTTP 200.
5. Frontend tests: pre/post hero decoration, valid/invalid/missing hex, matching/unrelated queries, localization, approved row variants, first-page/pagination behavior, filters, fallback/timeout, images/remix links, consent-aware analytics and unchanged non-color requests. Reuse existing template API, rendering and proxy test suites where applicable.
6. Operational tests: end-to-end load and latency, token rotation, TES outage/overload, USS failure, circuit-breaker recovery, rollback, dashboard/alert verification and mobile performance. Run normal repository lint/build/test gates on release artifacts, not the local test-only build command that skipped lint.

Release requires named owners signing off on production authentication, native hydration, relevance/eligibility, public routing/cache, response contract and frontend regression results. The earlier focused local tests are useful baseline evidence, not these production release gates.

## Deployment Order and Rollback

1. Confirm the decisions above and assign TES, USS/XCS, gateway, Color/content and release owners. Capture endpoint/identity/index details in approved operational configuration, not this document's examples.
2. Deploy/validate the production TES index and endpoint; prove URN/catalog alignment and production service authentication.
3. Deploy the production XCS artifact and native hydration hardening with Color collection eligibility initially disabled. Validate configuration and the absence of test bridge settings.
4. Validate the gateway route, forwarding, CORS and cache behavior. Perform an authorized canary with the agreed collection control and smoke tests; monitor genuine color success, eligible yield, latency and fallbacks.
5. Enable a small agreed Color page cohort through content rollout, then expand after relevance, frontend and operating gates pass. Do not rely on the removed browser flag for this sequencing.
6. On regression, remove the Color collection from the TES allowlist or otherwise use the approved existing service disablement procedure, restoring the normal keyword path for color-bearing requests. Confirm configuration propagation, gateway/cache invalidation and diagnostic behavior. Revert affected content/frontend deployment if needed; retain the existing template-card keyword experience.

## Evidence and Publication Note

Source inspection was **UNINDEXED**: Scout could not serve either checkout. Backend evidence was read from the local `content-search-service` checkout: `SearchServiceV3` dispatch, `RequestValidator.validateColorParams`, `TESConfig`, `TESService.searchByColor`, `ColorSearchService.queryCollection`, `TestXcsHydrator`, and `ColorSearchServiceTest`. TES service internals, public gateway implementation and deployed production selectors were not available in those reads; their work packages intentionally require owner verification rather than claiming readiness.

Frontend anchors: [authored-color helper](../express/code/scripts/color-shared/utils/colorTemplateSearch.js#L1), [hero dataset persistence](../express/code/blocks/color-seo-hero/color-seo-hero.js#L677), [template-row color selection](../express/code/blocks/template-x/template-x.js#L2194), [gateway and environment selection](../express/code/scripts/template-search-api-v3.js#L250), and [safe cursor extraction](../express/code/scripts/template-utils.js#L10).

Published destination: [Adobe Color Template Row - Current Search Flow Technical Design In Progress](https://wiki.corp.adobe.com/spaces/cclight/pages/4126165617/Adobe+Color+Template+Row+-+Current+Search+Flow+Technical+Design+In+Progress). On 25 November 2026, the wiki connection recovered and the production plan based on this draft was published as the "TES-to-Color Production Implementation Plan" section. The original keyword-search baseline, diagrams and source references were preserved, with a scope/status note distinguishing them from the local TES proof. A post-update read verified every production work package, launch decisions, release gates, deployment/rollback section and preserved baseline. Production implementation and deployment remain pending.