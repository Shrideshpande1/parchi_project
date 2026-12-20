# Chitti — API

Billing backend for *Chitti*, a photo-tile billing app for small Indian shops.
Node 20, Express 4, MongoDB (Mongoose 8), Zod for validation, JWT for auth.

---

## Quick start

```bash
cd Backend
npm install
cp .env.example .env     # then edit it, see "Environment" below
npm run dev              # http://localhost:4000, restarts on change
```

Check it is alive:

```bash
curl http://localhost:4000/api/health
# {"ok":true,"db":"up","time":"..."}
```

You need a MongoDB to point at. A local `mongod` is fine; MongoDB Atlas is
fine too. Transactions need a replica set — see `MONGO_TRANSACTIONS` below.

### Scripts

| script | what it does |
| --- | --- |
| `npm run dev` | dev server with `--watch` |
| `npm start` | production server |
| `npm run seed:admin` | creates the superadmin rows listed in `SUPER_ADMIN_EMAILS`; set `SUPER_ADMIN_PASSWORD` too to give them a password |
| `npm run seed:demo` | one demo shop with categories, items and a few bills |
| `npm run seed:catalogue -- <email> [--dry]` | fills that owner's shop with a 50-item starter catalogue. Adds only what is missing, so it is safe to re-run; `--dry` prints without writing |
| `npm run test:smoke` | the 82-check API suite (see **Tests**) |
| `npm run test:packs` | the 50-check starter-pack suite (its own database) |
| `npm run test:password` | the 20-check email + password auth suite |
| `npm run test:images` | the 20-check photo-storage suite |
| `npm run test:e2e:prep` | drops and reseeds the `chitti_e2e` database for the UI tests |
| `npm run test:e2e:api` | runs the API on :4100 against `chitti_e2e` |

---

## Environment

Copy `.env.example` to `.env`. `.env` is gitignored — never commit it.

| var | default | notes |
| --- | --- | --- |
| `NODE_ENV` | `development` | `production` turns on secure cookies |
| `PORT` | `4000` | |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/chitti` | |
| `CORS_ORIGINS` | `http://localhost:5173` | comma separated, exact origins |
| `JWT_ACCESS_SECRET` | a dev placeholder | **set a long random string in production** |
| `JWT_REFRESH_SECRET` | a dev placeholder | **set one too**, different from the access secret |
| `ACCESS_TOKEN_TTL` | `15m` | |
| `REFRESH_TOKEN_TTL` | `30d` | |
| `COOKIE_DOMAIN` | unset | set it only if the API and the app sit on different subdomains |
| `APP_TIMEZONE` | `Asia/Kolkata` | bill periods and report day buckets are cut in this zone |
| `GOOGLE_CLIENT_ID` | — | required for real sign-in; must match the front end |
| `SUPER_ADMIN_EMAILS` | — | comma separated. **The only way to become a superadmin.** No API grants the role |
| `SUPER_ADMIN_PASSWORD` | unset | read by `seed:admin` only, never by the server. Use it to give the superadmins a password before Google is set up |
| `CLOUDINARY_CLOUD_NAME` / `_API_KEY` / `_API_SECRET` | — | leave blank to store photos in MongoDB instead |
| `CLOUDINARY_FOLDER` | `chitti` | |
| `UPLOAD_DRIVER` | `auto` | `auto` picks Cloudinary when it is configured and MongoDB otherwise. `cloudinary` or `db` forces one |
| `MAX_IMAGE_BYTES` | `2097152` | the most one photo may be. The browser compresses to roughly 100 KB first |
| `MONGO_TRANSACTIONS` | `true` | set it to `false` for a stand-alone `mongod`; see below |
| `RATE_LIMIT_IN_DEV` | `false` | rate limits are skipped outside production unless this is `true` |

### `MONGO_TRANSACTIONS`

Writing a bill touches three collections (bill, item stock, stock moves). By
default that happens inside a MongoDB transaction, which needs a replica set
(Atlas always is one; a stand-alone local `mongod` is not — set
`MONGO_TRANSACTIONS=false` for one, or you will get errors on every write).
With `false`, `withTransaction` runs the same function without a session: the
writes are ordered so a crash mid-way leaves a bill that can be voided, never a
stock change without a bill. Leave it on in production. The test suite passes both ways.

---

## Concepts you need before reading the code

**Money is integer paise. Everywhere.** ₹810.00 is `81000`. No floats touch a
price, a total or a discount — not in the API, not in the database, not in the
JSON on the wire. The front end divides by 100 only to print.

