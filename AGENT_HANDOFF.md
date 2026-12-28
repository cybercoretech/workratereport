# 🏆 The Workrate Report: Agent Handoff

The state of the project for the next agent (or person). Update it with every phase or significant change.

## 📍 Repository state (2026-10-22)

- **Repo:** `github.com/cybercoretech/workratereport` (public) · local `~/Webdev/workrate-report`. **The old `cybercore-tech` account was suspended and the repo was recreated under `cybercoretech` on 2026-10-17** (all branches bulk-pushed within seconds of creation). GitHub PR numbering restarted: old-repo PRs #1–#11 below exist only in git history; see "PR history" for both series.
- **`main`: `ff9f405`** — after the migration repair of 2026-10-22 (new-repo PRs): **#1** org-links fix, **#2** restored everything that had been stranded on `content/full-bios` (Phase 3, the desk fix, the 149 full bios, Phase 3B-A members) onto `main`, **#3** added the `workflow_dispatch` trigger, **#4** documented that state, **#5** the 12-preset avatar set (all 8 originals redrawn + emblem, ladder, referee, five stars). `npm run check`, `npm run build` and the contrast audit all pass on it, and CI ran green on every PR.
- **Hosting: auto-deploy RECONNECTED (2026-10-22).** The user re-pointed the project at `cybercoretech/workratereport` (repo_id `1422923538`, production branch `main`) via dashboard → Settings → Builds & deployments → Connect to Git — the API cannot do it (`PATCH …/source` is accepted and silently ignored). Push-to-deploy is proven end-to-end: merging PR #5 built `ff9f405` into deployment `3da63faa` with no manual step. Ad-hoc `POST …/pages/projects/workrate-report/deployments` with `{"branch":"main"}` also works (used whenever an env change needed a build). Live site verified serving the full bios (org refs corrected, `/on-this-day/` etc. 200).
- **Desk publish path:** `CONTENT_REPO` env var fixed to `cybercoretech/workratereport` in **both** preview and production (Cloudflare API `PATCH` on `deployment_configs.*.env_vars` **merges** — verified it does not wipe sibling vars or the secrets; D1 binding intact). The user has created and set a **new** `DESK_GITHUB_TOKEN` (presence verified alongside the other secrets). **Unproven: no real desk publish has been run since** — the first save from `/desk/` is the end-to-end test of the token (the admin password is the user's; never handle it).
- **Pages secrets (production):** `SESSION_SECRET`, `ADMIN_PASSWORD_HASH`, `DESK_GITHUB_TOKEN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ADMIN_GOOGLE_SUB` (= `114042096578887983540`, the owner's Google sub — makes the member `darkstar` the admin). Never choose or see the user's password; never put a broad gh CLI token into Cloudflare.
- **Zero-runs CI incident (resolved 2026-10-22):** from creation until 2026-10-22 02:28 UTC the repo had **zero** workflow runs although every API setting read `enabled: true` / `allowed_actions: all` / workflow `active` — the workflow files arrived in the initial bulk push, and GitHub gates those behind a **UI-only** acknowledgment ("Workflows aren't being run on this repository… I understand my workflows and want to enable them") that the API does not expose. It was acknowledged ~02:12–02:28 and PR #3's events then fired within 3 s (both runs green). **If CI goes silent again, check the Actions tab banner before trusting the API settings.** Note the `events` API feed also drops `PushEvent`s (best-effort) — its silence proves nothing.
- **CI:** `.github/workflows/build.yml` runs `npm ci`, `npm run check`, `npm run build` and `node scripts/contrast-audit.mjs` on PRs and pushes to `main`; it also has `workflow_dispatch` (manual Run-workflow button).
- **Google sign-in (members): DONE (2026-10-22).** The user created the OAuth client (consent screen External, Testing mode with their account as test user; redirect URI `https://workrate-report.pages.dev/api/auth/callback`) and ran `node scripts/configure-google.mjs`, which pipes ID/secret straight into wrangler. Verified live: `/api/auth/google` 302s to Google with PKCE (S256) + state; a sign-in created the member row, and with `ADMIN_GOOGLE_SUB` set a second sign-in flipped it — D1 shows `handle=darkstar, role=admin`. **Promotion happens only inside the sign-in callback: setting/changing `ADMIN_GOOGLE_SUB` requires one more sign-in to take effect.** Local `GOOGLE_*_URL` mock overrides exist for testing only — never set them in production.
- **⚠️ `wrangler.toml` [vars] reconciliation (learned 2026-10-22, cost hours):** because the repo ships `wrangler.toml` with a `[vars]` section, Cloudflare reconciles **plain-text** project env vars against that file — a plain var **not declared in `[vars]` is silently dropped after the next deployment**. This ate `ADMIN_GOOGLE_SUB` twice (each time right after a deploy triggered post-PATCH; the PATCH echo showed 8 keys, the next GET showed 7). Vars matching `[vars]` (`CONTENT_REPO`, `CONTENT_BRANCH`) and **all secrets** are exempt. **Rule: every production env var beyond `CONTENT_*` must be a Pages secret (`wrangler pages secret put`), never plain text.** Diagnose with `GET …/pages/projects/workrate-report` → `deployment_configs.production.env_vars`.
- **New-hostname DNS:** for the first minutes after creation, `pages.dev` names can return NXDOMAIN (Cloudflare's nameservers update unevenly; 60 s negative TTL). Check with `dig @1.1.1.1` before assuming a problem.

## 🎬 Redesign in progress (started 2026-12-23)

The owner chose the **Titantron** look (arena video wall) and wants rankings to start in **their own order**. One PR per step, the owner merges, never stacked:

1. **Menu** ✅ (PR #8): CURRENT, Rankings, diagprint effects, Ctrl K, `/current/`.
2. **Look:** the Titantron video wall is built (same branch as step 3): `src/components/Titantron.astro`, `public/js/titantron.js`. Still to do: new logo, icons, badges, avatars, share image.
3. **New photos, champion profiles, logos, disclaimer** (branch `feat/photos-logos-credits`, done before step 2 at the owner's request): newest good free photo for each living modern wrestler, every one checked by eye; 28 new profiles covering every confirmed current champion except Romeo Moreno (NXT tag); bios brought up to December 2026.
4. **CURRENT pages:** champions, roster, official links, "checked on" date.
5. **Rankings page:** owner's rank, Meltzer's numbers, fan ratings. Never fill in the owner's ranks.
6. **Wrestlers in batches** of about 25, champions first. None goes live without a photo, a bio, the official bio link (where there is one) and Wikipedia.
7. **Match links:** official video, streaming, event page, plus a weekly dead-video check. Seven matches still say Peacock.

- **Champions and rosters come from the promotions' own sites**, never Wikipedia (owner, 2026-12-23). House of Glory's champion is unconfirmed, so leave it blank.
- **Cloudflare builds and the GitHub app:** pushes stopped building between October and 2026-12-23. Cloudflare's GitHub app only covers selected repos, and this one had most likely dropped off the list; the owner added it back on 2026-12-23. A working link shows a `cloudflare-workers-and-pages` check on each push. If it is missing, check the app's repository list first. Manual deploys need the owner's OK: from a clean, tested `main`, run `env -u CLOUDFLARE_API_TOKEN mise x node@26.13.0 -- wrangler pages deploy dist --project-name workrate-report --branch main`.
- **Logos:** NXT, HOG, MLW and Evolve are in `LOGO_FILE` in `scripts/fetch-promotion-data.mjs`; MLW's and Evolve's come from English Wikipedia, which tags them PD-textlogo. **The NWA's current logo is copyrighted: the owner decided (2026-12-23) to keep our badge until the NWA gives permission.**
- **Photos:** `src/data/photo-picks.json` holds the hand-picked files and crops. `node scripts/fetch-wrestler-data.mjs --photos` fetches only the ones that changed. Run one Wikimedia job at a time; the scripts wait as long as they are told to.
- **Champions and employers are data:** `src/data/champions.json` (title, promotion, holders, source) drives the profile and card plates, `/current/`, the promotion pages and the Titantron. `src/data/now.json` says where each living modern wrestler is today; `promotions:` in their Markdown is their *career*, never shown as current. Change both files and their `checked` date together.
- **Roster sources from the owner (2026-12-23):** wwe.com/superstars, tnawrestling.com/roster, and thesmackdownhotel.com/roster for NXT, Evolve, NJPW, AAA, ROH, AEW and `current-champions`. That last page can lag: it still had Killer Kross (MLW) and IYO SKY (vacated December 21).
- **No spoilers (owner, 2026-12-23):** a title change from a TV taping goes on the site only after it airs. Keep it out of commits, PRs and docs too.
- **AAA** (WWE-owned) is in CURRENT. All 11 of its champions have profiles. Masked wrestlers' real names are never shown.
- **Champions change weekly.** Recheck the promotions' own sites before editing (MLW's women's title moved from Shotzi to Masha Slamovich on 2026-12-17).
- **Menu code:** content in `src/lib/site.ts`, markup in `src/components/HeaderMenu.astro`, behaviour in `public/js/menu.js`, jump data from `src/pages/data/jump.json.ts`. Tests: `npm test` after a build (also in CI).
- **Grand Opening (January 1, 2027):** `GrandOpening.astro`, `public/js/opening.js`, `src/styles/opening.css`, main page only. The dates are in `opening.js`; `/?party=1` shows it any day. After the party, delete the three files, the line in `src/pages/index.astro` and `tests/opening.test.mjs`.
- **Control page:** `/forum/mod/`, built by `desk()` in `public/js/staff.js`. One page for all staff, and each role gets only its tabs: moderators see Needs you, Forum, Members and Your login; the SuperMod also gets History; the owner also gets the numbers, tryouts, team and Site switches. The server checks the role and the second step on every call (`functions/api/staff/control.ts`, `find.ts`, `log.ts`).
- **Live tab and phone alerts:** `functions/api/staff/watch.ts` (warning limits in `LIMIT`), asked every 20 seconds while the tab is open. Alerts are Web Push: `functions/_lib/push.ts` seals and signs, `phone.ts` decides who and how often (every staff device, one in ten minutes, no names or words), `functions/api/staff/alerts.ts` is the on, off and test, `public/alerts.js` shows them. Tables in migration 0013; the site makes its own key pair on first use. ntfy.sh didn't work from Cloudflare, so only the GitHub bots still use it.
- **Site switches:** `functions/_lib/switches.ts`, table `site_switches` (migration 0012). A missing row means the starting value in `STARTS`. `hold_first` holds a new member's first post (The Ref's call `hold`, log action `ref-hold`, report reason starting `[ref] First post`).
- **Strikes:** warnings, mutes and suspensions from the last year that nobody lifted. Warning, then 7 days, then for good. The staff tools suggest the next step; a person always decides.
- **Staff labels:** [Admin], [SuperMod] and [Mod] after a name come from the role (`staffTag` in `functions/_lib/names.ts`), never from the name. `impersonates` refuses typed ones, and the owner's own typed one is dropped on save. Characters get none.
- **Online now:** shown beside posts for public profiles seen in the last 15 minutes (`ONLINE` in `board.ts`).
- **Visitor counts:** Cloudflare Web Analytics, switched on in the dashboard (Workers & Pages → workrate-report → Metrics). Cloudflare adds its script to the pages on the next deployment, so it isn’t in this repo. The Privacy page covers it.
- **Red behind text:** use `--red-plate` with `--canvas` text. The contrast guard darkens it per theme and the audit checks it.

## ✅ Resume checklist

1. Read this file, `README.md`, then `BLUEPRINT.md` (§11 decisions, §12 nav/effects/themes).
2. `git status`, `git log --oneline -5`; check PRs with `GH_TOKEN=$(gh auth token -u darkstardevx) gh pr list -R cybercoretech/workratereport`.
3. `npm install && npm run check && npm run build && npm test` before changing anything.
4. Before committing, `git config --show-scope --get user.email` must be `global  19244308+darkstardevx@users.noreply.github.com`. Abort otherwise.
5. Work on a branch, one PR per phase, never stacked. The user merges. Open PRs against `cybercoretech/workratereport` using the `darkstardevx` account.
6. Every change updates README, BLUEPRINT (if the plan changes), this file, the Wiki page `~/Wiki/src/web/workrate-report.md`, and the vault note `~/Vaults/blackbox-notes/Projects/Workrate-Report.md`.

## 🧭 Decisions already made

- **Name:** The Workrate Report. "Card Subject to Change" and "The Hard Cam" were taken.
- **Focus:** modern-first; the Classic Vault = NWA/Crockett, WCW **and WWF** (user, 2026-10-16: "we definitely need to add WWF / WWE as well"). Modern WWE sits in the modern section. Territories are supporting history.
- **Ratings:** 5-star scale, DUD and negatives. **5 is the max** and **ours are precise to 0.01** (user, 2026-10-16), enforced in `src/content.config.ts` and `functions/_lib/content.ts`. Meltzer's stay quarter steps. Meltzer's go past 5 and show as "+1" / "6★".
- **Site structure:** every section = a hub with highlights + sub-pages; the homepage = a highlights reel.
- **Hamburger + Pyro effects + Cybercore theme picker** (BLUEPRINT §12). References: NCV `store-nav.*`, `night-effects.*`, `neon-polish.*`; SigilWard `docs/app.js`.
- **Mashup names approved** (2026-10-16): Ten Pounds of Gold (default), Starrcade Neon, WarGames Steel, Nitro Nights, Dome Show, Bunkhouse, plus WWF-era Red & Yellow and Attitude (deliberately no trademarked phrases like "Hulkamania" or "Attitude Era").
- **DNA launch pairs:** MJF ↔ Ric Flair (flagship), Cody Rhodes ↔ Dusty Rhodes.
- **MJF ↔ Flair is filled in (2026-12-24, `feat/dna-mjf-flair`)** with documented facts only. Every card needs a source link (`tape`, `charges`, `groups`, `threads`, `quotes` in the frontmatter; `tests/dna.test.mjs` checks it). "The gold" is built from the title histories. The verdict stays empty for the owner. Left out on purpose: legal and personal matters outside the ring, and the 1986 bat attack on Dusty Rhodes, which was the Andersons, Blanchard and Dillon, not Flair. Cody ↔ Dusty can use the same fields.
- **Launch matches:** the original 10 minus open slots 5–6, plus Savage–Steamboat WM3 and Bret–Austin WM13.
- **Contact:** `MAIL` in `src/lib/site.ts` (contact@, support@, copyright@, mods@, press@ workratereport.com).
- **Promotions:** ECW added to the Vault, ROH to the modern side; then (user, 2026-10-16) NXT, MLW, GCW, HOG, West Coast Pro, PWG, RevPro, Progress, CZW, CMLL, NWA and Evolve. 26 in all, each with a `/promotions/<slug>/` page. `tier: major | independent` drives the page sections. The modern `nwa` is Billy Corgan's NWA; the 1980s NWA stays `jcp-nwa`.
- **Logos:** only free-license Commons logos (WWE, AEW, ROH, GCW, JCP, WCW); everyone else gets the site's own name badge, never a copy of their artwork. Logos sit on a light plate so dark marks stay visible.
- **Official photos where no free one exists** (user, 2026-12-24): 12 wrestlers, `src/data/official-photos.json`, fair use, taken from the promotion's own site. Free Commons photos stay first choice.
- **Photos only from Wikimedia Commons under free licenses**, credited per profile and on `/credits/`. Facts from Wikidata (CC0). Bios were written by Claude as drafts for the user to edit; they were fact-checked and 16 claims corrected before shipping.
- **Desk publishing goes live right away** (user, 2026-10-16): commits to `main` via the GitHub API, limited to `src/content/matches|wrestlers/`. This is the only exception to branch + PR.
- **Cloudflare resources:** the user approved Claude creating them with wrangler (D1 created 2026-10-16).
- **Real belts, not drawings** (user, 2026-12-24): title pages show the real belts under fair use, credited, with a takedown contact on `/credits/#belts`. Prefer Wikipedia's pictures. Do not bulk-copy TheSmackDownHotel. Missing: only All Japan's World Tag (`ajpw-tag`; the one found is 266 px wide). The UWF belts are Bill Watts' UWF (1986–87); Herb Abrams' UWF (1990s) is a different promotion, never mix them. European and Mid-South only have a photo with the champion.
- **MLW (2026-12-25):** all six active titles plus the closed Junior Heavyweight have histories; Karl Anderson, Doc Gallows, Templario and Joe Coffey have profiles. No picture of the Junior Heavyweight belt was found. MLW tapes far ahead: never add a change from a taping report. `watch-mlw.yml` opens an issue when mlw.com shows a new champion (see README).
- **Forum live** (PR #15, 2026-12-24): Google login, accounts, own avatar uploads (live right away, reportable). `0003_forum.sql` is applied and the Google app is **In production**; a sign-in with a second Google account hasn't been tested yet.
- **Coming up bot** (PR open 2026-12-26, branch `feat/coming-up-bot`): `scripts/update-shows.mjs` + `.github/workflows/update-shows.yml`, rules in `docs/coming-up-bot.md`. Verified WWE, AEW, AAA, ROH, NJPW and HOG dates publish by themselves into `src/data/shows-auto.json`; the rest is one issue with tick boxes and a phone pop-up (secret `OWNER_PUSH_URL`). `src/lib/shows.ts` merges both lists, hand-written wins.
- **Forum board look** (live, #23; `0004` applied 2026-12-24): the forum is drawn like phpBB 2, in two styles the visitor picks (WRW night follows the site theme, 2003 blue has its own colors; `wr-board` in localStorage). `src/components/Board.astro` is the frame, `functions/_lib/board.json` holds the title belts, fan ranks and smilies, `functions/_lib/board.ts` works out ranks, stats and who's online. Belts come from the role: admin = WRW title, moderators = `members.title`, and last month's most-thanked fan = Fan Favorite. Migration `0004_board.sql` must be applied to the live database **before** the code goes live. Belts are our own Blender renders (`brand/tools/wrw_belt/forum_belts.py`). Next: step 2 = SuperMod role, 2FA for staff, mod tools, action log; step 3 = the bot ("The Ref"). Owner decisions: no private messages or picture posts, 2FA for staff only, no bans by the bot.
- **Staff tools** (live, #24; `0005` applied 2026-12-24): roles are member, moderator, supermod and admin (Darkstar, from `ADMIN_GOOGLE_SUB`). A role does nothing until the session passes a second step (passkey, authenticator app or backup code), which lasts 12 hours in `member_sessions.staff_until`. Always check powers with `staffOnly()` and `outranks()` from `functions/_lib/staff.ts`, never with the role alone. Staff act only on people below them. Moderators mute or suspend for up to 30 days, the SuperMod for up to a year, and only the owner suspends for good or changes the team. The SuperMod always wears Global, and each belt has one holder. Everything goes in `staff_log`. `functions/_lib/names.ts` blocks lookalikes of Darkstar, The Ref and the staff. Migration `0005_staff.sql` must be applied to the live database **before** the code goes live. App keys are encrypted with `SESSION_SECRET`, so rotating it means setting up authenticator apps again (passkeys and backup codes keep working). Passkeys belong to the site's address, so a new domain needs new ones. If the owner loses every method and all backup codes, delete their rows from `staff_factors` and `staff_codes` in D1, then sign in with Google again. Tests: `tests/staff.test.mjs`.
- **The Ref** (live, #25, 2026-12-24): the forum's bot, `functions/_lib/ref.ts`. It checks posts, edits, topic titles and changed profile words before they show. Our own rules run first (slurs, "kill yourself", pirate links, scams, the same post three times in a day), then Llama Guard 3 on Workers AI (binding `AI` in `wrangler.toml`). Clear violations are hidden, borderline ones go to the staff desk, and it never mutes or suspends anyone. "Violence" from the model only hides a post when our own threat pattern matches too, because wrestling talk sounds violent. Possible self-harm stays up, sends the writer a help line and tells the staff. If the model is down, slow (4 s), over its free limit or missing, posts go up and land on the desk as "Not checked". Each member gets 80 model checks a day. Staff with unlocked tools aren't checked. It isn't a member: `staff_log` rows have no actor and a `ref-` action, `forum_reports` rows have no reporter and a reason starting `[ref] `, so there was no migration. Known gaps: uploaded avatars and mild insults rely on member reports. Free limit: 10,000 neurons a day, about 500 to 1,000 posts. Tests: `tests/ref.test.mjs`.
- **Avatars** (2026-12-24): the owner called the drawn ones generic, so all 12 are now 3D models rendered in Blender (`brand/tools/avatars/`), in the same finish as the title belt. The owner likes the look and compared it to Celebrity Deathmatch, so keep new art in this style. Five original characters came next (`characters.py`, owner approved all): the luchador, ring announcer, shady manager and superfan are member avatars; the referee (`the-ref.webp`) is only The Ref's face, on the house rules, staff reports and its messages, and the server refuses it as a member avatar. The forum's room pictures are the same files. The 11 starter topics in the live forum were approved by the owner and added straight to D1.
- **New WRW belts** (2026-12-26): the owner picked all eleven designs and they are final ("what we choose here is what stays"). Builder, mockups and picks: `brand/title-belts/` on the owner's computer only (gitignored). After changing the WRW belt, redraw the pictures that show it: `make.py belt`, `make_eras.py njpw`, `make_sections.py champions`.
- **WRW title pages** (2026-12-26): a page per belt, a record book, contenders, The Ref's monthly report (topic `match_id` `belts-<month>`, staff log action `ref-belts`), a nightly check that alerts the owner's phone, and WRW by the numbers on the main page. Staff belts stay out of the record book. Roster (fictional) titles get their own record book later: never mix them with members.
- **Darkstar's avatar** (2026-12-26): `darkstar` in `characters.py`. Members can't pick it (not in `AVATARS`); the owner's account is set to `preset:darkstar` in the database, and match reviews use it.
- **Running Functions locally on this machine:** `wrangler pages dev` picks up `~/wrangler.jsonc` and `~/.env`, even from a scratch folder. Build with `wrangler pages functions build` and run the result in Miniflare (`convertV4MiniflareOptions`, `modulesRoot` set to the bundle's folder) instead.
- **Forum = option C** (user, 2026-10-16): NCV-style D1 forum + an automatic "Discuss this match" thread per review, with fan ratings. Built 2026-12-24.
- **Roster:** 138 wrestlers (user, 2026-10-16: "top stars and some mid-card guys that pushed to the top; no generic wrestlers, jobbers or crappy gimmicks"). Chris Benoit and Jimmy Snuka are **permanently excluded** (user confirmed 2026-10-16: sensitive, avoid blowback). For any of their matches, ask the user: skip / name-only / case by case.
- **Stack:** Astro 7.3.8 static, plain JS in `public/js` (no framework, no animation library), Google Fonts (Anton, Inter, Source Serif 4).

## 🏗️ Architecture

- **Content collections** (`src/content.config.ts`): `matches`, `wrestlers`, `promotions` (group modern/vault/territory), `factions`, `dna`. References are checked at build time.
- **`src/lib/site.ts`:** `SECTIONS` (drives header, drawer and footer), sort helpers, `pick()` for highlight blocks (featured first).
- **`src/lib/ratings.ts`:** rating text/labels; `value()` for sorting (unrated = -Infinity, DUD = 0).
- **One look, one file (2026-12-27):** `src/look.json` holds the site's colors, fonts and background. `src/lib/look.ts` turns it into the `<style data-look>` block on every page, and hands the same colors to the theme picker (`window.WRLook`) and `scripts/contrast-audit.mjs`. The default theme is REST IN PURPLE (the owner's nod to '90s Undertaker). The first look is still a theme, `gold-classic`. Names: `--accent` = links and highlights, `--plate` = bars, `--neon*` = our purple on spots that stay dark in every style, `--gold*` = stars and metal only, `--live` = LIVE and warnings, `--night` = behind everything.
- **One background:** `.stage` in `Base.astro` (`public/brand/stage.webp`, made by `brand/tools/stage.py`), with `public/js/lights.js` on top. Pages never paint their own. `quiet` on `<Base>` dims it and turns the lights off (tributes).
- **Lit signs, tagline, clock (2026-12-27):** `Sign.astro` (logo or belt on a Titantron screen; frame from `brand/tools/stage.py`), `Tagline.astro` (words in `src/look.json`), `Clock.astro` (top bar only; under the bar below 1520px). One part each, used by `Board.astro` and the footer. `tests/signs.test.mjs`.
- **Guard:** `tests/look.test.mjs` fails when a file has more typed-in colors than `tests/look-allowed.json` allows. Lower those numbers as files get cleaned up; don't raise them.
- **Contact form and staff mail (2026-12-27, migration 0017):** topics, cards and addresses are in `functions/_lib/topics.json`. `api/contact` saves to `site_mail` first, then alerts phones. `api/staff/mail` is the Mail tab: moderators and SuperMods get only `mods` mail and never an email address; the owner gets all. Answers to signed-in members arrive as a notice (`mail`). Finished mail is deleted after 180 days. `ask_questions` is for the Ask Darkstar page (next PR). `tests/contact.test.mjs`.
- **Theme engine** `public/js/theme.js`: fetches `cybergrid.json` + palettes cross-origin, maps registry slots to site vars (orange→`--accent`, cyan→`--blue`...), caches the resolved palette in `localStorage` (`wr-theme-colors`) so the inline boot script in `Base.astro` paints it before first render.
- **Desk backend** `functions/api/desk/*`: `_middleware.ts` (config check, Origin + JSON for writes, session) → `login` (PBKDF2 verify, D1 rate limit), `logout`, `session`, `match` (PUT: validate via `_lib/content.ts`, which mirrors the schema, then commit), `wrestler` (POST), `log`. The catalog of valid ids comes from the deployed `/data/catalog.json` (built by `src/pages/data/catalog.json.ts`), plus a GitHub lookup for wrestlers added since the last build.
- **Effects** `public/js/pyro.js`: `html.pyro` gates everything; toggle key `wr-pyro`; reduced-motion removes the class; canvas only on 5-star reveal; tilt/spotlight need a fine pointer.
- **Graphics:** inline SVGs in `src/components/brand/` are *generated* by `brand/tools/themeable.py` (fixed colors → CSS vars). Don't hand-edit them.

## ⚠️ Invariants / gotchas

- **Legal:** embed official YouTube uploads only; never link unofficial uploads. Don't scrape Cagematch; enter Meltzer ratings by hand.
- **Never invent the author's ratings or reviews.** `my_rating: null` and empty bodies render as "Not rated yet" / "being written". Profile, history and DNA text is the author's to write.
- Match facts marked in `verify:` are shown publicly as "Being verified". Clear them only after checking. Only Okada–Omega WK11 has a Meltzer rating on file (6), because it's the one I was certain of.
- `public/js/*` files are served with immutable caching; `Base.astro` appends `?v=<sha256>` automatically, so no manual bumping.
- Anton has no `★` glyph. Brand stars are polygons; CSS stars use an SVG mask.
- Every effect must respect `html.pyro`, `prefers-reduced-motion`, visibility pausing and fine-pointer gating.
- **Wikidata name collisions:** "Steve Williams" matched Stone Cold and "Rey Mysterio" matched Rey Misterio Sr. Both are pinned in `scripts/fetch-wrestler-data.mjs` (`PIN`). Check every new wrestler's `wikidata_label` and birth year after fetching.
- **Class-name collisions:** don't name component classes `card` or `hero` (global rules). The photo frame uses `is-card` / `is-hero`.
- **Promotion facts:** hand-checked frontmatter wins over Wikidata. Wikidata had Evolve's founder wrong (it's Sapolsky and Hamaoui, not Davey Richards), lists every past ROH owner, and has TNA's old Impact logo. Unconfirmed facts are left blank (e.g. West Coast Pro and HOG owners), never guessed.
- **Astro 7 preview:** only one preview server runs at a time; stop it with `npx astro preview stop`.
- **On This Day is client-side:** the site is static, so `public/js/onthisday.js` picks "today" in the visitor's time zone from `/data/on-this-day.json` (built by `src/pages/data/on-this-day.json.ts`). The 366 `/on-this-day/<mm-dd>/` pages are static.
- **Bell:** WebAudio synthesis in `pyro.js` (`window.WRBell`), off by default (`wr-bell`), and only ever played on a click, because browsers block audio without a user gesture.
- **Members:** Google OAuth in `functions/api/auth/{google,callback,logout}.ts`, sessions in `_lib/members.ts` (hashed tokens, cookie `wr_member`), `/api/me` (GET/PATCH), `/api/members/<handle>`, `/api/ratings/<match>` (GET/PUT/DELETE, quarter stars). `/u/<handle>/` is served by `functions/u/[[path]].ts` → the static `/u/` shell. Decisions: only `openid email`, 13+, 16 preset avatars plus uploads, the admin is set by `ADMIN_GOOGLE_SUB`. `GOOGLE_*_URL` overrides exist **for local mock testing only**; never set them in production.
- **Front-end race:** page scripts must wait on `WRMember.ready` (a promise), not the `wr:member` event, which can fire before a deferred page script loads (this blanked `/account/` once).
- **Bios:** all 149 written by Claude on 2026-10-16 from Wikipedia facts (original prose; never copy Wikipedia text, which is CC BY-SA). They were checked twice for accuracy and over 20 claims were corrected. `breakout` / `signature_match` / `gimmicks` live in frontmatter; ring names, trainers and real names come from `scripts/fetch-wikipedia-facts.mjs` into `wrestler-facts.json`. Benoit isn't named anywhere (user decision).
- **Contrast:** never use `var(--red)`/`var(--blue)` for text; use `--red-text`/`--blue-text`. The CI audit fails if any theme drops below target.
- `functions/` has its own tsconfig (Workers types) and is excluded from the root one; `npm run check` runs both.
- **When the content schema changes, update `functions/_lib/content.ts` too**, or the desk could publish a file the build rejects. Cloudflare would then keep the old version live, but the review wouldn't appear.
- Global `[hidden] { display: none !important }` is relied on: component display rules would otherwise unhide elements.
- Duplicate inline SVG gradient ids (`wr-gold`) are intentional and identical. If one is ever recolored differently, give it its own id.

## 🧪 How Phase 1 was verified

- `npm run check`: 0 errors. `npm run build`: 83 pages.
- A test file with `my_rating: 6` failed the build ("Too big: expected number to be <=5").
- Headless Chromium screenshots at 1440px and 390px (home, match page) with reduced motion.
- A CDP-driven test: drawer opens (focus → close button), sub-menu expands, Escape closes and returns focus to ☰. The theme registry loaded 90 options, the ATTITUDE mashup and synthwave-miami applied, `?theme=` updated, and the console was clean.
- **Live site (2026-10-16):** all key routes 200, 404 page works, `_headers` applied (nosniff, referrer policy, frame options; immutable `/js/*`), and the CDP test passed against the live origin (90 themes, theme switching, drawer, clean console).
- **Not verified:** real phones, Safari/Firefox rendering of `@property` and view transitions (they degrade gracefully by design), and mashup contrast against WCAG AA (BLUEPRINT §12.3 still requires that check).

## 🔀 PR history

The first eleven PRs below are from the **old** `cybercore-tech/workratereport` repo (suspended 2026-10; they live on in git history). The recreated `cybercoretech/workratereport` restarted numbering — see the second list.

- **#1** Phase 0: brand assets, blueprint, README, handoff (merged).
- **#2** Phase 1: Astro skeleton, nav, theme picker, effects, launch content (merged).
- **#3** Docs: record the live Cloudflare Pages deployment (merged).
- **#4** Phase 2A: Author's Desk (merged).
- **#5** Roster to 138 wrestlers, 0.01-precision ratings, forum option C recorded (merged).
- **#6** Phase 2B: search, ECW/ROH, photos + facts + bios, lists, columns (+ desk), starter paths, Then & Now, events, feuds, contrast guard (merged).
- **#7** Promotions page: 26 companies with bios/facts/logos; 12 new promotions; 30 wrestlers tagged (merged).
- **#8** Phase 3: On This Day, Me vs. Meltzer scoreboard, ring bell (merged).
- **#9** Desk fix: typed wrestler names auto-add; "Live now" only after the rebuild (merged).
- **#10** Full wrestler bios for 149 (Wikipedia facts, original prose) (merged).
- **#11** Phase 3B-A: member accounts, profiles, fan ratings (merged before #10; #10 rebased onto it).

New repo (`cybercoretech`), 2026-10-21/22:

- **#1** fix: point links at the cybercoretech org (merged).
- **#2** Restore phases 3–3B + full bios onto `main` (the migration had stranded them on `content/full-bios`) (merged 2026-10-22).
- **#3** ci: add `workflow_dispatch` trigger (merged 2026-10-22; also proved CI live after the enablement fix).

## 🧪 How Phase 2A was verified

- `wrangler pages dev` locally with local D1, a test password, and `CONTENT_BRANCH=desk-test` (a throwaway branch, since deleted):
  - Unauthenticated session → 401; wrong password → 401 with tries left; foreign Origin → 403; right password → cookie, and the session works.
  - A rating of 6 → 422; add wrestler → commit; create match → commit; duplicate create → 409; update → commit; identical save → "unchanged"; publish log listed.
  - 5 failures → 429 lockout, and the correct password is refused while locked.
- The `desk-test` branch with the desk-written files passed `astro build`. Quotes, colons, Unicode, YouTube URL → ID and type slugging all came through, and all commits used the darkstardevx noreply identity.
- A CDP browser run: login screen, wrong-password message, sign-in, list (10 matches), open a match (fields + wrestler chips), rating slider (4.75), review preview, draft saved in localStorage, clean console.
- `wrangler pages functions build` compiled; `npm run check` clean for site and functions.
- **Not verified:** the live production desk, until the user sets `ADMIN_PASSWORD_HASH` + `DESK_GITHUB_TOKEN` and PR #4 deploys.

## 🧪 How Phase 2B was verified

- `npm run check` 0 errors; build 250 pages; Pagefind indexed 194 pages with a type filter.
- Live searches in Chromium: "steamboat" → feuds, profile and both matches; "starrcade" → the event page; "sabu" → his profile. No errors.
- Wikidata: 149/149 matched; 44 birth-year checks passed after fixing two collisions; 148 free photos (Brock Lesnar has none). Photos shrunk from 14 MB to 5.5 MB with metadata stripped.
- Contrast audit: 90 themes, 109 failing pairs before the guard, 0 after.
- Screenshots: wrestlers A–Z, Flair profile, Lesnar placeholder (390px), feud page, search; the theme drive test still lists 90 themes with no errors.

## ⏭️ Next

**Blocking / pending user steps (2026-10-22):**

1. **Desk publish smoke test:** the one unverified piece of today's repairs — log into `/desk/` and save any post to prove the new `DESK_GITHUB_TOKEN` end-to-end (the commit should arrive on `main` and auto-deploy).

**Content / product work:**

2. **Phase 3B community remainder:** the forum (option C: done 2026-12-24).
3. **Content for the author:** Vault promotion histories, starter paths, hand-picked lists, columns (the `paths`, `lists`, `columns` collections are scaffolded but empty), plus `verify:` flags still to clear.

## The whole site in the forum's style (owner's pick 2026-12-24)

The owner chose **A: Portal** from three mockups. One PR per step:

1. **Main page:** `src/pages/index.astro` is a three-column portal inside `Board` (`home`), with `Block`, `MatchRows` and `RoomRow`; styles in `src/styles/portal.css`. Forum rooms and who's online load live through `forum.js` (`data-forum="front"`). The WRW night / 2003 blue switch is shared with the forum (`wr-board`). The Titantron moved to the top of `/current/`.
2. **Next:** match lists and match pages, then wrestlers, titles, the Vault. The tribute pages keep their own quiet look.
3. **Forum style, section by section.** `Board.astro` takes `section` (a link from `SECTIONS`) and adds that section's own menu row. Matches are done: `MatchRows full` for lists, `matches/[slug].astro` as a topic with the review as the first post. Wrestlers are done: `RosterRows` (with `letters` for A to Z, sorting in `src/lib/roster.ts`) and the profile in `wrestlers/[slug].astro`; tests in `tests/wrestlers.test.mjs`. Titles are done: `TitleRows` (rows by promotion), `Faces` (champions' photos) and `titles/[id].astro`; tests in `tests/title-pages.test.mjs`. Next: the Vault. `MatchGrid`/`MatchCard`/`WrestlerCard`/`TitleCard` stay until those pages move. Tests: `tests/matches.test.mjs`.
4. **Forum belts with histories** (owner approved 2026-12-24): posts are rated 1 to 5 stars, and five member belts change hands on the 1st of the month (UTC). Rules in `functions/_lib/belts.ts`, belts and minimums in `functions/_lib/board.json` (`kind`, `rooms`, `contest`), tables in `migrations/0006_belts.sql` (applied live 2026-12-25, PR #30 merged). There is no timer: the first forum visit of a month settles the last one. Staff belts (Global, Internet, Online, Forum, Video) come from roles and get histories too. Tests: `tests/belts.test.mjs`.

## What's happening (layout A, owner's pick 2026-12-25)

`/now/` plus the news and dates on the main page: `src/components/Happening.astro`, data in `src/data/happening.json`, tests in `tests/happening.test.mjs`. Rules are in the README. Next: the owner's Highlight and Spotlight posts for the forum, posted only after the owner approves the text.

### News stories (2026-12-25)
Every news item has its own page, `/now/<id>/` (`src/pages/now/[id].astro`). In `happening.json` each item needs `story` (paragraphs in our own words, 80 words or more, only facts from the sources), `links` (pages here, `[address, label]`) and `sources`. Headlines on the main page and `/now/` open the story. A spoiler goes in `headline`, with a safe `teaser` for the main page. The first item in the file is the main page's top story (`faces`: one or two wrestlers for its big picture) and the next six are the boxes under it (`part="front"`). A story with a `teaser` shows the promotion's logo there, because a photo would give it away.

## The Vault in the forum's style (2026-12-25)

The last section to move over: front, territories, each old promotion (`src/pages/vault/[promo].astro`: story, facts, matches, belts, roster), shows and feuds. `src/components/PromoRows.astro` draws the promotion lists; tests in `tests/vault.test.mjs`. Next, once the owner picks: the forum editor (markdown, pictures and links by rank), then search engine work (sitemap, page descriptions, structured data).

## The post editor (2026-12-25)

One editor for new topics, replies and edits, in `public/js/forum.js`: `format()` turns markdown into safe HTML (everything escaped; finished pieces are set aside as tokens), `mark()` is what the buttons do, `wire()` adds the preview and a draft kept in the browser. Star ratings such as `***1/2` are never read as bold. Tests in `tests/editor.test.mjs`. Next: pictures and video, with who may post them set by rank (the owner agreed to the idea; the exact table is not confirmed). The owner is choosing a domain; connect it before search engine work and staff login, because passkeys are tied to the address.

## Pictures and video in posts (2026-12-25)

- Limits per rank live in `functions/_lib/board.json` (`links`, `pictures`) and are enforced in `functions/_lib/pictures.ts`. Staff have no link limit and four pictures. A mute turns both off until 30 days after it ends; "Member tools" can allow or stop them early.
- The browser shrinks a picture to a clean JPEG, `PUT /api/forum/pictures` checks it, The Ref looks at it (Llama 4 Scout on Workers AI), and the file goes to the R2 bucket `workrate-pictures`. Posts name it as `![words](pic:<id>)`.
- `/media/pic/<id>` shows a picture to everyone only while its post is up. Unclear pictures are held and reach the staff as a report with "Show the pictures".
- Migration `0007_pictures.sql` was applied to the live database on 2026-12-25.
- When an account is deleted by hand, delete its files from the bucket first (`SELECT id FROM forum_pictures WHERE member = ...`).
- A YouTube link alone on its line becomes a click-to-load player.
- **Domain:** workratereport.com is live on the Pages project and in the Google sign-in settings (2026-12-25). Left: www, a redirect from the old address, Cloudflare's CSAM scanning tool, then search work.

Picture credit: the House rules, the note after adding a picture and the formatting help all ask who took it. Our own posts use Wikimedia Commons photos with a credit line under the picture.

## Search engines (2026-12-25)

- `Base.astro`: `description` is required and no other page may use the same one; `seo` is the browser-tab name when `title` alone is unclear or shared; `data` is schema.org data. `src/lib/describe.ts` shortens descriptions. `tests/search.test.mjs` fails on repeats.
- `astro.config.mjs` writes `sitemap.xml` and `sitemap-pages.xml` after the build. `functions/sitemap-forum.xml.ts` lists open topics. Pages with `noindex` (empty lists, empty dates, private pages) are left out.
- Topics: `functions/forum/t/[[path]].ts` puts the first 25 posts, a description and `DiscussionForumPosting` data in the page. Text inside `||spoilers||` and topics marked as spoilers never reach it (`functions/_lib/topic.ts`).
- `robots.txt` allows `/api/forum` so search engines can draw forum pages; the rest of `/api/` stays closed.
- The scrolling strip under the header is gone (owner found it annoying). Latest matches are in the footer; On this day is a box on the main page.

## The neon board (owner's pick 2026-12-25)
The forum look with the navbar's parts, from three mockups (A neon board, B terminal, C chrome). Shared styles only, so every page inside `Board.astro` gets it.
- **Tokens** in `forum.css`, one set per style: `--b-line` (purple and red light line), `--b-tab`, `--b-tab-text`, `--b-tab-edge`, `--b-bar`, `--b-glow`, and `--cut` (cut corners). "2003 blue" has the same shapes in its own colors.
- Menus are slanted tabs, title bars and buttons use the display font, `.p-block` has cut corners. Buttons take their fill from `--btn` (the slanted plate is `::before`). Nothing moves by itself.
- `tests/neon.test.mjs` holds the rules.
- **Known, older:** the closed navbar menu (`.mega`) sticks out 3px for a moment while a window is resized to 1280px. It was there before this work.
- **Next:** 2) the old-format pages (About, Contact, Privacy, Current, Promotions, DNA, Watch, Lists, Columns, Search, profiles) into the board, tributes stay quiet; 3) hero cards, icons and link pictures per section.

## Every page is on the board (2026-12-25)

- The last old-style pages (About and the other text pages, Current, Promotions, Territory DNA, Watch, Lists, Columns, On this day, Me vs. Meltzer, Search, account, member profiles, the writing desk, 404) now use the board. Only `/tributes/` keeps its own quiet look, on purpose.
- New pages start from `src/components/BoardPage.astro` (trail, heading, intro line, board, style switch). `LinkRows.astro` draws plain rows of links; `MatchRows` takes `notes` (a rank or a reason per match); `PromoRows` takes `base` (where the names link).
- `.board` sets `--ui` and `--prose` to Verdana, so parts from `global.css` get the board's font by themselves. The extra rules are in `src/styles/pages.css`, loaded by `BoardPage`.
- `tests/everypage.test.mjs` fails if any page leaves the board, uses the old hero/card/panel parts, or repeats an id.
- The board's banner and menus carry `data-pagefind-ignore`, so their words stay out of search results.

## Support page (2026-12-25)

- `/support/` links to Buy Me a Coffee (`SUPPORT` in `src/lib/site.ts`, the same page as the Cybercore footer). A plain link on purpose: no widget, so nothing loads from their site.
- Before any ads or shop links: update the privacy page, deal with the fair-use pictures, and keep ads off title pages, the forum and the tributes.

## Support email (2026-12-25)

- `workers/support/` is a separate Worker (`workrate-support`) for `support@workratereport.com`. It forwards to the owner's inbox first, then sends one automatic reply. It never answers robots, lists or follow-ups, and stores nothing.
- The inbox address is the secret `SUPPORT_INBOX`; it must be a verified destination address in Cloudflare Email Routing. Never write it in the repo.
- Cloudflare does not deploy it with the site. From `workers/support`: `npx wrangler deploy`, then `npx wrangler secret put SUPPORT_INBOX`.
- It gets mail only once the routing rule for `support@` says "Send to a Worker". To switch it off, point that rule back at the inbox.
- Cloudflare refuses the automatic reply when the sender's mail fails DMARC; the message is still forwarded.

## Mail Worker (2026-12-27)

- `workers/mail/` is the Worker `workrate-mail` for `mods@` (into the staff's Mail tab), `security@` (forward, phone alert, one reply) and `alerts@` (forward and phone alert, never a reply). Whatever fails, the email still reaches the owner. Rules for replies are shared with the support Worker in `workers/reply.ts`.
- The inbox is the secret `INBOX`, a verified destination address. Never write it in the repo. Cloudflare does not deploy it with the site. From `workers/mail`: `npx wrangler deploy`, then `npx wrangler secret put INBOX`, then point the three routing rules at the Worker. To switch it off, point them back at the inbox.
- It shares `functions/_lib/{phone,push,members,forum}.ts` with the site, so deploy it again after changing those. `tests/mail-worker.test.mjs`.

## Help page and The Manager (2026-12-25)

- `/help/` = `src/pages/help.astro`, `src/styles/help.css`, `public/js/help.js`. The answers live in `functions/_lib/help.json`; the owner approved them, so ask before changing one.
- The Manager is a bot that only picks from those answers. `functions/api/help.ts` turns the question into numbers with Workers AI and compares them with the saved ones in `functions/_lib/help-vectors.json`. Sure: he answers. Unsure: he offers a choice. Neither: he points to search and support@.
- After changing a question or its `ask` list, run `node scripts/help-vectors.mjs` (a test fails until you do). `--try "a question"` shows the scores.
- Limits: 30 questions an hour per visitor, 3,000 a day in all, so The Ref keeps the free allowance. If the model is down, the page matches words by itself. Questions are never stored.
- His face is `the-manager` (`brand/tools/avatars/make.py the-manager`). Like `the-ref`, members can't wear it.
- Full AI chat is the owner's "later".

## The Tryout and the team (2026-12-25)

- `/join/` = `src/pages/join.astro`, `public/js/tryout.js`, `src/styles/tryout.css`. `/team/` lists the owner and everyone who signed. The API is `functions/api/tryout.ts` (the member), `functions/api/staff/tryouts.ts` (owner only, staff tools unlocked) and `functions/api/team.ts` (public); shared code in `functions/_lib/tryouts.ts`.
- Steps: ten questions one at a time, 7 of 10 passes, four questions about them, the owner offers a contract or declines on the staff desk, the member signs. A miss means a week's wait, a no means 30 days. Joining gives nobody staff powers.
- **This project is public, so never write a quiz question or answer in it.** They live only in `tryout_questions` in the live database: `question`, `answer`, `wrong` (JSON, three choices), `active`. The tests use made-up ones. Ten active questions open the tryout; more than ten and each person gets a random ten. Check every new fact against at least two sources, and get the owner's OK.
- Privacy: only the owner reads applications. Declining deletes what they wrote; withdrawing or leaving deletes the row.
- Needs migration `0008_tryouts.sql` BEFORE the merge, because the forum reads `tryouts` for the team badge.
- Ideas the owner liked for later: a monthly WRW Tag Team belt for the best contributor (no belt art yet), and the Open Challenge.

## Info pages (checked 2026-12-26)

- `tests/site-info.test.mjs` fails when a page starts loading from a new outside company: name it on the privacy page, and change the "Last updated" date there.
- Never store a raw network address. `auth/google.ts` and `help.ts` hash it first.
- Open owner jobs: register a copyright agent with the US Copyright Office (needed for the legal shelter for members' pictures), and add a DMARC record for the domain.

## Section pictures (2026-12-26)

- `src/data/sections.json` names them ("|" = line break on the shared-link picture). `brand/tools/avatars/scenes.py` holds the 3D scenes, `make_sections.py [name]` renders them into `public/sections/` and `public/sections/share/` (about 8 seconds a picture).
- `SectionHero.astro` (or `pic=` on `BoardPage`) puts one at the top of a page. `src/lib/share.ts` picks the picture for shared links from the page address.
- Tributes, and the profiles of the people in `tributes.json`, always keep the plain WRW card. Tested.
- Our title belt picture is called `champions`, because a test keeps anything named `titles` (real belts) out of shared links.

## The owner's switch and WRW characters (2026-12-26)
- Branch `feat/owner-switch`. **Migration 0009 must be on the live database before this is merged** (sign-in reads the new columns). It also adds TheLegendKiller.
- `signedIn()` is who the session really belongs to; `currentMember()` is who the request counts as. Use `currentMember()` everywhere except the switch itself.
- Post as: a character is a member with `played_by` set and a `google_sub` nobody can sign in with. It has no staff powers and can't rate, thank or try out. Every post and its profile say "WRW character, played by Darkstar". It isn't counted as a member or as online.
- View as: visitor, member or moderator. Read only: any change is refused until the owner switches back.
- Switching needs the staff tools unlocked and is in the action log. Going back to Darkstar always works. Only the owner's own `/api/me` mentions the switch, and `switch.js` loads only then.
- TheLegendKiller holds the Global belt. When a real SuperMod joins, take it off the character first (one holder per belt).

## About page (2026-12-26)

- The owner's story, from their own notes; dates checked against Wikipedia. Never add memories or opinions they didn't give.
- States only, except the Tucson Convention Center (the owner's Raw ticket, `public/about/`, location data removed): `tests/about.test.mjs` keeps the other home towns off the page until the owner says otherwise.
- IWA Mid-South, ROH ("I watched all of it") and Bullet Club through the Firing Squad were asked for by the owner; title facts come from `title-history.json`, the rest from Wikipedia. El Generico stays unlinked (masked).
- **Eras** (`feat/eras`): the story is now nine picture cards on `/about/`, each opening `/eras/<id>/`. Everything is in `src/lib/eras.ts`: story, `there` (a keepsake), `moments`, `titles` (dates looked up in `title-history.json`, the build fails if one is wrong) and `people`. Only the Attitude Era has all of them; the owner sends memories for the rest. `me` lines are the owner's exact words. They lead, we check dates. Booker T belongs to WCW and the Monday night war, not the Attitude Era.
- Era pictures: `brand/tools/avatars/make_eras.py` (4 threads, so it doesn't load the owner's computer). No free photos of these eras turned up on Commons.
- **ECW** (`feat/ecw-era`, `/eras/ecw/`): the first era with every part: `lead` (Paul E.'s story, the centerpiece), `stars`, `women`, `matches`, `moments`, `gallery` and three title lists. Other eras can use the same fields.
- Era photos: picks in `src/data/era-picks.json`, then `node scripts/fetch-tribute-photos.mjs --eras`. Free licenses only; it writes the credits. If Wikimedia answers 429, wait the ten minutes it asks for. The top picture was made from `ecw-heyman` (cropped, faded on the left), so the page says so.
- Owner's calls on ECW: the Triple Threat line is "Douglas started the Triple Threat in 1995 with Dean Malenko" and stops there. No bikini pictures: ringside and character photos only.
- RVD was TV champion in the original ECW and got the revived world title in 2006, from WWE. The NWA belt was thrown down in the ring; no source has it in the garbage.
- Wanted from the owner: more live shows, favorite moments in their own words.

## Owner's queue (2026-12-23), after the photos/Titantron PR

0. **WRW rebrand:** merged and live (PR #10). Tagline: "Est. 1980 | Still ringside" (`src/look.json`); the live clock is in the top bar. Pictures and emails say only "Est. 1980". Describe the site as a fan site, not a match-rating site. Everything is drawn by `brand/tools/make_wrw.py` (masters in `brand/wrw/`). The owner rejected flat vector, clip-art and Blender-chrome looks; new art must use the same metal finish. **The look since 2026-12-27 (owner's picks):** purple Ws, chrome R, gold edge; the name is a drawn belt nameplate (`name-line`, `name-stack` for phones) with the real words hidden beside it for search and screen readers; the Est. line sits under it in a dark steel box. Logo addresses end in `?v=purple`; change that word if the art changes, because browsers keep pictures for hours. After a logo change also run `avatars/make_sections.py`, `make_eras.py antenna cable iwams today`, `make_sale_tag.py` and `make.py emblem ropes turnbuckle ref fan manager punk`: they all have the logo baked in. `textures.py` deepens its purple first, because the 3D render washes it out. White River Wrestling (Indiana) also uses the initials WRW, so keep the full name with the logo.
1. **Title history:** built on `feat/title-history` (`/titles/`, 76 titles, rules in the README under "Title history"). Still missing, because Wikipedia has no usable list or we have not added one: AAA Latin American, Cruiserweight, Mixed Tag and Trios; MLW Women's and National Openweight; IWGP Women's, NJPW Strong Women's; ROH Six-Man; TNA International; HOG. More photos of champions are welcome (free licenses only).
2. **Tribute section:** merged in PR #12 and live (`/tributes/`, `/tributes/bray-wyatt/`, `/tributes/bronson-reed/`). Rules are in the README under "In memory". Bray Wyatt is not in the WWE Hall of Fame as far as we could confirm, so the page does not say so. Ideas for later: full wrestler profiles for Bronson Reed, PAC and Dory Funk Jr. Bart Batten and others with only one source are left off the roll until confirmed.
4. **Best of each year** (live, #18): Top rated is grouped by year; 22 matches from 2026 chosen from published lists and awards (`picked_by`), each with an official video. Ratings are left for the owner. Best of 2025 (live, #20): 22 more matches from 17 critics, polls and awards, plus 12 profiles (Fletcher, Kidd, Bandido, Goto, Femi, Williams, May, Místico, Volador Jr., Ford, Dawkins, Markova). MJF vs. Místico (CMLL, No. 2 in the Voices of Wrestling poll) is left out because CMLL has no official video of it. After `fetch-wikipedia-facts.mjs`, blank `mistico`'s real-name fields again (a test guards this). Next: 2022 and earlier, the same way. Best of 2024 (live, #21): 24 matches from 20 critics, polls and awards, plus 8 profiles (PAC, Kris Statlander, KENTA, Hazuki, Dijak, Josh Briggs, EC3, Matt Cardona). PAC died on September 27, 2026; the profile is written as a remembrance. The MLW and NWA picks come from show reviews because no critic's year list named one. Best of 2023 (live, #22): 25 matches from 16 critics, polls and awards, plus 14 profiles (Hammerstone, Jacob Fatu, El Hijo del Vikingo, Jimmy Uso, Carmelo Hayes, FTR, Juice Robinson, Kamille, Orange Cassidy, Ricky Saints, Umino, Castagnoli, Yuta). MLW has no video of Hammerstone vs. Fatu, so that page carries MLW's preview and says so. The old Ospreay vs. Danielson at Forbidden Door page was wrong (they never met there); it is now Danielson vs. Okada, with a redirect in `public/_redirects`. Part stars now show the number once (`Stars.astro`).
5. **More promotions** (live, #19): full pages for CZW, GCW, RevPro, PWG and Mid-South/UWF, 15 more title histories, 11 real belts, tournament winners by year (`tournaments`). CZW tag and Ultraviolent and the three UWF belts were added 2026-12-25 from pages the owner sent. Herb Abrams' UWF (`uwf-abrams`, not Bill Watts' UWF in `mid-south`) and IWA Mid-South (`iwa-ms`) followed on `feat/uwf-abrams-iwa-ms`: 20 titles, two tournaments. IWA Mid-South's logo is not free, so it has a text badge.
3. **Promotions:** Dragon Gate and All Japan are live (#17): official rosters and champions, nine title histories, eight real belts, profiles for Kento Miyahara and Yoshiki Kato. Missing: a picture of All Japan's World Tag belt, and Dragon Gate's logo (not free). Then: CZW, GCW, RevPro, PWG and Mid-South/UWF have short pages that need filling out.

## Dream matches (2026-12-26)
- Branch `feat/dream-bracket`. **Migration 0010 must be on the live database before this is merged** (three new tables, plus the owner's first 16 as a draft).
- `/dream/` = `src/pages/dream.astro` + `public/js/dream.js` + `src/styles/dream.css` (names start with `dm-`; the DNA pages own `d-`). API: `functions/api/dream.ts`, rules in `functions/_lib/dream.ts`, tests in `tests/dream.test.mjs`.
- Eight Modern and eight Classic, four rounds, one a week, closing Sunday 11:59 PM Pacific standard time. No timer: the first visit after closing counts the votes and draws the next round at random (each side on its own until the final). Unique rows make sure a round is drawn once.
- Scores of an open round go out only to members who voted in that match. WRW characters can't vote; votes of suspended members don't count.
- A tie (0 to 0 too) waits for the owner, who picks on the page with the staff tools unlocked. The owner gets a notice.
- After the final a new random 16 is saved as a draft. The owner swaps names or draws again on `/dream/`, then opens the voting.
- Who can be drawn: `src/lib/dream.ts` (`/data/dream.json`): a free photo at least 300px wide, an era, and no memorial page. `src/data/dream-photos.json` holds free photos of legends in their prime.
- Each match's forum topic is `match_id = dream-<id>`, made by the first post, in Match Talk.
- **The Ref announces it** (`feat/ref-announces`, no migration): one Main Event topic a bracket (`match_id = draw-<bracket>`), one post for each draw plus the final result, written in the same batch as the draw. His posts have no author; the `ref-draw` line in `staff_log` marks them (`BY_REF` in `functions/_lib/forum.ts`). A bracket opened earlier gets its topic on the next visit.
- **Every dream match is modern against classic** (same branch): `drawn()` in `functions/_lib/dream.ts` pairs one of each (`a` modern, `b` classic) for as long as both sides have someone left; extras face their own side. The old draw kept the sides apart until the final. No bracket had been opened with it.

## Memberships (`feat/membership`, migration 0011)

- Pages: `/membership/`, `/membership/join/`, `/membership/yours/`, `/supporters/`, all drawn by `public/js/membership.js`. Server: `functions/_lib/membership.ts`, `functions/api/{membership,stripe,supporters}.ts`. Tests: `tests/membership.test.mjs` (a stand-in Stripe, no network).
- **Off until two Cloudflare secrets exist:** `STRIPE_KEY` and `STRIPE_WEBHOOK_SECRET`. With a test key (`rk_test_`) only the owner can join, because test cards are free. A live key alone also lets only the owner in (added after a live key went in by mistake on 2026-12-26): set `STRIPE_OPEN` to `yes` in Cloudflare to open it to everybody. Every change to these needs a new deployment.

**Opening sale** (`SALE`, `saleFor()`, `couponOf()`, `nextPayment()` in `functions/_lib/membership.ts`): set `STRIPE_SALE` in Cloudflare to its last day (`2027-03-31`). New members' first three months cost $2 (Ringside) or $3 (Front Row); the year stays $45. Stripe needs two coupons, `wrw_opening_ringside` ($1 off) and `wrw_opening_front` ($2 off): USD, 3 months, each limited to its own product. The key needs Coupons: Read as well. If a coupon doesn't match, that seat isn't sold. A price that changed since the page was opened is refused (409).

**Front Row's extras** (`frontRow()` in `functions/_lib/membership.ts`; the owner has them all): six avatars (`FRONT_AVATARS` in `functions/_lib/members.ts`, art in `brand/tools/avatars/front_row.py`), which go back to the belt when the seat ends; and new era pages a week early. To publish an era early, add it to `src/data/early.json` with the day it opens (`{ "ecw": "2027-01-10T00:00:00-08:00" }`): `/eras/<id>/` then says when it opens, and `functions/early/[[path]].ts` serves the page at `/early/<id>/`, to everyone once the day comes. Take the line out after that. The repo is public, so an early page can be found in the code. **Refunds:** the membership page promises a full refund within 14 days of the first payment; the owner makes it in Stripe. Test seats stop counting by themselves once a live key is in.
- Prices are found by lookup key: `wrw_ringside_month` ($3), `wrw_front_month` ($5), `wrw_front_year` ($45). If Stripe's amount, currency or period differs from `SEATS`, nothing is sold.
- The webhook (`/api/stripe`) only says which subscription to look at; the state always comes from asking Stripe. Needs `checkout.session.completed` and `customer.subscription.created/updated/deleted`.
- Seat numbers are handed out once, in order; 1 to 50 are founding members. A failed payment keeps the seat for 7 days.
- Before deleting or suspending a member for good, cancel their subscription in Stripe: they can't sign in to do it themselves.
- **Before the live key goes in:** make the extra Front Row avatars, settle how "first look at new era pages" works, and add the refund rule.

## Outlaw Territory Wrestling (feat/otw-titles)
- OTW is the site's own fantasy league, set in 1985. It isn't open yet. `/outlaw/` = the story and all eight titles, `/outlaw/<slug>/` = one title. Everything comes from `src/data/otw.json`.
- Always write "Outlaw Territory" or "OTW", never "Outlaw" alone (real promotions use it). Its titles say OTW, never WRW, and stay out of the forum's belts and record book.
- Every belt comes in two leathers and six colors: `public/outlaw/belts/<slug>-<black|color>-<color>[-small].webp`. `OtwPicker.astro` + `public/js/outlaw.js` switch them all and keep the choice in the visitor's browser (`wr-otw`). Nothing is sent to the server.
- **The roster (feat/otw-roster):** `/outlaw/roster/` = 37 wanted posters in eight groups, `/outlaw/roster/<slug>/` = one character. Words live in `src/data/otw-roster.json`, pictures in `public/outlaw/roster/<slug>.webp`, and `<slug>-share.jpg` is the poster shown when the link is shared (`src/lib/share.ts`). Everyone is made up: keep them out of `/wrestlers/` and the member avatars, and keep the 1985 props.
- The clay models are `brand/tools/avatars/roster.py` (first sixteen) and `roster_two.py` (the rest). Render one with `textures.py <tex folder>`, then `blender -b -P roster_two.py -- <tex folder> <out folder> 640 48 <slug>`.
- **The forum room** "Fantasy League" keeps its old id and address (`booking`, `/forum/r/booking/`), so old links work. Its icon is `public/avatars/otw.webp`, cropped from the Territory Crown.
- Still to come: the test season (the pick'em is built, see below).

## Forum rooms

- Rooms live in the `forum_rooms` table (migration 0015). `functions/_lib/rooms.json` is only the first eight, which the pages and menus are built with. The database wins.
- Rules in `functions/_lib/rooms.ts`, API `functions/api/forum/rooms.ts`, browser code `public/js/rooms.js`, tests `tests/rooms.test.mjs`.
- **Who:** the owner does everything. The SuperMod opens rooms right away and answers suggestions. Moderators and members with 400 posts (Main Eventer) suggest one at a time. Characters can't.
- **Where:** "Add a room" at the bottom of the New topic list, and the Rooms tab on the control page. Suggestions show under "Needs you".
- Closing a room takes it off every list. It never deletes a topic. `main-event` and `matches` can't close, because the site opens topics there itself.
- A room's id is its address and never changes, even when the room is renamed.
- `functions/forum/r/[[path]].ts` gives added or renamed rooms a page with the right title. `public/js/menu.js` asks for today's rooms the first time a menu is opened.

## Pick'em (/pickem/)

- `src/pages/pickem.astro` + `public/js/pickem.js` + `src/styles/pickem.css` (names start with `pk-`). API: `functions/api/pickem.ts`, rules in `functions/_lib/pickem.ts`, tests in `tests/pickem.test.mjs`. Tables: migration 0014.
- **Adding a show:** add a card to `src/data/pickem.json` in a PR; the owner approves it by merging. `closes` is the opening bell with its time zone. `pics` are file names in `public/wrestlers/`; an empty list shows initials. Check the card against the promotion's own site. Live shows only: taped results leak.
- Keep ids the same once people can pick. If an opponent changes, give the new one a new id, and picks for the old one stop counting.
- One point a right pick, two for the lock. The closest guess at the main event's length breaks a tie. A match with no winner counts for nobody.
- **Results:** the owner enters them on the page after the bell (staff tools unlocked). Saving again scores everyone from scratch, so mistakes can be fixed. "Final" puts the show on the season board.
- Seasons are the four quarters, taken from the show's `date`. A finished season's winner goes on the wall of champions. **Still to build: the winner's badge**, before the first season ends on March 31, 2027.
- Results stay behind a button for three days after the bell. Nobody's picks are ever sent to anybody else.
- **Your card (the stats board):** saving opens it, and it's what people who played see from then on, with their score once results are in. The fan split (`crowd` in the API) is percentages only. A match needs five people's picks before its split shows, or you could work out who picked whom. Before the bell it's sent only to people who saved, and only for matches they picked. The Privacy page says so; keep the two in step.

## Fonts

Headlines are Anton, reading text is Barlow (owner's pick, 2026-12-27; the site's colors stay as they are). Barlow is
served from `src/fonts/` (SIL Open Font License, in `OFL.txt`) through `--read` in `src/styles/global.css`, sized up 108%
to match the Verdana it replaced. Use `var(--read)` or `var(--ui)`, never a font name. `--prose` (Source Serif 4) is for
long text on the few pages outside the board, such as the tributes. Checked by `tests/fonts.test.mjs`.

## Member pages (layout A, owner's pick 2026-12-27)

- `/u/<handle>/` is drawn by `public/js/profile.js` from `/api/members/<handle>`; the editor is `public/js/mypage.js` on `/account/#page`, through `functions/api/profile.ts`. What members save is in `member_pages` (migration 0016), only ids, no text.
- `functions/_lib/profile.ts` works out what's open on every visit from the rank, the paid seat and the belts held. A banner that came with a seat or a belt falls back to Turnbuckle when that ends. Staff have everything that's earned; Front Row extras still need a seat (the owner has them all).
- Banners are `functions/_lib/banners.json`, own art only, never photos: 4 for everyone, 2 more at 10, 50, 150 and 400 posts, 2 for Front Row, and Champion for belt holders (never sold). Pin a post at 50, Mount Rushmore at 150, gold frame at 400.
- `/data/profile.json` lists the matches and faces to pick from (faces need a picture). A saved id that later leaves the site is skipped.
- The tale of the tape shows only to a signed-in member on somebody else's page. Hidden topics, removed posts and closed rooms never show, and spoiler topics keep a pinned post covered.

## Ratings: Darkstar, the Purple Star and other sites (2026-12-27)

- The owner's rating on a match page is **Darkstar's**, never part of the fan average: `functions/api/ratings/[match].ts` returns `owner` and `isOwner`, takes 0 to 6 in hundredths from the admin, and 0 to 5 in quarters from everybody else. Past 5 fills a sixth, purple star (`Stars.astro` with `ours`, `starRow` in `member.js`). `my_rating` in the match file (the desk) shows until a live rating exists. Lists and cards still read the file.
- Other sites' scores are `other_ratings` in the match file, one at a time, by hand, each with its link. The sites and their style are `src/data/rating-sites.json`; the desk form has a box for each. Letter grades are never turned into stars. Cagematch, 411mania and Cultaholic are never read by a script.
- The desk now keeps `picked_by` and `video_note` when it publishes a match.
