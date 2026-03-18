# DropMail — Disposable Email
**Built by Co3er Development · Powered by Axilon Mail API**

---

## File Structure

```
dropmail/
├── index.html    — Main page (hero, inbox, features, FAQ)
├── styles.css    — Full Co3er theme styles
├── main.js       — All JS: loader, cursor, particles, API, inbox
├── 404.html      — 404 error page
├── 403.html      — 403 error page
├── vercel.json   — Vercel deployment config
└── README.md
```

## Deploy to Vercel

```bash
npx vercel --prod
```
Or drag the folder into vercel.com/new.

## API

Uses **Axilon Mail API** (`https://mail.axilon.app`):

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/email/generate` | Generate new temp email |
| `GET`  | `/api/email/inbox/:email` | Fetch inbox messages |

API key is set in `main.js` under `API_KEY`.

## Features

- Animated boot loader
- Dark/light theme toggle (persists via localStorage)
- Custom cursor with teal trail
- Animated grain noise + scanlines overlay
- Connected-dot particle canvas in hero
- Typewriter terminal animation
- Auto-refresh inbox every 8 seconds
- Expiry countdown timer
- HTML email viewer (iframe sandboxed)
- QR code generation
- Copy to clipboard
- Scroll reveal animations
- Fully responsive

---

Made by [Co3er Development](https://discord.gg/co3er)
