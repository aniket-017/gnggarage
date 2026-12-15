/* GNG Garage super admin dashboard. Plain JS, talks to /api/admin/*. */
(() => {
  'use strict';

  const TOKEN_KEY = 'gng.admin.token';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  /* ---------- Formatting ---------- */
  const inr = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
  const num = (n) => Math.round(n || 0).toLocaleString('en-IN');
  const pct = (x) => (x == null ? '—' : Math.round(x * 100) + '%');
  const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
  const dayFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
  const timeFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  const fmtDate = (iso) => (iso ? dateFmt.format(new Date(iso)) : '—');
  const fmtTime = (iso) => (iso ? timeFmt.format(new Date(iso)) : '—');
  const dayLabel = (ymd) => dayFmt.format(new Date(`${ymd}T12:00:00+05:30`));
  function ago(iso) {
    if (!iso) return 'Never';
    const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 2) return 'Just now';
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} h ago`;
    const d = Math.round(h / 24);
    return d === 1 ? 'Yesterday' : `${d} days ago`;
  }
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const LANG = { hi: 'Hindi', mr: 'Marathi', en: 'English' };
  const INTENT = {
    new_job: 'New job', add_complaint: 'Complaint', add_items: 'Add items', set_status: 'Status', make_estimate: 'Estimate',
    make_bill: 'Bill', record_payment: 'Payment', add_stock: 'Add stock', add_expense: 'Expense', set_reminder: 'Reminder',
    find_vehicle: 'Find vehicle', ask_summary: 'Summary', unknown: 'Not understood', none: '—',
  };
  const KIND = { voice: 'Voice', text: 'Live text', photo: 'Photo' };

  /* ---------- API ---------- */
  let token = sessionStorage.getItem(TOKEN_KEY);

  async function api(path, opts = {}) {
    const res = await fetch(`/api/admin${path}`, {
      method: opts.method || 'GET',
      headers: {
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      /* empty body */
    }
    if (res.status === 401 && path !== '/login') {
      signOut();
      throw new Error('Session ended. Please sign in again.');
    }
    if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
    return data;
  }

  function showError(msg) {
    const el = $('#main-error');
    el.textContent = msg || '';
    el.hidden = !msg;
  }

  /* ---------- Login ---------- */
  function signOut() {
    token = null;
    sessionStorage.removeItem(TOKEN_KEY);
    $('#app').hidden = true;
    $('#login').hidden = false;
    $('#pw').value = '';
    $('#pw').focus();
  }

  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#login-form button');
    const err = $('#login-error');
    err.hidden = true;
    btn.disabled = true;
    try {
      const r = await api('/login', { method: 'POST', body: { password: $('#pw').value } });
      token = r.token;
      sessionStorage.setItem(TOKEN_KEY, token);
      start();
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
    } finally {
      btn.disabled = false;
    }
  });
  $('#logout').addEventListener('click', signOut);

  /* ---------- Routing ---------- */
  const TITLES = { overview: 'Overview', garages: 'Garages', ai: 'AI commands', leads: 'Leads' };
  const loaders = { overview: loadOverview, garages: loadGarages, ai: loadAi, leads: loadLeads };
  let current = 'overview';

  function route() {
    const view = (location.hash.slice(1).split('?')[0] || 'overview');
    current = TITLES[view] ? view : 'overview';
    for (const v of Object.keys(TITLES)) $(`#view-${v}`).hidden = v !== current;
    for (const a of $$('.side nav a')) {
      if (a.dataset.view === current) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    $('#view-title').textContent = TITLES[current];
    document.title = `${TITLES[current]} | GNG Garage admin`;
    reload();
  }

  async function reload() {
    showError('');
    try {
      await loaders[current]();
      $('#updated').textContent = `Updated ${timeFmt.format(new Date())}`;
    } catch (ex) {
      showError(ex.message);
    }
  }

  $('#refresh').addEventListener('click', reload);
  window.addEventListener('hashchange', route);

  /* ---------- Tooltip ---------- */
  const tip = $('#tip');
  function showTip(html, x, y) {
    tip.innerHTML = html;
    tip.hidden = false;
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const left = Math.min(window.innerWidth - w - 8, Math.max(8, x - w / 2));
    const top = y - h - 12 < 8 ? y + 16 : y - h - 12;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }
  const hideTip = () => (tip.hidden = true);

  /* ---------- Column chart (single or stacked), SVG ---------- */
  function niceMax(v) {
    if (v <= 4) return 4;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
    return step * p;
  }

  /** series: [{ key, label, color }]; rows: [{ day, [key]: n }] */
  const drawn = new Map();
  function columns(el, rows, series) {
    drawn.set(el, [rows, series]);
    // Draw at the element's real width so text and bars keep their size.
    const W = Math.max(280, Math.round(el.clientWidth || 600));
    const H = 190;
    const pad = { l: 34, r: 6, t: 8, b: 22 };
    const iw = W - pad.l - pad.r;
    const ih = H - pad.t - pad.b;
    const totals = rows.map((r) => series.reduce((a, s) => a + (r[s.key] || 0), 0));
    const max = niceMax(Math.max(1, ...totals));
    const band = iw / rows.length;
    const bw = Math.max(2, Math.min(14, band - 2));
    const y = (v) => pad.t + ih - (v / max) * ih;
    const ticks = [0, max / 2, max];

    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(el.dataset.label || '')}">`;
    svg += '<g class="axis">';
    for (const t of ticks) {
      svg += `<line class="${t === 0 ? 'baseline' : 'gridline'}" x1="${pad.l}" x2="${W - pad.r}" y1="${y(t)}" y2="${y(t)}"/>`;
      svg += `<text x="${pad.l - 6}" y="${y(t) + 4}" text-anchor="end">${num(t)}</text>`;
    }
    [0, Math.floor(rows.length / 2), rows.length - 1].forEach((i) => {
      const x = pad.l + band * i + band / 2;
      svg += `<text x="${x}" y="${H - 4}" text-anchor="middle">${esc(dayLabel(rows[i].day))}</text>`;
    });
    svg += '</g>';

    rows.forEach((r, i) => {
      const x = pad.l + band * i + (band - bw) / 2;
      svg += `<g class="col" data-i="${i}">`;
      svg += `<rect class="hit" x="${pad.l + band * i}" y="${pad.t}" width="${band}" height="${ih}"/>`;
      let base = 0;
      series.forEach((s, si) => {
        const v = r[s.key] || 0;
        if (!v) return;
        const top = y(base + v);
        const bottom = y(base);
        // 2px surface gap between stacked segments; round only the top end of the column.
        const isTop = series.slice(si + 1).every((s2) => !(r[s2.key] || 0));
        const h = Math.max(1, bottom - top - (base > 0 ? 2 : 0));
        const rad = isTop ? Math.min(4, h / 2, bw / 2) : 0;
        svg += `<path style="fill:${s.color}" d="${roundedTop(x, top, bw, h, rad)}"/>`;
        base += v;
      });
      svg += '</g>';
    });
    svg += '</svg>';
    el.innerHTML = svg;

    $$('g.col', el).forEach((g) => {
      const r = rows[Number(g.dataset.i)];
      const show = (ev) => {
        const lines = series.map((s) => `<div><i style="background:${s.color}"></i>${esc(s.label)}: <b>${num(r[s.key])}</b></div>`).join('');
        showTip(`<div><b>${esc(dayLabel(r.day))}</b></div>${lines}`, ev.clientX, ev.clientY);
      };
      g.addEventListener('mousemove', show);
      g.addEventListener('mouseleave', hideTip);
      g.addEventListener('touchstart', (ev) => show(ev.touches[0]), { passive: true });
    });
  }

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => drawn.forEach(([rows, series], el) => el.isConnected && el.offsetParent && columns(el, rows, series)), 150);
  });

  function roundedTop(x, y, w, h, r) {
    if (!r) return `M${x},${y}h${w}v${h}h${-w}z`;
    return `M${x},${y + h}V${y + r}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}V${y + h}z`;
  }

  /* ---------- Overview ---------- */
  async function loadOverview() {
    const o = await api('/overview');
    const kpis = [
      { label: 'Garages', value: num(o.garages.total), note: `<b>+${num(o.garages.new7)}</b> this week · ${num(o.garages.new30)} in 30 days` },
      { label: 'Active garages (7 days)', value: num(o.garages.active7), note: `${num(o.garages.active30)} active in 30 days` },
      { label: 'Job cards today', value: num(o.jobs.today), note: `${num(o.jobs.month)} this month · ${num(o.jobs.total)} all time` },
      { label: 'Billed this month', value: inr(o.bills.monthValue), note: `${num(o.bills.month)} bills · ${inr(o.bills.allValue)} all time` },
      { label: 'AI commands (30 days)', value: num(o.ai.d30), note: `${pct(o.ai.confirmRate)} saved · ${num(o.ai.unknown30)} not understood` },
      { label: 'AI reply time', value: o.ai.avgMs ? `${(o.ai.avgMs / 1000).toFixed(1)} s` : '—', note: `${num(o.ai.today)} commands today` },
      { label: 'Open leads', value: num(o.leads.open), note: `${num(o.leads.total)} total from the website` },
    ];
    if (o.garages.disabled) kpis.push({ label: 'Paused garages', value: num(o.garages.disabled), note: 'Blocked from logging in' });
    $('#kpis').innerHTML = kpis
      .map((k) => `<div class="kpi"><span class="label">${esc(k.label)}</span><span class="value">${k.value}</span><span class="note">${k.note}</span></div>`)
      .join('');

    columns($('#chart-jobs'), o.days, [{ key: 'jobs', label: 'Job cards', color: 'var(--s1)' }]);
    columns(
      $('#chart-ai'),
      o.days.map((d) => ({ ...d, notSaved: d.ai - d.aiConfirmed })),
      [
        { key: 'aiConfirmed', label: 'Saved', color: 'var(--s1)' },
        { key: 'notSaved', label: 'Not saved', color: 'var(--s2)' },
      ],
    );
    columns($('#chart-signups'), o.days, [{ key: 'signups', label: 'New garages', color: 'var(--s1)' }]);

    const maxI = Math.max(1, ...o.intents.map((x) => x.n));
    $('#intents').innerHTML = o.intents.length
      ? o.intents
          .map(
            (x) => `<div class="hbar"><span class="name">${esc(INTENT[x.intent] || x.intent)}</span>
              <span class="track"><span class="fill" style="display:block;width:${(x.n / maxI) * 100}%"></span></span>
              <span class="n">${num(x.n)}</span></div>`,
          )
          .join('')
      : '<p class="muted">No AI commands yet.</p>';
    setLeadBadge(o.leads.open);
  }

  /* ---------- Garages ---------- */
  let garages = [];
  let searchTimer = 0;

  async function loadGarages() {
    const q = $('#garage-q').value.trim();
    garages = await api(`/garages${q ? `?q=${encodeURIComponent(q)}` : ''}`);
    $('#garage-count').textContent = `${garages.length} garage${garages.length === 1 ? '' : 's'}`;
    const tbody = $('#garage-table tbody');
    if (!garages.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="empty">${q ? 'No garage matches that search.' : 'No garages yet.'}</td></tr>`;
      return;
    }
    tbody.innerHTML = garages
      .map(
        (g) => `<tr class="clickable" data-id="${g.id}" tabindex="0">
          <td><div class="g-name">${esc(g.name)}</div><div class="g-area">${esc(g.address || '')}</div></td>
          <td class="nowrap"><a href="tel:${esc(g.phone)}" onclick="event.stopPropagation()">${esc(g.phone)}</a></td>
          <td>${esc(LANG[g.language] || g.language)}</td>
          <td class="nowrap">${fmtDate(g.createdAt)}</td>
          <td class="nowrap">${ago(g.lastActive)}</td>
          <td class="num">${num(g.jobs30)} <span class="muted">/ ${num(g.jobs)}</span></td>
          <td class="num">${inr(g.billed)}</td>
          <td class="num">${num(g.ai30)}</td>
          <td>${g.disabledAt ? '<span class="pill pill-bad">Paused</span>' : activity(g.lastActive)}</td>
        </tr>`,
      )
      .join('');
  }

  function activity(iso) {
    if (!iso) return '<span class="pill pill-plain">Not started</span>';
    const days = (Date.now() - new Date(iso).getTime()) / 86400000;
    if (days <= 7) return '<span class="pill pill-good">Active</span>';
    if (days <= 30) return '<span class="pill pill-warn">Quiet</span>';
    return '<span class="pill pill-plain">Inactive</span>';
  }

  $('#garage-q').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => reload(), 250);
  });
  $('#garage-table tbody').addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (tr) openGarage(tr.dataset.id);
  });
  $('#garage-table tbody').addEventListener('keydown', (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (tr && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openGarage(tr.dataset.id);
    }
  });

  /* ---------- Garage drawer ---------- */
  let lastFocus = null;

  function closeDrawer() {
    $('#drawer').hidden = true;
    $('#drawer-backdrop').hidden = true;
    lastFocus?.focus();
  }
  $('#drawer-close').addEventListener('click', closeDrawer);
  $('#drawer-backdrop').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('#drawer').hidden) closeDrawer();
  });

  async function openGarage(id) {
    lastFocus = document.activeElement;
    const body = $('#drawer-body');
    body.innerHTML = '<p class="muted">Loading…</p>';
    $('#drawer').hidden = false;
    $('#drawer-backdrop').hidden = false;
    $('#drawer-close').focus();
    try {
      const d = await api(`/garages/${id}`);
      renderGarage(d);
    } catch (ex) {
      body.innerHTML = `<p class="error">${esc(ex.message)}</p>`;
    }
  }

  function renderGarage(d) {
    const g = d.garage;
    const c = d.counts;
    const owner = d.users.find((u) => u.role === 'owner') || d.users[0];
    $('#drawer-body').innerHTML = `
      <h2 id="d-name">${esc(g.name)}</h2>
      <p class="meta">${g.disabledAt ? '<span class="pill pill-bad">Paused</span> ' : ''}Joined ${fmtDate(g.createdAt)}</p>
      <dl class="dl">
        <dt>Owner</dt><dd>${esc(owner?.name || '—')} · <a href="tel:${esc(g.phone)}">${esc(g.phone)}</a></dd>
        <dt>Address</dt><dd>${esc(g.address || '—')}</dd>
        <dt>GSTIN</dt><dd>${esc(g.gstin || '—')}</dd>
        <dt>Language</dt><dd>${esc(LANG[g.language] || g.language)}</dd>
        <dt>Logins</dt><dd>${d.users.map((u) => `${esc(u.phone)} (${esc(u.role)})`).join(', ')}</dd>
      </dl>
      <h3>Usage</h3>
      <div class="facts">
        <div class="fact"><div class="v">${num(c.jobs)}</div><div class="k">Job cards</div></div>
        <div class="fact"><div class="v">${num(c.bills)}</div><div class="k">Bills</div></div>
        <div class="fact"><div class="v">${inr(c.billed)}</div><div class="k">Billed</div></div>
        <div class="fact"><div class="v">${num(c.customers)}</div><div class="k">Customers</div></div>
        <div class="fact"><div class="v">${num(c.vehicles)}</div><div class="k">Vehicles</div></div>
        <div class="fact"><div class="v">${inr(c.udhaar)}</div><div class="k">Udhaar open</div></div>
        <div class="fact"><div class="v">${num(c.stockItems)}</div><div class="k">Stock items</div></div>
        <div class="fact"><div class="v">${num(c.photos)}</div><div class="k">Photos</div></div>
        <div class="fact"><div class="v">${num(c.ai)}</div><div class="k">AI · ${c.ai ? pct(c.aiConfirmed / c.ai) : '—'} saved</div></div>
      </div>
      <h3>Latest job cards</h3>
      ${
        d.jobs.length
          ? `<table class="mini">${d.jobs
              .map(
                (j) => `<tr><td>#${j.number}</td><td>${esc(j.plate)}</td><td><span class="pill pill-plain">${esc(j.status)}</span></td>
                <td class="num">${j.total != null ? inr(j.total) : ''}</td><td class="num muted">${fmtDate(j.createdAt)}</td></tr>`,
              )
              .join('')}</table>`
          : '<p class="muted">No job cards yet.</p>'
      }
      <div class="actions">
        <a class="btn btn-quiet" href="#ai" id="d-ai" style="display:inline-flex;align-items:center;text-decoration:none">See AI commands</a>
        ${
          g.disabledAt
            ? '<button type="button" class="btn btn-good" id="d-toggle">Resume garage</button>'
            : '<button type="button" class="btn btn-danger" id="d-toggle">Pause garage</button>'
        }
      </div>
      <p class="muted" style="margin-top:8px">${
        g.disabledAt ? 'Paused garages cannot log in or use the app. Their data is kept.' : 'Pausing blocks logins and app use within a minute. No data is deleted.'
      }</p>`;

    $('#d-ai').addEventListener('click', () => {
      aiGarage = { id: g.id, name: g.name };
      closeDrawer();
    });
    $('#d-toggle').addEventListener('click', async (e) => {
      const pausing = !g.disabledAt;
      if (pausing && !confirm(`Pause ${g.name}? They will not be able to use the app until you resume it.`)) return;
      e.target.disabled = true;
      try {
        await api(`/garages/${g.id}/${pausing ? 'disable' : 'enable'}`, { method: 'POST', body: {} });
        renderGarage(await api(`/garages/${g.id}`));
        if (current === 'garages') loadGarages();
      } catch (ex) {
        alert(ex.message);
        e.target.disabled = false;
      }
    });
  }

  /* ---------- AI log ---------- */
  let aiGarage = null;

  async function loadAi() {
    const params = new URLSearchParams({ status: $('#ai-status').value, kind: $('#ai-kind').value });
    if (aiGarage) params.set('garageId', aiGarage.id);
    const chip = $('#ai-garage-filter');
    chip.hidden = !aiGarage;
    if (aiGarage) {
      chip.innerHTML = `${esc(aiGarage.name)} <button type="button" aria-label="Show all garages">×</button>`;
      $('button', chip).onclick = () => {
        aiGarage = null;
        reload();
      };
    }
    const rows = await api(`/ai?${params}`);
    $('#ai-count').textContent = rows.length >= 200 ? 'Latest 200' : `${rows.length} command${rows.length === 1 ? '' : 's'}`;
    const tbody = $('#ai-table tbody');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty">No commands match these filters.</td></tr>';
      return;
    }
    tbody.innerHTML = rows
      .map((r) => {
        let result;
        if (r.intent === 'unknown') result = '<span class="pill pill-bad">Not understood</span>';
        else if (r.confirmed && r.changed.length) result = `<span class="pill pill-warn" title="Fields the mechanic fixed">Fixed: ${esc(r.changed.join(', '))}</span>`;
        else if (r.confirmed) result = '<span class="pill pill-good">Saved</span>';
        else result = '<span class="pill pill-plain">Not saved</span>';
        return `<tr>
          <td class="nowrap">${fmtTime(r.createdAt)}</td>
          <td>${esc(r.garageName)}</td>
          <td>${esc(KIND[r.kind] || r.kind)}</td>
          <td class="nowrap">${esc(INTENT[r.intent] || r.intent || '—')}</td>
          <td class="said">${esc(r.transcript || '—')}${r.reply ? `<div class="muted">AI: ${esc(r.reply)}</div>` : ''}</td>
          <td>${result}</td>
          <td class="num nowrap">${r.latencyMs ? (r.latencyMs / 1000).toFixed(1) + ' s' : '—'}</td>
        </tr>`;
      })
      .join('');
  }
  $('#ai-status').addEventListener('change', reload);
  $('#ai-kind').addEventListener('change', reload);

  /* ---------- Leads ---------- */
  let leadKind = 'all';
  const LEAD = { pilot: 'Pilot', contact: 'Contact', deletion: 'Deletion' };

  function setLeadBadge(n) {
    const b = $('#leads-badge');
    b.textContent = n;
    b.hidden = !n;
  }

  async function loadLeads() {
    const rows = await api(`/leads?kind=${leadKind}`);
    const tbody = $('#lead-table tbody');
    if (leadKind === 'all') setLeadBadge(rows.filter((r) => !r.handled).length);
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty">No leads here yet.</td></tr>';
      return;
    }
    tbody.innerHTML = rows
      .map(
        (r) => `<tr>
          <td class="nowrap">${fmtTime(r.createdAt)}</td>
          <td><span class="pill ${r.kind === 'deletion' ? 'pill-bad' : r.kind === 'pilot' ? 'pill-good' : 'pill-plain'}">${esc(LEAD[r.kind] || r.kind)}</span></td>
          <td>${esc(r.name || '—')}</td>
          <td class="nowrap">${r.phone ? `<a href="tel:${esc(r.phone)}">${esc(r.phone)}</a>` : '—'}</td>
          <td>${esc([r.garageName, r.city].filter(Boolean).join(' · ') || '—')}</td>
          <td class="said">${esc(r.message || '')}</td>
          <td><input type="checkbox" class="check" data-id="${r.id}" ${r.handled ? 'checked' : ''} aria-label="Handled"></td>
        </tr>`,
      )
      .join('');
  }

  $('#lead-table tbody').addEventListener('change', async (e) => {
    const box = e.target.closest('input[data-id]');
    if (!box) return;
    box.disabled = true;
    try {
      await api(`/leads/${box.dataset.id}`, { method: 'POST', body: { handled: box.checked } });
      if (leadKind === 'all') setLeadBadge($$('#lead-table input[data-id]:not(:checked)').length);
    } catch (ex) {
      box.checked = !box.checked;
      showError(ex.message);
    } finally {
      box.disabled = false;
    }
  });

  $('#lead-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-kind]');
    if (!b) return;
    leadKind = b.dataset.kind;
    $$('#lead-tabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    reload();
  });

  /* ---------- Start ---------- */
  function start() {
    $('#login').hidden = true;
    $('#app').hidden = false;
    route();
  }

  if (token) start();
  else signOut();
})();
