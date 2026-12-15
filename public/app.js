/* =========================================================
   BIT Hostel Laundry Slot Booking — client
   ========================================================= */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const store = {
  user: null,
  date: null,
  state: null,
  rows: [],
  modal: null,
  alertsOn: false,
  fired: new Set(),
  poll: null
};

/* ---------- helpers ---------- */

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

const pad2 = (n) => String(n).padStart(2, '0');

function dateKey(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function fmtTime12(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  const suffix = h < 12 ? 'AM' : 'PM';
  const hh = h % 12 || 12;
  return `${hh}:${pad2(m)} ${suffix}`;
}

function fmtDateLong(d) {
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

function fmtDateChip(d) {
  return {
    dow: d.toLocaleDateString('en-IN', { weekday: 'short' }),
    dom: d.getDate(),
    mon: d.toLocaleDateString('en-IN', { month: 'short' })
  };
}

const isWarden = () => store.user && store.user.role === 'warden';

/* ---------- toasts + banner ---------- */

function toast(message, kind = 'ok') {
  const box = $('#toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = `toast ${kind === 'ok' ? '' : kind}`.trim();
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 260);
  }, 3600);
}

let bannerTimer = null;

function banner(message) {
  const box = $('#notifyBanner');
  const text = $('#notifyText');
  if (!box || !text) return;
  text.textContent = message;
  box.hidden = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { box.hidden = true; }, 12000);
}

/* ---------- API ---------- */

async function api(path, options = {}) {
  const res = await fetch(`/api/${path}`, {
    method: options.method || 'GET',
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: 'no-store'
  });

  let json = null;
  try {
    json = await res.json();
  } catch (err) {
    throw new Error('The server did not respond properly.');
  }

  if (res.status === 401) {
    showAuth('Your session ended. Please log in again.');
    throw new Error(json.error || 'Please log in.');
  }
  if (!json.ok) throw new Error(json.error || 'That did not work.');
  return json;
}

const getState = (date) => api(`state?date=${encodeURIComponent(date)}`);
const post = (path, body) => api(path, { method: 'POST', body });

/* ---------- boot ---------- */

document.addEventListener('DOMContentLoaded', () => {
  tickClock();
  setInterval(tickClock, 1000);
  setInterval(tickLive, 1000);

  playIntro();
  bindAuth();
  bindApp();
  boot();
});

function playIntro() {
  const intro = $('#intro');
  if (!intro) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let seen = false;
  try {
    seen = sessionStorage.getItem('bit.intro') === '1';
  } catch (err) {
    /* private mode */
  }

  if (seen || reduced) {
    intro.remove();
    return;
  }

  try {
    sessionStorage.setItem('bit.intro', '1');
  } catch (err) {
    /* ignore */
  }

  const finish = () => {
    intro.classList.add('done');
    setTimeout(() => intro.remove(), 600);
  };

  intro.addEventListener('click', finish);
  setTimeout(() => intro.classList.add('zoom'), 1400);
  setTimeout(finish, 2250);
}

async function boot() {
  try {
    const me = await api('me');
    if (me.user) enterApp(me.user, true);
    else showAuth();
  } catch (err) {
    showAuth();
  }
}

/* =========================================================
   AUTH
   ========================================================= */

function bindAuth() {
  $$('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      $$('.tab').forEach((t) => {
        const on = t === tab;
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      const showLogin = tab.dataset.tab === 'login';
      $('#loginForm').hidden = !showLogin;
      $('#signupForm').hidden = showLogin;
      setAuthMsg('');
    });
  });

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    setAuthMsg('');
    try {
      const result = await post('login', {
        usn: form.usn.value,
        password: form.password.value
      });
      form.reset();
      enterApp(result.user, false);
      toast(`Welcome back, ${result.user.name.split(' ')[0]}.`);
    } catch (err) {
      setAuthMsg(err.message);
    }
  });

  $('#signupForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    setAuthMsg('');
    try {
      const result = await post('signup', {
        name: form.name.value,
        usn: form.usn.value,
        room: form.room.value,
        hostelCode: form.hostelCode.value,
        password: form.password.value
      });
      form.reset();
      enterApp(result.user, false);
      toast('Account created. Welcome to the laundry queue.');
    } catch (err) {
      setAuthMsg(err.message);
    }
  });
}

