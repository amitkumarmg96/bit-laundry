'use strict';

/**
 * BIT Hostel Laundry Slot Booking — Node.js server (zero dependencies).
 *
 * Features
 *  - Student sign-up / login (hostel code required, so outsiders can't join)
 *  - Warden (admin) account that can edit/delete any booking
 *  - Students cancel their own booking only by re-entering their password
 *  - Live machine status, 1-hour slots, 7:00 AM – 10:00 PM, automatic waitlist
 *
 * Run:  node server.js          (or: node server.js --open)
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { exec } = require('child_process');

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : ROOT;
const DATA_FILE = path.join(DATA_DIR, 'data.json');
const BASE_PORT = Number(process.env.PORT) || 3000;
const OPEN_BROWSER = process.argv.includes('--open');

const MACHINES = [
  { id: 1, name: 'Machine 1', label: 'Left side washer · 8 kg' },
  { id: 2, name: 'Machine 2', label: 'Right side washer · 8 kg' }
];

const OPEN_HOUR = 7;
const CLOSE_HOUR = 22;
const BOOK_DAYS_AHEAD = 6;
const SESSION_DAYS = 7;

const HOSTEL_CODE = (process.env.HOSTEL_CODE || 'BIT2026').toUpperCase();
const WARDEN_ID = 'WARDEN';
const WARDEN_PASSWORD = process.env.WARDEN_PASSWORD || 'warden123';
const DEMO_STUDENT = process.env.DEMO_STUDENT !== '0';
const DEMO_USN = process.env.DEMO_USN || '1BI23CS001';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'secret123';

// Fair-use quota: nobody can hoard the machines.
const WEEKLY_LIMIT = Math.max(1, Number(process.env.WEEKLY_LIMIT) || 3);
const DAILY_LIMIT = Math.max(1, Number(process.env.DAILY_LIMIT) || 1);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

/* ------------------------------------------------------------------ */
/* Time helpers                                                        */
/* ------------------------------------------------------------------ */

const pad = (n) => String(n).padStart(2, '0');
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function parseDateKey(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function isValidDateKey(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
  const d = parseDateKey(s);
  return !Number.isNaN(d.getTime()) && dateKey(d) === s;
}

function fmtHour(h) {
  const suffix = h % 24 < 12 ? 'AM' : 'PM';
  const hh = h % 12 || 12;
  return `${hh}:00 ${suffix}`;
}

const SLOTS = [];
for (let h = OPEN_HOUR; h < CLOSE_HOUR; h++) {
  SLOTS.push({
    time: `${pad(h)}:00`,
    startMin: h * 60,
    endMin: (h + 1) * 60,
    label: `${fmtHour(h)} – ${fmtHour(h + 1)}`
  });
}
const SLOT_BY_TIME = new Map(SLOTS.map((s) => [s.time, s]));

const slotKey = (date, machine, time) => `${date}|${machine}|${time}`;

/* ------------------------------------------------------------------ */
/* Storage                                                             */
/* ------------------------------------------------------------------ */

let db = emptyDb();

function emptyDb() {
  return { users: {}, sessions: {}, bookings: {}, queues: {} };
}

function loadDb() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    db.users = parsed.users || {};
    db.sessions = parsed.sessions || {};
    db.bookings = parsed.bookings || {};
    db.queues = parsed.queues || {};
  } catch (err) {
    db = emptyDb();
  }
  prune();
  ensureWarden();
  ensureDemoStudents();
}

function prune() {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 7);
  const minKey = dateKey(cutoff);
  for (const key of Object.keys(db.bookings)) {
    if (key.slice(0, 10) < minKey) delete db.bookings[key];
  }
  for (const key of Object.keys(db.queues)) {
    if (key.slice(0, 10) < minKey || !db.queues[key].length) delete db.queues[key];
  }
  const now = Date.now();
  for (const token of Object.keys(db.sessions)) {
    if (!db.sessions[token] || db.sessions[token].exp < now) delete db.sessions[token];
  }
}

function saveDb() {
  const payload = JSON.stringify(db, null, 2);
  try {
    fs.writeFileSync(DATA_FILE, payload);
  } catch (err) {
    console.error('[laundry] could not save data:', err.message);
  }
}

