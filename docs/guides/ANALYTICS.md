# Analytics

The site collects two kinds of usage statistics, and both are free on Cloudflare's plan.

| Source | What it gives | Where to read it |
|---|---|---|
| Cloudflare Web Analytics | Visits, page views, countries, referrers, browsers, Core Web Vitals | Cloudflare dashboard: Workers & Pages → interactivespark → Metrics |
| Google Search Console and Bing Webmaster Tools | The searches that show the site, clicks from search, and which pages are indexed | search.google.com/search-console and bing.com/webmasters, as described in [Search engines](#search-engines) |
| The event endpoint | What visitors do in the forest: discoveries, tunes, sessions, renderer, quality, errors, and unique visitors per day | `bun run stats`, or the D1 console in the dashboard |

The site is still static. The server code for statistics is one Pages Function, `functions/api/events.ts`, which writes to a Cloudflare D1 database (serverless SQLite) called `interactivespark-stats`. The contact form's endpoint shares that database, its `meta` counters and the daily roll-up, as [the contact guide](CONTACT.md) describes. Code that both endpoints use lives in `server/db/` (the D1 types, the `meta` counters and the visitor hash) and `server/http/request.ts` (the request checks). The daily roll-up in `server/daily/rollUp.ts` runs each feature's clean-up, so neither feature folder imports the other.

## Privacy

- No cookies, and no visitor or session id on any event, so separate visits cannot be linked together through the events. Events sent in one batch do arrive with consecutive row ids, so the privacy page does not claim that one visit's events are unlinkable.
- No IP address is stored. The Function keeps the two-letter country code that Cloudflare derives from the request, and a daily visitor hash that lasts until the first accepted request of a later UTC day (see [Unique visitors](#unique-visitors)). The hash is pseudonymous rather than anonymous while its salt exists, and the privacy page says so.
- The `/privacy` page (`src/pages/PrivacyPage.tsx`) tells visitors what is counted, what the music player keeps in `localStorage`, and that the Spotify embed may set its own cookies. Keep it in step when an event or a stored setting is added.
- The discovery tally (`interactivespark-discoveries` in `localStorage`) stays on the device. Never add it, or any other lifetime figure, to an event: a running total sent with each visit would let separate visits be linked.

## How it works

1. `src/analytics/AnalyticsTracker.ts` queues events in memory. Each one is stamped with the renderer, quality tier and reduced-motion setting in use at that moment. The reduced-motion setting is whether the forest is reducing motion, from the visitor's comfort choice or their system.
2. Nothing is sent until the visitor first presses a key, clicks or touches the screen, or a discovery is revealed. A reveal counts because a desktop visitor can steer with the mouse alone and never click, and a crawler never guides the spark to a discovery. The same reveal adds to the on-screen tally and queues the `discovery-revealed` event.
3. When the page is hidden (tab switched, closed, or the phone locked), the queue goes out in one `navigator.sendBeacon` request to `/api/events`. A queue of 20 events is also sent straight away.
4. The Function checks the request and writes one row per event to the `events` table.

The browser and the Function share one zod schema, `src/analytics/eventSchema.ts`, so they cannot disagree about the shape of an event. The Function rejects a whole batch that breaks a limit in `src/analytics/analyticsLimits.ts`, so the tracker keeps within them: it drops events older than a day, caps the session length, and splits a batch that would be too large.

## What is recorded

Every row has `day`, `at` (UTC), `name`, `renderer`, `quality`, `reduced_motion` and `country`. Five more columns hold the details that differ between events. Each event uses only the ones it needs and leaves the rest empty.

| Event (`name`) | When | `item` | `label` | `detail` | `value` | `count` |
|---|---|---|---|---|---|---|
| `experience-start` | The forest starts, or falls back to the static scene. A return to the home page counts again, so this counts forest starts rather than visits | | | | | |
| `loaded` | The forest is ready to see, or has fallen back to the static scene | | | `ready`, `timed-out` or `fallback` | milliseconds from the home page appearing, including the download of the forest's code, counting only time the page was visible | |
| `discovery-revealed` | A discovery is fully revealed | discovery type | | | | |
| `quality-changed` | Adaptive quality steps down or up | previous tier (`quality` is the new one) | | | | |
| `tune-listened` | A tune stops, changes, or the page is hidden while it plays | track id | "Artist – Title" | `file`, `spotify` or `bandcamp` | seconds listened, including time the page was hidden, since the music plays on. For `spotify` it starts at Spotify's first report of playing, so loading time and a player that never loads count for nothing. For `bandcamp` it runs from the visitor pressing the Bandcamp player until the music stops or changes, for at most 15 minutes a press, since Bandcamp reports nothing, not even the end of a track | |
| `tune-found` | A hidden tune is unlocked by a discovery in the forest. The tune that Feck Off AI mode gives a visitor who has found no other is not recorded | track id | "Artist – Title" | `file` or `spotify`, where the track comes from | | |
| `error` | A page, the forest included, fails and shows the error page, or the renderer fails to start and the forest shows the fallback. A renderer failure is recorded as `RendererStartError` with the underlying error's message | error name | | message, cut to 200 characters | | |
| `session-end` | The page is first hidden after an interaction, in a visit that started the forest | | | | seconds since the forest started | discoveries found |

Track ids come from `src/music/catalogue.ts`. The mp3s have hand-written ids such as `night-ride`, which must never change, and Spotify tracks are `spotify-` followed by Spotify's own track id. The browser sends only the track id. The server stores each tune's label from its own copy of the tune names (`src/music/tuneLabels.ts` and `playlist.json`), so a forged request cannot name a tune, and an id the site never published is stored with no label. Because each row stores the label too, refreshing the playlist never makes old rows unreadable.

Plays of under 3 seconds are ignored. A tune played twice in a visit makes two rows.

Only a visit that started the forest has a session, so a visit that only reads the text pages sends no `session-end`, and the session lengths describe the forest alone. A session is measured from the forest starting, so time spent on other pages before it does not count, until the page is first hidden after the visitor's first press or click, because a phone can discard a background tab without any further event. Before that press nothing can be sent, so a visitor who switches tab while the forest loads and comes back is measured to the first switch after they start using it. A visitor who switches away and comes back later is still counted once, with the time up to that switch.

## Unique visitors

Web Analytics counts visits but not distinct people, so the endpoint keeps its own count of different visitors per day, and it counts only visitors whose browser sent events. A visit that only reads the text pages sends events only when it plays music or meets an error, so the count is almost entirely visitors who used the forest. Each stored batch counts its visitor once per UTC day, in `server/analytics/visitors.ts`, with the daily salt and the hash in `server/db/visitorHash.ts`. The Function hashes the visitor's IP address (the `CF-Connecting-IP` header) and user agent with SHA-256, together with a random salt for the day, and stores the first 16 bytes of the hash with the day and country in the `visitors` table. The table's key is the day and hash, so a visitor's later batches on the same day add nothing.

- The salt is made by the first request of each UTC day and kept in `meta` under `visitor-salt:` and the date.
- While the salt exists, anyone with access to the database could test whether a given address and browser visited that day, and could search the whole IPv4 range for a common browser in about an hour on one processor core. That is why the salt is deleted as soon as the day is over, and why the privacy page does not call the hash irreversible.
- The daily roll-up replaces every earlier day's hashes with one `daily_visitors` row per day and country, then deletes those hashes and their salts. It runs with the first accepted request of a later UTC day, so on a day with no visits the previous day's salt and hashes last until the next visit. Once they are gone, a hash cannot be recomputed from an address, and visitors cannot be followed from one day to the next.
- A batch that reaches the database after the roll-up has closed its day is not counted, so a request that straddles midnight UTC cannot make that day a second salt.
- D1's Time Travel keeps the database's history for seven days on the free plan, so deleted salts and hashes can be restored for that long. The privacy page mentions this.
- The hash is never stored with an event, so it does not link a visitor's events to each other.
- A visitor is counted only when their batch is stored. Crawlers, requests over the daily row budget and requests without `CF-Connecting-IP` (such as most local previews) are not counted.
- Counting runs after the events are stored, and a failure is only logged as "Could not count the visitor.", so it never loses events.

The `visitor_totals` view joins today's hashes with the earlier daily counts. The figure is an estimate of people, not an exact count: a household shares one address, and a phone can change address during a day.

## When tracking is off

The tracker sends nothing:

- on the Vite dev server, localhost, or any `.localhost` name
- with `?test` or `?debug` switched on in the URL; `?debug=0` counts as off
- in an automated browser (`navigator.webdriver`), which includes the Playwright tests
- before the visitor's first interaction, which keeps out crawlers and link previews

Add `?analytics` to the URL to force it on for local testing. It is a switch like the others, so `?analytics=0` does not force it on.

The Function also drops requests whose user agent looks like a bot, rejects requests from any other site's pages, and rejects any batch that does not match the schema.

## Retention

D1 has no automatic expiry, so the Function keeps the database small itself. Raw `events` rows are kept for 365 days (`retentionDays` in `server/daily/rollUp.ts`), and visitor hashes until the first accepted request of a later UTC day. Once a UTC day, the first request folds older rows into `daily_totals`, one row per day and combination of values, and deletes them. This runs after the visitor's request has been answered.

The `totals` view joins recent events (grouped the same way, keeping each label apart) with `daily_totals`, so counts and sums over any period are one query. Only figures that need individual rows, such as the median session length or error messages, are limited to the last 365 days.

At 100 visits a day the raw table grows by roughly 105 MB a year, against a free limit of 500 MB per database. About 15 MB of that is the `(name, day)` index the stats reports use.

## Reading the statistics

`bun run stats` starts with today's stored-row count and the time of the latest event, so a day of lost events shows as a gap. It then prints forest starts by day, unique visitors by day, visitor-days by country, forest starts by renderer and country, session lengths, load times, discoveries, tunes, quality changes and errors. It needs Wrangler to be logged in to the Cloudflare account. It ends with the number of rows the report read, which D1 counts against its daily read allowance; the local database does not report it. Each report reads the `totals` view at most once, because the view regroups every row it reads. The `(name, day)` indexes on `events` and `daily_totals` let each report read only the rows of the one event it covers, so a run reads about one and a half times the stored rows rather than the whole table once per report. A year of raw events at 100 visits a day is about 365,000 rows, so a run reads roughly 550,000 rows of the 5 million allowed a day. Keep new reports to one event name, so they can use the index too. The two visitor reports read `daily_visitors` whole without an index, which is cheap because it holds one row per day and country.

For anything else, use the D1 console in the dashboard (Storage & Databases → D1 → interactivespark-stats → Console), or:

```bash
bunx wrangler d1 execute interactivespark-stats --remote --command "SELECT ..."
```

Some useful queries:

```sql
-- Plays and minutes per tune, all time
SELECT item, SUM(events) AS plays, ROUND(SUM(value_sum) / 60, 1) AS minutes
FROM totals WHERE name = 'tune-listened' GROUP BY item ORDER BY minutes DESC;

-- Forest starts per week
SELECT strftime('%Y-%W', day) AS week, SUM(events) AS starts
FROM totals WHERE name = 'experience-start' GROUP BY week ORDER BY week;

-- How many visits reach each number of discoveries, last 365 days
SELECT count AS discoveries, COUNT(*) AS sessions
FROM events WHERE name = 'session-end' GROUP BY count ORDER BY count;
```

## Limits and cost

The Cloudflare account is on the free plan, so reaching a limit never costs money. The service stops for the rest of the UTC day instead.

- Functions allow 100,000 requests a day. The project is in "fail open" mode, so after the limit the site keeps serving its static files and events are lost until midnight UTC.
- D1 allows 100,000 rows written and 5 million rows read a day. A failed write is logged and the visitor's request still succeeds.
- The endpoint checks the `Origin` header, which stops other sites' pages but not a script that sets it, so the rate limiting rule from the setup steps is what slows a script down. The rule covers only the site's domain, so the endpoint refuses events sent to the project's `pages.dev` addresses, preview deployments included. Each request can carry 50 rows, and the free plan's 10-second limit still lets one address send 25 rows a second. Tune labels come from the server's copy of the tune names, so a script cannot rename a tune in the statistics. The Function reads a request body only up to the size limit, so a body sent without a `Content-Length` header is refused as soon as it passes the limit rather than read whole.
- A daily row budget stops such a script from using up D1's allowance. Once 4,000 events have been stored in a UTC day (`dailyRowBudget` in `server/analytics/rowBudget.ts`), the endpoint drops every further batch until midnight UTC and still answers 204. The check and the count are one statement, an upsert that adds the batch only while the count is under the budget, so requests that arrive together cannot all pass it. The batch that reaches the budget is stored whole, so a day can end at most one batch over. The first time the budget is reached in a day, the Function logs a warning, which shows in the Pages logs.
- The day's count is kept in the `meta` table under `stored-rows:` and the date. Reserving room in it costs one row per request, where `COUNT(*)` over today's events would read up to 4,000 rows each time and could itself use up the 5 million reads a day. The daily roll-up deletes the counts of earlier days.
- The budget leaves plenty of room. D1 counts each index update as another row written, and so does a delete. `events` has two indexes, so each stored event costs three rows written, and a full day costs about 12,100. The roll-up for the day a year earlier deletes at most 4,000 events and adds at most as many `daily_totals` rows, which also has two indexes, so that is up to 24,000 more. That totals under 37,000 of the 100,000 allowed. Counting visitors adds up to two rows written for each stored batch, one for the day's salt and one for a new visitor, and the next day's roll-up writes up to two more per visitor. Even a day of 4,000 single-event batches, each from a new address, stays under 60,000 including both roll-ups. Real traffic stores far fewer events: 100 visits a day is roughly 1,000.
- A full budget every day for a year would add about 420 MB, based on the estimate under [Retention](#retention), which stays under the 500 MB limit.
- Web Analytics has no request limit.

### Accepted trade-offs

None of these defences depends on the code being secret. They protect the free plan's allowance rather than the accuracy of the statistics, and two consequences are accepted for a site of this size:

- **One address can fill the day's budget.** With the rate limiting rule in place, an address sending full batches stores 25 rows a second, so it reaches the 4,000-event budget in about 160 seconds. Every later event that day is dropped, including real visits and visitor counts, until midnight UTC. Without the rule, a script fills it faster still, so the rule is part of every deployment.
- **A script can inflate the visitor count.** The visitor hash covers the IP address and the user agent, so a script that changes its user agent counts as a new visitor each time. With single-event batches, that is up to about 4,000 extra visitors a day, the size of the budget.

A cap on events per visitor hash per day would stop one address filling the budget, at the cost of storing a count for each hash. It is not implemented.

## Search engines

Google Search Console and Bing Webmaster Tools show what neither source above can: the searches that show the site in results, how often people click, and whether each page is indexed. Cloudflare Web Analytics shows visits that arrive from a search engine, but not the search that brought them.

Both consoles belong to Dave's own accounts, so they are set up by hand. Set them up after a deploy, so their first crawl sees the current pages.

### Google Search Console

1. At search.google.com/search-console, choose **Add property**, then **Domain**, and enter `interactivespark.com`. A domain property covers `www`, `http` and every subdomain.
2. Google sees that the domain's DNS is on Cloudflare and offers to add its verification record there. Approve it in Cloudflare. If it does not offer, add the TXT record it gives under **DNS → Records** in the Cloudflare dashboard, with the name `@`, then press **Verify**.
3. Under **Sitemaps**, submit `https://interactivespark.com/sitemap.xml`. The status can read **Couldn't fetch** either because Googlebot has not tried yet or because its fetch really failed, and the page does not say which. To tell them apart, look for Googlebot's requests for `/sitemap.xml` in Cloudflare's **Security → Events** or in AI Crawl Control. If Google has not tried yet, wait: the status turns to **Success** once it fetches the file, usually within a day or two. If the fetch was blocked, fix the cause and then submit the same address again. Google fetches it again almost at once, which is what happened on 9 December 2026 after the [AI Crawl Control fix](#ai-crawl-control-must-not-block-googlebot-or-bingbot).
4. Leave the TXT record in place. Removing it unverifies the property.

**URL inspection** shows how Google sees a single page, including the HTML its renderer produced, and can ask Google to crawl the page again after a change.

### Bing Webmaster Tools

1. At bing.com/webmasters, sign in and choose **Import from Google Search Console**. This copies the verified site and its sitemap, so the site needs no verification of its own. It works only once the Google property is verified.
2. Check that the sitemap appears under **Sitemaps**, and submit it there if not.

Bing's index also feeds DuckDuckGo and ChatGPT search, so this one setup covers all three.

### What Cloudflare adds

- **Crawler Hints** (Caching → Configuration) tells Bing and the other IndexNow search engines when a page changes, so they crawl it again sooner. Google does not use IndexNow and relies on the sitemap.
- **AI Crawl Control** (under Security) counts requests from each crawler, Googlebot and Bingbot included. It confirms that crawlers reach the site, but shows no searches.

### AI Crawl Control must not block Googlebot or Bingbot

AI Crawl Control's settings sort AI bots into Search, Agents and Training. Cloudflare counts Googlebot as a training crawler as well as a search crawler, because Google also uses what it fetches for its AI features. Setting **Training** to **Block** therefore blocks Googlebot with a 403, even while **Search** is set to **Allow**. Bingbot was caught the same way. Search Console then reports **Couldn't fetch** for the sitemap and **Blocked due to access forbidden (403)** for each page.

The site allows all three groups, so that search engines and AI assistants can find it. With nothing blocked, Bot Preference Sync adds nothing to `robots.txt`, which leaves only the site's own rules from `public/robots.txt`. The one crawler blocked by hand is Google-CloudVertexBot, which fetches pages for other businesses' AI agents on Google Cloud and brings no visitors.

Blocking crawlers would not improve the statistics. The event endpoint sends nothing before a visitor's first interaction and drops bot user agents, and Web Analytics counts only browsers that run its script.

After any change to AI Crawl Control, Bot Fight Mode or the security rules, check that the **Unsuccessful** count for Googlebot and BingBot in the crawler table stops rising. A blocked request also shows in **Security → Events** with the rule that blocked it.

### What to look at

- **Pages** in Search Console lists which pages are indexed and why any are not. Every address in the sitemap should be indexed, with no soft 404s.
- **Performance** in Search Console, and **Search Performance** in Bing, list the searches that showed the site and the clicks from each. The first data appears after a few days, and a fair picture takes two to four weeks.

## One-time setup

1. Create the database and copy the `database_id` it prints into `wrangler.toml`:
   ```bash
   bunx wrangler d1 create interactivespark-stats
   ```
2. Create the tables:
   ```bash
   bunx wrangler d1 migrations apply interactivespark-stats --remote
   ```
3. Deploy with `bun run deploy`.
4. In the dashboard, turn on Web Analytics under Workers & Pages → interactivespark → Metrics.
5. Add a rate limiting rule. Open the interactivespark.com domain (not Workers & Pages), go to Security → Security rules, and choose Create rule → Rate limiting rules. Match **URI Path** starts with `/api/`, count by **IP**, and block above 5 requests per 10 seconds. The rule covers the contact endpoint as well, because junk requests to either endpoint spend the same daily allowance of Functions requests. The free plan allows one such rule, matches on the path only, and fixes both the counting period and the block at 10 seconds. The two endpoints share one count per address. A visitor's browser sends a batch every few minutes at most, and sending a message is one request, so the limit never touches real visits. To check the rule, send eight quick requests with `curl -X POST https://interactivespark.com/api/contact`: the first five are answered 403 by the endpoint, and the rest 429 by the rule.
6. Optionally, turn on Bot Fight Mode under Security → Bots.

## Testing locally

```bash
bun run build
bunx wrangler d1 migrations apply interactivespark-stats --local
bunx wrangler pages dev dist
```

Open the printed address with `?analytics`, interact, then switch tabs to send the batch. `bun run stats --local` shows what arrived.

## Adding an event

1. Add a member to `AnalyticsEventName` in `src/types/Analytics.ts`.
2. Add a variant to `analyticsEventSchema` in `src/analytics/eventSchema.ts`, using only the `item`, `detail`, `value` and `count` fields it needs. Only the server fills the `label` column.
3. Call `analytics.track(...)` where it happens. In the frame loop, only call it when something has actually happened, never every frame.
4. Add the event to the table above and, if it is worth a summary, a query to `scripts/stats.mjs`.

A new column needs a new migration file in `migrations/`, applied with `wrangler d1 migrations apply`.

---

[← Back to the documentation](../README.md)