function setAuthMsg(message, ok = false) {
  const el = $('#authMsg');
  if (!el) return;
  el.textContent = message || '';
  el.classList.toggle('ok', Boolean(message) && ok);
}

function showAuth(message) {
  stopPolling();
  store.user = null;
  store.state = null;
  $('#app').hidden = true;
  $('#auth').hidden = false;
  if (message) setAuthMsg(message);
  setAuthMsg(message || '');
}

function enterApp(user, silent) {
  store.user = user;
  $('#auth').hidden = true;
  $('#app').hidden = false;

  const initials = user.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
  $('#userAvatar').textContent = initials || 'BIT';
  $('#userName').textContent = user.name;
  $('#userSub').textContent = isWarden()
    ? 'Warden · full access'
    : `${user.usn} · Room ${user.room}`;

  $('#wardenSection').hidden = !isWarden();

  buildDateStrip();
  const today = dateKey(new Date());
  loadDate(store.date || today);
  startPolling();

  if (!silent) setAuthMsg('');
}

/* =========================================================
   APP WIRING
   ========================================================= */

function bindApp() {
  $('#refreshBtn').addEventListener('click', () => loadDate(store.date, true));
  $('#logoutBtn').addEventListener('click', logout);
  $('#notifyBtn').addEventListener('click', toggleAlerts);
  $('#notifyClose').addEventListener('click', () => { $('#notifyBanner').hidden = true; });

  $('#modalClose').addEventListener('click', closeModal);
  $('#modal').addEventListener('click', (e) => {
    if (e.target.id === 'modal') closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && store.modal) closeModal();
  });

  $('#schedule').addEventListener('click', onScheduleClick);
  $('#schedule').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      const cell = e.target.closest('.cell');
      if (cell) {
        e.preventDefault();
        onScheduleClick({ target: cell });
      }
    }
  });

  $('#mineList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open-id]');
    if (btn) openBookingById(btn.dataset.openId);
  });

  $('#wardenList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-manage-id]');
    if (btn) openWardenById(btn.dataset.manageId);
  });

  if ('Notification' in window) {
    store.alertsOn = Notification.permission === 'granted';
  }
  paintAlerts();
}

function startPolling() {
  stopPolling();
  store.poll = setInterval(() => {
    if (store.date && store.user) loadDate(store.date, false, true);
  }, 10000);
}

function stopPolling() {
  if (store.poll) clearInterval(store.poll);
  store.poll = null;
}

async function logout() {
  try {
    await post('logout', {});
  } catch (err) {
    /* ignore */
  }
  store.fired.clear();
  showAuth();
  toast('Logged out.');
}

/* =========================================================
   ALERTS / NOTIFICATIONS
   ========================================================= */

async function toggleAlerts() {
  if (!('Notification' in window)) {
    toast('This browser does not support desktop alerts. In-app alerts are on.', 'warn');
    return;
  }
  if (Notification.permission === 'denied') {
    toast('Alerts are blocked in your browser settings.', 'warn');
    return;
  }
  if (Notification.permission !== 'granted') {
    const result = await Notification.requestPermission();
    store.alertsOn = result === 'granted';
  } else {
    store.alertsOn = !store.alertsOn;
  }
  paintAlerts();
  toast(store.alertsOn ? 'Slot alerts enabled.' : 'Slot alerts paused.', store.alertsOn ? 'ok' : 'warn');
}

function paintAlerts() {
  const dot = $('#notifyDot');
  const btn = $('#notifyBtn');
  if (dot) dot.classList.toggle('on', store.alertsOn);
  if (btn) btn.title = store.alertsOn ? 'Alerts on — click to pause' : 'Enable slot alerts';
}

function notify(title, body) {
  banner(`${title} — ${body}`);
  toast(`${title} · ${body}`);
  if (store.alertsOn && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body, tag: 'bit-laundry', icon: undefined });
    } catch (err) {
      /* ignore */
    }
  }
}