/* ------------------------------------------------------------------ */
/* Passwords + sessions                                                */
/* ------------------------------------------------------------------ */

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  try {
    const [scheme, salt, hash] = String(stored).split('$');
    if (scheme !== 'scrypt' || !salt || !hash) return false;
    const calc = crypto.scryptSync(String(password), salt, 64);
    const known = Buffer.from(hash, 'hex');
    return calc.length === known.length && crypto.timingSafeEqual(calc, known);
  } catch (err) {
    return false;
  }
}

function ensureWarden() {
  const hasWarden = Object.values(db.users).some((u) => u.role === 'warden');
  if (hasWarden) return;
  const id = crypto.randomUUID();
  db.users[id] = {
    id,
    usn: WARDEN_ID,
    name: 'Hostel Warden',
    room: 'Warden Office',
    role: 'warden',
    pass: hashPassword(WARDEN_PASSWORD),
    at: Date.now()
  };
  saveDb();
}

/**
 * Ready-made student accounts so the live demo always has people to log in
 * with — even on hosts where the disk is wiped on every restart.
 * Disable all of them with DEMO_STUDENT=0.
 */
function demoStudents() {
  return [
    { usn: DEMO_USN, name: 'Amit Kumar', room: 'A-204', password: DEMO_PASSWORD },
    { usn: '1BI23CS002', name: 'Riya Sharma', room: 'B-101', password: 'riya1234' },
    { usn: '1BI23CS003', name: 'Karan Mehta', room: 'A-112', password: 'karan1234' },
    { usn: '1BI23CS004', name: 'Sneha Rao', room: 'C-305', password: 'sneha1234' },
    { usn: '1BI23CS005', name: 'Arjun Nair', room: 'B-210', password: 'arjun1234' }
  ];
}

