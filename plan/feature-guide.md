# Animephile — Complete Feature Guide

> An anime episode tracker and reminder. Log in with Google, follow the anime
> you love, and get an email the day a new episode airs — sent automatically
> by a daily cron. Live at https://animephile.vercel.app/

This is the long-form feature document for Animephile — useful for portfolio
write-ups, demos, onboarding, or remembering the design intent later.

> **Note on the other `plan/` docs:** `architecture.md` is current (it documents
> the April 2026 "Inkwell" redesign). But `data-model.md`, `subscriptions.md`,
> `cron-and-emails.md`, and `auth-and-browsing.md` describe an **older version**
> of the app — a single 277-line `index.js`, a Firebase Realtime Database, and a
> manually-clicked "Check Updates" button. **That is no longer how the app
> works.** This guide reflects the actual current source: MongoDB Atlas, a real
> scheduled Vercel Cron, and a multi-page App.

---

## 1. The one-paragraph pitch

Keeping up with seasonal anime means remembering which shows air on which day,
across half a dozen streaming services, while dodging spoilers on every social
feed. Animephile fixes that with one verb: **Follow**. Sign in with Google,
browse top-rated and currently-airing anime (data from the public Jikan API),
and click Follow on anything you care about. From then on, a **daily cron job**
checks what's airing, matches it against your subscriptions, and emails you a
clean, illustrated notification — once per episode, never twice. An in-app
**Inbox** archives every email ever sent, and a **Profile** screen lets you
tune notification preferences and manage your list.

---

## 2. Tech stack at a glance

| Layer            | Choice                                                            |
| ---------------- | ----------------------------------------------------------------- |
| Framework        | Next.js `13.5.11` (Pages Router), React 18.2 — JavaScript         |
| Auth             | Firebase Auth (Google provider) — identity only                   |
| Database         | MongoDB Atlas — 8 collections with JSON-Schema validators         |
| Anime data       | Public Jikan API v4 (`api.jikan.moe`), wrapped in `lib/jikan.js`  |
| Email            | `nodemailer` 6.9.x → Gmail SMTP                                   |
| Scheduling       | **Vercel Cron** — `vercel.json` hits `/api/cron/notify` daily     |
| Styling          | Single `globals.css` "Inkwell" design system (Sass available)     |
| Hosting          | Vercel (Firebase Hosting is configured but unused)                |
| Path alias       | `@/*` → `./src/*` (`jsconfig.json`)                               |

The whole credential set lives in environment variables (`.env.local`):
`MONGO_CONNECTION_URL`, `MONGO_DB_NAME`, the `NEXT_PUBLIC_FIREBASE_*` web
config, `NEXT_PUBLIC_ADMIN_EMAILS`, `SMTP_USER` / `SMTP_PASS`, `CRON_SECRET`,
`APP_URL`. Nothing secret is committed to source.

### The "Inkwell" design system

The April 2026 redesign gave the app a distinctive **manga-editorial** look:
a paper-cream background, ink black, a single vermilion accent, the Anton /
Inter Tight / Noto Serif JP / JetBrains Mono font stack, and recurring visual
"atoms" — halftone dots, diagonal stripes, hard offset shadows, and Japanese
hanko-style **stamps**. Page chrome leans into print conventions: section
indices (`— 01`), kickers, Japanese sub-labels, and monospace metadata.

---

## 3. The core user journey

```
  Login (Google) ──▶ Discover (home) ──▶ Anime detail ──▶ Follow
                          │                                  │
                          ├─▶ Today / Top / Search           ▼
                          │                          subscription saved
                          │                                  │
        ┌─────────────────┴──────────────┐                   ▼
     Profile                          Inbox          [ daily Vercel Cron ]
   (subs + prefs + admin)        (every email sent)          │
                                                             ▼
                                          matches airing anime → emails you
```

### Route map