function checkAlerts(state) {
  if (!state || state.date !== state.today) return;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  for (const machine of state.machines) {
    for (const slot of machine.slots) {
      const booking = slot.booking;
      if (!booking || !booking.mine) continue;

      const key = `start|${state.date}|${machine.id}|${slot.time}`;
      if (slot.status === 'active' && !store.fired.has(key)) {
        store.fired.add(key);
        notify('Your laundry slot has started', `${machine.name}, ${slot.label}.`);
        continue;
      }

      if (slot.status !== 'booked') continue;
      const mins = slot.startMin - nowMin;
      const soonKey = `soon|${state.date}|${machine.id}|${slot.time}`;
      if (mins >= 0 && mins <= 15 && !store.fired.has(soonKey)) {
        store.fired.add(soonKey);
        notify(
          'Your laundry slot starts soon',
          `${machine.name}, ${fmtTime12(slot.time)} — in ${mins === 0 ? 'under a minute' : `${mins} min`}.`
        );
      }
    }
  }
}

/* =========================================================
   CLOCK + LIVE BARS
   ========================================================= */

function tickClock() {
  const t = $('#clockTime');
  if (t) {
    const now = new Date();
    t.textContent = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  }
}

function tickLive() {
  const now = new Date();
  const seconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  $$('.cell.is-active[data-startmin]').forEach((cell) => {
    const start = Number(cell.dataset.startmin) * 60;
    const end = Number(cell.dataset.endmin) * 60;
    const pct = Math.max(0, Math.min(100, ((seconds - start) / (end - start)) * 100));
    const bar = $('.progress > span', cell);
    if (bar) bar.style.width = `${pct}%`;
  });

  $$('.js-ends[data-endmin]').forEach((el) => {
    const end = Number(el.dataset.endmin) * 60;
    const left = Math.max(0, Math.ceil((end - seconds) / 60));
    el.textContent = left <= 0 ? 'finishing' : `${left} min left`;
  });
}

/* =========================================================
   DATE STRIP
   ========================================================= */

function buildDateStrip() {
  const strip = $('#dateStrip');
  if (!strip) return;
  strip.innerHTML = '';
  const base = new Date();

  for (let i = 0; i <= 6; i++) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
    const key = dateKey(d);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'date-chip';
    chip.dataset.date = key;
    chip.setAttribute('role', 'tab');
    const { dow, dom, mon } = fmtDateChip(d);
    chip.innerHTML = `<span class="dow">${i === 0 ? 'Today' : esc(dow)}</span>
      <span class="dom">${dom}</span>
      <span class="mon">${esc(mon)}</span>`;
    chip.addEventListener('click', () => loadDate(key));
    strip.appendChild(chip);
  }
}

