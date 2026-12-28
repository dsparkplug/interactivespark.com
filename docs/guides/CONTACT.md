# Contact Form

The `/contact` page lets a visitor send Dave a message without either side showing an email address. It is free: Cloudflare Turnstile and D1 are free on Cloudflare's plan, and the email alerts use Google Apps Script, which comes with Dave's Workspace account.

| Part | Where |
|---|---|
| The page and form | `src/pages/ContactPage.tsx`, with the widget in `src/contact/TurnstileWidget.tsx` |
| Rules shared by the page and the server | `src/contact/contactSchema.ts` and `src/contact/contactLimits.ts` |
| The endpoint | `functions/api/contact.ts`, which calls `server/contact/handleContact.ts` |
| Code shared with the analytics endpoint | `server/db/` for the D1 types, `meta` counters and visitor hash, `server/http/request.ts` for the request checks, and `server/daily/rollUp.ts` for the daily roll-up, which calls `forgetContactBefore` in `server/contact/retention.ts` |
| Messages and the alert switch | The `contact_messages` and `contact_settings` tables in the `interactivespark-stats` D1 database |
| The email alert | `scripts/apps-script/contact-alert.gs`, deployed in Google Apps Script |
| Reading messages | `bun run messages` |

The page checks each field with the same zod schema the endpoint uses, so the two always agree on what is acceptable. A field is checked once the visitor leaves it with something in it, and after that on every change, so its error appears or clears as they edit. Tabbing past an empty field shows nothing. Pressing Send checks every field and moves focus to the first one with a problem, so a screen reader announces its error. Each error replaces the field's hint and is linked to the field with `aria-describedby` and `aria-invalid`.

Never put Dave's email address in the repository, the site or the Cloudflare settings. The alert script sends from and to the Google account that deploys it, so the address is never needed anywhere else.

## Keeping bots out

No public form can be completely bot proof, because a person paid to fill in forms passes every automated check. The endpoint therefore aims to stop every automated script, and to cap whatever gets through. It checks each message in this order, cheapest first:

1. **Where it came from.** The request must be sent to interactivespark.com (or a local server) from the site's own page. The checks are shared with the analytics endpoint in `server/http/request.ts`.
2. **Its shape.** The body must be at most 16 KB, enough for every field at its longest in any script, and match the shared schema exactly. The message must be 10 to 2,000 characters with at most 2 links and no control characters other than newline and tab, and the reply address must be empty or a valid address.
3. **The honeypot.** The form has a `website` field hidden from people. A message that fills it in is answered as sent and stored nowhere, so the bot learns nothing.
4. **Turnstile.** The endpoint checks the widget's token with Cloudflare. It must pass, and it must name the site's hostname and the `contact` action. Tokens last five minutes and work once.
5. **Per-visitor limit.** At most 3 messages a day from one IPv4 address, or from one IPv6 /64 network, since an IPv6 host can change the rest of its address freely. The count is kept under the visitor count's daily-salted hash of the address, so the address itself is never stored. The browser name is left out of this hash, so changing browser does not reset the count.
6. **Site-wide limit.** At most 20 stored messages a day. The endpoint reads this count before it reserves the visitor's, so an attempt on a closed day does not use up the visitor's 3. The visitor's count is still reserved before the site-wide one, so one visitor's retries cannot use up the site-wide count.

Both limits count per UTC day and reset at midnight UTC, which is mid-morning in Canberra. When a limit is reached, the page says so without claiming what this visitor did, since an address can be shared, and gives the reset time in the visitor's own time zone, worked out in the browser.

The free plan's only rate limiting rule matches every path under `/api/` (see step 5 of the [analytics setup](ANALYTICS.md#one-time-setup)). It blocks an address that sends more than 5 requests to either endpoint in 10 seconds, which protects the shared daily allowance of Functions requests. It cannot count messages per day, so the limits above are counted in D1. The counters live in the `meta` table under per-day keys, and the daily roll-up deletes earlier days' counters. Requests sent to the project's `pages.dev` addresses are outside the rule. The endpoint refuses them, but each one still uses a Functions request.

The endpoint answers with a JSON `outcome` (see `ContactOutcome` in `src/types/Contact.ts`), and the page shows a message for each one. When Turnstile cannot be reached, the secret is missing or wrong, or Turnstile reports a fault of its own, the answer is "unavailable" rather than "refused", and the Function logs the reason, so a visitor is never told they failed a check they did not get to take. Only Turnstile's three error codes about the visitor's token (`missing-input-response`, `invalid-input-response` and `timeout-or-duplicate`) count as a failed check. A message sent from anywhere but the site's own contact page, such as a `pages.dev` preview, is answered "wrong-site", which says so rather than mentioning the check.

## Email alerts

When a message is stored and alerts are on, the endpoint posts it, with a shared secret, to the Apps Script web app. The script emails it to the account that deployed it, with the visitor's address as `Reply-To` if they gave one. Replying reveals Dave's address to that visitor.