function ensureDemoStudents() {
  if (!DEMO_STUDENT) return;
  let changed = false;

  for (const student of demoStudents()) {
    const exists = Object.values(db.users).some((u) => u.usn === student.usn);
    if (exists) continue;
    const id = crypto.randomUUID();
    db.users[id] = {
      id,
      usn: student.usn,
      name: student.name,
      room: student.room,
      role: 'student',
      pass: hashPassword(student.password),
      at: Date.now()
    };
    changed = true;
  }

  if (changed) saveDb();
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function currentUser(req) {
  const token = parseCookies(req).sid;
  if (!token) return null;
  const session = db.sessions[token];
  if (!session || session.exp < Date.now()) return null;
  return db.users[session.userId] || null;
}

function startSession(res, userId) {
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions[token] = { userId, exp: Date.now() + SESSION_DAYS * 864e5 };
  saveDb();
  res.setHeader('Set-Cookie', `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`);
}

function endSession(req, res) {
  const token = parseCookies(req).sid;
  if (token && db.sessions[token]) {
    delete db.sessions[token];
    saveDb();
  }
  res.setHeader('Set-Cookie', 'sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
}

function publicUser(u) {
  if (!u) return null;
  return { id: u.id, usn: u.usn, name: u.name, room: u.room, role: u.role };
}

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

function buildState(dateStr, user) {
  const now = new Date();
  const today = dateKey(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const isToday = dateStr === today;
  const isWarden = user && user.role === 'warden';

  const machines = MACHINES.map((machine) => {
    const slots = SLOTS.map((slot) => {
      const key = slotKey(dateStr, machine.id, slot.time);
      const booking = db.bookings[key] || null;
      const queue = db.queues[key] || [];

      let status = 'free';
      if (isToday && nowMin >= slot.endMin) status = 'past';
      else if (isToday && nowMin >= slot.startMin && nowMin < slot.endMin) status = booking ? 'active' : 'free';
      else if (booking) status = 'booked';

      return {
        time: slot.time,
        label: slot.label,
        startMin: slot.startMin,
        endMin: slot.endMin,
        status,
        isNow: isToday && nowMin >= slot.startMin && nowMin < slot.endMin,
        booking: booking
          ? {
              id: booking.id,
              name: booking.name,
              room: booking.room || '',
              mine: Boolean(user && booking.userId === user.id),
              canManage: Boolean(isWarden || (user && booking.userId === user.id))
            }
          : null,
        queue: queue.map((q) => ({
          id: q.id,
          name: q.name,
          room: q.room || '',
          mine: Boolean(user && q.userId === user.id)
        }))
      };
    });

    const current = slots.find((s) => s.status === 'active') || null;
    const upcoming = slots.find((s) => s.status === 'booked') || null;
    const queueTotal = slots.reduce((n, s) => n + s.queue.length, 0);
    const activeSlot = slots.find((s) => s.status === 'active');
    const nextFree = slots.find((s) => s.status === 'free');

    return {
      id: machine.id,
      name: machine.name,
      label: machine.label,
      status: current ? 'active' : 'free',
      current: activeSlot
        ? {
            name: activeSlot.booking.name,
            room: activeSlot.booking.room,
            label: activeSlot.label,
            time: activeSlot.time,
            endMin: activeSlot.endMin,
            mine: activeSlot.booking.mine
          }
        : null,
      upcoming: upcoming
        ? {
            name: upcoming.booking.name,
            room: upcoming.booking.room,
            label: upcoming.label,
            time: upcoming.time,
            mine: upcoming.booking.mine
          }
        : null,
      nextFree: nextFree ? { time: nextFree.time, label: nextFree.label } : null,
      queueTotal,
      slots
    };
  });

  return {
    date: dateStr,
    today,
    nowMin,
    now: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    quota: quotaFor(user, dateStr),
    machines
  };
}

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

const cleanName = (v) =>
  typeof v === 'string' ? v.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40) : '';

const cleanRoom = (v) =>
  typeof v === 'string' ? v.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16) : '';

const cleanUsn = (v) =>
  typeof v === 'string' ? v.replace(/[^a-zA-Z0-9-]/g, '').toUpperCase().slice(0, 20) : '';

function validateSlot(body) {
  const machine = Number(body.machine);
  const date = String(body.date || '');
  const time = String(body.time || '');

  if (!MACHINES.some((m) => m.id === machine)) return { error: 'Unknown machine.' };
  if (!isValidDateKey(date)) return { error: 'Invalid date.' };
  if (!SLOT_BY_TIME.has(time)) return { error: 'Invalid time slot.' };

  const today = dateKey(new Date());
  const last = new Date();
  last.setDate(last.getDate() + BOOK_DAYS_AHEAD);
  if (date < today) return { error: 'That date has already passed.' };
  if (date > dateKey(last)) return { error: `Bookings open only ${BOOK_DAYS_AHEAD + 1} days ahead.` };

  const slot = SLOT_BY_TIME.get(time);
  const now = new Date();
  if (date === today) {
    const nowMin = now.getHours() * 60 + now.getMinutes();
    if (nowMin >= slot.endMin) return { error: 'That slot has already finished.' };
  }

  return { machine, date, time, slot };
}

function findBookingKeyById(id) {
  return Object.keys(db.bookings).find((k) => db.bookings[k].id === id) || null;
}

/* ------------------------------------------------------------------ */
/* Fair-use quota                                                      */
/*   - WEEKLY_LIMIT washes per calendar week (Mon–Sun)                 */
/*   - DAILY_LIMIT washes per day (default 1, so never two machines    */
/*     at the same time)                                               */
/* ------------------------------------------------------------------ */

const prettyDate = (dateStr) =>
  parseDateKey(dateStr).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

function weekBounds(dateStr) {
  const d = parseDateKey(dateStr);
  const offset = (d.getDay() + 6) % 7; // Monday = 0
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  return { start: dateKey(start), end: dateKey(end) };
}

function bookingsFor(userId, from, to) {
  return Object.keys(db.bookings).filter((key) => {
    const day = key.slice(0, 10);
    return day >= from && day <= to && db.bookings[key].userId === userId;
  });
}

function quotaFor(user, dateStr) {
  const week = weekBounds(dateStr);
  const usedWeek = user ? bookingsFor(user.id, week.start, week.end).length : 0;
  const usedDay = user ? bookingsFor(user.id, dateStr, dateStr).length : 0;
  return {
    weekStart: week.start,
    weekEnd: week.end,
    weeklyLimit: WEEKLY_LIMIT,
    dailyLimit: DAILY_LIMIT,
    usedWeek,
    usedDay,
    leftWeek: Math.max(0, WEEKLY_LIMIT - usedWeek)
  };
}

function quotaError(user, dateStr, time) {
  if (!user || user.role === 'warden') return null;

  const sameDay = bookingsFor(user.id, dateStr, dateStr);

  if (sameDay.some((key) => key.split('|')[2] === time)) {
    return 'You already have a machine booked at that exact time.';
  }
  if (sameDay.length >= DAILY_LIMIT) {
    const extra = DAILY_LIMIT === 1 ? ' Only one wash per day.' : ` Only ${DAILY_LIMIT} washes per day.`;
    return `You already have a booking on ${prettyDate(dateStr)}.${extra}`;
  }

  const week = weekBounds(dateStr);
  if (bookingsFor(user.id, week.start, week.end).length >= WEEKLY_LIMIT) {
    return `You have used all ${WEEKLY_LIMIT} washes for that week. Try again next week.`;
  }
  return null;
}

function promoteFromQueue(key) {
  const queue = db.queues[key] || [];
  const date = key.slice(0, 10);
  const time = key.split('|')[2];

  while (queue.length) {
    const next = queue.shift();
    const user = db.users[next.userId];
    // Skip anyone who has already used their daily/weekly quota.
    if (user && quotaError(user, date, time)) continue;

    db.bookings[key] = {
      id: next.id,
      userId: next.userId,
      name: next.name,
      room: next.room || '',
      at: Date.now(),
      promoted: true
    };
    if (!queue.length) delete db.queues[key];
    return next;
  }

  delete db.queues[key];
  return null;
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

function doSignup(body) {
  const name = cleanName(body.name);
  const usn = cleanUsn(body.usn);
  const room = cleanRoom(body.room);
  const password = String(body.password || '');
  const hostelCode = String(body.hostelCode || '').trim().toUpperCase();

  if (name.length < 2) return { error: 'Please enter your full name.' };
  if (usn.length < 3) return { error: 'Enter a valid USN / ID (at least 3 characters).' };
  if (usn === WARDEN_ID) return { error: 'That ID is reserved.' };
  if (room.length < 1) return { error: 'Please enter your room number.' };
  if (password.length < 6) return { error: 'Password must be at least 6 characters.' };
  if (hostelCode !== HOSTEL_CODE) {
    return { error: 'Invalid hostel code. Ask your warden for the correct code.' };
  }
  if (Object.values(db.users).some((u) => u.usn.toUpperCase() === usn)) {
    return { error: 'An account with this USN already exists. Please log in.' };
  }

  const id = crypto.randomUUID();
  db.users[id] = {
    id,
    usn,
    name,
    room,
    role: 'student',
    pass: hashPassword(password),
    at: Date.now()
  };
  saveDb();
  return { ok: true, user: db.users[id] };
}

function doLogin(body) {
  const usn = cleanUsn(body.usn);
  const password = String(body.password || '');
  if (!usn || !password) return { error: 'Enter your USN and password.' };

  const user = Object.values(db.users).find((u) => u.usn.toUpperCase() === usn);
  if (!user || !verifyPassword(password, user.pass)) {
    return { error: 'Wrong USN or password.' };
  }
  return { ok: true, user };
}

function doBook(user, body) {
  const v = validateSlot(body);
  if (v.error) return { error: v.error };

  const blocked = quotaError(user, v.date, v.time);
  if (blocked) return { error: blocked };

  const key = slotKey(v.date, v.machine, v.time);
  if (db.bookings[key]) {
    return { error: 'That slot was just taken. Join the waitlist to be next.' };
  }

  db.bookings[key] = {
    id: crypto.randomUUID(),
    userId: user.id,
    name: user.name,
    room: user.room,
    at: Date.now()
  };
  saveDb();
  return { ok: true, state: buildState(v.date, user) };
}

function doJoinQueue(user, body) {
  const v = validateSlot(body);
  if (v.error) return { error: v.error };

  const blocked = quotaError(user, v.date, v.time);
  if (blocked) return { error: blocked };

  const key = slotKey(v.date, v.machine, v.time);
  if (!db.bookings[key]) return { error: 'That slot is free — you can book it directly.' };

  const queue = db.queues[key] || (db.queues[key] = []);
  if (queue.some((q) => q.userId === user.id)) {
    return { error: 'You are already in this waitlist.' };
  }

  queue.push({ id: crypto.randomUUID(), userId: user.id, name: user.name, room: user.room, at: Date.now() });
  saveDb();
  return { ok: true, state: buildState(v.date, user) };
}

function releaseBooking(key, byUser) {
  const booking = db.bookings[key];
  delete db.bookings[key];
  const promoted = promoteFromQueue(key);
  saveDb();
  return {
    ok: true,
    state: buildState(key.slice(0, 10), byUser),
    promoted: promoted ? promoted.name : null,
    released: booking ? booking.name : null
  };
}

function doCancel(user, body) {
  const key = findBookingKeyById(String(body.id || ''));
  if (!key) return { error: 'Booking not found. It may already be cancelled.' };

  const booking = db.bookings[key];
  if (user.role !== 'warden') {
    if (booking.userId !== user.id) return { error: 'You can only cancel your own booking.' };
    if (!verifyPassword(String(body.password || ''), user.pass)) {
      return { error: 'Wrong password. Enter your account password to cancel.' };
    }
  }
  return releaseBooking(key, user);
}

function doLeaveQueue(user, body) {
  const id = String(body.id || '');
  for (const key of Object.keys(db.queues)) {
    const queue = db.queues[key];
    const idx = queue.findIndex((q) => q.id === id);
    if (idx === -1) continue;
    if (user.role !== 'warden' && queue[idx].userId !== user.id) {
      return { error: 'You can only remove yourself from a waitlist.' };
    }
    queue.splice(idx, 1);
    if (!queue.length) delete db.queues[key];
    saveDb();
    return { ok: true, state: buildState(key.slice(0, 10), user) };
  }
  return { error: 'Waitlist entry not found.' };
}

function adminBookings(user, dateStr) {
  if (user.role !== 'warden') return { error: 'Wardens only.' };
  if (!isValidDateKey(dateStr)) dateStr = dateKey(new Date());

  const rows = [];
  for (const machine of MACHINES) {
    for (const slot of SLOTS) {
      const key = slotKey(dateStr, machine.id, slot.time);
      const b = db.bookings[key];
      const q = db.queues[key] || [];
      if (!b && !q.length) continue;
      rows.push({
        key,
        machine: machine.id,
        machineName: machine.name,
        time: slot.time,
        label: slot.label,
        startMin: slot.startMin,
        booking: b ? { id: b.id, name: b.name, room: b.room, usn: (db.users[b.userId] || {}).usn || '' } : null,
        queue: q.map((x) => ({ id: x.id, name: x.name, room: x.room }))
      });
    }
  }
  return { ok: true, date: dateStr, rows };
}

function doAdminDelete(user, body) {
  if (user.role !== 'warden') return { error: 'Wardens only.' };
  const key = findBookingKeyById(String(body.id || ''));
  if (!key) return { error: 'Booking not found.' };
  return releaseBooking(key, user);
}

function doAdminMove(user, body) {
  if (user.role !== 'warden') return { error: 'Wardens only.' };
  const srcKey = findBookingKeyById(String(body.id || ''));
  if (!srcKey) return { error: 'Booking not found.' };

  const date = srcKey.slice(0, 10);
  const machine = Number(body.machine);
  const time = String(body.time || '');
  if (!MACHINES.some((m) => m.id === machine)) return { error: 'Unknown machine.' };
  if (!SLOT_BY_TIME.has(time)) return { error: 'Invalid time slot.' };

  const targetKey = slotKey(date, machine, time);
  if (targetKey === srcKey) return { ok: true, state: buildState(date, user) };
  if (db.bookings[targetKey]) return { error: 'That target slot is already booked.' };

  db.bookings[targetKey] = db.bookings[srcKey];
  delete db.bookings[srcKey];
  promoteFromQueue(srcKey);
  saveDb();
  return { ok: true, state: buildState(date, user) };
}

/* ------------------------------------------------------------------ */
/* HTTP helpers                                                        */
/* ------------------------------------------------------------------ */

function sendJson(res, code, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 20000) {
        reject(new Error('Request too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch (err) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

async function handleApi(req, res, url) {
  const route = url.pathname.replace(/^\/api\/?/, '');
  const user = currentUser(req);

  if (req.method === 'GET' && route === 'me') {
    return sendJson(res, 200, { ok: true, user: publicUser(user) });
  }

  if (req.method === 'GET' && route === 'state') {
    if (!user) return sendJson(res, 401, { ok: false, error: 'Please log in.' });
    let date = url.searchParams.get('date') || '';
    if (!isValidDateKey(date)) date = dateKey(new Date());
    return sendJson(res, 200, { ok: true, user: publicUser(user), state: buildState(date, user) });
  }

  if (req.method === 'GET' && route === 'admin/bookings') {
    if (!user) return sendJson(res, 401, { ok: false, error: 'Please log in.' });
    const date = url.searchParams.get('date') || '';
    const result = adminBookings(user, date);
    return sendJson(res, result.error ? 403 : 200, result);
  }

  if (req.method === 'POST') {
    let body;
    try {
      body = await readBody(req);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }

    if (route === 'signup') {
      const result = doSignup(body);
      if (result.error) return sendJson(res, 400, { ok: false, error: result.error });
      startSession(res, result.user.id);
      return sendJson(res, 200, { ok: true, user: publicUser(result.user) });
    }

    if (route === 'login') {
      const result = doLogin(body);
      if (result.error) return sendJson(res, 400, { ok: false, error: result.error });
      startSession(res, result.user.id);
      return sendJson(res, 200, { ok: true, user: publicUser(result.user) });
    }

    if (route === 'logout') {
      endSession(req, res);
      return sendJson(res, 200, { ok: true });
    }

    if (!user) return sendJson(res, 401, { ok: false, error: 'Please log in.' });

    try {
      let result;
      if (route === 'book') result = doBook(user, body);
      else if (route === 'join-queue') result = doJoinQueue(user, body);
      else if (route === 'cancel') result = doCancel(user, body);
      else if (route === 'leave-queue') result = doLeaveQueue(user, body);
      else if (route === 'admin/delete') result = doAdminDelete(user, body);
      else if (route === 'admin/move') result = doAdminMove(user, body);
      else return sendJson(res, 404, { ok: false, error: 'Unknown endpoint.' });

      if (result.error) {
        const code = /Wardens only/.test(result.error) ? 403 : 400;
        return sendJson(res, code, result);
      }
      return sendJson(res, 200, result);
    } catch (err) {
      console.error('[laundry]', err);
      return sendJson(res, 500, { ok: false, error: 'Something went wrong on the server.' });
    }
  }

  return sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
}

function serveStatic(req, res, url) {
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch (err) {
    res.writeHead(400);
    return res.end('Bad request');
  }
  if (pathname === '/' || pathname === '') pathname = '/index.html';

  const filePath = path.join(PUBLIC_DIR, path.normalize(pathname).replace(/^(\.\.[/\\])+/, ''));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300'
    });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) handleApi(req, res, url);
  else serveStatic(req, res, url);
});

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) out.push(net.address);
    }
  }
  return out;
}

function listen(port, attempt = 0) {
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && attempt < 10) listen(port + 1, attempt + 1);
    else {
      console.error(err);
      process.exit(1);
    }
  });

  server.listen(port, '0.0.0.0', () => {
    console.log('');
    console.log('  BIT Hostel Laundry Slot Booking is running');
    console.log(`  Local:   http://localhost:${port}`);
    for (const ip of lanAddresses()) console.log(`  Network: http://${ip}:${port}   (same Wi-Fi)`);
    console.log('');
    console.log(`  Warden login:  ${WARDEN_ID} / ${WARDEN_PASSWORD}`);
    if (DEMO_STUDENT) {
      console.log('  Student logins:');
      for (const s of demoStudents()) console.log(`    ${s.usn} / ${s.password}   ${s.name}, room ${s.room}`);
    }
    console.log(`  Hostel code:   ${HOSTEL_CODE}`);
    console.log(`  Quota:         ${WEEKLY_LIMIT} washes/week | ${DAILY_LIMIT}/day`);
    console.log('');
    console.log('  Press Ctrl+C to stop.');
    console.log('');

    if (OPEN_BROWSER) exec(`start "" "http://localhost:${port}"`, () => {});
  });
}

loadDb();
listen(BASE_PORT);
