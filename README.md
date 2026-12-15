# BIT Laundry Slot Booking System

A live slot-booking website for the **Bangalore Institute of Technology** hostel laundry room — **2 machines**, **7:00 AM – 10:00 PM**, hourly slots, a real-time queue that shows who is washing now and who is next, and a login so only hostel students can use it.

**Live demo:** https://bit-laundry.onrender.com

![Login screen](docs/intro.jpg)
![Live machines, queue and schedule](docs/schedule.jpg)

## Why it exists

The laundry room had no way to know whether a machine was free. Students walked down with a full basket and came back because both machines were running. This project gives everyone a shared live view, a fair waitlist, and a notification when their slot is about to start.

## Features

- **Student accounts** — sign up with name, USN, room and the hostel code; log in with USN + password
- **Live machine status** — "Washing now: … until 8:00 PM" with a countdown, or "Available now"
- **Who is next** — every machine shows the current wash, the next booking, and the waitlist
- **Timetable** for both machines, side by side, for the next 7 days
- **One-tap booking** — pick any free slot; no name typing needed
- **Fair-use quota** — 3 washes per student per week (Mon–Sun) and 1 per day, so nobody can grab both machines or hog the week
- **Automatic waitlist** — join a booked slot; if the owner cancels (or a warden frees it), the first person in line is promoted automatically — skipping anyone who has already used their quota
- **Password-protected cancellation** — a student must re-enter their account password to cancel their own booking
- **Warden controls** — the warden can move a booking to another machine/time or delete it (for example when a student is temporarily unavailable)
- **Slot alerts** — an in-app banner plus an optional browser notification 15 minutes before your wash and when your slot starts
- **Self-refreshing** — the page syncs every 10 seconds, plus a manual refresh
- **Animated entry** — a washing-machine porthole and drifting grid greet you on load
- **Mobile-first** — the timetable collapses into cards on phones
- **No dependencies** — the whole server is plain Node.js

## Booking rules

| Rule | What it means |
| --- | --- |
| 1 hour per slot | Two machines, so two students can wash at once |
| 3 washes per week | Each student gets `WEEKLY_LIMIT` bookings per calendar week (Mon–Sun) |
| 1 wash per day | No booking two slots on the same day, and never two machines at the same time |
| Cancel with password | Only the owner can cancel, and must re-enter their password |
| Waitlist auto-promotes | A cancellation gives the slot to the first eligible person in line |
| Warden can step in | The warden may move or delete a booking when a student is unavailable |

The quota is enforced on the server, so it cannot be bypassed with browser tricks. A student who is over quota is skipped when the waitlist is promoted, and cancellations give the slot back.

## Accounts

The first time the server runs it creates one warden account and five demo students, so you can show several people logged in at once:

| Role | ID | Password | Name / room |
| --- | --- | --- | --- |
| Warden | `WARDEN` | `warden123` | Hostel Warden |
| Student 1 | `1BI23CS001` | `secret123` | Amit Kumar · A-204 |
| Student 2 | `1BI23CS002` | `riya1234` | Riya Sharma · B-101 |
| Student 3 | `1BI23CS003` | `karan1234` | Karan Mehta · A-112 |
| Student 4 | `1BI23CS004` | `sneha1234` | Sneha Rao · C-305 |
| Student 5 | `1BI23CS005` | `arjun1234` | Arjun Nair · B-210 |
| Hostel code (for student sign-up) | — | `BIT2026` | — |

