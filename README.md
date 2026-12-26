# COID AI

A free AI assistant with two modes. **Chat** answers questions, with replies streamed as they are written. **Code** builds a small React app from a sentence: an agent plans it, writes the files, checks them and shows the app running in a live preview.

Live at https://coidai.vercel.app

## How it is built

- Next.js 15 (app router), React 18, Tailwind CSS
- Convex for saved chats, projects and the daily allowance
- Google sign-in on Google's own page, with no pop-up window; the server checks the answer and sets its own signed session cookie
- Models: Groq, Cloudflare Workers AI and Google Gemini, tried in order. When one is busy or out of free requests, the next takes over
- Sandpack for the live preview in Code mode

| Folder | What is in it |
|---|---|
| `app/` | Pages and API routes (`/api/chat`, `/api/agent`, `/api/session`, `/api/config`, `/api/convex-token`) |
| `components/` | The app shell, Chat, Code and the public pages |
| `lib/agent/` | The Code mode agent: its loop, tools, checks and model connections |
| `lib/chat/` | Chat streaming with fallback between models |
| `lib/models.mjs` | The list of models and the order they are tried in |
| `lib/limits.mjs` | The daily allowance |
| `lib/google.mjs` | Google sign-in: the address to send people to, and the check of what Google sends back |
| `lib/desktop.mjs` | Where the desktop app installers are kept, for the download page (`/desktop`) |
| `lib/client/analytics.mjs` | Google Analytics, loaded only after a visitor presses Accept, and only inside the empty hidden page `public/visits.html`. Off everywhere but the live site |
| `data/privacy.mjs` | The text of the privacy page. Change it together with what the site stores or sends |
| `lib/data/`, `convex/` | Database functions. Every one checks who is signed in |
| `tests/` | `npm test` |

## Settings (server only)

None of these may start with `NEXT_PUBLIC_`: they are secrets.

| Name | What it is |
|---|---|
| `GEMINI_API_KEY` | Google Gemini key |
| `GROQ_API_KEY` | Groq key |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Cloudflare Workers AI |
| `SESSION_SECRET` | A long random text that signs the sign-in cookie |
| `CONVEX_AUTH_PRIVATE_KEY` | Signs the passes the database accepts. Make it with `node scripts/make-auth-keys.mjs` |
| `DAILY_CHAT_LIMIT`, `DAILY_BUILD_LIMIT` | Optional. Default 30 and 5 |

Public settings: `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_GOOGLE_AUTH_CLIENT_ID_KEY`.

Optional settings for the download page (`/desktop`) of the desktop app, read on the server only:

| Name | What it is |
|---|---|
| `DESKTOP_WIN_URL` | Address of the Windows installer. Leave it out to use the built-in one, `https://downloads.coidcompany.com/coid-ai/COID-AI-Setup.exe` |
| `DESKTOP_MAC_URL` | Address of the Mac installer. Until it is set, the page says "coming soon" for Mac |
| `DESKTOP_LINUX_URL` | Address of the Linux installer. Until it is set, the page says "coming soon" for Linux |

Each must be an `https` address; anything else is ignored. The page never shows these addresses: its buttons link to `/desktop/windows`, `/desktop/mac` and `/desktop/linux` on this site, which send the visitor on to the file. The page is built ahead of time, so redeploy after changing one.

The Convex deployment needs one setting of its own, `AUTH_JWKS`, also printed by `scripts/make-auth-keys.mjs`. At least one model key must be set, and `SESSION_SECRET` is required on the live site. `.env.example` lists every name.

### The installer

The files are served by the web server at `downloads.coidcompany.com`, from `/var/www/downloads/coid-ai/`. For a new version, copy the file there under its own name, compare its checksum, then point the fixed name at it:

```bash
sha256sum COID-AI-Setup-0.2.0.exe
ln -sfn COID-AI-Setup-0.2.0.exe COID-AI-Setup.exe
curl -s https://downloads.coidcompany.com/coid-ai/COID-AI-Setup.exe | sha256sum   # must match the first line
```

Then write the new number in `latest.json` in the same folder, for example `{ "windows": "0.2.0" }`. The desktop app reads it once a day and tells people that a new version is ready, so change it only after the installer's link works. Open its address in a browser to check it: the web server hands out only the file types its settings name, and answers 404 for the rest.

The version before stays beside it: pointing the name back, and writing the earlier number in `latest.json`, undoes the change. Do not delete `latest.json`: apps that already read the new number would keep showing it.

## Deploy order

The website and the database functions must change together: this version calls functions the earlier one did not have, and no longer has the ones the earlier site calls.

1. Push the Convex functions to the deployment the new site will use, and set `AUTH_JWKS` there.
2. Set the server settings above on the host, with `NEXT_PUBLIC_CONVEX_URL` pointing at that deployment.
3. Deploy the website.
4. The desktop app links to `https://coidai.coidcompany.com/desktop` as its download page. That domain only sends visitors on to `coidai.vercel.app`. To run the site on it instead, first add it, without a slash at the end, to the "Authorised redirect URIs" of the Google sign-in client. Google sends people back to that address; `https://coidai.vercel.app` and `http://localhost:3000` are there already, so signing in works locally only on port 3000.

Never run `npx convex dev` or `npx convex deploy` in a folder whose `.env.local` names a deployment a live site is using, unless that site is being switched over in the same step.

## Run it

```bash
npm install
npm run dev
```

`/lab/chat` and `/lab/code` are test pages that work without signing in and keep their data in the browser. They are off in production.

## Check it

```bash
npm test
npm run build
node scripts/check-model.mjs gemini-flash   # can this model do Code mode?
node scripts/check-access.mjs               # sign-in checks, against a local test database only
```