The alert is sent in the background, after the message is stored. A failed alert is only logged. Alerts are capped at 10 a day, separately from the switch, so a flood can never fill the inbox.

The Apps Script web app answers a POST with a redirect to its output. `fetch` follows it, and the endpoint treats the alert as sent only when the script answers `sent`. A wrong secret or a broken script therefore shows in the Function's logs.

### Switching alerts on and off

```bash
bun run messages alerts on
bun run messages alerts off
```

The switch is a row in `contact_settings`, so a change takes effect at once, with no deployment. Alerts start off. They are also skipped while `ALERT_URL` or `ALERT_SECRET` is missing.

## Reading messages

| Command | Effect |
|---|---|
| `bun run messages` | Lists unread messages, then shows whether alerts are on |
| `bun run messages --all` | Lists every message |
| `bun run messages read <number>` | Marks a message as read |
| `bun run messages delete <number>` | Deletes a message |

Add `--local` to any of them for the database that `wrangler pages dev` uses. `bun run stats` also shows the number of unread messages.

A message is kept until it is deleted. Once read, it is deleted automatically by the daily roll-up a year after it was sent. The privacy page describes this, so keep it in step with any change.

## One-off setup

The endpoint answers "unavailable" until step 2 is done.

1. **Turnstile widget.** Done. The widget is set up in the Cloudflare dashboard under Turnstile, for the hostname `interactivespark.com` in **Managed** mode. Its site key is `turnstileSiteKey` in `src/content/contact.ts`. The site key is public, so it belongs in the code.
2. **Turnstile secret.** In Workers & Pages → interactivespark → Settings → Variables and Secrets, add the widget's secret key as a secret named `TURNSTILE_SECRET`.
3. **Database tables.**
   ```bash
   bunx wrangler d1 migrations apply interactivespark-stats --remote
   ```
4. **Deploy** with `bun run deploy`, and send a test message from the live site. `bun run messages` should list it.
5. **Alert script.**
   1. Sign in to script.google.com with the Workspace account that should receive the alerts, and create a new project.
   2. Replace its code with `scripts/apps-script/contact-alert.gs`.
   3. Under Project Settings → Script Properties, add `ALERT_SECRET` with a long random value. One way to make one is `bun -e "console.log(crypto.randomUUID() + crypto.randomUUID())"`.
   4. Choose Deploy → New deployment → Web app. Execute as **Me**, with access for **Anyone**. Approve the request to send email as you, and copy the web app URL.
   5. Open the web app URL in a private browser window, where you are not signed in to Google. It should say "Script function not found: doGet", which shows that the site can reach it. If it says "You need access" instead, make another new deployment and use its URL. An existing deployment can stay locked even though it says Anyone.
   6. If Anyone is not offered, or a new deployment is still locked, check the Workspace setting in the Google Admin console under Apps → Google Workspace → Drive and Docs → Sharing settings. Sharing outside the organisation must be on, with published web content allowed to be visible to anyone with the link.
6. **Alert secrets.** Add `ALERT_URL` (the web app URL) and `ALERT_SECRET` (the same value as the Script Property) as Pages secrets, then deploy again so the Function sees them.
7. **Test the alert.** Run `bun run messages alerts on`, send another message from the live site, and check that the email arrives.

If the email does not arrive, test the script directly from PowerShell, with the web app URL in place of `URL`:

```powershell
Invoke-RestMethod -Method Post -Uri "URL" -ContentType "application/json" -Body '{"secret":"wrong","message":"test"}'
```

| It prints | Meaning |
|---|---|
| `refused` | The script is reachable. Run it again with the real secret: `sent` and an email mean the script works, so `ALERT_URL` or `ALERT_SECRET` in Cloudflare is wrong. Enter both again, then deploy. |
| A Google "You need access" page | The deployment is locked. See step 5. |

Each address can send 3 messages a day, which testing soon uses up. To test again the same day, delete that day's `contact-sender:` row from the `meta` table.

After changing the script's code, deploy it as a new version of the same deployment (Deploy → Manage deployments → Edit), so the web app URL stays the same.

## Testing locally

```bash
bun run build
bunx wrangler d1 migrations apply interactivespark-stats --local
bunx wrangler pages dev dist
```

Create `.dev.vars` in the project root, which git ignores, with Cloudflare's test secret that always passes:

```
TURNSTILE_SECRET=1x0000000000000000000000000000000AA
```

On localhost, or any `.localhost` name, the page uses Cloudflare's matching test site key, so the widget shows "For testing only" and always passes. The endpoint skips the hostname and action checks for local requests, because the test keys do not return real values for them. `bun run messages --local` lists what arrived. Leave `ALERT_URL` out of `.dev.vars` unless you want local messages emailed.

The unit tests stub Turnstile and the alert script, and the end-to-end test stands in a script for Turnstile's, so no test contacts Cloudflare or Google.
