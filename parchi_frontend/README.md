# Chitti — app

*Bill banao, chutki mein.* The shopkeeper-facing PWA: tap photo tiles, make a
bill, print it on a 58mm thermal printer or send it on WhatsApp — and keep
billing when the internet drops.

React 18 + Vite 6, React Router 6, TanStack Query 5, Zustand 5, Tailwind 3,
Framer Motion 11, Workbox via `vite-plugin-pwa`.

---

## Quick start

```bash
cd Frontend
npm install
cp .env.example .env
npm run dev              # http://localhost:5173
```

Start the API first (`cd Backend && npm run dev`). Vite proxies `/api` to it.

| script | |
| --- | --- |
| `npm run dev` | dev server |
| `npm run build` | production build into `dist/` |
| `npm run preview` | serve `dist/` — **the only way to test offline**, see below |
| `npm run test:browser` | the 54-check Chrome suite |
| `npm run test:offline` | the 17-check offline-billing suite |
| `npm run test:login` | the 11-check email + password sign-in suite |
| `npm run test:photos` | the 9-check photo upload suite |
| `npm run test:packs` | the 24-check starter-pack suite (fills the shop — run it last) |
| `npm run test:bill` | the 33-check today's-rate, sold-by-weight and search suite |
| `npm run test:store` | the 21-check cart-store suite, selector stability included (Node) |
| `npm run test:voice` | the 49-check spoken-order matcher (Node, no browser) |
| `npm run test:search` | the 56-check forgiving-search matcher (Node, no browser) |
| `npm run preview:e2e` | `preview`, but pointed at the test API on :4100 |

---

## Environment

| var | |
| --- | --- |
| `API_PROXY_TARGET` | where the dev and preview servers forward `/api`. Build-time only, never shipped to the browser. Defaults to `http://localhost:4000` |
| `VITE_API_URL` | **leave blank for local work.** Blank means the app calls `/api` on its own origin and the proxy carries it to the API, which keeps the refresh cookie first-party. Set it only when the app is deployed to a different origin than the API — and then add that origin to `CORS_ORIGINS` on the server |
| `VITE_GOOGLE_CLIENT_ID` | optional; the app also reads the client id from `GET /api/config`. Leave it unset and the login screen just shows the email and password form, with no Google button and no error |

---

## How it is put together

```
src/
  lib/          api client, money, formatting, Cloudinary, UPI, ESC/POS,
                printer, share, Google sign-in, the offline queue
  i18n/         en / hi / mr, a small custom provider (index.jsx)
  store/        zustand: uiStore, authStore, billStore
  hooks/        useQueries.js — every TanStack Query hook lives here
  components/   ui/ primitives, layout/ shell + bottom nav, then the
                composed pieces (PhotoPicker, CategorySheet, ItemSheet,
                ReceiptPaper, OfflineQueueCard)
  pages/        one file per screen; pages/admin/ for the superadmin screens
```

The Tailwind token set in `tailwind.config.js` — colours, radii, spacing, type
scale, easings — was lifted verbatim from the Stitch design files, so the build
matches the mockups rather than approximating them.

### Signing in

The login screen offers email and password, and adds a Google button above it
only when the API reports a `googleClientId` in `GET /api/config`. Nothing on
the screen depends on Google being configured.

The access token is held in memory by `authStore` and never written to storage.
What persists is the refresh cookie, which the browser keeps and the JS cannot
read; `bootstrap()` trades it for a fresh access token on every load, which is
why a reload keeps you signed in.

### Setting up a shop, and not starting empty

Setup is three steps: who the shop is, what it sells, then UPI and logo. The
middle step is the point — picking a shop type means the shelves arrive filled,
so nobody types forty items into a phone on their first evening.

`PackChooser` is the row of shop types and `PackSheet` is the full picker:
every item of the pack, ticked, with its rate and unit, and anything the shop
already carries shown ticked and disabled. Untick what this shop does not sell
and press the button, which counts what is left. The copy says plainly that
rates are a starting point and that anything can be deleted later, because the
alternative is a shopkeeper who believes the app has decided their prices.

The same sheet is in Settings → **Starter packs** and on an empty Home screen,
so a shop that skipped it, or one that has added a new line of goods, can still
have the shelves filled. Installing twice adds only what is missing.

Pack items arrive with a Material Symbols icon instead of a photo, and `Tile`,
Stock and the item screen show it on a tinted square. A grid of identical grey
blanks is unreadable, and a stock photo of someone else's goods would be worse
than an honest glyph. The shopkeeper replaces it by taking a picture, the same
way as for any item.

