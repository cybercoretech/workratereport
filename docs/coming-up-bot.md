# The Coming up bot: what it may publish

`scripts/update-shows.mjs`, run once a day by `.github/workflows/update-shows.yml`.

## Published without asking

**WWE, AEW, AAA, ROH, New Japan and House of Glory**, and only when all of this is true:

1. **Official source.** The show is on the promotion's own events page, and the link goes to the show's own page there. AAA's shows are on wwe.com (WWE owns AAA) and ROH's on allelitewrestling.com (AEW owns ROH). House of Glory's come from its official ticket shop, which its site links to.
2. **Checked twice.** A second page or record on the official site, usually the show's own page, gives the same day and place. WWE's list has no day for AAA, so that day comes from the show's own page alone.
3. **A big show.** A pay-per-view or a named TV special. No weekly TV, tapings, tour stops, house shows, meet and greets or ticket offers.
4. **Nothing odd.** A normal name and place, a date in the next 13 months, and no "cancelled", "postponed" or "TBA".
5. **A normal day.** More than six new shows at once from one promotion means something is wrong, so none of them go up.
6. **The site still works.** It builds and passes every test with the new dates.

It publishes the name, the day and the place, with a link. If the official page later gives a new day or place, and both pages agree, the bot updates its own entry.

## Asked first

Everything else becomes one GitHub issue, "Coming up dates to check", and the owner gets a phone notification that opens it. **Tick the box next to a date and the bot checks it again, tests the site and publishes it**, usually within a few minutes. The same question is never asked twice, so leaving a box empty or closing the issue means no.

- Dates from MLW, NWA and TNA, which often tape weeks ahead.
- A date that differs from the one written by hand, or a show that has left the official list.
- A page it could not read. Nothing changes for that promotion.

The last two have no box. Fix them by hand in `src/data/happening.json`. Only people who can write to the repository can tick a box.

## Phone notifications

The bot sends a pop-up through the [ntfy](https://ntfy.sh) app when there are dates to approve, when it has published something, and when it stops with an error. Its address is the repository secret `OWNER_PUSH_URL`. Anyone who knows the address can read and send on it, so keep it long, random and out of the code. Without it the bot skips this step.

## Never

- It never publishes rumors, match cards, results or anything from a taping.
- It never uses news sites, social media or fan databases for dates.
- It never changes or removes anything written by hand. It can only write `src/data/shows-auto.json`, and a date written by hand wins.

## Still by hand

- **STARDOM:** the official calendar is in Japanese and mixes shows with fan events.