| Route              | File                       | Purpose                                          |
| ------------------ | -------------------------- | ------------------------------------------------ |
| `/`                | `pages/index.js`           | Discover home — or the Login page if signed out  |
| `/anime/[malId]`   | `pages/anime/[malId].js`   | Anime detail: countdown, episodes, cast, follow  |
| `/buzz/[id]`       | `pages/buzz/[id].js`       | Manga detail page                                |
| `/search`          | `pages/search.js`          | Text search with genre/status facet sidebar      |
| `/top`             | `pages/top.js`             | Paginated leaderboard of the indexed anime       |
| `/today`           | `pages/today.js`           | Everything airing today, ranked by score         |
| `/profile`         | `pages/profile.js`         | Subscriptions table, preferences, admin tools    |
| `/inbox`           | `pages/inbox.js`           | Notification archive + in-app email preview      |
| `/following`       | `pages/following.js`       | Legacy route — redirects to `/profile`           |

The whole app gates on auth: every page checks `useAuth()` and redirects
signed-out visitors to the Login screen.

---

## 4. Feature deep-dive, screen by screen

### 4.1 Login

When no user is signed in, `pages/index.js` renders the `Login` component
instead of the home page. It's a full-bleed manga-collage splash — halftone
orbs, tilted poster placeholders, a faux "inbox" email card, a customer-quote
speech bubble, and an "APPROVED" stamp. The poster art is **live**: it pulls
today's airing schedule and uses the real top show as the featured cover.

There's exactly one action: **Continue with Google**. No sign-up form, no
password — `signInWithPopup` with the Google provider. On success, the user is
immediately synced to the MongoDB `users` collection (see §6.1).

### 4.2 Discover — the home page (`/`)

The signed-in home is composed from four sections:

- **Hero** — a personalized greeting ("first name"), a stat bubble, and a
  **featured strip** of three cards. The featured picks are smart: if you
  follow 3+ anime airing today, it shows those; otherwise it falls back to the
  day's highest-scored shows.
- **Top Airing** — currently-airing anime ranked by score.
- **Top Rated** — the all-time top anime.
- **Buzz Today** — a strip of latest manga (links through to `/buzz/[id]`).
- **Home Footer**.

Every card carries a **Follow** button, and a toast confirms the action
("Following Attack on Titan" / "Already following…"). All four data feeds
(`today`, `top`, `airing`, `manga`) come from the cached browse API (§5).

### 4.3 Anime detail (`/anime/[malId]`)

The richest screen in the app. It fetches three things in parallel — the anime
record, its episode list, and its character list — and renders:

- **A live countdown** to the next episode. `lib/anime-time.js` computes the
  next broadcast datetime from the anime's `broadcast` day/time/timezone, and a
  `useCountdown` hook ticks every second showing days / hours / minutes /
  seconds. The next air time is shown in both the broadcast timezone (e.g. JST)
  and the viewer's local timezone.
- **An episode log** — the most recent aired episodes (number, title, air date,
  filler/recap tags, a "discuss" link to the MAL forum) plus a highlighted
  "Coming up" card for the next episode. Episode count is shown as
  `aired / total` when both are known, with an `approxAiredEpisode` heuristic
  (weekly cadence from the air date) as a fallback.
- **Cast & staff** — up to six main characters with portraits and Japanese
  voice actors.
- **The Follow button** — one click subscribes you and turns into
  "✓ FOLLOWING — EMAIL ON". A side panel reminds you which email address the
  alert will go to.
- Plus score/status/episodes/airs stat blocks, genre chips, studio and rating
  chips, a synopsis, a trailer link, and a "View on MAL" link.

### 4.4 Manga detail (`/buzz/[id]`)

The manga counterpart, reached from the Buzz Today strip. Cover, title,
publishing status, serialization, chapter/volume counts, authors, synopsis,
themes, a stats grid, a "Read on MAL" link, and a background section. Manga
isn't followable — there's no episode cadence to track.

### 4.5 Today (`/today`)

A ranked list of **everything airing today**, pulled from Jikan's daily
schedule, de-duplicated and sorted by user score. Each row shows rank, poster,
title (English + Japanese), genres, status, score, and a Follow button. The top
three ranks are highlighted in vermilion.

### 4.6 Top (`/top`)