**A shop does not start empty.** Typing forty items into a phone is where a
new shopkeeper gives up, so `src/data/packs.js` holds ready-made catalogues —
disposable, kirana, vegetables, general store, stationery — each with
categories, Devanagari names, units, pack sizes, a tile icon and a plausible
rate. `POST /packs/:slug/install` copies the chosen ones into the shop. From
that moment they are ordinary items: the rates are a starting point, and an
item can be edited or deleted like any other. Installing twice is harmless —
a name the shop already carries is skipped, never overwritten, so a rate the
shopkeeper has corrected survives. Nothing arrives in stock, because inventing
quantities would put numbers on the Stock screen that nobody has counted.

**The server reprices every bill.** The client posts `{itemId, qty}` and, only
when the shopkeeper typed one, `price`. Line totals, the subtotal and the grand
total are always computed here, so a tampered client cannot change what a bill
adds up to.

**Today's rate.** Local market prices move daily, so a line can be sold at a
price other than the catalogue's: the client sends `price` on that line, in
paise. It applies to **that bill only** and never writes back to the item. The
line stores both numbers — `price` charged, `listPrice` from the catalogue —
and `priceChanged`, so a bill can always say what the shop's rate was. Two
different rates for the same item in one bill are two lines; the same rate
twice merges into one.

Who may do it: the owner always, staff only when the owner turns on
`settings.staffCanChangePrice` (off by default). A staff member who sends a
`price` without it gets a `403` rather than a bill quietly written at the
catalogue rate.

**Goods sold by weight.** `kg`, `gram`, `litre` and `ml` accept a fractional
quantity, up to 3 decimals — half a kilo is `0.5`. Every other unit is counted,
and a fraction is a `400`. Line amounts are `Math.round(price * qty)`, because
paise are integers and a part-kilo line has to round somewhere.

**Bill numbers are per shop and reset monthly** — `Dec'26/001`, `Dec'26/002`,
then `Jan'27/001`. They are allocated with two atomic `findOneAndUpdate` calls
on the shop document (roll the period, then bump the counter), and a unique
index on `shopId + billNo` is the backstop. Periods are cut in **Asia/Kolkata**,
not UTC, so a 11pm bill lands on the right day.

**Catalogue rows are soft-deleted** (`isActive: false`). Old bills keep their
item and category references, so a receipt from March still prints correctly
after the item is removed.

**Bills are voided, never deleted.** Voiding restores stock and writes the
matching stock moves. Voided bills are excluded from every report.

**Overselling warns, it does not block.** A shopkeeper at the counter knows
their stock better than the database does. Stock can go negative; the response
carries a warning so the UI can say so.

---

## Auth

Two ways in. Both end at the same place: a short-lived **access token** in the
JSON body (the client keeps it in memory only, never in storage) and a
long-lived **refresh token** in an httpOnly, SameSite=Lax cookie named
`chitti_rt`. `POST /api/auth/refresh` swaps the cookie for a new access token.

### Email and password

`POST /api/auth/register` with `{email, password, name}` and
`POST /api/auth/login` with `{email, password}`. Passwords are hashed with
bcrypt at 12 rounds. The hash lives in `passwordHash`, which is `select: false`
— it is never loaded unless a query asks for it, and it is never serialised.

Three rules worth knowing before you change this code:

- **Login answers the same way for an unknown email and a wrong password**
  (`401 Email or password is wrong`). Do not split those messages apart: the
  difference is what turns a login form into a way of discovering which
  addresses have accounts.
- **Register refuses an email that already has any way to sign in** — a
  password or a linked Google account — with `409`. Without that, anyone could
  "register" over someone else's account and own it.
- The one exception is a **staff member the owner invited by email** who has
  not signed in yet (`status: 'invited'`, no password, no Google). Registering
  that address claims the invite. Worth being clear about the trade-off: that
  account is claimed by whoever registers it first, and nothing checks that
  they control the inbox. The owner invites a specific address and the account
  starts with no access to anything until they do, so the exposure is small,
  but if you later add email verification, this is the path to put behind it.

`POST /api/auth/password` sets or changes the signed-in user's password.
Changing an existing one requires `currentPassword`. Setting the first one on a
Google-only account does not — the live session is already proof of identity.

### Google

Google Identity Services on the client posts its credential to
`POST /api/auth/google`. The server verifies it with `google-auth-library` and
upserts the user. Set `GOOGLE_CLIENT_ID` to enable it; leave it unset and the
app simply shows the email and password form on its own.

`tokenVersion` on the user lets an admin invalidate every outstanding token at
once (that is what blocking a user does).

### Roles

| role | scope | may |
| --- | --- | --- |
| `superadmin` | platform | everything, across all shops; set only via `SUPER_ADMIN_EMAILS` |
| `owner` | one shop | everything in that shop, including staff and settings |
| `staff` | one shop | bill, see prices and stock. Cannot edit the catalogue. Sees reports only if the owner turns `staffCanViewReports` on, and can type a rate on a bill only with `staffCanChangePrice` |

### Picking the shop