function markActiveDate(date) {
  $$('.date-chip').forEach((chip) => {
    const on = chip.dataset.date === date;
    chip.classList.toggle('active', on);
    chip.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}

/* =========================================================
   DATA FLOW
   ========================================================= */

async function loadDate(date, manual = false, silent = false) {
  if (!date || !store.user) return;
  const btn = $('#refreshBtn');
  if (btn) btn.classList.add('spinning');
  try {
    const result = await getState(date);
    store.date = result.state.date;
    store.user = result.user;
    applyState(result.state);
    markActiveDate(result.state.date);
    checkAlerts(result.state);
    if (isWarden()) loadWardenRows(result.state.date, silent);
  } catch (err) {
    if (!silent) toast(err.message || 'Could not reach the laundry server.', 'error');
  } finally {
    setTimeout(() => btn && btn.classList.remove('spinning'), 400);
    if (manual) tickLive();
  }
}

function applyState(state) {
  store.state = state;
  renderQuota(state);
  renderMachines(state);
  renderOrders(state);
  renderSchedule(state);
  renderMine(state);
}

/* =========================================================
   FAIR-USE QUOTA CHIP
   ========================================================= */

function renderQuota(state) {
  const chip = $('#quotaChip');
  if (!chip) return;

  const q = state.quota;
  if (!q || isWarden()) {
    chip.hidden = true;
    return;
  }

  chip.hidden = false;
  chip.textContent = `${q.leftWeek} of ${q.weeklyLimit} washes left this week`;
  chip.classList.toggle('is-empty', q.leftWeek === 0);
  chip.title = `${q.weeklyLimit} washes per week, ${q.dailyLimit} per day. Week runs Mon ${q.weekStart} to Sun ${q.weekEnd}.`;
}

/* =========================================================
   MACHINE CARDS
   ========================================================= */

function renderMachines(state) {
  const wrap = $('#machineCards');
  if (!wrap) return;
  const isToday = state.date === state.today;

  wrap.innerHTML = state.machines.map((m) => {
    const active = isToday && m.status === 'active' && m.current;
    const next = m.upcoming;

    const nowBox = active
      ? `<div class="info-box">
           <div class="info-top"><span>Washing now</span><span class="time">${esc(m.current.label)}</span></div>
           <strong>${esc(m.current.name)}${m.current.mine ? ' (you)' : ''}</strong>
           <small>${esc(m.current.room ? `Room ${m.current.room}` : 'In the laundry room')} · <span class="js-ends" data-endmin="${m.current.endMin}">—</span></small>
         </div>`
      : `<div class="info-box empty">
           <div class="info-top"><span>${isToday ? 'Available now' : 'Machine'}</span><span class="time">${esc(m.label)}</span></div>
           <strong>${isToday ? 'Ready for the next load' : 'No active wash'}</strong>
           <small>${m.nextFree ? `Next free: ${esc(fmtTime12(m.nextFree.time))}` : 'All slots for this day are done'}</small>
         </div>`;

    const nextBox = next
      ? `<div class="info-box">
           <div class="info-top"><span>Next up</span><span class="time">${esc(fmtTime12(next.time))}</span></div>
           <strong>${esc(next.name)}${next.mine ? ' (you)' : ''}</strong>
           <small>${esc(next.room ? `Room ${next.room}` : next.label)}</small>
         </div>`
      : `<div class="info-box empty">
           <div class="info-top"><span>Next up</span><span class="time">—</span></div>
           <strong>Nobody booked after this</strong>
           <small>Pick any free slot below</small>
         </div>`;

    return `<article class="machine-card ${active ? 'is-active' : ''}">
      <div class="mc-head">
        <div>
          <h3>${esc(m.name)}</h3>
          <p>${esc(m.label)}</p>
        </div>
        <span class="pill ${active ? 'active' : 'free'}"><i></i>${active ? 'Washing' : 'Free'}</span>
      </div>

      <div class="mc-body">
        <div class="drum-wrap"><span class="drum-label">${active ? 'Wash' : 'Idle'}</span></div>
        <div class="mc-info">
          ${nowBox}
          ${nextBox}
        </div>
      </div>

      <button class="mc-action ${isToday ? '' : 'muted'}" type="button" data-jump="1">
        ${active ? (m.queueTotal ? `Waitlist · ${m.queueTotal}` : 'Book another hour') : 'Book a slot'}
      </button>
    </article>`;
  }).join('');

  $$('[data-jump]', wrap).forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = $('#schedule');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

/* =========================================================
   ORDER PANELS
   ========================================================= */

function renderOrders(state) {
  const grid = $('#orderGrid');
  if (!grid) return;

  grid.innerHTML = state.machines.map((m) => {
    const rows = [];
    for (const slot of m.slots) {
      if (slot.status === 'past') continue;

      if (slot.booking) {
        const isActive = slot.status === 'active';
        const kind = isActive ? 'active' : 'booked';
        const tag = isActive ? 'Washing' : rows.some((r) => r.kind !== 'queue') ? 'Booked' : 'Next';
        rows.push({
          kind,
          tag,
          name: slot.booking.name + (slot.booking.mine ? ' (you)' : ''),
          sub: `${slot.label}${slot.booking.room ? ` · Room ${slot.booking.room}` : ''}`
        });
      }

      for (const q of slot.queue) {
        rows.push({
          kind: 'queue',
          tag: 'Waitlist',
          name: q.name + (q.mine ? ' (you)' : ''),
          sub: `Waiting for ${slot.label}`
        });
      }
    }

    const body = rows.length
      ? rows.map((r) => `<div class="order-row ${r.kind}">
          <span class="dot"></span>
          <div><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></div>
          <span class="tag ${r.kind}">${esc(r.tag)}</span>
        </div>`).join('')
      : '<div class="order-empty">No bookings yet for this day.</div>';

    return `<div class="order-panel">
      <header><h3>${esc(m.name)}</h3><span>${rows.length} in order</span></header>
      <div class="order-list">${body}</div>
    </div>`;
  }).join('');
}

/* =========================================================
   SCHEDULE
   ========================================================= */

function renderSchedule(state) {
  const body = $('#schedule');
  if (!body) return;

  const machines = state.machines;
  const slots = machines[0]?.slots || [];

  body.innerHTML = slots.map((slot) => {
    const cells = machines.map((m) => {
      const s = m.slots.find((x) => x.time === slot.time) || slot;
      return cellHTML(m, s);
    }).join('');

    return `<div class="slot-row">
      <div class="time-col">
        <span class="time-label">${esc(fmtTime12(slot.time))}</span>
        <span class="time-range">${esc(slot.label)}</span>
        ${slot.isNow ? '<span class="now-tag">Now</span>' : ''}
      </div>
      ${cells}
    </div>`;
  }).join('');
}

function cellHTML(machine, slot) {
  const base = `class="cell" data-machine="${machine.id}" data-time="${slot.time}" data-startmin="${slot.startMin}" data-endmin="${slot.endMin}" tabindex="0" role="button"`;

  if (slot.status === 'past') {
    return `<div class="cell is-past" aria-disabled="true">
      <div class="cell-top"><span class="chip past">Closed</span></div>
      <div class="cell-name muted">—</div>
      <div class="cell-sub">Slot finished</div>
    </div>`;
  }

  if (slot.status === 'active') {
    return `<div ${base.replace('class="cell"', 'class="cell is-active"')}>
      <div class="cell-top">
        <span class="chip active">Washing</span>
        ${slot.queue.length ? `<span class="qbadge">${slot.queue.length} waiting</span>` : ''}
      </div>
      <div class="cell-name">${esc(slot.booking.name)}${slot.booking.mine ? ' (you)' : ''}</div>
      <div class="cell-sub"><span class="js-ends" data-endmin="${slot.endMin}">—</span></div>
      <div class="progress"><span style="width:0%"></span></div>
    </div>`;
  }

  if (slot.booking) {
    const mine = slot.booking.mine;
    return `<div ${base}>
      <div class="cell-top">
        <span class="chip booked">Booked</span>
        ${slot.queue.length ? `<span class="qbadge">${slot.queue.length} waiting</span>` : ''}
      </div>
      <div class="cell-name">${esc(slot.booking.name)}${mine ? ' (you)' : ''}</div>
      <div class="cell-sub">${mine ? 'Tap to manage or cancel' : 'Tap to join the waitlist'}</div>
    </div>`;
  }

  return `<div ${base}>
    <div class="cell-top"><span class="chip free">Free</span></div>
    <div class="cell-name muted">Available</div>
    <div class="cell-sub">${slot.isNow ? 'Open now — tap to book' : 'Tap to book'}</div>
  </div>`;
}

function onScheduleClick(e) {
  const cell = e.target.closest('.cell');
  if (!cell || cell.classList.contains('is-past')) return;
  const machineId = Number(cell.dataset.machine);
  const time = cell.dataset.time;
  const machine = store.state?.machines.find((m) => m.id === machineId);
  const slot = machine?.slots.find((s) => s.time === time);
  if (machine && slot) openModal(machine, slot);
}

/* =========================================================
   MY BOOKINGS
   ========================================================= */

function myBookings(state) {
  const out = [];
  for (const m of state.machines) {
    for (const s of m.slots) {
      if (s.status === 'past') continue;
      if (s.booking && s.booking.mine) out.push({ machine: m, slot: s, kind: 'booking' });
      const q = s.queue.find((x) => x.mine);
      if (q) out.push({ machine: m, slot: s, kind: 'queue', entry: q });
    }
  }
  return out;
}

function renderMine(state) {
  const section = $('#mineSection');
  const list = $('#mineList');
  if (!section || !list) return;

  const rows = myBookings(state);
  if (!rows.length) {
    section.hidden = true;
    return;
  }

  section.hidden = false;
  list.innerHTML = rows.map(({ machine, slot, kind, entry }) => {
    const isQueue = kind === 'queue';
    const title = `${machine.name} · ${fmtTime12(slot.time)}`;
    const sub = isQueue
      ? `Waitlist position ${slot.queue.findIndex((x) => x.id === entry.id) + 1} · ${esc(slot.label)}`
      : `${esc(slot.label)}${slot.status === 'active' ? ' · washing now' : ''}`;
    return `<div class="mine-card">
      <div>
        <div class="m-title">${esc(title)}</div>
        <div class="m-sub">${sub}</div>
      </div>
      <button class="mini-btn ${isQueue ? '' : 'danger'}" type="button" data-open-id="${esc((isQueue ? entry : slot.booking).id)}">
        ${isQueue ? 'View' : 'Cancel'}
      </button>
    </div>`;
  }).join('');
}

function openBookingById(id) {
  if (!store.state) return;
  for (const m of store.state.machines) {
    for (const s of m.slots) {
      if (s.booking && s.booking.id === id) return openModal(m, s);
      const q = s.queue.find((x) => x.id === id);
      if (q) return openModal(m, s);
    }
  }
}

/* =========================================================
   MODAL
   ========================================================= */

function openModal(machine, slot) {
  store.modal = { machine, slot };
  $('#modalEyebrow').textContent = `${machine.name} · ${fmtTime12(slot.time)}`;
  $('#modalTitle').textContent = slot.label;
  $('#modalBody').innerHTML = modalBody(machine, slot);
  $('#modal').hidden = false;

  bindModal(machine, slot);

  const input = $('.modal-body input[type="password"]');
  if (input) setTimeout(() => input.focus(), 60);
}

function queueBlock(slot) {
  return `<div class="queue-block">
    <p class="queue-title">Waitlist · ${slot.queue.length} ${slot.queue.length === 1 ? 'person' : 'people'}</p>
    <div class="queue-list">
      ${slot.queue.map((q, i) => `
        <div class="queue-row ${q.mine ? 'is-you' : ''}">
          <span class="pos">${i + 1}</span>
          <span>${esc(q.name)}${q.mine ? ' (you)' : ''}</span>
        </div>`).join('')}
    </div>
  </div>`;
}

function quotaNote() {
  const q = store.state && store.state.quota;
  if (!q || isWarden()) return '';
  if (q.usedDay >= q.dailyLimit) {
    return `<p class="hint quota-note">You already have a booking on this day — one wash per day.</p>`;
  }
  if (q.leftWeek === 0) {
    return `<p class="hint quota-note">You have used all ${q.weeklyLimit} washes this week.</p>`;
  }
  return `<p class="hint quota-note">${q.leftWeek} of ${q.weeklyLimit} washes left this week.</p>`;
}

function modalBody(machine, slot) {
  if (slot.status === 'past') {
    return `<div class="status-line">This slot has already finished. Pick a later time.</div>
      <button class="btn ghost" type="button" data-close>Close</button>`;
  }

  const iAmInQueue = slot.queue.some((q) => q.mine);

  if (slot.status === 'active') {
    if (slot.booking.mine) {
      return `<div class="status-line">Your wash is running. It ends at <b>${esc(slot.label.split('–')[1].trim())}</b>.</div>
        <p class="hint">Finish early? Cancelling frees the machine for the waitlist. Enter your password to confirm.</p>
        <form id="cancelForm">
          <label class="field"><span>Your password</span>
            <input name="password" type="password" autocomplete="current-password" placeholder="Confirm your password" required />
          </label>
          <button class="btn danger" type="submit">Cancel my booking</button>
        </form>`;
    }
    return `<div class="status-line"><b>${esc(slot.booking.name)}</b> is washing right now. This slot ends at <b>${esc(slot.label.split('–')[1].trim())}</b>.</div>
      ${slot.queue.length ? queueBlock(slot) : ''}
      <p class="hint">You can book a later slot instead.</p>
      <button class="btn ghost" type="button" data-close>Choose another slot</button>`;
  }

  if (slot.booking) {
    if (slot.booking.mine) {
      return `<div class="status-line">This is your booking. Cancelling frees the slot, and the first person on the waitlist gets it.</div>
        ${slot.queue.length ? queueBlock(slot) : '<p class="hint">Nobody is waiting for this slot right now.</p>'}
        <form id="cancelForm">
          <label class="field"><span>Your password</span>
            <input name="password" type="password" autocomplete="current-password" placeholder="Confirm your password" required />
          </label>
          <button class="btn danger" type="submit">Cancel my booking</button>
        </form>`;
    }

    if (iAmInQueue) {
      return `<div class="status-line">You are on the waitlist for this slot. You move up automatically if <b>${esc(slot.booking.name)}</b> cancels.</div>
        ${queueBlock(slot)}
        <button class="btn ghost" type="button" data-leave>Leave the waitlist</button>`;
    }

    return `<div class="status-line">Booked by <b>${esc(slot.booking.name)}</b>. Join the waitlist and you move up automatically if they cancel.</div>
      ${slot.queue.length ? queueBlock(slot) : ''}
      <button class="btn primary" type="button" data-join>Join the waitlist</button>
      <p class="hint">You only get the slot if it is released.</p>
      ${quotaNote()}`;
  }

  return `<div class="status-line">This slot is <b>free</b>. Book it and the machine is yours for one hour.</div>
    <button class="btn primary" type="button" data-book>Book this slot</button>
    <p class="hint">One student per machine per hour. Cancel anytime — the waitlist moves up automatically.</p>
    ${quotaNote()}`;
}

function bindModal(machine, slot) {
  const body = $('#modalBody');

  $$('[data-close]', body).forEach((b) => b.addEventListener('click', closeModal));

  const bookBtn = $('[data-book]', body);
  if (bookBtn) {
    bookBtn.addEventListener('click', async () => {
      await runAction(bookBtn, 'Booking…', () => post('book', {
        machine: machine.id, date: store.date, time: slot.time
      }), 'Slot booked. See you at the laundry room.');
    });
  }

  const joinBtn = $('[data-join]', body);
  if (joinBtn) {
    joinBtn.addEventListener('click', async () => {
      await runAction(joinBtn, 'Joining…', () => post('join-queue', {
        machine: machine.id, date: store.date, time: slot.time
      }), 'You are on the waitlist. We will bump you up if the slot frees.');
    });
  }

  const leaveBtn = $('[data-leave]', body);
  if (leaveBtn) {
    leaveBtn.addEventListener('click', async () => {
      const entry = slot.queue.find((q) => q.mine);
      if (!entry) return;
      await runAction(leaveBtn, 'Leaving…', () => post('leave-queue', { id: entry.id }), 'You left the waitlist.');
    });
  }

  const cancelForm = $('#cancelForm', body);
  if (cancelForm) {
    cancelForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const password = cancelForm.password.value;
      if (!password) {
        toast('Enter your password to cancel.', 'warn');
        return;
      }
      const submit = $('button[type="submit"]', cancelForm);
      await runAction(submit, 'Cancelling…', () => post('cancel', {
        id: slot.booking.id, password
      }), 'Booking cancelled. The next person in line moved up.');
    });
  }
}

async function runAction(btn, busyText, action, successMessage) {
  if (btn) {
    btn.disabled = true;
    btn.dataset.original = btn.textContent;
    btn.textContent = busyText;
  }
  try {
    const result = await action();
    applyState(result.state);
    closeModal();
    toast(successMessage);
    tickLive();
    checkAlerts(result.state);
    if (isWarden()) loadWardenRows(result.state.date, true);
  } catch (err) {
    toast(err.message, 'error');
    if (btn) {
      btn.disabled = false;
      btn.textContent = btn.dataset.original || btn.textContent;
    }
  }
}

function closeModal() {
  const modal = $('#modal');
  if (modal) modal.hidden = true;
  store.modal = null;
}

/* =========================================================
   WARDEN
   ========================================================= */

async function loadWardenRows(date, silent) {
  if (!isWarden()) return;
  try {
    const result = await api(`admin/bookings?date=${encodeURIComponent(date)}`);
    store.rows = result.rows;
    renderWarden(result.rows, result.date);
  } catch (err) {
    if (!silent) toast(err.message, 'error');
  }
}

function renderWarden(rows, date) {
  const list = $('#wardenList');
  if (!list) return;

  if (!rows.length) {
    const nice = new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', {
      weekday: 'short', day: 'numeric', month: 'short'
    });
    list.innerHTML = `<div class="mine-card"><div>
      <div class="m-title">Nothing booked on this date</div>
      <div class="m-sub">${esc(nice)} · no bookings or waitlists to manage.</div>
    </div></div>`;
    return;
  }

  list.innerHTML = rows.map((r) => `
    <div class="warden-row">
      <div class="w-time">${esc(fmtTime12(r.time))}<div class="w-machine">${esc(r.machineName)}</div></div>
      <div class="w-student">
        ${r.booking
          ? `<b>${esc(r.booking.name)}</b><small>${esc(r.booking.usn || '—')} · Room ${esc(r.booking.room || '—')}</small>`
          : '<b>Waitlist only</b><small>No confirmed booking</small>'}
      </div>
      <div class="warden-actions">
        ${r.booking ? `<button class="mini-btn" type="button" data-manage-id="${esc(r.booking.id)}">Edit</button>` : ''}
      </div>
    </div>`).join('');
}