Nothing arrives in stock. The Stock screen will show them all as out of stock,
which is true: no one has counted anything yet.

### Installing it as an app

Settings has an **Install app** button directly above Logout. It is hidden only
when Chitti is already running from the home screen.

Chrome fires `beforeinstallprompt` once, early, and will not fire it again on
demand — so `lib/install.js` is imported from `main.jsx` and catches the event
before React mounts. The button replays it, which is the only way a browser
allows an install to start. The event is single-use: once answered it is gone.

The button is deliberately **not** hidden when there is no prompt to replay,
because that is exactly when somebody needs telling why. `installBlocker()`
names the reason and the button says it:

| reason | when |
| --- | --- |
| `ios` | Safari on iPhone, which installs only from its own Share menu |
| `notyet` | Chrome has not offered yet — including **`npm run dev`, which has no service worker at all** (`devOptions.enabled: false`), so an install is never offered there. Build and `npm run preview` to see the real prompt |
| `insecure` | served over plain http from something other than localhost |
| `unsupported` | no service worker support in this browser |

### Today's rate, and goods sold by weight

Two things a counter actually does, which the first build did not.

**The rate on a line is tappable.** Market prices move daily, so the price on
each cart line opens a number pad. What is typed applies to that bill only —
the item's saved price never changes — and the receipt prints the charged rate
with the shop's rate struck through beside it, so the customer can see both.
`billStore` keeps `price` and `listPrice` on every line and sends `price` to
the server only when the two differ, which also means staff who may not change
prices are never refused for a bill they did not alter. Whether staff may do it
at all is the owner's switch in Settings.

**kg, gram, litre and ml are sold in parts.** Tapping one of those tiles opens
the quantity pad instead of adding one, with 250 g / 500 g / 1 / 2 / 5 as quick
buttons. Counted goods keep the + / − stepper, and a fraction of a piece is
refused by the server. Quantities are held to 3 decimals.

`NumPad` is the single number entry for both. It opens showing the current
value so it can be read, and the first key typed replaces it rather than
appending — otherwise changing 40 to 50 gives you 4050.

### Speaking the order

Tap the microphone beside the search box and say "paper glass 2 pack", "दो
पेपर प्लेट", or a whole order at once: "char paper glass do steel plate".

A sentence can hold several orders, so `matchOrders` does not score the whole
utterance against each item. It slides a window over the words, keeps the spans
that name something well, drops any that overlap a better span, and then hands
each span the nearest number no other span has claimed — before it if there is
one, otherwise after, with only noise words like "kilo" or "pack" allowed in
between. Everything clear is added at once; only the spans that could be two
different items are queued up to be tapped, so one unclear word does not cost
the shopkeeper the rest of the sentence.

Counts are the fiddly part. Chrome listening in English writes Hindi and
Marathi numbers in Latin script, so "char paper glass" never arrives as
"चार" — the table holds both scripts, plus the fractions a market actually
uses: paav, aadha, dedh, sava, pauna, dhai, and "sade teen" for three and a
half. A number word that is also something the shop sells is left alone: "pav"
is a quarter and also bread, so if the catalogue has Pav, "do pav" is two
breads and not a quarter of nothing. A confident single match goes straight into the bill;
anything less shows the two or three it might have been, with photos, to tap.

`startListening` keeps the session open rather than taking the first phrase and
leaving. Chrome's default ends recognition at the first pause, which is exactly
how someone reads an order out — "char paper glass" … "do steel plate" — so the
second half used to vanish. It now restarts the session when Chrome closes it,
joins the pause-separated phrases back into one sentence, shows the running
transcript as it arrives, and finishes on 2.2 s of silence, on the Done button,
or at a 20 s cap.

It runs on the browser's own `SpeechRecognition`, which in practice means
Chrome and Android. Elsewhere the microphone is not shown at all. Worth being
plain about one thing: on Chrome that API does the recognition on Google's
servers, not on the phone, so the audio of what is said leaves the device while
the shopkeeper is holding the button. It is off until they tap the microphone
and stops on its own — nothing listens in the background — but if that is not
acceptable for a deployment, the microphone should be removed rather than
hidden.

The matcher is plain functions with no browser dependency, which is why
`npm run test:voice` can run it in Node.

### Finding an item