A user can belong to more than one shop. Each request resolves its shop in this
order: the `x-shop-id` header, then the `shopId` claim in the token, then the
user's sole membership. **A non-member who sends someone else's shop id in
`x-shop-id` gets 403**, not that shop's data. Superadmins may act on any shop,
which is how impersonation works.

---

## Endpoints

All under `/api`. Everything but `/health`, `/config` and `/auth/google|refresh`
needs `Authorization: Bearer <access token>`.

### Public

| method | path | |
| --- | --- | --- |
| GET | `/health` | liveness + db state |
| GET | `/config` | Google client id, unit list, payment modes, locales, currency, starter categories, whether signups are open, live announcement |

### Auth

| method | path | |
| --- | --- | --- |
| POST | `/auth/register` | email + password sign-up → 201 with a session |
| POST | `/auth/login` | email + password sign-in |
| POST | `/auth/password` | set or change your password (signed in) |
| POST | `/auth/google` | exchange a Google credential for tokens |
| POST | `/auth/refresh` | refresh cookie → new access token |
| POST | `/auth/logout` | clear the refresh cookie |
| GET | `/auth/me` | user, memberships, active shop, announcement |
| PATCH | `/auth/me` | name, locale |
| POST | `/auth/select-shop/:shopId` | mint a token bound to another of your shops |

### Shop

| method | path | role | |
| --- | --- | --- | --- |
| POST | `/shops` | any | create a shop; the caller becomes its owner |
| GET | `/shops/current` | member | |
| PATCH | `/shops/current` | owner | name, address, phone, UPI id, logo, printer and report settings |
| GET | `/shops/current/staff` | owner | |
| POST | `/shops/current/staff` | owner | invite by email |
| DELETE | `/shops/current/staff/:userId` | owner | the owner cannot be removed |

### Catalogue

| method | path | role | |
| --- | --- | --- | --- |
| GET | `/categories` | member | |
| GET | `/categories/:id` | member | |
| POST | `/categories` | owner | |
| PATCH | `/categories/reorder` | owner | bulk `sortOrder` |
| PATCH | `/categories/:id` | owner | |
| DELETE | `/categories/:id` | owner | soft delete |
| GET | `/items` | member | `?categoryId=&q=&lowStock=&page=&limit=` (limit ≤ 200); `q` matches `name`, `localName` or an exact `barcode`, case-insensitive. The app itself searches the page it already holds, forgivingly, and only falls back to `q` for a catalogue bigger than one page |
| GET | `/items/:id` | member | |
| GET | `/items/:id/moves` | member | stock history |
| GET | `/packs` | member | the starter packs on offer |
| GET | `/packs/:slug` | member | one pack, each item marked `have` when the shop already carries that name |
| POST | `/packs/:slug/install` | owner | `{ only?: [key] }`; skips names already there, never overwrites |
| POST | `/items` | owner | opening stock is written as a stock move, not a raw field |
| PATCH | `/items/:id` | owner | |
| DELETE | `/items/:id` | owner | soft delete |
| POST | `/items/:id/stock` | owner | `{delta}` or `{setTo}` with a reason |

### Bills

| method | path | |
| --- | --- | --- |
| POST | `/bills/preview` | priced, not saved. Repeat taps of one item merge into a single line |
| | | lines are `{itemId, qty, price?}` — `price` is today's rate, for this bill only |
| POST | `/bills` | save. `clientId` makes it idempotent |
| POST | `/bills/sync` | `{bills: [...]}` — the offline queue's batch endpoint; replays are reported as `duplicate` |
| GET | `/bills` | `?from=&to=&paid=&voided=&q=&page=&limit=` |
| GET | `/bills/:id` | |
| GET | `/bills/:id/repeat` | the bill's lines, repriced, ready to drop in the cart |
| POST | `/bills/:id/paid` | settle an udhaar (credit) bill |
| POST | `/bills/:id/void` | owner only; restores stock. Voiding twice → 409 |

### Reports

Owner, or staff when `staffCanViewReports` is on.

| method | path | |
| --- | --- | --- |
| GET | `/reports/summary` | `?range=today\|week\|month` or `?from=&to=` — totals, bill count, per-day series |
| GET | `/reports/top-items` | by quantity sold |
| GET | `/reports/low-stock` | |

### Photos

Two stores, and the client does not need to know which is in use — it reads
`uploads.mode` from `GET /api/config` and takes the matching path.

| method | path | |
| --- | --- | --- |
| POST | `/uploads/sign` | **Cloudinary mode.** Returns a signature; the browser uploads straight to Cloudinary and the bytes never pass through this server. `400` in db mode |
| POST | `/uploads` | **db mode.** The photo itself, as raw bytes with an `image/webp`, `image/jpeg` or `image/png` Content-Type and `?kind=item\|category\|logo`. Owner only. Returns `{url}` |
| GET | `/images/:key` | serves a stored photo. **No auth** — see below |

