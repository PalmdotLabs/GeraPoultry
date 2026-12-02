# Admin web navigation performance

The November 30 Chrome capture came from the Next.js development server. Its network panel timed the entire request, including any work webpack needed to make the route available. An `?_rsc=…` request is how the Next.js App Router fetches a destination's Server Component payload during client navigation. [Next.js linking and navigation](https://nextjs.org/docs/app/getting-started/linking-and-navigating)

## Where the time went

| Request in the capture  | Chrome duration | Preparing the route in development | Handling the request |
| ----------------------- | --------------: | ---------------------------------: | -------------------: |
| Egg collection list API |          9.86 s |                             8.50 s |               1.27 s |
| Egg stock page          |         10.76 s |                             7.60 s |               3.11 s |
| Egg sales page          |          4.72 s |                             3.40 s |               1.22 s |

The latter two columns come from the local Next.js trace for the screenshot sequence. They are rounded spans. The later warm Egg sales request took 1.38 s in Chrome and about 1.22 s in the request handler. Requests for lists and lookups overlapped, so adding their individual times would overstate the user's wait.

## Findings and changes

- The development server compiled routes on first visit and could discard recently visited ones while the user moved through the sidebar. Webpack now retains 20 recently visited page entries and uses a ten-minute inactivity window. First visits can still compile. The prebuilt app avoids that cost. [Next.js development entry retention](https://nextjs.org/docs/app/api-reference/config/next-config-js/onDemandEntries)
- Next.js blocked its development WebSocket on `127.0.0.1` in the browser check. The development configuration now allows that loopback origin. Chrome verified pending feedback on both `localhost` and `127.0.0.1`.
- Sidebar clicks previously left the old page visible while waiting for a slow router response. Links now use the router's pending state to show the destination in the persistent main panel. The sidebar keeps its icons. A second navigation takes over the pending state.
- Flocks and Egg collection previously opened the route, hydrated a client component and then requested the list and two lookup tables through three API handlers. Each handler resolved the session and permissions. Both pages now do their initial reads concurrently on the server under the page's verified session. Pagination uses the URL. The mobile and web APIs use the same read functions.
- Egg sales waited for up to 11 queries before showing the sale form, which needs two of them. Egg stock grouped up to five reads. The two pages now stream panels independently, fetch shared inputs once per render and report a failed history lookup in its own panel.
- The request proxy used to verify claims before the page or API independently verified the user. It now handles cookie refresh. Protected handlers and pages still require Auth verification and current database permissions before granting access.

## Browser measurements

Chrome ran locally against a production build using the hosted development backend. Each run started with a fresh browser context, opened Dashboard, then clicked the same five sidebar links. The table measures the click through the first usable content for each page. For the egg pages this includes the stock summary or sale form's ready or empty state.

| Page           | Before, one run | After, run 1 | After, run 2 |
| -------------- | --------------: | -----------: | -----------: |
| Reports        |          0.81 s |       1.88 s |       0.94 s |
| Flocks         |          1.90 s |       2.04 s |       0.90 s |
| Egg collection |          1.08 s |       0.85 s |       1.14 s |
| Egg stock      |          1.00 s |       0.73 s |       0.85 s |
| Egg sales      |          1.76 s |       1.18 s |       0.84 s |

These are individual samples. Backend and workstation timing varied enough that the runs do not establish a general percentage improvement. The request count was consistent. Flocks and Egg collection each went from three follow-up browser API calls to zero.

When Chrome held the Egg sales route response open, the main panel acknowledged the click in 90–173 ms across the two runs. Clicking Flocks while Egg sales was pending opened Flocks and cleared the notice. A separate production-build fixture held or failed a history query and verified that the sale form and stock totals remained available.

## Other potential waits

- Feed distribution still waits for up to eight concurrent reads before rendering its panels. Other purchases, Feed production and Dashboard insights also await grouped queries. A slow history or summary read can delay an otherwise ready section.
- Farm setup loads each setup list after hydration. Users, Roles and Audit history also load their initial lists from the browser. These paths still incur a separate authenticated API request after navigation.
- In the three measurement runs, direct reads from the workstation to the hosted development service took roughly 0.82–1.32 s for permissions, stock or shed names. These timings include network and service time. Identifying a specific slow SQL query would require database-side timings. A deployed web server in another region or a larger farm dataset could produce different results.

## Register flock follow-up

The December 2 capture showed 22.19 s for `/flocks/new?_rsc=…`, the navigation that opens the registration form. The development trace recorded 18.81 s compiling the route and about 1.18 s rendering it. The save is a separate `POST /api/v1/flocks` request.

The route now shows an opening indicator and a skeleton while it loads. It reads breeds and sheds concurrently on the server after verifying the session, removing two browser API requests and their separate permission checks. The optional supplier panel can finish loading after the core form is ready.

Successful registration responses include a `Server-Timing` header with separate durations for access checks and the registration RPC. The RPC duration includes the round trip to Supabase.

In the final Chrome check against a production webpack build with a simulated backend, the batch fields appeared 220 ms after clicking Register flock, with zero browser GET requests to the API. The supplier response was held until after the batch fields appeared. The browser also verified both save paths and confirmed an unchanged retry reused the submission ID. Hosted save latency remains unmeasured.

## December 2 afternoon capture

The local trace recorded 27.02 s in webpack compilation for Register flock. The two Flocks RSC requests initiated by sign-in spent 6.68 s and 4.14 s in request handling. Sign-in now opens the destination once with the new cookies. The Egg collection page requests shed and grade names with the paginated rows when the user has setup read access. The list API continues to return its original fields.

On the same workstation, fresh development servers were started from separate copies of the same source. Anonymous GETs isolated route preparation from authenticated backend reads. Register flock took 5.14 s with webpack and 0.97 s with Turbopack. Egg collection took 0.75 s and 0.53 s respectively. The first anonymous egg API request took 1.00 s and 1.11 s respectively. The development command now uses Turbopack and retains a webpack fallback.

In a separate Chrome run against the hosted development backend, sign-in through the usable Flocks list took 6.39 s and made one Flocks navigation. Register flock took 3.04 s from click to form or setup state. Egg collection showed its list in 1.34 s on first visit and 1.36 s on revisit. The first authenticated egg list API request returned 200 in 3.9 s, including 2.2 s of Next.js preparation. Fast Refresh updated the open Egg collection page after a source edit without reloading the document. These are individual local development samples.
