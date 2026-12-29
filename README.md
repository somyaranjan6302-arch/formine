# One Little Secret

A mobile birthday gift with one private share link and an envelope protected by a passcode.

## Run on Windows

Use Node.js 24 or newer. In PowerShell, open this folder and run:

```powershell
$env:ADMIN_PASSWORD = 'replace-with-your-own-long-password'
node server.mjs
```

Open http://127.0.0.1:3000/setup and sign in. The password must contain at least 12 characters. Set up the gift by choosing an envelope passcode date, uploading up to six photos (one per slot), adding a letter, and uploading music (required). Save, then use **Preview all screens** to try the full sequence or **Preview ending** to check the photos and letter. The guest link opens the envelope immediately; she enters the passcode date to access the gift. The preview layout adapts to phone screens.

## Share across phones

The local URL is for previews on this computer. To share the gift, run the same app on a Node.js host or a Docker host with HTTPS and a persistent disk. Configure these environment variables on the host:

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

Cloudflare Pages/Workers cannot run this server as-is: it uses Node.js SQLite and a persistent local directory. Using those products would require replacing the server's storage/backend. Avoid uploading **.birthday-data** to a public repository.