function openWardenById(id) {
  const row = store.rows.find((r) => r.booking && r.booking.id === id);
  if (!row) return;

  store.modal = { warden: true, row };
  const niceDate = new Date(`${store.date}T12:00:00`).toLocaleDateString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short'
  });
  $('#modalEyebrow').textContent = `Warden · ${row.machineName} · ${niceDate}`;
  $('#modalTitle').textContent = row.label;

  const times = (store.state?.machines[0]?.slots || [])
    .filter((s) => s.status !== 'past')
    .map((s) => `<option value="${s.time}" ${s.time === row.time ? 'selected' : ''}>${esc(fmtTime12(s.time))} – ${esc(fmtTime12(s.time.replace(/(\d+)/, (mm) => String(Number(mm) + 1).padStart(2, '0'))))}</option>`)
    .join('');

  $('#modalBody').innerHTML = `
    <div class="status-line">
      <div>
        <b>${esc(row.booking.name)}</b><br />
        <small>${esc(row.booking.usn || '—')} · Room ${esc(row.booking.room || '—')}</small>
      </div>
    </div>

    <form id="moveForm">
      <p class="queue-title" style="margin-top:16px">Move this booking</p>
      <div class="field-row">
        <label class="field"><span>Machine</span>
          <select name="machine">
            <option value="1" ${row.machine === 1 ? 'selected' : ''}>Machine 1</option>
            <option value="2" ${row.machine === 2 ? 'selected' : ''}>Machine 2</option>
          </select>
        </label>
        <label class="field"><span>Time</span>
          <select name="time">${times}</select>
        </label>
      </div>
      <button class="btn primary" type="submit">Save changes</button>
    </form>

    <form id="adminCancelForm" style="margin-top:10px">
      <button class="btn danger" type="submit">Delete this booking</button>
      <p class="hint">Deleting frees the slot and promotes the first person on the waitlist.</p>
    </form>`;

  $('#modal').hidden = false;
  bindWardenModal(row);
}

