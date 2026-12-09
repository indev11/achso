# Achso sync and feedback server

A tiny Cloudflare Worker with a D1 database. It does two jobs:

1. **Sync between devices.** Each device locks the learner's name, picture, study settings and progress with a key that never leaves the device, and uploads only the locked copy. The server cannot read it. The key is the only credential: no account, no email.
2. **Feedback.** The in-app form posts bug reports and ideas here. They are saved in the database and posted to a private Discord channel.

Everything works on the free Cloudflare plan. The app works fully without this server; if it is down, sync waits and retries.

## How sync works

- `id = SHA-256("lrq-sync-id:" + key)` finds your copy. The AES-GCM key is `SHA-256("lrq-sync-enc:" + key)`. The key itself is 130 random bits (26 letters and digits) made on your device.
- Progress only ever goes up (counts, passed units, pages read, stars), so two devices merge by taking the larger value. Nothing is lost and the result is the same whichever device syncs first.
- Name, picture and each study setting carry the time they were changed; the newest change wins. A device that joins takes what is already online. Theme, text size, unfinished sessions and your own books are not synced.
- `PUT` carries `baseRev`. If another device wrote first the server answers `409`, and the app pulls, merges and tries again.
- Limits: 1.5 MB per copy. Feedback: 5 reports an hour per connection.

| Route | What it does |
|---|---|
| `GET /v1/sync/:id` | the locked copy and its revision, or 404 |
| `PUT /v1/sync/:id` | `{ baseRev, blob }`, `409` if stale |
| `DELETE /v1/sync/:id` | delete the copy |
| `POST /v1/feedback` | `{ kind: "bug" or "idea", message, contact?, version, platform }` |

## Deploy it (once, about 10 minutes)

You need Node 20 or newer and a free [Cloudflare account](https://dash.cloudflare.com/sign-up).

```powershell
cd server
npm install
npx wrangler login                 # opens your browser: sign in and allow
npx wrangler d1 create lrq-sync    # prints a database_id
```

Paste that `database_id` into `wrangler.toml`, then:

```powershell
npm run db:init                    # creates the tables
npx wrangler secret put DISCORD_WEBHOOK_URL   # paste the Discord webhook URL (see below)
npm run deploy                     # prints https://lrq-sync.<your-name>.workers.dev
```

**Discord webhook:** in your Discord server, open Server Settings, Integrations, Webhooks, New Webhook, choose a private channel, copy the URL.

**Tell the app where the server is:** set `VITE_SYNC_URL` to the Worker URL at build time. For the website and the releases, add a repository variable named `SYNC_URL` (GitHub repo Settings, Secrets and variables, Actions, Variables). The workflows read it. For local runs put `VITE_SYNC_URL=https://...` in a `.env` file.

Check it: open `https://lrq-sync.<your-name>.workers.dev/v1/health`. It should answer `{"ok":true,"app":"lrq-sync"}`.

## Reading what people send

Reports arrive in your Discord channel with the version and platform. They are also stored in the `feedback` table:

```powershell
npx wrangler d1 execute lrq-sync --remote --command "SELECT datetime(created/1000,'unixepoch') AS at, kind, message, contact, version FROM feedback ORDER BY id DESC LIMIT 20"
```

## Privacy

The server stores locked copies and feedback text. It never sees your key, your progress or your name. Feedback has no account behind it. A connection is only hashed, to limit abuse, and the hash is kept for the hour. To delete a copy, use "Delete the online copy" in the app.