A paginated leaderboard (25 per page) of every anime **in Animephile's own
index** — i.e. the `animes` MongoDB collection. It's backed by the search API
with no query, sorted by score descending. Because the index only contains
anime that someone has opened or followed (or that `npm run db:seed` loaded),
this is "everything we've got," not all of MyAnimeList.

### 4.7 Search (`/search`)

Full-text search over the indexed anime, with a **facet sidebar**:

- A search box (also in the top nav) routes here with a `?q=` query.
- The sidebar offers **genre** and **status** facets, each with live counts,
  computed server-side via a MongoDB `$facet` aggregation.
- Selected facets show as removable chips with a "clear all" control.
- Result titles **highlight** the matched query substring.
- Search timing ("showing 12 of 40 results · 0.04s") is surfaced in the header.

The server ranks results by MongoDB text score, and falls back to a
case-insensitive regex query if the text index isn't available (see §7).

### 4.8 Profile (`/profile`)

The account hub, with four zones:

- **Header** — an initials avatar with a hanko stamp, member ID, join date,
  and a 6-cell stats grid (followed, emails sent, airing now, completed,
  hiatus, genres). Power-user (>100 emails) and admin badges appear here.
- **Subscriptions table** — every anime you follow, filterable by status
  (all / airing / complete / hiatus). Each row shows poster, title, status,
  broadcast, the notification mode chip, and a **Remove** (unfollow) button.
  Rows link through to the anime detail page.
- **Notification preferences** — toggle switches for: email on new episode
  (the `muted` flag, inverted), a weekly Sunday digest (`digestFrequency`),
  season-finale alerts (`notifyFinales`), and quiet hours. Changes save
  optimistically via `PATCH /api/users/me`.
- **Danger zone** — export all your data as a JSON file, plus a "unfollow
  everything" placeholder.
- **Admin section** — visible only to admins: a "Trigger Notify" button that
  fires the same cron job Vercel runs daily, and reports `SENT / FAILED /
  MATCHED` counts.

### 4.9 Inbox (`/inbox`)

A two-pane archive of **every notification email Animephile has ever sent you**:

- The left pane is the feed — poster thumbnail, anime title, subject, type chip
  (NEW EP / FINALE / DIGEST / NEWS), relative timestamp ("2 HRS AGO"), and an
  unread marker. Tabs filter by notification type.
- The right pane is an **in-app email preview** of the selected notification,
  styled like the actual email.
- Clicking a notification marks it read; "Mark all read" clears the badge.
  Unread counts surface as a badge in the top nav.

---

## 5. The Jikan caching layer

Animephile never lets the browser hit Jikan directly, and it doesn't hammer
Jikan on every request either. `lib/jikan-cache.js` implements
**stale-while-revalidate** caching backed by the `jikanCache` MongoDB
collection:

- `GET /api/browse/[type]` accepts `top`, `airing`, `today`, or `manga`.
- On request, it reads the cached document. If fresh (within TTL — 24h for
  top/airing/manga, 1h for the daily schedule), it returns it immediately.
- If stale, it **returns the stale data right away** and kicks off a background
  refresh, so the user never waits on Jikan.
- If there's no cache entry at all, it fetches synchronously and stores it.

Detail data is cached separately, keyed by `malId`:

- **Anime / manga records** — cached in `animes` / `mangas` on first view or
  first follow; `jikanToAnimeDoc` / `jikanToMangaDoc` normalize Jikan's shape.
- **Episodes** — `animeEpisodes`, 24h TTL, with stale-cache fallback if Jikan
  fails.
- **Characters** — `animeCharacters`, cached forever (cast rarely changes).

---

## 6. The notification engine

This is the heart of the product — and the part the old `plan/` docs describe
incorrectly. Here's how it actually works.

### 6.1 Following an anime

Every Follow button calls the `useSubscriptions().follow()` hook, which
`POST`s to `/api/subscriptions`. The route:

1. **Upserts the user** into `users` (keyed by `firebaseUid`), seeding default
   preferences and stats on first insert.
