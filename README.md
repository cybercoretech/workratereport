# 🏆 The Workrate Report

> **Est. 1980**

A pro wrestling fan site: current champions, wrestler profiles, promotions, history and match reviews. It covers modern wrestling first (WWE, AEW, NJPW, TNA, indies) and backs that up with a deep **Classic Vault** of NWA/Crockett, WCW and the WWF: Dusty, Flair, Sting, the Four Horsemen, Savage, Steamboat, Bret and Austin. Every match gets a rating out of 5 stars (5 is the max), shown next to Dave Meltzer's.

![The Workrate Report](public/brand/og-card.png)

## ⭐ Status

- **Phase 0 · Brand:** done (PR #1).
- **Phase 1 · Skeleton:** built. Astro static site with 83 pages, the ring-rope hamburger drawer, the Cybercore theme picker (90 themes), Pyro effects and 12 launch matches.
- **Live:** 🌐 **https://workratereport.com/** (Cloudflare Pages, auto-deploys from `main`).
- **Phase 2A · Author's Desk:** a private `/desk/` page to write and publish reviews and columns from the browser.
- **Phase 3:** On This Day (homepage block, calendar, 366 day pages), the Me vs. Meltzer scoreboard (agreement, average gap, by promotion), and an optional ring-bell sound on video play.
- **CURRENT menu:** drop-down header menus, a `/current/` page for the seven promotions running today (WWE, NXT, Evolve, AEW, MLW, HOG, NWA), and a Ctrl K jump list for every wrestler, promotion, match and page.
- **Promotions page:** 28 companies (majors, independents, Vault, territories) with bios, founders, owners, standout stars, official sites and free-license logos.
- **Phase 2B · Depth:** search, 188 wrestler profiles with photos and bios, Lists, Columns, Starter Paths, Then & Now, Vault events and feuds, ECW and ROH, and a contrast guard on all 90 themes.

👉 The full plan is in **[BLUEPRINT.md](BLUEPRINT.md)**.

## 🥇 What makes it different

- 🧬 **Territory DNA:** modern wrestlers who carry territory-era traits, starting with MJF ↔ Ric Flair and Cody ↔ Dusty. Each documented page has a tale of the tape, titles, career road, rap sheet, rivals and quotes, with a source on every card.
- ⚖️ **Me vs. Meltzer:** the matches where our rating and Meltzer's differ most, with a tug-of-war meter on each match page.
- 📼 **Classic Vault:** NWA/Crockett, WCW and WWF history pages plus the territories.
- 🎥 **Video on the page:** official YouTube embeds only (click-to-load), or links to licensed services.
- 🥊 **Dream matches:** a monthly 16-wrestler bracket, Modern against Classic. Members vote, the winners go into a random draw every Sunday, and ties go to the owner.
- 🎆 **Grand Opening party:** on the main page from New Year's Eve through January 7, 2027 (Pacific), then gone by itself. Front Row's extras are free for every member that week (`src/data/opening-week.json`). See it early with `/?party=1`.
- 🔥 **Pyro effects:** entrance spotlights, pyro bursts on 5-star matches, filling stars, holo-foil cards, a tale-of-the-tape VS intro, camera flashes, a rope scroll bar, VHS scanlines in the Vault. All of it can be switched off and respects reduced-motion.
- 🎨 **Our own theme chooser:** 21 themes, twelve of them named for great nights in wrestling, from Shea Stadium in 1980 to Las Vegas in 1997.

## 🛠️ Run it locally

Needs Node 22.12 or newer.

```sh
npm install
npm run dev       # http://localhost:4321 with live reload
npm run check     # type check (site + functions) + content schema
npm run build     # static site → dist/
npm test          # menu, /current/ and Ctrl K checks (run after a build)
npm run preview   # serve dist/
```

## 🖋️ The Author's Desk (owner only)

**https://workratereport.com/desk/**: sign in with the desk password, pick a match (or **New match**), set your rating (the slider, the exact box, or the ±0.01 nudges for things like 4.89), write the review, and hit **Publish**. It's live in about a minute. Drafts are saved in your browser as you type.

Under the hood, Publish commits the Markdown file to `main` through the GitHub API, and Cloudflare rebuilds. Every publish is a commit you can revert. See BLUEPRINT §13.1.

### 🔐 One-time setup (Cloudflare Pages secrets)

| Secret | How to set it |
|---|---|
| `SESSION_SECRET` | Already set (random). Re-run to sign every session out: `node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64url'))" \| npx wrangler pages secret put SESSION_SECRET --project-name workrate-report` |
| `ADMIN_PASSWORD_HASH` | `node scripts/set-desk-password.mjs` in your own terminal. It asks for the password twice (hidden) and uploads only a PBKDF2 hash. |
| `DESK_GITHUB_TOKEN` | A GitHub **fine-grained** token from the `darkstardevx` account: repository access *only* `cybercoretech/workratereport`, permission **Contents: Read and write**. Then `npx wrangler pages secret put DESK_GITHUB_TOKEN --project-name workrate-report` and paste it. |

Secrets take effect on the next deployment (a merge to `main`, or **Retry deployment** in the Cloudflare dashboard).

### 🧪 Test the desk locally

```sh
npm run build
npx wrangler d1 migrations apply workrate-report --local
# .dev.vars (gitignored): ADMIN_PASSWORD_HASH, SESSION_SECRET, DESK_GITHUB_TOKEN,
# and CONTENT_BRANCH=<a throwaway branch> so tests never touch main
npx wrangler pages dev dist --port 8788      # http://localhost:8788/desk/
```

Delete `.dev.vars` and the throwaway branch when you're done.

## ✍️ Add a match review by hand

You can also skip the desk and create one file in `src/content/matches/`, named `YYYY-MM-DD-wrestler-wrestler-event.md`:

```yaml
---
title: "Kazuchika Okada vs. Kenny Omega"
date: 2017-01-04
promotion: njpw                # a file in src/content/promotions/
event: "Wrestle Kingdom 11"
venue: "Tokyo Dome, Tokyo, Japan"
wrestlers: [kazuchika-okada, kenny-omega]   # files in src/content/wrestlers/
era: modern                    # modern | classic
type: singles                  # singles, tag, cage, wargames, iron-man, submission...
title_match: "IWGP Heavyweight Championship"
duration: "46:45"
result: "Okada retained"
my_rating: 4.89                # max 5, up to two decimals (4.89), "dud", negatives, or null
meltzer_rating: 6              # as he gave it; null if he never rated it
youtube: null                  # official upload ID only, e.g. "dQw4w9WgXcQ"
video_note: "Official highlights, two minutes."   # what the video is, shown under it
where_to_watch: ["NJPW World"]
picked_by:                     # critics and awards that named it among the year's best
  - { who: "WhatCulture", note: "No. 1 match of the year", url: "https://…" }
featured: true                 # shows in homepage/hub highlights
summary: "One line for cards and social previews."
verify: []                     # facts still to check before launch
---
Your review in plain text. Blank lines start new paragraphs.
```

Every list, filter, wrestler page, year page and highlight block updates on its own. A bad value (a rating of 6, a wrestler with no file) stops the build with a clear error.

## 📷 Wrestler photos & facts

Photos come from **Wikimedia Commons** under free licenses (CC0, public domain, CC BY, CC BY-SA). Where nobody has shared a free photo, `src/data/official-photos.json` lists one small official picture (400×500 at most) shown under **fair use**: credited to the promotion, linked to its page, never in the logo or share images. A free photo always wins, so delete the entry when one turns up. Facts (born, hometown, height, debut) come from **Wikidata**, which is CC0. Each profile shows the photo credit, and `/credits/` lists them all.

```sh
node scripts/fetch-wrestler-data.mjs            # fetch anyone not fetched yet
node scripts/fetch-wrestler-data.mjs ric-flair  # refresh one wrestler
node scripts/fetch-wrestler-data.mjs --all      # refresh everyone
node scripts/fetch-wrestler-data.mjs --photos   # fetch hand-picked photos that changed
```

Wikidata's photos are often years old, so `src/data/photo-picks.json` overrides them: the Commons file name, plus an optional crop as fractions (`[x, y, width, height]`). Look at every picture before adding it; a name search also returns other people.

### What's happening

`/now/` and the news and dates on the main page come from `src/data/happening.json`. The owner approves every item by merging it.

- `shows`: `date` is the first day. Add `ends` when a show runs longer than one day, and it stays listed through that day.
- `news`: our own words, with `sources` (the promotion's own page, or two others). Add `teaser` when the headline gives away a result.
- `shows`: date, place and card from the promotion's own page. `big` ones take the top spot in turn. `public/js/happening.js` takes a show down the day after its date.
- `results`: only after the show has aired, always behind the spoiler button.
- Set `checked` to the day you checked. No rumors here, no taped results.
- **Rumor mill** (on `/now/` only): `src/data/rumors.json`. Each one names who reported it, how firm it is (`Well sourced`, `Reporters disagree`, `One report`) and what nobody knows yet. Repeats of the same report don't count as a second source, nothing from unaired tapings goes in, and the owner approves every one by merging. When it is settled, delete it here and write a news story.
- **Coming up bot:** adds verified dates by itself (WWE, AEW, AAA, ROH, New Japan, House of Glory), to `src/data/shows-auto.json`, and asks about the rest in an issue. Its rules: [docs/coming-up-bot.md](docs/coming-up-bot.md). Try it with `node scripts/update-shows.mjs` (changes nothing).

## Title history (`/titles/`)

- `src/data/title-picks.json` lists the titles: id, promotion, Wikipedia page, belt lettering, and `current` (its name in `champions.json`) or `retired`.
- `src/data/title-history.json` is generated. After a title change, update `champions.json` first, then run `python3 scripts/fetch_title_history.py --fresh <title-id>`. It keeps facts only (who, when, where, how long), never Wikipedia's wording.
- `section` in the picks names the heading to read when one page lists several titles; `note` is shown under the table. `CHECKED` in the script holds corrections. Compare independent promotions with a second record book first: their Wikipedia tables have typos and prank edits.
- **MLW watcher:** MLW tapes weeks or months before it airs, so a result can be public long before it is official. `.github/workflows/watch-mlw.yml` runs `node scripts/watch-mlw.mjs` once a day: it compares the champions on mlw.com/roster with `champions.json`, looks for title-change headlines since our `checked` date, and opens one GitHub issue when something differs. It never edits the site. Confirm the change with a second source and that it has aired, then update `champions.json` and its `checked` date. The history script leaves out any MLW change from the last nine months that `champions.json` does not confirm.
- `FIX` in the script corrects a date Wikipedia has wrong, once checked on the promotion's own site.
- **No spoilers:** the script leaves out future dates and any change from the last 45 days that `champions.json` does not confirm. Only add a taped change to `champions.json` once it has aired.
- Belts are pictures of the real ones (owner's decision, 2026-12-24), mostly from Wikipedia under **fair use**: one small picture per title, credited to the promotion, background changed, never used in the logo, share images or anything for sale. `src/data/title-belts.json` holds the owner and source; only set `license` when the picture is really free. Tools: `scripts/fetch_title_belts.py`, then `brand/tools/cut_title_belts.py [title-id ...]` (needs OpenCV: `uv run --no-project --with opencv-python-headless --with pillow --with numpy python ...`). If an owner asks, delete the entry and its `public/titles/<id>.webp`; the page then shows the title's name.
- The eleven WRW belts (`public/board/belts/`) are our own designs, picked by the owner on 2026-12-26. `brand/tools/wrw_belt/` holds the first set's builder; the final builder and every mockup are in `brand/title-belts/`, which stays out of git.
- Each WRW belt has a page at `/forum/titles/<belt>/` (champion, records, history, this month's contenders), and `/forum/titles/records/` is the record book for the belts members can win. All of it comes from `belt_reigns` through `functions/_lib/belts.ts`. The Ref posts the title changes on the 1st, and `scripts/check-titles.mjs` checks the live records every night (`.github/workflows/check-titles.yml`).
- **WRW by the numbers** on the main page shows members, posts and people online only once they pass the numbers in `crowd` in `functions/_lib/board.json`.
- Photos of champions: add to `src/data/title-photo-picks.json`, run `node scripts/fetch-title-photos.mjs`, and look at every photo.
- Names link to a profile only on an exact match (`ALIAS` in `src/lib/titles.ts` holds old ring names). Every reign on record is listed, including those of people we do not profile.

### In memory (`/tributes/`)

`src/data/tributes.json` holds the write-ups and the roll for the year. Every name needs two sources; leave out an age when reports disagree, and give a cause of death only as officials stated it. Photos are listed in `src/data/tribute-picks.json` and fetched with `node scripts/fetch-tribute-photos.mjs`. The full pages are `src/pages/tributes/bray-wyatt.astro` and `bronson-reed.astro`.

It writes `src/data/wrestler-facts.json` and `public/wrestlers/<slug>.jpg` (400px, metadata stripped; needs ImageMagick). Name collisions are real ("Steve Williams" is also Stone Cold's real name), so check new matches and pin the right Wikidata ID in the script's `PIN` table when needed. Bios are in each wrestler's Markdown file and are yours to edit; `official:` links to their page on the promotion's own site.

## 🏆 Champions & the Titantron

`src/data/champions.json` lists every current title with its promotion, holders and source. It feeds the "Current champion" plates on cards and profiles, `/current/`, each promotion page and the video wall on the home page. `src/data/now.json` holds where each living modern wrestler works today. Both are edited by hand; update `checked` when you do.

The Titantron sits at the top of `/current/`. The main page is a forum-style portal (`src/pages/index.astro`, `src/styles/portal.css`) that shares its two styles with the forum. The Titantron picks its faces from the `ORDER` list in `src/components/Titantron.astro`. Anyone who loses their title drops off by themselves. It has a pause button, and stays still when Pyro is off or reduced motion is on.

## 🏢 Promotions

`/promotions/` lists every company; each has a page with its history, an at-a-glance table, standout stars (linked when they have a profile), the site's wrestlers and matches, and the official site. Hand-checked facts live in each `src/content/promotions/*.md`; Logos of closed companies that aren't free live in `src/data/fair-logos.json`, with their owner. Wikidata facts and free logos are the fallback:

```sh
node scripts/fetch-promotion-data.mjs   # src/data/promotion-facts.json + public/promotions/<slug>.png
```

Logos appear only when Commons or Wikipedia lists the file as free of copyright; everyone else gets the site's own name badge. `SKIP_LOGO` in the script drops out-of-date marks (TNA's Wikidata logo is still Impact's).

## 👥 Members (Google sign-in)

`/account/` signs members in with Google, then lets them set a handle, display name, avatar (16 presets, or upload your own), bio, favorites and profile visibility. Public profiles live at `/u/<handle>/`. Signed-in members rate matches 0–5 in quarter stars, and match pages show **Mine · Meltzer · Fans**.

- Only `openid email` is requested from Google. Email stays private, and names and access tokens aren't stored.
- Authorization-code flow with PKCE (S256) and a one-use state bound to the browser; sessions are random tokens stored as SHA-256 hashes, 90 days, HttpOnly Secure SameSite=Lax.
- The Google app is **In production** (Audience page of Google Auth Platform), so anyone with a Google account can sign in. **Back to testing** would limit it to listed test users.
- Writes need our Origin; profile and rating writes are rate-limited; open redirects are blocked.

### One-time Google setup

1. In [Google Cloud](https://console.cloud.google.com/auth/overview), create a project, set up the consent screen (External, app name The Workrate Report), and create an **OAuth client → Web application** with the redirect URI `https://workratereport.com/api/auth/callback`.
2. Download its JSON and run `node scripts/configure-google.mjs <file>`. Then delete the file.
3. Optional: make the owner admin — `echo -n '<their google sub>' | npx wrangler pages secret put ADMIN_GOOGLE_SUB --project-name workrate-report`. **It has to be a secret**: plain-text vars that `wrangler.toml`'s `[vars]` doesn't declare are dropped after the next deploy. The role applies on the owner's next sign-in (promotion runs in the callback).
4. Redeploy.

**Member pages:** each member has a banner, a top five, a Mount Rushmore, a pinned post, their belts and recent posts on `/u/<handle>/`, set up on `/account/#page`. Ranks open more of it as they post; the levels are in `functions/_lib/banners.json` and `functions/_lib/profile.ts`.

## 💬 Forum

`/forum/` starts with eight rooms, and every review has its own "Discuss this match" thread underneath it. Anyone can read; members post. Rooms live in the database, so the owner and SuperMod can add them from the site, and long-time members can suggest them.

- **Members** can start threads, reply, quote, hide spoilers (`||like this||`), thank, follow, edit, delete and report.
- **Moderators** (role `moderator` or `admin` in `members`) can remove or restore posts and threads, pin, lock, move, reset avatars and suspend members, from the thread itself or `/forum/mod/`.
- **Avatars** are cropped to a 256 px JPEG in the browser, which also strips location data. The server refuses anything else and stores the copy in D1, so no R2 bucket is needed.
- **Limits:** 5 posts a minute, 60 an hour (15 on day one), 6 new threads an hour (2 on day one), one link per post for the first three days.

A new migration must reach the live database **before** the code that needs it is merged:

```sh
npx wrangler d1 migrations apply workrate-report --remote
```

`tests/forum.test.mjs` runs the real API against the real migrations on an in-memory database.

## 📖 Wrestler bios

Every wrestler has a full career bio (in the Markdown body), a `breakout` moment and a `signature_match` in frontmatter, and optional `gimmicks` notes. Real names, previous ring names and gimmicks, trainers and debut/retirement years come from each wrestler's Wikipedia infobox:

```sh
node scripts/fetch-wikipedia-facts.mjs                 # all wrestlers
node scripts/fetch-wikipedia-facts.mjs --leads <dir> sting   # one wrestler, saving its article intro for reference
```

Wikipedia is used **as a source of facts only**. Bios are written in our own words, never copied (Wikipedia text is CC BY-SA), and each profile links to its Wikipedia and Wikidata sources. Keep the `--leads` folder out of the repo.

## 🎨 Theme readability

`public/js/contrast.js` nudges any too-faint text color in a theme until it meets WCAG AA. Red and blue keep their true colors for backgrounds and get readable copies (`--red-text`, `--blue-text`) for text. Audit every theme with:

```sh
node scripts/contrast-audit.mjs   # also runs in CI; fails if any pair is below target
```

## 🧱 Project layout

| 📁 | Contents |
|---|---|
| `src/content/` | Matches, wrestlers, promotions, factions, Territory DNA, lists, columns, starter paths, events, feuds (Markdown + frontmatter) |
| `src/content.config.ts` | The content schema, including the 5-star cap |
| `src/pages/` | Every route: hubs plus sub-pages (BLUEPRINT §2) |
| `src/layouts/Base.astro` | Header, hamburger drawer, theme pickers, footer, Ctrl K dialog |
| `src/lib/site.ts` | Menu content: `CURRENT`, `MENUS` (header) and `SECTIONS` (drawer, footer) |
| `src/components/` | Stars, cards, grids, video facade, breadcrumbs; `brand/` = theme-following SVGs |
| `src/styles/global.css` | Tokens, layout and all effect styles |
| `src/look.json` | The look of the whole site: colors, fonts and the scene behind each section or single page (`background`). Change it here and it changes on every page |
| `brand/tools/scenes/` | Draws those scenes in Blender: WRW Towers, the stadium, the barbed wire warehouse and the bingo hall on a worn tape. Run `make_scenes.py` |
| `public/js/` | `theme.js` (theme engine), `nav.js` (drawer), `menu.js` (header menus, Ctrl K), `pyro.js` (effects), `desk.js` (Author's Desk). Cache-busted by content hash |
| `functions/` | Cloudflare Pages Functions: `/api/desk/*` (login, session, publish match, add wrestler, log), `/api/forum/*`, members and ratings, and `_lib/` helpers |
| `tests/` | `npm test`: checks on the built site |
| `migrations/` | D1 schema (`workrate-report` database): 0001 desk, 0002 members, sessions, OAuth state, fan ratings, rate limits, 0003 forum and avatars |
| `scripts/` | `set-desk-password.mjs`, `fetch-wrestler-data.mjs`, `fetch-tribute-photos.mjs`, `fetch-title-photos.mjs`, `fetch_title_history.py`, `fetch-promotion-data.mjs`, `contrast-audit.mjs` |
| `src/data/` | `wrestler-facts.json`, `promotion-facts.json` (generated: Wikidata facts, photo and logo credits) |
| `public/promotions/` | Free-license promotion logos (see `/credits/`) |
| `public/wrestlers/` | Wrestler photos (free licenses, see `/credits/`) |
| `public/titles/` | Pictures of the real belts (see `title-belts.json`), and `photos/` of champions (free licenses, see `/credits/`) |
| `public/tributes/` | Photos for the In memory pages (free licenses, see `/credits/`) |
| `wrangler.toml` | Pages config: D1 binding, repo/branch vars (no secrets) |
| `brand/` | Source graphics and generators |

## 🎨 Brand assets

All original: every shape is drawn in code, and nothing is traced from a real promotion. The **WRW** logo (Workrate Report Wrestling) sets the look: silver-to-gold metal, a red R, deep red sides and one glowing cut.

| 📁 | Contents |
|---|---|
| `brand/wrw/` | Full-size masters: logo, mark for small places, nameplates, icon, title belt |
| `brand/svg/`, `brand/png/` | Rating stars, DUD/MINUS stamps, rope divider |
| `brand/fonts/` | Squada One, Saira Extra Condensed and Anton (SIL Open Font License, texts alongside) |
| `brand/tools/` | `make_wrw.py` (the WRW set: logo, nameplates, icons, share card, belt), `avatars/make.py` (the avatars and characters, modelled and rendered in Blender), `avatars/make_sections.py` (the 3D section pictures), `make_brand.py` + `textpath.py` generators, `themeable.py` (theme-following copies for the site) |

### 🔁 Regenerate the graphics

```sh
# WRW set (needs numpy, opencv-python, Pillow). Add names to redraw only some: logo name icons og belt mask ...
python3 brand/tools/make_wrw.py
python3 brand/tools/avatars/make.py
python3 brand/tools/avatars/make_sections.py

# Stars, stamps and ropes
cd brand
python3 -I tools/make_brand.py fonts/Anton-Regular.ttf svg
for f in svg/*.svg; do rsvg-convert -z 2 "$f" -o "png/$(basename "${f%.svg}").png"; done
cd .. && python3 -I brand/tools/themeable.py brand/svg src/components/brand
```

Needs Python 3 with `fontTools`, plus `rsvg-convert` (librsvg).

## 🔒 Privacy, security and Built with

- `/privacy/` holds the promises, the badges, the proof and every detail. `/built-with/` lists the tools. Company names are plain text; their logos stay out unless their rules allow it.
- **Badges** (`public/badges/`) are struck in 3D by `brand/tools/avatars/make_badges.py`. Only make one for something the site really has, and never copy a certification company's seal.
- **The proof is tested.** `node scripts/check-connection.mjs` checks the live site's HTTPS redirect, certificate and TLS versions. `check-connection.yml` runs it every Monday and tells the owner's phone if anything fails.
- The bottom bar and the fine-print pop-up are on every page, in `src/layouts/Base.astro`.

## 🎨 Themes

The chooser is our own: **REST IN PURPLE** (`src/look.json`) plus the 20 themes in `src/themes.json`. They ship with the site, so nothing loads from anywhere else.

**To add one,** copy a block in `src/themes.json`, give it a new `id`, `label`, `note`, `group` and eleven colors, then run `node scripts/contrast-audit.mjs`. Colors that would be too faint to read are adjusted by `public/js/contrast.js`.

Links like `/?theme=budokan-94` open the site in that theme.

## 🚀 Deploying

Cloudflare Pages project `workrate-report`, connected to this repo (live since 2026-10-16):

| Setting | Value |
|---|---|
| Framework preset | Astro |
| Build command | `npm run build` |
| Output directory | `dist` |
| Environment | `NODE_VERSION=22` |

Pushes to `main` deploy, and PRs get preview URLs. `public/_headers` sets security headers and long caching for hashed assets.

### Email Workers

Cloudflare doesn't deploy these two with the site.

| Worker | Addresses | Secret |
|---|---|---|
| `workers/support` | `support@`: forward, then one reply | `SUPPORT_INBOX` |
| `workers/mail` | `mods@` into the staff's Mail tab, `security@` forward and reply, `alerts@` forward only | `INBOX` |

From the Worker's folder: `npx wrangler deploy`, then `npx wrangler secret put <SECRET>` with an address verified in Email Routing, then point the routing rules at the Worker. `workers/mail` shares code with `functions/_lib`, so deploy it again after changing `phone`, `push`, `members` or `forum` there.

### The OTW tournament

`/outlaw/tournament/` shows the bracket, and the owner runs it from the **OTW Tournament** tab on the control page: make the draw, run each match, read the story, post it. The seeds, skills, rounds and odds are in `src/data/otw-tournament.json`, and `functions/_lib/match.ts` decides who wins. A result is saved before the AI writes about it and nothing can change it. It needs migration `0024_otw_tournament.sql`.

### The weekly shows

`/outlaw/shows/` has three shows a week for six weeks. The clock decides each one when it's due (`functions/_lib/shows.ts`), writes the stories and alerts the owner's phone. The owner reads it in the **OTW Shows** tab on the control page and posts all of it with one button; the words can change, the winners can't. The next show waits until that one is posted. Members set a game plan each week (`functions/_lib/plans.ts`), which nudges the odds. Tournament matches are on the shows too, and if the draw hasn't been made, the first show makes it. The card sizes, times, kinds of match and plans are in `src/data/otw-shows.json`. It needs migration `0026_otw_shows.sql`.

### The Women's, Hardcore and Tag Team titles

All three are won on the weekly shows (`functions/_lib/titles.ts`). The Women's Title is an eight-woman tournament whose nights are under `titles` in `src/data/otw-shows.json`. The Hardcore Title starts with a battle royal and is defended every Friday. A champion who leaves the site leaves the title empty, and the next Friday fills it. Four teams go after the Tag Team Titles: members become a team by picking each other in their game plans, and our stablemates fill the rest. The Crown's two finalists go face to face on the night in `faceoff`. They need migrations `0027_otw_titles.sql` and `0028_otw_partners.sql`, which can only be run once each.

### Outlaw Bucks

Outlaw Territory runs on play money. It's always written "900 Bucks", never with a dollar sign: `src/lib/bucks.ts` on the pages and the server, `public/js/bucks.js` in the browser. Real prices keep theirs. The bills are in `public/outlaw/bucks`, drawn by `python3 brand/tools/bucks/make_bucks.py` (needs Blender, Chromium, numpy and Pillow).

### The house stables

Four managers from the roster bid against members while the crowd is small (`functions/_lib/houses.ts`). Their offers are locked in when bidding opens, and the code never reads a member's offer. Who they are, how many wrestlers each can sign and how many members make one step back are under `houses` in `src/data/otw-contracts.json`. The season's first bell is `starts` in the same file.

### The contracts clock

`workers/clock` rings `/api/clock` every fifteen minutes, so Outlaw Territory's offers are opened on time even when nobody is on the site. Everything it sets off lives in `functions/_lib/clock.ts` and deploys with the site; the Worker has no database and no secrets. Deploy it once, from its folder: `npx wrangler deploy`. Monday's signings go to Discord from `.github/workflows/otw-signings.yml`, with the same webhook as the posters.

### Outlaw Territory posters in Discord

`.github/workflows/otw-poster.yml` posts one wanted poster every Friday, starting January 1, 2027, in the order listed in `scripts/post-poster.mjs`. New characters go at the end of that list. The channel's webhook address is the GitHub secret `OTW_DISCORD_WEBHOOK`; never put it in a file, an issue or a log. **Run workflow** can preview, send a test line, post this week's poster again, or post the welcome message to pin.

### The Tape Wall (`/tapes/`)

`src/data/tapes.json` holds the shelves: six tapes each, a match file's name and what is written on the label. The first shelf is also on the main page. Pictures are in `public/tapes`.

## 🔒 Security

Found a hole? Please tell us privately: [workratereport.com/security](https://workratereport.com/security/).

## ⚖️ License

The **code** is [MIT](LICENSE): copy it, change it, use it in your own project. The license does not cover:

- the Workrate Report and WRW name and logo
- the title belts, characters, avatars and other artwork
- the reviews and other writing
- photos, which belong to the people credited beside them
- the fonts, which have their own open licenses in `src/fonts`

## ⚖️ Content policy

Official video embeds only, original writing, owned or licensed images, and Meltzer ratings quoted individually with credit. See BLUEPRINT §9 and `/copyright/` on the site.

An independent fan site, not affiliated with any wrestling promotion.

## 📬 Contact

**[Join the team](https://workratereport.com/join/)**: get past The Ref’s ten questions, tell us what you’d like to do, and sign a contract if Darkstar offers one. Volunteers, 18 or older. **[Help](https://workratereport.com/help/)**: ask The Manager, our help desk bot, or read the answers yourself. **contact@workratereport.com**: questions and corrections. **copyright@workratereport.com**: takedown requests. **support@workratereport.com**: account help.