Home, Make Bill, the category screen and Stock all search the catalogue through
`lib/search.js`, and Make Bill and the category screen keep the box pinned to
the top of the scroller — with a few dozen tiles it had scrolled off the screen
exactly when it was wanted.

Nothing about the matching is exact, because nothing about the typing is:

| typed | found | how |
| --- | --- | --- |
| `glas`, `galss` | Paper Glass | prefix, then edit distance |
| `faresen` | Farsan | both sound like `frsn` |
| `gilas` | Paper Glass | so do these |
| `tamatar` | टमाटर | the Devanagari name written out in Latin, then sounded out |
| `टमाटर` | टमाटर | typed in its own script |
| `20 litre` | the 20 litre bottle **first**, then the 1 litre and the 500 ml | size family |
| `200` | Paper Glass 200ml | a number is its own word, even inside `200ml` |

`phonetic()` is the piece doing most of the work: it folds the digraphs people
disagree about (`ph`/`f`, `sh`/`s`, `z`/`j`, `w`/`v`), then throws away every
vowel but the first. Vowels are exactly where a spelling goes wrong, so dropping
them is the point. Numbers are never folded and never matched by edit distance —
50 and 60 are not near-misses of each other — only by prefix, which is what puts
every 200-something size in front of someone who typed `20`.

Searching a size means choosing between sizes, so the best match's own name,
with the numbers and unit words taken out, is used to pull in its siblings.
They come after the real matches, never in front. And when nothing clears the
bar, the near misses are shown anyway: a misspelling should not look like an
empty shop.

The matching runs on the list already in the browser, so it answers on every
keystroke and works offline. `useItemSearch` holds one page of up to 200 items
(`LOCAL_SEARCH_CAP`); a shop bigger than that falls back to the server's `?q=`
and only the ranking stays local, which it reports as `degraded`. `useItems`
keeps the previous page on screen while the next one loads, so the grid never
blanks to skeletons between keystrokes. The category screen searches inside
that category only, and its subtitle count drops out while a search is on,
because the number of matches is not the number of things on the shelf.

`src/lib/search.js` has no browser dependency, which is why `npm run
test:search` can run it in Node.

### Money

The API speaks integer paise. So does this app. `lib/money.js` is the only
place a `/100` happens, at the moment of printing. Nothing in the cart, the
totals or the receipt is a float.

### State

Three stores, each with one job:

- `uiStore` — theme, language, toasts.
- `authStore` — the access token (in memory only, never in storage), the user,
  the active shop. Read it through the exported selectors — `useShop`,
  `useShopRole`, `useIsOwner`, `useCanSeeReports` — not through object getters:
  zustand's `set()` is an `Object.assign`, which would freeze a getter into a
  stale value.
- `billStore` — the cart, persisted, so a half-built bill survives a reload.
  Selectors that build a fresh array (`useBillLines`, `useStockWarnings`,
  `useHeldBills`) are wrapped in `useShallow`; without it they return a new
  array identity every render and React never stops re-rendering.

Server state is TanStack Query's job, not a store's.

**One rule about selectors, because breaking it kills the page.** A selector
that returns a fresh array or object must return the store's own objects, not
newly built ones. `useShallow` compares one level deep with `Object.is`, so a
selector that maps to new objects can never match its previous result: React's
snapshot changes on every read and the component loops until it throws
"Maximum update depth exceeded". Shape the data in `useMemo` afterwards, where
a new object costs nothing — `useStockWarnings` is the worked example. The trap
hides well, because the selector is stable while it returns an empty array; it
only bites once there is something to return. `npm run test:store` checks this
directly.

### Offline billing

This is the feature the app exists for. A shop's internet is unreliable; the
billing cannot be.

1. Saving a bill while offline writes it to a queue in `localStorage` under
   `chitti.queue`, with a `clientId` that is the idempotency key.
2. The queued record also carries a local-only `snapshot` of the line names and
   prices, so the receipt can be rendered and printed on the spot with no
   server round trip. The snapshot is stripped before the record is sent.
3. The receipt shows the bill number as `PENDING` — real bill numbers are
   allocated by the server, so an offline bill does not have one yet.
4. On the `online` event (or a tap on the Sync card) the queue is POSTed to
   `/api/bills/sync` as a batch. Replays are answered `duplicate`, so a flaky
   connection cannot double-bill a customer.
5. A bill the server permanently rejects (`bad_request`) is dropped rather than
   retried, so one bad record cannot wedge the queue behind it.