Photos in MongoDB live in their own `images` collection, one document per
photo, served back with a one-year immutable cache and an ETag.

`GET /api/images/:key` is deliberately unauthenticated, because an `<img>` tag
cannot send a bearer token. The key is 16 random bytes, so the URL itself is
the capability, exactly as a Cloudinary URL is. The practical consequence:
treat these URLs as semi-public. Anyone who has the link can fetch the photo
without signing in, so do not let a shop put anything in a photo that must not
be seen by someone holding the link. Changing this would mean signed, expiring
URLs rather than adding auth to the route.

The browser squares and compresses every photo before sending, so a 4 MB
camera shot arrives as roughly 100 KB. `MAX_IMAGE_BYTES` is the hard cap, and
an oversized body is refused with `413 payload_too_large`.

`imageUrl` and `logoUrl` accept an absolute URL or a `/api/images/<key>` path,
and nothing else — a path that is not an image key is a `400`.

### Admin (superadmin only)

| method | path | |
| --- | --- | --- |
| GET | `/admin/stats` | platform counters |
| GET | `/admin/shops` · `/admin/shops/:id` | |
| PATCH | `/admin/shops/:id` | block / unblock |
| GET | `/admin/users` | |
| PATCH | `/admin/users/:id` | block, unblock. A superadmin cannot demote themselves |
| POST | `/admin/impersonate/:shopId` | a token scoped to that shop |
| GET · PATCH | `/admin/settings` | announcement and global flags |

### Errors

Every failure is the same shape:

```json
{ "error": { "code": "bad_request", "message": "price must be a whole number of paise" } }
```

Codes in use: `bad_request` (400, includes Zod failures), `unauthorized` (401),
`forbidden` (403), `not_found` (404), `conflict` (409), `payload_too_large`
(413), `too_many_requests` (429), `internal_error` (500). Stacks appear only outside production.

---

## Collections

`users`, `shops`, `categories`, `items`, `bills`, `stockmoves`, `images`, plus
a single `appconfigs` row for platform settings.

---

## Tests

```bash
npm run test:smoke
```

Boots the app in-process against `MONGODB_URI`, runs 82 checks, prints a pass /
fail line per check and exits non-zero on any failure. It covers catalogue CRUD
and the role gates, bill pricing and line merging, the `Dec'26/001` format and
the January rollover, server repricing, the oversell warning, void and stock
restore, offline sync idempotency, stock moves, reports and the staff gate,
shop isolation (including the `x-shop-id` spoof → 403), staff invites, the
admin surface, today's rate (staff gate, the catalogue staying put, merging and
splitting lines), and selling by weight (half kilos, rounding, a counted item
refusing a fraction), and finding an item (by English name, by the Hindi or
Marathi `localName`, by a word inside it, and by barcode). Run it with
`MONGO_TRANSACTIONS` both ways if you can.

```bash
npm run test:packs
```

50 checks on the starter packs, on a database of its own (installing one adds
forty items and would move every count the smoke suite asserts): the shape of
the pack data itself (unique slugs, real units, whole paise, a local name and
an icon on every item, no item named twice), the staff gate, a second install
adding nothing, an edited rate surviving one, installing only part of a pack,
one shop's pack not reaching another, and an installed item being deletable
like any other.

```bash
npm run test:password
```

20 checks on the email and password path, on a database of its own: hashing,
the 409 on a duplicate, the identical answer for a wrong password and an
unknown email, the superadmin promotion from `SUPER_ADMIN_EMAILS`, changing a
password, an invited staff member claiming their account, and a Google-only
account refusing to be claimed.

```bash
npm run test:images
```

20 checks on the MongoDB photo store, on a database of its own: the mode
reported in `/api/config`, upload and byte-exact retrieval, the cache headers
and the 304 on an ETag, a 404 for an unknown or malformed key, and what is
refused — SVG, an empty body, an oversized photo, a staff member, a signed-out
caller, and an `imageUrl` that is not a key this server issued.

For the browser suites in `Frontend/`, this side provides:

```bash
npm run test:e2e:prep   # drop + reseed chitti_e2e, write tests/.e2e.json
npm run test:e2e:api    # serve that database on :4100
```

`tests/.e2e.json` holds freshly minted owner and superadmin tokens for the UI
tests to use. It is gitignored. Access tokens last 15 minutes, so prep and then
run — do not prep today and test tomorrow.

---

## Deploying

Set real JWT secrets, set `NODE_ENV=production`, point `CORS_ORIGINS` at the
real front-end origin, and use a replica-set MongoDB (leave
`MONGO_TRANSACTIONS` at its default). The app sets `trust proxy`, so it sits correctly
behind Render, Railway, Fly or nginx — which matters for secure cookies and for
rate limiting by real client IP.