2. **Inserts a subscription** — `{ userId, malId, animeTitle, createdAt,
   lastNotifiedEpisodeKey: null }`. A **unique index on `{userId, malId}`**
   makes this idempotent: a duplicate follow throws E11000 and the route
   reports `alreadySubscribed` instead of erroring.
3. **Caches the anime** into the `animes` collection if full Jikan data was
   passed, so it shows up in Top and Search later.

Unfollowing is `DELETE /api/subscriptions/[malId]` with the user's
`firebaseUid` — used by the Remove button on the Profile table.

### 6.2 The daily cron (`/api/cron/notify`)

`vercel.json` schedules a real cron: every day at **09:00 UTC**, Vercel sends a
request to `/api/cron/notify` (with a 60-second max duration). The route:

1. **Authorizes the caller** two ways: either a `Bearer <CRON_SECRET>` header
   (Vercel Cron — compared with a timing-safe equality check), or a
   `firebaseUid` belonging to an admin user (the manual trigger on the Profile
   page).
2. Loads **today's airing schedule** from the cached Jikan layer and builds a
   map of `mal_id → schedule item`.
3. Runs a MongoDB **aggregation** over `subscriptions`: match any subscription
   whose `malId` airs today **and** whose `lastNotifiedEpisodeKey` is not
   today's date — then `$lookup` the user and drop anyone who has muted
   notifications.