**Offline only works in a real build.** The dev server has no service worker,
so route chunks are not precached and a lazy page cannot load with the network
off. Test it with `npm run build && npm run preview`.

Route chunks are loaded through a `lazyRoute()` wrapper that retries a failed
import once and then reloads the page if the browser is back online — a dropped
chunk mid-navigation should not strand a shopkeeper on a blank screen.

### Printing

58mm thermal printers over Web Bluetooth, with ESC/POS bytes built in
`lib/escpos.js`. Web Bluetooth is Chrome and Android only, so iOS and
everything else falls back to a PDF (`jspdf` + `html2canvas`, both lazily
imported — that chunk is ~560 kB and must never be in the first load) or a
WhatsApp share.

### Photos

`lib/photos.js` squares and compresses every picked photo on the phone first —
a 4 MB camera shot becomes roughly 100 KB — then stores it wherever the server
says to. It reads `uploads.mode` from `GET /api/config` once per load:

- `cloudinary` — the browser uploads straight to Cloudinary with a signature
  from `POST /api/uploads/sign`; the bytes never touch the API.
- `db` — no Cloudinary account configured, so the bytes go to `POST
  /api/uploads` and the API keeps them in MongoDB. The stored URL is a path,
  `/api/images/<key>`.

Nothing above `lib/photos.js` knows the difference: `uploadPhoto()` returns a
URL either way, `thumb()` asks Cloudinary for a resized copy or passes a stored
path through, and `imgSrc()` makes a stored path absolute for when the app and
the API are on different origins.

If `canvas.toBlob` cannot produce WebP — Safari before 16 — it falls back to
JPEG rather than failing.

Stored photos are cached by the service worker (`CacheFirst`, 400 entries),
so item tiles still have their pictures when the shop's internet is down.

---

## Tests

Both suites drive real Chrome through `puppeteer-core` against the real API.
Only `POST /api/auth/refresh` is stubbed — Google sign-in cannot run headless —
and every other request is live.

They assert absolute figures (`Dec'26/001`, stock 42 → 40, today's total), so
**they need a freshly seeded database every run**:

```bash
# terminal 1 — the test API
cd Backend && npm run test:e2e:api         # :4100, database chitti_e2e

# terminal 2
cd Backend && npm run test:e2e:prep        # reseed + mint tokens
cd ../Frontend && npm run build && npm run preview:e2e

# terminal 3
cd Frontend && npm run test:browser
cd Frontend && npm run test:offline        # reseed again first
cd Frontend && npm run test:login          # needs no seed or token
cd Frontend && npm run test:photos
cd Frontend && npm run test:bill            # reseed again first
cd Frontend && npm run test:voice           # no servers needed
cd Frontend && npm run test:search          # no servers needed
cd Frontend && npm run test:packs           # fills the shop: run it last
```

Reseed with `npm run test:e2e:prep` before each browser suite, not once for all
of them: the earlier suites write bills and move stock, and the later ones
assert figures.

`test:login` is the exception: it signs in through the form like a person
would, so it needs neither a seed nor a minted token.

Use `preview:e2e`, not plain `preview`: it points the proxy at the test API on
:4100 regardless of what `.env` says. A stale `API_PROXY_TARGET` otherwise
sends the suites at whatever API you develop against, and they fail in ways
that look like product bugs.

`tests/env.mjs` reads the tokens `test:e2e:prep` wrote to
`Backend/tests/.e2e.json`. Access tokens last 15 minutes, so prep and then run.
Overrides, all optional: `E2E_BASE` (default `http://localhost:4173`), `E2E_API`
(`http://localhost:4100/api`), `E2E_TOKEN`, `E2E_ADMIN_TOKEN`, `CHROME_PATH`.

Without `E2E_ADMIN_TOKEN` the browser suite skips the admin section instead of
failing.

What they cover: sign-in state, the home tile grid, category → item → cart,
repeat taps merging into one line, totals, saving, the 58mm receipt with its
UPI QR, stock decrementing, bills history, reports, settings, the Marathi
switch, the tablet split-pane layout, the admin screens — and, in
`test:offline`, the whole offline path end to end including that a replayed
`clientId` writes no second bill. `test:login` covers registering, landing on
shop setup, the session surviving a reload, a wrong password being refused, and
no password reaching `localStorage`. `test:photos` covers compressing on the
phone, uploading, the stored URL rendering, and the photo still loading with
the network off. Every suite fails on an uncaught console error.
