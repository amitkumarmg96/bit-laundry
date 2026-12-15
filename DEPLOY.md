# Putting your laundry site online — step by step

This guide covers two things:

- **Part 1** — change the default warden password and hostel code before other people use the site.
- **Part 2** — get your own public link (URL) that you can share with students.

---

## Part 1 — Change the default password and hostel code

The site starts with:

| What | Default |
| --- | --- |
| Warden ID | `WARDEN` |
| Warden password | `warden123` |
| Hostel code (needed to sign up) | `BIT2026` |

Change the password and code **before** sharing the link, otherwise anyone who reads this file can log in as the warden.

### On your own laptop

Stop the server, then start it with the values you want (PowerShell):

```powershell
$env:WARDEN_PASSWORD = "my-long-warden-password"
$env:HOSTEL_CODE = "BIT-LAUNDRY-2026"
node server.js
```

### On Render / Railway

1. Open your service → **Environment** (Railway: **Variables**).
2. Add:
   - `WARDEN_PASSWORD` — your new warden password
   - `HOSTEL_CODE` — the code you will tell students
   - `TZ` — `Asia/Kolkata` (so dates and slot times match hostel time, not UTC)
3. Optional quota settings:
   - `WEEKLY_LIMIT` — washes per student per week (default `3`)
   - `DAILY_LIMIT` — washes per student per day (default `1`, which also stops anyone booking both machines at the same time)
4. Save. The service restarts automatically.

> The warden password is only read when the warden account is created. If you already have a `data.json`, delete it once (see the last section) so the new password is used.

To start the server with these values every time on Windows, put the two `$env:` lines inside `start.bat` before the `node server.js` line.

---

## Part 2 — Get your own public link

Your site needs the Node server to run (it stores bookings in `data.json`), so a plain "static" host is not enough. Pick one of these routes.

| Route | Cost | Link stays same? | Always online? | Best for |
| --- | --- | --- | --- | --- |
| A. Cloudflare quick tunnel | Free | No (new link each run) | Only while your PC is on | Testing with friends today |
| B. Render | Free | Yes | Sleeps when idle | A free demo link |
| C. Railway + volume | ~$5/month | Yes | Yes | Real daily use |
| D. Own domain | Domain cost | Yes | Yes | A proper permanent address |

---

## Route A — Free public link in ~5 minutes (Cloudflare Tunnel)

This exposes the site running on your laptop to the internet without any port forwarding. The link works only while your laptop and the server are on.

### Steps

1. Install `cloudflared` (once). Open PowerShell and run:

   ```powershell
   winget install --id Cloudflare.cloudflared
   ```

   If `winget` is unavailable, download `cloudflared-windows-amd64.exe` from
   <https://github.com/cloudflare/cloudflared/releases> and keep it in a folder.

2. Start your laundry server as usual (double-click `start.bat`, or `node server.js`).

3. Open a **second** PowerShell window and run:

   ```powershell
   cloudflared tunnel --url http://localhost:3000
   ```

4. Wait a few seconds. It prints something like:

   ```
   https://funny-blue-cat.trycloudflare.com
   ```

   That is your public link. Share it.

### Good to know

- The link is random and **changes every time you restart** the tunnel.
- It stops working when you close the tunnel window or turn off the laptop.
- Free, no account needed.

---

## Route B — Free always-on hosting with Render

You get a stable address like `https://bit-laundry.onrender.com`.

### Step 1 — Put the code on GitHub

The project already lives at <https://github.com/amitkumarmg96/bit-laundry>. To do it again from scratch:

1. Create a free account at <https://github.com>.
2. Click **New repository**, name it `bit-laundry`, keep it **Public**.
3. Leave **Add a README**, **.gitignore** and **license** unticked, then click **Create repository**.
4. On the empty repo page click **uploading an existing file**.
5. Drag in everything inside your `laundry-booking` folder **except** `data.json`:
   - `server.js`, `package.json`, `render.yaml`, `start.bat`
   - `README.md`, `DEPLOY.md`, `LICENSE`, `.gitignore`
   - the whole `public`, `docs` and `presentation` folders
6. Click **Commit changes**.

> `data.json` holds test accounts and is excluded by `.gitignore`.

### Step 2 — Deploy on Render

**Easy way — let Render read `render.yaml`:**

1. Go to <https://render.com> and sign up with GitHub.
2. Click **New +** → **Blueprint**.
3. Pick the `bit-laundry` repository → **Connect**.
4. Render shows a service named `bit-laundry`; it asks for `WARDEN_PASSWORD` and `HOSTEL_CODE` — type your own values.
5. Click **Apply**. Wait for the log to say `BIT Hostel Laundry Slot Booking is running`.