function bindWardenModal(row) {
  const body = $('#modalBody');

  const moveForm = $('#moveForm', body);
  if (moveForm) {
    moveForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('button[type="submit"]', moveForm);
      await runAction(btn, 'Saving…', () => post('admin/move', {
        id: row.booking.id,
        machine: Number(moveForm.machine.value),
        time: moveForm.time.value
      }), 'Booking updated.');
    });
  }

  const cancelForm = $('#adminCancelForm', body);
  if (cancelForm) {
    cancelForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('button[type="submit"]', cancelForm);
      armConfirm(btn, async () => {
        await runAction(btn, 'Deleting…', () => post('admin/delete', {
          id: row.booking.id
        }), 'Booking deleted. Waitlist promoted if anyone was waiting.');
      });
    });
  }
}

/** Two-tap confirmation — avoids a blocking native dialog. */
function armConfirm(btn, onConfirm) {
  if (btn.dataset.armed === '1') {
    btn.dataset.armed = '';
    onConfirm();
    return;
  }
  const original = btn.textContent;
  btn.dataset.armed = '1';
  btn.textContent = 'Tap again to confirm';
  setTimeout(() => {
    if (btn.isConnected) {
      btn.dataset.armed = '';
      btn.textContent = original;
    }
  }, 4000);
}