4. For each match, it builds an **illustrated HTML email**
   (`episodeNotificationEmail` — cover image, broadcast info, a "View on
   MyAnimeList" button, a manage-preferences footer), sends it via Nodemailer,
   and then:
   - stamps the subscription with `lastNotifiedEpisodeKey = today` +
     `lastNotifiedAt`,
   - writes a row into the `notifications` collection (status `sent` or
     `failed`, the full email body, `type`, `cronRunId`, `readAt: null`),
   - bumps the user's `stats.emailsSent`.
5. Returns `{ matched, sent, failed, cronRunId, todayKey }`.

**Idempotency** is the key property: `lastNotifiedEpisodeKey` is the UTC date
string, so running the cron twice in one day notifies nobody the second time.
The Inbox is simply a read view over the `notifications` rows the cron writes.

### 6.3 Notification preferences — what's wired vs. live

The `users.preferences` object has `muted`, `preferredNotificationTime`,
`timezone`, `digestFrequency`, `notifyFinales`, and `quietHours`. The Profile
UI edits all of them and `PATCH /api/users/me` validates them strictly
(HH:MM patterns, digest-frequency enum). **Today the cron only honors
`muted`** — `preferredNotificationTime`, `digestFrequency`, and `quietHours`
are stored and editable but not yet acted on (a daily cron fires once and can't
gate per user-local time; the code has explicit `TODO` markers for this).

---

## 7. Data model — MongoDB

Eight collections, all created with **JSON-Schema validators** by
`scripts/db-setup.mjs` (run via `npm run db:setup`). `npm run db:seed`
populates the index from Jikan.

| Collection         | Holds                                                            |
| ------------------ | ---------------------------------------------------------------- |
| `users`            | One per Google account: `firebaseUid`, email, `isAdmin`, `preferences`, `stats` |
| `subscriptions`    | One per (user, anime): `malId`, `animeTitle`, `lastNotifiedEpisodeKey` |
| `animes`           | Normalized anime records — the search/Top index                 |
| `mangas`           | Normalized manga records                                         |
| `jikanCache`       | Cached Jikan list responses with `fetchedAt` + `ttlSeconds`      |
| `notifications`    | One per email sent: status, body, `type`, `readAt`, `cronRunId`  |
| `animeEpisodes`    | Per-anime episode lists, 24h TTL                                 |
| `animeCharacters`  | Per-anime cast lists, cached forever                             |

Notable indexes: `users` unique on `firebaseUid` and `email`; `subscriptions`
**unique on `{userId, malId}`** (the dedupe guarantee); `animes` has a weighted
**text index** on `title` / `titleEnglish` / `titleJapanese` / `synopsis`
(weights 10/10/8/1) powering search; `notifications` indexes for recent-feed
and unread-count queries.

---

## 8. API surface

| Method & route                        | Purpose                                       |
| -------------------------------------- | --------------------------------------------- |
| `GET /api/browse/[type]`               | Cached Jikan lists (top/airing/today/manga)   |
| `GET /api/anime/[malId]`               | Anime record (cache → Jikan fallback)         |
| `GET /api/anime/[malId]/episodes`      | Episode list (24h cache)                      |
| `GET /api/anime/[malId]/characters`    | Cast list (permanent cache)                   |
| `GET /api/manga/[id]`                  | Manga record                                  |
| `GET /api/search`                      | Text search + genre/status facets             |
| `GET/POST /api/subscriptions`          | List a user's follows / create a follow       |
| `DELETE /api/subscriptions/[malId]`    | Unfollow                                      |
| `GET /api/notifications`               | Notification feed / unread count              |
| `PATCH /api/notifications/[id]`        | Mark one read/unread                          |
| `POST /api/notifications/mark-all-read`| Mark all read                                 |
| `GET/POST/PATCH /api/users/me`         | Read / upsert / patch-preferences a user      |
| `GET/POST /api/cron/notify`            | The daily notification job                    |
| `POST /api/sendEmail`                  | Generic Nodemailer endpoint (legacy)          |

User identity is passed as a `firebaseUid` query param or body field — the
backend resolves it to a Mongo `_id`. (There's no server-side Firebase token
verification yet; see §10.)

---

## 9. Auth & identity

- **`AuthContext`** wraps the whole app (`_app.js`). It subscribes to Firebase's
  `onAuthStateChanged`, exposes `{ user, isAdmin, loading, login, logout }`
  through `useAuth()`, and on every sign-in **syncs the user to MongoDB** via
  `POST /api/users/me`.
- **Admin status** is derived from the `NEXT_PUBLIC_ADMIN_EMAILS` env var
  (a comma-separated allow-list) — no hardcoded emails in source, no admin
  table. `isAdmin` is also persisted on the Mongo user doc so the cron route
  can check it.
- **Firebase's role is narrow** — it provides Google sign-in and a stable
  `uid`. All app data lives in MongoDB; Firebase Realtime Database is no longer
  used at all.

---

## 10. Engineering decisions & limitations worth remembering

- **Why a real cron instead of a button?** The original app required an admin
  to click "Check Updates" in their browser, which read the entire user table
  client-side and sent body-less emails. The current design moves everything
  server-side into `/api/cron/notify`, runs on a Vercel schedule, sends proper
  HTML emails, and is idempotent. The admin button still exists on the Profile
  page, but it now just triggers the *same server route*.
- **Why stale-while-revalidate?** Jikan is rate-limited and occasionally slow.
  Serving stale cache instantly and refreshing in the background keeps the UI
  fast without ever showing a Jikan spinner.
- **Why `malId` as the subscription key?** The old version keyed subscriptions
  on the anime *title string*, which broke whenever Jikan returned a different
  title variant. MyAnimeList's numeric `mal_id` is stable, so duplicates and
  missed matches are gone.
- **The index is lazy.** `animes` only contains anime that someone has opened
  or followed (plus whatever `db:seed` loaded). So Top and Search cover "anime
  Animephile has seen," not all of MAL. The Search empty-state says as much.
- **Preferences are ahead of the cron.** Weekly digests, quiet hours, and
  per-user notification times are fully editable but not yet enforced — the
  daily cron only respects `muted`. These are marked as future work in the
  cron route.
- **Auth is trust-on-`firebaseUid`.** API routes accept a `firebaseUid` and
  trust it; there's no server-side verification of the Firebase ID token yet.
  Hardening that is the obvious next security step.
- **`/api/sendEmail`** is a leftover generic email endpoint (subject only, no
  body). The real notification emails bypass it and call `lib/email.js`
  directly from the cron.

---

*Last updated: 2026-05-17. Companion to `plan/architecture.md` (current). The
other `plan/*.md` files predate the MongoDB + cron refactor — trust this guide
and `architecture.md` over them.*
