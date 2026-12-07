# Contract job feed

Every hour, `scripts/fetch-feed.ts` pulls new W2-contract software postings
from five staffing sites into the `FeedJob` table. You review them on
**/feed**: **Tailor** turns a posting into a normal thread (Saved) and starts
resume tailoring; **Dismiss** hides it. No AI is used to fetch or filter.

| Site | How it's read |
|---|---|
| Dice | Search page (contract, posted today) → job page's schema.org JobPosting |
| Insight Global | Public JSON API sorted by posted date + details endpoint |
| TEKsystems | Phenom `/widgets` search JSON → job page JobPosting |
| Randstad | `/jobs/q-<kw>/t-contract/` pages → job page JobPosting |
| Motion Recruitment | `/tech-jobs/contract?start=N` pages → job page JobPosting |

Postings are deduped on (site, site's job id). Ones that aren't software
roles, aren't contract, or are older than 3 days are stored as `skipped` so
they aren't fetched again. Text flags (`src/lib/feed/flags.ts`): USC/GC only,
clearance, no sponsorship, C2C only, W2. USC/GC-only and clearance postings
are hidden on /feed unless you click "Show them".

Requests are about one per second per site, and a site that answers 403/429
three times in a row is skipped for that run. These sites block cloud IPs, so
this runs on the home machine.

## Commands

```bash
npm run feed:fetch                           # one run (what the timer does)
npm run feed:fetch -- --dry-run              # 2 per site, printed, nothing saved
npm run feed:fetch -- --sites dice --max-new 10
FEED_KEYWORDS="software engineer|angular developer" npm run feed:fetch
```

## Hourly timer

```bash
bash scripts/install-feed-timer.sh           # once, from the app directory
systemctl --user list-timers ai-job-hunt-feed.timer
journalctl --user -u ai-job-hunt-feed -n 50  # last run's output
systemctl --user disable --now ai-job-hunt-feed.timer   # turn it off
```

The **Fetch now** button on /feed starts the same run immediately.
