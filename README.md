# One Little Secret

A mobile birthday gift with one private share link and an envelope protected by a passcode.

## Run on Windows

Use Node.js 24 or newer. In PowerShell, open this folder and run:

```powershell
$env:ADMIN_PASSWORD = 'replace-with-your-own-long-password'
node server.mjs
```

Open http://127.0.0.1:3000/setup and sign in. In this configured gift, photos and the main music are fixed in private media storage, and only the birthday letter is editable. If candle music has not been saved yet, Setup allows a one-time upload; that track then plays automatically on the birthday wish screen. After the passcode is entered, finale photos and music preload during the rest of the experience; the finale button becomes available as soon as the photos are ready while music continues loading in the background. Cloudflare streams the media and lets the browser privately cache its immutable media URLs. Use **Preview all screens** to try the full sequence or **Preview ending** to check the photos and letter. The guest link opens the envelope immediately; she enters the passcode date to access the gift. The preview layout adapts to phone screens.

## Deploy to Cloudflare

The Cloudflare Worker uses free D1 for gift settings and free Workers KV for photos and music, avoiding R2 billing setup. Cloudflare storage starts empty: enter your letter, envelope passcode, and other settings in the hosted **/setup** page. The built-in questions are part of the app. Do not upload **.birthday-data** or put private gift data in the public GitHub repository.

Use Node.js 24 or newer. From this folder, install dependencies and authenticate Wrangler:

```powershell
npm install
npx wrangler login
```

Create the D1 database:

```powershell
npx wrangler d1 create one-little-secret
```

Copy the `database_id` from the D1 command into the D1 entry in **wrangler.jsonc**. Create a KV namespace for media:

```powershell
npx wrangler kv namespace create one-little-secret-media
```

Copy the returned namespace ID into the **MEDIA** entry under `kv_namespaces` in **wrangler.jsonc**. Then apply the schema:

```powershell
npx wrangler d1 migrations apply one-little-secret --remote
```

Set three secrets before deploying: **ADMIN_PASSWORD** (a private setup password of at least 12 characters), **COOKIE_SECRET** (at least 32 random characters), and **SHARE_TOKEN** (exactly 48 lowercase hexadecimal characters). Keep these values private; use Wrangler's secret prompts or the Cloudflare dashboard rather than committing them. Finally run:

```powershell
npx wrangler deploy
```

The deploy output includes the public `workers.dev` address. Open its **/setup** page, sign in with **ADMIN_PASSWORD**, configure the gift, and copy **Your share link**. There is no countdown; the envelope opens whenever the recipient visits and enters the passcode. The recipient needs both the share link and passcode date.

The first hosted gift is configured separately from the local **.birthday-data** store. KV stores individual files; D1 stores the gift settings and media references. KV's free plan has a 25 MiB maximum per value and 1,000 writes per day; photos are limited to 5.9 MB and each music track to 20 MB per upload.

## Deploy the Node server

The local URL is for previews on this computer. To share the gift using the Node server, run it on a Node.js host or Docker host with HTTPS and a persistent disk. Configure these environment variables on the host:

| Variable | Value |
| --- | --- |
| ADMIN_PASSWORD | Your private setup password |
| NODE_ENV | production |
| DATA_DIR | A writable directory on the persistent disk |
| PORT | The port your host routes to, default 3000 |

Run **node server.mjs**, or deploy with the included Dockerfile and mount the persistent disk at **/data**. Run a single app instance against that disk. Open **/setup** on the HTTPS domain, save your gift, preview it, and copy **Your share link** from that domain. The recipient needs both the link and the envelope passcode date. Keep them between the two of you.

To move the configured gift from your computer, stop the server and copy the contents of **.birthday-data** into the production data directory. Keep the SQLite database and its associated data together. Keep the data directory out of public file hosting and version control.

### Render deployment

The included Dockerfile can be deployed as a Render Web Service. Push the app files to a private repository without **.birthday-data**, create a Docker Web Service from that repository, and attach a persistent disk mounted at **/data**. Set **ADMIN_PASSWORD** to a private password of at least 12 characters; the Dockerfile already sets **NODE_ENV=production** and **DATA_DIR=/data**. Render persistent disks require a paid service. After deployment, open **/setup** on the HTTPS address and configure the gift there. See Render's [Docker deployment](https://render.com/docs/docker) and [persistent disk](https://render.com/docs/disks) guides.