> Change these before sharing the link. See [Configuration](#configuration).
>
> Demo students are recreated automatically whenever the data file is empty, so the live demo always has accounts to log in with. Set `DEMO_STUDENT=0` to turn this off.

Wardens can log in through the same form and get the extra **Warden controls** section at the bottom of the page.

![Warden controls](docs/warden.jpg)

## Tech stack

| Layer | Choice |
| --- | --- |
| Front end | HTML, CSS, vanilla JavaScript (no framework, no build step) |
| Back end | Node.js `http` module — zero dependencies |
| Auth | `scrypt` password hashing + HttpOnly session cookies |
| Storage | JSON file (`data.json`) |
| Deployment | Render (Node web service) |

## Run it locally

Requirements: [Node.js](https://nodejs.org) 18 or newer.

```bash
cd laundry-booking
npm start
```

Open <http://localhost:3000>.

On Windows you can also double-click **`start.bat`** — it starts the server and opens the browser.

The server prints a **Network** address (for example `http://192.168.0.3:3000`). Anyone on the same Wi-Fi can use that address.

## How it works

```
Browser (public/)  ──HTTP + session cookie──▶  Node server (server.js)  ──▶  data.json
        ▲                                              │
        └───────────── JSON state ─────────────────────┘
```

- `GET /api/state?date=YYYY-MM-DD` returns both machines, every slot, the waitlists and the signed-in user.
- Actions: `POST /api/signup`, `/api/login`, `/api/logout`, `/api/book`, `/api/join-queue`,
  `/api/cancel`, `/api/leave-queue`, `/api/admin/move`, `/api/admin/delete`.
- Slot status is computed on the server from the current time: `free`, `booked`, `active`, or `past`.
- When a booking is cancelled, the first eligible waitlist entry is promoted to the freed slot in the same request.
- The quota is checked on every book, waitlist join and promotion, so a student can never end up with two washes in a day or more than three in a week.
- Bookings open 7 days ahead; old records are pruned automatically.

## Project structure

```
laundry-booking/
├── server.js            # Node server, auth, JSON API (no dependencies)
├── public/
│   ├── index.html       # Login screen + app shell
│   ├── styles.css       # Styling, animations, responsive layout
│   └── app.js           # Auth, rendering, booking flow, alerts, polling
├── docs/                # Screenshots for this README
├── presentation/        # Beginner-friendly PPT (and the script that builds it)
├── render.yaml          # One-click Render blueprint
├── data.json            # Created at runtime (not committed)
├── start.bat            # Windows one-click start
├── DEPLOY.md            # Step-by-step hosting guide
└── README.md
```

## Configuration

All settings are optional environment variables:

| Variable | Default | What it does |
| --- | --- | --- |
| `PORT` | `3000` | Port the server listens on |
| `DATA_DIR` | project folder | Where `data.json` is stored (use a mounted disk in production) |
| `HOSTEL_CODE` | `BIT2026` | Code a student must enter to create an account |
| `WARDEN_PASSWORD` | `warden123` | Password for the `WARDEN` account (first run only) |
| `DEMO_STUDENT` | on | Set to `0` to skip the demo student account |
| `DEMO_USN` / `DEMO_PASSWORD` | `1BI23CS001` / `secret123` | Credentials of the demo student |
| `WEEKLY_LIMIT` | `3` | Washes allowed per student per calendar week |
| `DAILY_LIMIT` | `1` | Washes allowed per student per day (keep at 1 so nobody books both machines at once) |
| `TZ` | system | Server timezone — set to `Asia/Kolkata` on hosts that default to UTC |

```powershell
# PowerShell example
$env:WARDEN_PASSWORD = "a-long-warden-password"
$env:HOSTEL_CODE = "BIT-LAUNDRY-2026"
node server.js
```

> `WARDEN_PASSWORD` is used only when the warden account is first created. If `data.json` already exists, delete it to reset the warden password.

## Presentation

A 13-slide, beginner-friendly deck lives at **`presentation/BIT-Laundry-Slot-Booking.pptx`**. It covers the problem, the rules, the login/roles, a simple architecture diagram and the roadmap, with speaker notes on every slide.

To rebuild it after editing the text:

```powershell
python -m pip install python-pptx
python presentation/build_ppt.py
```

## Deployment

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/amitkumarmg96/bit-laundry)

See **[DEPLOY.md](DEPLOY.md)** for the full walkthrough (Render, Railway, Cloudflare Tunnel, custom domain). The included `render.yaml` sets up the web service; you only type the warden password and hostel code.

> On Render's free plan the disk is temporary, so accounts and bookings reset when the service restarts. Use a persistent volume for production use.

## License

MIT — see [LICENSE](LICENSE).