**Manual way:**

1. Click **New +** → **Web Service** → choose `bit-laundry`.
2. Fill in:
   - **Name:** `bit-laundry` (this becomes part of the URL)
   - **Runtime:** `Node`
   - **Build Command:** leave empty
   - **Start Command:** `node server.js`
   - **Instance Type:** `Free`
3. Open **Environment** and add `WARDEN_PASSWORD` and `HOSTEL_CODE` with your own values.
4. Click **Create Web Service** and wait for the log to say `BIT Hostel Laundry Slot Booking is running`.
5. Your link appears at the top: `https://bit-laundry.onrender.com`.

### Important limitation

On the free plan the disk is temporary: **accounts and bookings reset whenever the service restarts or redeploys**, and the service sleeps after ~15 minutes of no visitors (the first visit then takes ~50 seconds to wake up). Fine for a demo — not ideal for real daily use. For real use, use Route C.

---

## Route C — Railway with a persistent disk (recommended for real use)

This keeps bookings permanently and stays online.

### Steps

1. Put the project on GitHub exactly as in Route B, Step 1.
2. Go to <https://railway.app> and sign in with GitHub.
3. Click **New Project** → **Deploy from GitHub repo** → pick `bit-laundry`.
4. Open the service → **Settings** → **Volumes** → **Add Volume**.
   - Mount path: `/data`
5. Open **Variables** and add:

   ```
   DATA_DIR=/data
   ```

6. Open **Settings** → **Networking** → **Generate Domain**. You get a link like
   `https://bit-laundry-production.up.railway.app`.
7. Done — bookings are now saved on the volume and survive restarts.

> Railway is not free forever, but it includes a small trial credit and then costs roughly $5/month. For a college project, Route B is usually enough.

---

## Route D — Use your own domain name

1. Buy a domain (Cloudflare Registrar, Namecheap, GoDaddy — roughly ₹700–1,200/year).
2. **If hosted on Render/Railway:**
   - Open your service → **Settings** → **Custom Domain** → add `laundry.yourdomain.com`.
   - The host shows a **CNAME** target. Log in to your domain registrar and add that CNAME record.
   - Wait a few minutes. HTTPS is issued automatically.
3. **If running on your own laptop** (Route A), you can make the tunnel permanent with a named tunnel:
   ```powershell
   cloudflared tunnel login
   cloudflared tunnel create laundry
   cloudflared tunnel route dns laundry laundry.yourdomain.com
   cloudflared tunnel run --url http://localhost:3000 laundry
   ```
   Then install it as a Windows service so it starts automatically.

---

## Bonus — Use it only on campus Wi-Fi (no internet needed)

If the laundry is used only inside the campus network, you don't need hosting at all:

1. Run `start.bat` on a laptop or lab PC that stays on.
2. The server prints a **Network** address, e.g. `http://192.168.0.3:3000`.
3. Share that address. Anyone on the same Wi-Fi can book.
4. If Windows Firewall asks, click **Allow access**.

Free, private, and fast — but it only works on that network.

---

## Clearing test data / resetting accounts

1. Stop the server (close its window / Ctrl + C).
2. Delete `laundry-booking/data.json`.
3. Start the server again — a clean `data.json` is created with only the warden account.

On Render/Railway, deleting `data.json` is not enough if the service restarts — redeploy or use the persistent volume's file browser.

---

## Security note

- Every booking action needs a login. Accounts are protected with `scrypt`-hashed passwords, and sessions use HttpOnly cookies.
- Students can only cancel **their own** booking, and must re-enter their password. Wardens can edit or delete any booking.
- Sign-up needs the hostel code, so people outside the hostel cannot create an account. Treat that code as semi-public: students will share it. The real gatekeeper is the warden password.
- Change `WARDEN_PASSWORD` before sharing the link (Part 1).
- Over the internet, use HTTPS (Render/Railway give you HTTPS automatically). Cookies are marked `SameSite=Lax` but not `Secure`, so run behind HTTPS in production.
- This is a college project, not a bank: the JSON store keeps everything in one file and there is no email verification or password reset. For a bigger deployment, move to a real database and add rate limiting.

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `EADDRINUSE` / port busy | The server automatically tries 3001, 3002… check the console for the actual port. |
| Link opens but shows "Not found" | Make sure the `public` folder was uploaded next to `server.js`. |
| Bookings disappear after a restart | You are on a host without a disk (Route B). Use Route C, or accept the reset. |
| Others on Wi-Fi can't connect | Allow Node through Windows Firewall, and confirm you shared the `Network:` address, not `localhost`. |
| Render is slow on first visit | Free instances sleep. Open the link once to wake it. |
