import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import crypto from "crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(__dirname, "data.json");
const PORT = process.env.PORT || 3003;

function loadData() {
  if (!fs.existsSync(DATA_FILE)) return { logs: {} };
  try { return JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); }
  catch { return { logs: {} }; }
}
function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}
function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

const DAILY_ITEMS = [
  { id: "d1", label: "Any closed transactions today?", priority: true },
  { id: "d2", label: "New listings coming to market?", priority: true },
  { id: "d3", label: "Realtor.com leads — any new / unclaimed?", priority: true },
  { id: "d4", label: "ISA leads — any new / follow-ups needed?", priority: true },
  { id: "d5", label: "Team leads — any new / follow-ups needed?", priority: false },
  { id: "d6", label: "MONDAYS — Check Maverick alerts", priority: false, mondays: true },
  { id: "d7", label: "MONDAYS — Trash leads in pond?", priority: false, mondays: true },
  { id: "d8", label: "MONDAYS — Send weekly seller email", priority: false, mondays: true },
  { id: "d9", label: "FRIDAYS — QC Progress check", priority: false, fridays: true },
];

const TUESDAY_ITEMS = [
  { id: "t1", label: "Tile?" },
  { id: "t2", label: "Home warranty?" },
  { id: "t3", label: "Lending?" },
  { id: "t4", label: "Zillow payments — logged & amount verified?" },
  { id: "t5", label: "Zillow status — updated to correct status?" },
  { id: "t6", label: "FUB status — updated for all transactions?" },
  { id: "t7", label: "Commission splits verified?" },
];

function getHTML(dateKey, logEntry) {
  const checked = logEntry?.checked || {};
  const notes = logEntry?.notes || {};
  const globalNote = logEntry?.globalNote || "";
  const today = new Date(dateKey + "T12:00:00");
  const dayName = today.toLocaleDateString("en-US", { weekday: "long" });
  const dateLabel = today.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const isMonday = today.getDay() === 1;
  const isTuesday = today.getDay() === 2;
  const isFriday = today.getDay() === 5;

  const totalDaily = DAILY_ITEMS.length;
  const doneDaily = DAILY_ITEMS.filter(i => checked[i.id]).length;
  const totalTue = TUESDAY_ITEMS.length;
  const doneTue = TUESDAY_ITEMS.filter(i => checked[i.id]).length;
  const totalAll = totalDaily + (isTuesday ? totalTue : 0);
  const doneAll = doneDaily + (isTuesday ? doneTue : 0);
  const pct = totalAll ? Math.round(doneAll / totalAll * 100) : 0;

  function itemRow(item, sectionColor) {
    const done = !!checked[item.id];
    const note = notes[item.id] || "";
    const priority = item.priority ? `<span class="priority">★</span>` : "";
    const monday = item.mondays ? `<span class="mon-tag">MON</span>` : "";
    const friday = item.fridays ? `<span class="fri-tag">FRI</span>` : "";
    return `
    <tr class="${done ? 'done' : ''}">
      <td class="cb-cell"><input type="checkbox" id="${item.id}" ${done ? 'checked' : ''} onchange="toggle('${item.id}', this.checked)"></td>
      <td class="label-cell"><label for="${item.id}">${priority}${monday}${friday}${item.label}</label></td>
      <td class="done-cell"><span class="${done ? 'done-badge' : 'pending-badge'}">${done ? 'Done' : 'Pending'}</span></td>
      <td class="note-cell"><input type="text" class="note-input" placeholder="Notes / Findings…" value="${note.replace(/"/g,'&quot;')}" onblur="saveNote('${item.id}', this.value)"></td>
    </tr>`;
  }

  const dailyRows = DAILY_ITEMS.map(i => itemRow(i, "#1e3a5f")).join("");
  const tuesdayRows = TUESDAY_ITEMS.map(i => itemRow(i, "#7c3aed")).join("");

  const tuesdaySection = `
    <div class="section">
      <div class="section-hdr tuesday">
        <span>📋 TUESDAY — Contract QC (Previous Week)</span>
        <span class="sec-count">${doneTue}/${totalTue}</span>
      </div>
      <table>
        <thead><tr>
          <th style="width:44px"></th>
          <th>Item</th>
          <th style="width:90px">Done?</th>
          <th style="width:260px">Notes / Findings</th>
        </tr></thead>
        <tbody>${tuesdayRows}</tbody>
      </table>
    </div>`;

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Daily QC — Kumler Group</title>
<style>
  * { box-sizing:border-box; margin:0; padding:0; }
  body { font-family:-apple-system,Helvetica,sans-serif; background:#f5f6fa; color:#1a1a2e; }

  .topbar { background:#1e3a5f; color:white; padding:16px 32px; display:flex; align-items:center; justify-content:space-between; }
  .topbar h1 { font-size:18px; font-weight:800; letter-spacing:.3px; }
  .topbar .sub { font-size:12px; color:#a8c4e0; margin-top:2px; }
  .topbar .date-nav { display:flex; align-items:center; gap:10px; }
  .topbar .date-nav input[type=date] { background:#2d4f78; border:1px solid #4a7099; color:white; padding:6px 10px; border-radius:6px; font-size:13px; cursor:pointer; }
  .topbar .date-nav input[type=date]::-webkit-calendar-picker-indicator { filter:invert(1); }
  .nav-btn { background:#2d4f78; border:1px solid #4a7099; color:white; padding:6px 12px; border-radius:6px; font-size:12px; cursor:pointer; }
  .nav-btn:hover { background:#3a6299; }

  .progress-bar { height:4px; background:#d0d7e8; }
  .progress-fill { height:4px; background:#2563eb; transition:width .3s; width:${pct}%; }
  .progress-label { background:white; padding:8px 32px; font-size:12px; color:#64748b; border-bottom:1px solid #e0e4f0; display:flex; gap:16px; align-items:center; }
  .progress-label strong { color:#1e3a5f; }
  .day-label { font-size:13px; font-weight:700; color:#1e3a5f; }

  .container { max-width:960px; margin:20px auto; padding:0 16px 40px; }
  .section { background:white; border-radius:10px; margin-bottom:14px; box-shadow:0 1px 4px rgba(0,0,0,.07); overflow:hidden; }
  .section-hdr { display:flex; justify-content:space-between; align-items:center; padding:11px 16px; font-size:12px; font-weight:800; text-transform:uppercase; letter-spacing:.5px; }
  .section-hdr.daily { background:#1e3a5f; color:white; }
  .section-hdr.tuesday { background:#7c3aed; color:white; }
  .section-hdr.notes-hdr { background:#374151; color:white; }
  .sec-count { font-size:12px; font-weight:700; opacity:.85; }

  table { width:100%; border-collapse:collapse; }
  th { text-align:left; padding:8px 12px; font-size:10px; font-weight:700; color:#888; text-transform:uppercase; letter-spacing:.4px; border-bottom:1px solid #e0e4f0; background:#f8faff; }
  td { padding:10px 12px; border-bottom:1px solid #f0f2f8; font-size:13.5px; vertical-align:middle; }
  tr:last-child td { border-bottom:none; }
  tr.done .label-cell label { color:#94a3b8; text-decoration:line-through; }
  tr:hover td { background:#fafbff; }
  tr.done td { background:#f0fdf4; }

  .cb-cell { width:44px; padding-left:14px; }
  .cb-cell input[type=checkbox] { width:17px; height:17px; cursor:pointer; accent-color:#1565c0; }
  .label-cell label { cursor:pointer; display:flex; align-items:center; gap:6px; }
  .priority { color:#f59e0b; font-size:12px; }
  .fri-tag { background:#dcfce7; color:#166534; border-radius:4px; font-size:10px; font-weight:700; padding:1px 5px; }
  .mon-tag { background:#dbeafe; color:#1e40af; font-size:9px; font-weight:800; padding:1px 5px; border-radius:8px; text-transform:uppercase; }

  .done-cell { width:90px; }
  .done-badge { background:#dcfce7; color:#15803d; font-size:10px; font-weight:700; padding:2px 8px; border-radius:10px; }
  .pending-badge { background:#f1f5f9; color:#94a3b8; font-size:10px; font-weight:700; padding:2px 8px; border-radius:10px; }

  .note-cell { width:260px; }
  .note-input { width:100%; border:1px solid #e0e4f0; border-radius:5px; padding:5px 8px; font-size:12px; color:#555; outline:none; background:#fafbff; font-family:inherit; }
  .note-input:focus { border-color:#1e3a5f; background:white; }

  .notes-section { background:white; border-radius:10px; box-shadow:0 1px 4px rgba(0,0,0,.07); overflow:hidden; margin-bottom:14px; }
  .notes-body { padding:14px 16px; }
  .notes-body textarea { width:100%; border:1px solid #e0e4f0; border-radius:6px; padding:10px; font-size:13px; color:#333; font-family:inherit; resize:vertical; outline:none; min-height:80px; }
  .notes-body textarea:focus { border-color:#1e3a5f; }
  .section-hdr.buyers { background:#0369a1; color:white; }
  .section-hdr.sellers { background:#b45309; color:white; }
  .tracker-table td { font-size:13px; padding:10px 12px; }
  .tracker-table input.person-name { border:1px solid #d1d5db; border-radius:5px; padding:5px 8px; font-size:13px; width:100%; font-family:inherit; outline:none; }
  .tracker-table input.person-name:focus { border-color:#1e3a5f; }
  .tracker-table textarea.person-note { border:1px solid #e0e4f0; border-radius:5px; padding:5px 8px; font-size:12px; width:100%; font-family:inherit; resize:vertical; min-height:42px; outline:none; color:#555; }
  .tracker-table textarea.person-note:focus { border-color:#1e3a5f; }
  .add-row-btn { background:#f0f4ff; border:1px dashed #c7d7f0; color:#1e3a5f; padding:7px 14px; border-radius:6px; font-size:12px; font-weight:600; cursor:pointer; margin:10px 12px; }
  .add-row-btn:hover { background:#dbeafe; }
  .del-btn { background:none; border:none; color:#f87171; font-size:16px; cursor:pointer; padding:0 4px; line-height:1; }
  .del-btn:hover { color:#dc2626; }

  .history-btn { background:#f0f4ff; color:#1e3a5f; border:1px solid #c7d7f0; padding:8px 16px; border-radius:7px; font-size:12px; font-weight:600; cursor:pointer; margin-bottom:14px; }
  .history-btn:hover { background:#dbeafe; }
  .recap-body { display:grid; grid-template-columns:1fr 1fr 1fr 1fr; gap:0; }
  .recap-block { padding:14px 16px; border-right:1px solid #f0f2f8; }
  .recap-block:last-child { border-right:none; }
  .recap-label { font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:.5px; color:#64748b; margin-bottom:6px; }
  .recap-area { width:100%; border:1px solid #e0e4f0; border-radius:6px; padding:8px 10px; font-size:13px; font-family:inherit; resize:vertical; min-height:80px; outline:none; color:#1e293b; }
  .recap-area:focus { border-color:#475569; }
  .date-input { border:1px solid #d1d5db; border-radius:5px; padding:5px 8px; font-size:12px; width:100%; font-family:inherit; outline:none; color:#1e293b; }
  .date-input:focus { border-color:#0369a1; }

  .toast { position:fixed; bottom:20px; right:20px; background:#1e3a5f; color:white; padding:10px 18px; border-radius:8px; font-size:12px; opacity:0; transition:opacity .3s; pointer-events:none; z-index:99; }
  .toast.show { opacity:1; }
</style></head>
<body>

<div class="topbar">
  <div>
    <h1>THE KUMLER GROUP — Daily QC Checklist</h1>
    <div class="sub">Operations quality control · ${dayName}, ${dateLabel}</div>
  </div>
  <div class="date-nav">
    <button class="nav-btn" onclick="changeDay(-1)">← Prev</button>
    <input type="date" id="datepicker" value="${dateKey}" onchange="goToDate(this.value)">
    <button class="nav-btn" onclick="changeDay(1)">Next →</button>
    <button class="nav-btn" onclick="goToDate('${todayKey()}')">Today</button>
  </div>
</div>

<div class="progress-bar"><div class="progress-fill" id="pbar"></div></div>
<div class="progress-label">
  <span class="day-label">${dayName}</span>
  <span><strong id="done-count">${doneAll}</strong> of <strong>${totalAll}</strong> items complete</span>
  <span><strong>${pct}%</strong></span>
  ${isMonday ? '<span style="background:#dbeafe;color:#1e40af;padding:2px 8px;border-radius:8px;font-size:11px;font-weight:700;">MONDAY</span>' : ''}
  ${isTuesday ? '<span style="background:#ede9fe;color:#7c3aed;padding:2px 8px;border-radius:8px;font-size:11px;font-weight:700;">TUESDAY</span>' : ''}
  ${isFriday ? '<span style="background:#dcfce7;color:#166534;padding:2px 8px;border-radius:8px;font-size:11px;font-weight:700;">FRIDAY</span>' : ''}
</div>

<div class="container">
  <div class="section">
    <div class="section-hdr daily">
      <span>📋 DAILY QC</span>
      <span class="sec-count">${doneDaily}/${totalDaily}</span>
    </div>
    <table>
      <thead><tr>
        <th style="width:44px"></th>
        <th>Item</th>
        <th style="width:90px">Done?</th>
        <th style="width:260px">Notes / Findings</th>
      </tr></thead>
      <tbody>${dailyRows}</tbody>
    </table>
  </div>

  ${isTuesday ? tuesdaySection : `
  <div class="section" style="padding:12px 16px;background:#fefce8;border:1px solid #fde68a;">
    <p style="font-size:12px;color:#92400e;font-weight:600;">📋 Tuesday Contract QC section is only shown on Tuesdays.</p>
  </div>`}

  <!-- Active Buyers -->
  <div class="section">
    <div class="section-hdr buyers">
      <span>🏠 ACTIVE BUYERS</span>
      <span class="sec-count" id="buyer-count"></span>
    </div>
    <table class="tracker-table" id="buyer-table">
      <thead><tr>
        <th style="width:180px">Buyer Name</th>
        <th style="width:130px">Close Date</th>
        <th style="width:150px">Inspection Period Ends</th>
        <th>Notes / Status</th>
        <th style="width:36px"></th>
      </tr></thead>
      <tbody id="buyer-rows"></tbody>
    </table>
    <button class="add-row-btn" onclick="addRow('buyer')">+ Add Buyer</button>
  </div>

  <!-- Active Sellers -->
  <div class="section">
    <div class="section-hdr sellers">
      <span>🏷️ ACTIVE SELLERS</span>
      <span class="sec-count" id="seller-count"></span>
    </div>
    <table class="tracker-table" id="seller-table">
      <thead><tr>
        <th style="width:150px">Seller Name</th>
        <th style="width:180px">Property Address</th>
        <th style="width:170px">Weekly Recap Sent</th>
        <th>Notes / Status</th>
        <th style="width:36px"></th>
      </tr></thead>
      <tbody id="seller-rows"></tbody>
    </table>
    <button class="add-row-btn" onclick="addRow('seller')">+ Add Seller</button>
  </div>

  <!-- Recaps -->
  <div class="section">
    <div class="section-hdr" style="background:#475569;color:white;">
      <span>📋 RECAPS</span>
    </div>
    <div class="recap-body">
      <div class="recap-block">
        <div class="recap-label">Yesterday</div>
        <textarea class="recap-area" id="recap-yesterday" placeholder="What happened yesterday…" onblur="saveRecap('yesterday', this.value)"></textarea>
      </div>
      <div class="recap-block">
        <div class="recap-label">Today</div>
        <textarea class="recap-area" id="recap-today" placeholder="What's happening today…" onblur="saveRecap('today', this.value)"></textarea>
      </div>
      <div class="recap-block">
        <div class="recap-label">Follow Ups</div>
        <textarea class="recap-area" id="recap-followups" placeholder="Pending follow ups…" onblur="saveRecap('followups', this.value)"></textarea>
      </div>
      <div class="recap-block">
        <div class="recap-label">Questions</div>
        <textarea class="recap-area" id="recap-questions" placeholder="Questions, items to clarify…" onblur="saveRecap('questions', this.value)"></textarea>
      </div>
    </div>
  </div>

  <!-- Weekly Deal Review -->
  <div class="section">
    <div class="section-hdr" style="background:#1e3a5f;color:white;">
      <span>📊 WEEKLY DEAL REVIEW</span>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:0;">
      <div style="padding:14px 16px;border-right:1px solid #f0f2f8;">
        <div class="recap-label" style="margin-bottom:6px;">1. Issues from last week?</div>
        <textarea class="recap-area" id="deal-issues" placeholder="Notes…" onblur="saveDealReview('issues', this.value)"></textarea>
      </div>
      <div style="padding:14px 16px;border-right:1px solid #f0f2f8;">
        <div class="recap-label" style="margin-bottom:6px;">2. Cross-check FUB &amp; Workbook</div>
        <textarea class="recap-area" id="deal-crosscheck" placeholder="Notes…" onblur="saveDealReview('crosscheck', this.value)"></textarea>
      </div>
      <div style="padding:14px 16px;border-right:1px solid #f0f2f8;">
        <div class="recap-label" style="margin-bottom:6px;">3. Pending items?</div>
        <textarea class="recap-area" id="deal-pending" placeholder="Notes…" onblur="saveDealReview('pending', this.value)"></textarea>
      </div>
      <div style="padding:14px 16px;">
        <div class="recap-label" style="margin-bottom:6px;">4. What can we improve?</div>
        <textarea class="recap-area" id="deal-improve" placeholder="Notes…" onblur="saveDealReview('improve', this.value)"></textarea>
      </div>
    </div>
  </div>

  <div class="notes-section">
    <div class="section-hdr notes-hdr"><span>📝 Notes</span></div>
    <div class="notes-body">
      <textarea id="global-note" placeholder="General notes, findings, follow-ups for today…" onblur="saveGlobalNote(this.value)">${globalNote}</textarea>
    </div>
  </div>

  <a href="/history"><button class="history-btn">📅 View Past Checklists</button></a>
</div>

<div class="toast" id="toast">Saved ✓</div>

<script>
const DATE_KEY = '${dateKey}';
const ALL_ITEMS = ${JSON.stringify([...DAILY_ITEMS, ...TUESDAY_ITEMS].map(i => i.id))};

async function toggle(id, val) {
  await fetch('/api/check', { method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ date: DATE_KEY, id, checked: val }) });
  const row = document.getElementById(id).closest('tr');
  row.classList.toggle('done', val);
  const badge = row.querySelector('.done-badge, .pending-badge');
  if (badge) { badge.textContent = val ? 'Done' : 'Pending'; badge.className = val ? 'done-badge' : 'pending-badge'; }
  updateProgress();
  showToast();
}
async function saveNote(id, val) {
  await fetch('/api/note', { method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ date: DATE_KEY, id, note: val }) });
  showToast();
}
async function saveGlobalNote(val) {
  await fetch('/api/global-note', { method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ date: DATE_KEY, note: val }) });
  showToast();
}
function updateProgress() {
  const boxes = document.querySelectorAll('input[type=checkbox]');
  const done = [...boxes].filter(b=>b.checked).length;
  const total = boxes.length;
  const pct = Math.round(done/total*100);
  document.getElementById('pbar').style.width = pct + '%';
  document.getElementById('done-count').textContent = done;
}
function changeDay(offset) {
  const d = new Date(DATE_KEY + 'T12:00:00');
  d.setDate(d.getDate() + offset);
  window.location.href = '/?date=' + d.toISOString().slice(0,10);
}
function goToDate(val) { if (val) window.location.href = '/?date=' + val; }
let toastTimer;
function showToast() {
  const t = document.getElementById('toast');
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1500);
}

// Buyers / Sellers tracker
let trackerData = { buyers: [], sellers: [] };

async function loadTracker() {
  const res = await fetch('/api/tracker?date=' + DATE_KEY);
  trackerData = await res.json();
  renderRows('buyer', trackerData.buyers || []);
  renderRows('seller', trackerData.sellers || []);
}

function renderRows(type, rows) {
  const tbody = document.getElementById(type + '-rows');
  tbody.innerHTML = '';
  rows.forEach((r, i) => {
    const tr = document.createElement('tr');
    if (type === 'buyer') {
      tr.innerHTML = \`
        <td><input class="person-name" value="\${r.name||''}" placeholder="Buyer name" onblur="saveTracker('buyer',\${i},'name',this.value)"></td>
        <td><input class="date-input" type="date" value="\${r.closeDate||''}" onchange="saveTracker('buyer',\${i},'closeDate',this.value)"></td>
        <td><input class="date-input" type="date" value="\${r.inspectionEnd||''}" onchange="saveTracker('buyer',\${i},'inspectionEnd',this.value)"></td>
        <td><textarea class="person-note" placeholder="Status, notes, next steps…" onblur="saveTracker('buyer',\${i},'note',this.value)">\${r.note||''}</textarea></td>
        <td><button class="del-btn" onclick="deleteRow('buyer',\${i})">×</button></td>
      \`;
    } else {
      const sentDate = r.weeklySentDate || '';
      const sentLabel = sentDate ? \`Sent \${new Date(sentDate+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})}\` : 'Not sent';
      const sentColor = sentDate ? '#15803d' : '#dc2626';
      tr.innerHTML = \`
        <td><input class="person-name" value="\${r.name||''}" placeholder="Seller name" onblur="saveTracker('seller',\${i},'name',this.value)"></td>
        <td><input class="person-name" value="\${r.address||''}" placeholder="Property address" onblur="saveTracker('seller',\${i},'address',this.value)"></td>
        <td style="white-space:nowrap;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span style="font-size:11px;font-weight:700;color:\${sentColor};">\${sentLabel}</span>
            <input class="date-input" type="date" value="\${sentDate}" title="Date weekly recap sent" onchange="saveTracker('seller',\${i},'weeklySentDate',this.value);location.reload();" style="width:130px;">
          </div>
        </td>
        <td><textarea class="person-note" placeholder="Status, notes, next steps…" onblur="saveTracker('seller',\${i},'note',this.value)">\${r.note||''}</textarea></td>
        <td><button class="del-btn" onclick="deleteRow('seller',\${i})">×</button></td>
      \`;
    }
    tbody.appendChild(tr);
  });
  document.getElementById(type + '-count').textContent = rows.length + ' active';
}

function addRow(type) {
  trackerData[type + 's'] = trackerData[type + 's'] || [];
  trackerData[type + 's'].push({ name: '', note: '' });
  renderRows(type, trackerData[type + 's']);
  saveTrackerData();
}

function deleteRow(type, idx) {
  trackerData[type + 's'].splice(idx, 1);
  renderRows(type, trackerData[type + 's']);
  saveTrackerData();
}

function saveTracker(type, idx, field, val) {
  if (!trackerData[type + 's'][idx]) return;
  trackerData[type + 's'][idx][field] = val;
  saveTrackerData();
}

async function saveTrackerData() {
  await fetch('/api/tracker', { method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ date: DATE_KEY, data: trackerData }) });
  showToast();
}

loadTracker();

async function loadRecaps() {
  const res = await fetch('/api/recaps?date=' + DATE_KEY);
  const recaps = await res.json();
  document.getElementById('recap-yesterday').value = recaps.yesterday || '';
  document.getElementById('recap-today').value = recaps.today || '';
  document.getElementById('recap-followups').value = recaps.followups || '';
  document.getElementById('recap-questions').value = recaps.questions || '';
}

async function saveRecap(field, val) {
  await fetch('/api/recaps', { method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ date: DATE_KEY, field, value: val }) });
  showToast();
}

loadRecaps();

async function loadDealReview() {
  const res = await fetch('/api/dealreview?date=' + DATE_KEY);
  const d = await res.json();
  document.getElementById('deal-issues').value = d.issues || '';
  document.getElementById('deal-crosscheck').value = d.crosscheck || '';
  document.getElementById('deal-pending').value = d.pending || '';
  document.getElementById('deal-improve').value = d.improve || '';
}

async function saveDealReview(field, val) {
  await fetch('/api/dealreview', { method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ date: DATE_KEY, field, value: val }) });
  showToast();
}

loadDealReview();

// Key Dates
let keyDates = { buyer: [], seller: [] };

async function loadKeyDates() {
  const res = await fetch('/api/keydates?date=' + DATE_KEY);
  keyDates = await res.json();
  renderDateRows('buyer', keyDates.buyer || []);
  renderDateRows('seller', keyDates.seller || []);
}

function renderDateRows(type, rows) {
  const tbody = document.getElementById(type + '-date-rows');
  tbody.innerHTML = '';
  rows.forEach((r, i) => {
    const tr = document.createElement('tr');
    tr.innerHTML = \`
      <td><input class="person-name" value="\${r.label||''}" placeholder="e.g. Inspection Deadline" onblur="saveDateRow('\${type}',\${i},'label',this.value)"></td>
      <td><input class="date-input" type="date" value="\${r.date||''}" onchange="saveDateRow('\${type}',\${i},'date',this.value)"></td>
      <td><input class="person-name" value="\${r.note||''}" placeholder="Notes…" onblur="saveDateRow('\${type}',\${i},'note',this.value)"></td>
      <td><button class="del-btn" onclick="deleteDateRow('\${type}',\${i})">×</button></td>
    \`;
    tbody.appendChild(tr);
  });
}

function addDateRow(type) {
  keyDates[type] = keyDates[type] || [];
  keyDates[type].push({ label: '', date: '', note: '' });
  renderDateRows(type, keyDates[type]);
  saveKeyDates();
}

function deleteDateRow(type, idx) {
  keyDates[type].splice(idx, 1);
  renderDateRows(type, keyDates[type]);
  saveKeyDates();
}

function saveDateRow(type, idx, field, val) {
  if (!keyDates[type][idx]) return;
  keyDates[type][idx][field] = val;
  saveKeyDates();
}

async function saveKeyDates() {
  await fetch('/api/keydates', { method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ date: DATE_KEY, data: keyDates }) });
  showToast();
}

loadKeyDates();
</script>
</body></html>`;
}

function getHistoryHTML(data) {
  const logs = data.logs || {};
  const dates = Object.keys(logs).sort().reverse();
  const rows = dates.map(d => {
    const log = logs[d];
    const checked = log.checked || {};
    const allItems = [...DAILY_ITEMS, ...TUESDAY_ITEMS];
    const done = allItems.filter(i => checked[i.id]).length;
    const pct = Math.round(done / allItems.length * 100);
    const date = new Date(d + 'T12:00:00');
    const label = date.toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric', year:'numeric' });
    return `<tr onclick="window.location='/?date=${d}'" style="cursor:pointer">
      <td><strong>${label}</strong></td>
      <td>${done}/${allItems.length}</td>
      <td>
        <div style="display:flex;align-items:center;gap:8px">
          <div style="flex:1;height:7px;background:#e0e4f0;border-radius:4px;min-width:120px">
            <div style="width:${pct}%;height:7px;background:${pct===100?'#15803d':'#1565c0'};border-radius:4px"></div>
          </div>
          <span style="font-size:12px;font-weight:600;color:#555">${pct}%</span>
        </div>
      </td>
      <td style="font-size:12px;color:#64748b">${(log.globalNote||'').slice(0,60)||'—'}</td>
    </tr>`;
  }).join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<title>QC History — Kumler Group</title>
<style>
  * { box-sizing:border-box; margin:0; padding:0; }
  body { font-family:-apple-system,Helvetica,sans-serif; background:#f5f6fa; }
  .topbar { background:#1e3a5f; color:white; padding:16px 32px; display:flex; align-items:center; gap:16px; }
  .topbar a { color:#a8c4e0; font-size:13px; text-decoration:none; }
  .topbar h1 { font-size:17px; font-weight:700; }
  .container { max-width:900px; margin:28px auto; padding:0 16px; }
  .card { background:white; border-radius:10px; box-shadow:0 1px 4px rgba(0,0,0,.07); overflow:hidden; }
  table { width:100%; border-collapse:collapse; }
  th { text-align:left; padding:10px 16px; background:#f0f4ff; font-size:11px; color:#555; font-weight:700; text-transform:uppercase; border-bottom:1px solid #e0e4f0; }
  td { padding:12px 16px; border-bottom:1px solid #f0f2f8; font-size:14px; }
  tr:last-child td { border-bottom:none; }
  tr:hover td { background:#f7f9ff; }
</style></head><body>
<div class="topbar">
  <a href="/">← Back to Today</a>
  <h1>QC Checklist History</h1>
</div>
<div class="container">
  <div class="card">
    ${dates.length === 0
      ? '<div style="padding:40px;text-align:center;color:#888">No history yet.</div>'
      : `<table><thead><tr><th>Date</th><th>Completed</th><th>Progress</th><th>Notes</th></tr></thead><tbody>${rows}</tbody></table>`}
  </div>
</div>
</body></html>`;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;

  // History page
  if (pathname === '/history') {
    const data = loadData();
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(getHistoryHTML(data));
    return;
  }

  // Main checklist
  if (pathname === '/' || pathname === '') {
    const data = loadData();
    const dateKey = url.searchParams.get('date') || todayKey();
    if (!data.logs[dateKey]) {
      // Carry over previous day's non-checkbox data
      const prev = new Date(dateKey + 'T12:00:00');
      prev.setDate(prev.getDate() - 1);
      const prevKey = prev.toISOString().slice(0, 10);
      const prevLog = data.logs[prevKey] || {};
      data.logs[dateKey] = {
        checked: {},
        notes: {},
        globalNote: '',
        tracker: prevLog.tracker ? JSON.parse(JSON.stringify(prevLog.tracker)) : { buyers: [], sellers: [] },
        recaps: prevLog.recaps ? JSON.parse(JSON.stringify(prevLog.recaps)) : {},
        dealReview: prevLog.dealReview ? JSON.parse(JSON.stringify(prevLog.dealReview)) : {},
      };
      saveData(data);
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(getHTML(dateKey, data.logs[dateKey]));
    return;
  }

  // API — toggle checkbox
  if (req.method === 'POST' && pathname === '/api/check') {
    let body = '';
    req.on('data', d => body += d);
    req.on('end', () => {
      const { date, id, checked } = JSON.parse(body);
      const data = loadData();
      if (!data.logs[date]) data.logs[date] = { checked:{}, notes:{}, globalNote:'' };
      data.logs[date].checked[id] = checked;
      saveData(data);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    return;
  }

  // API — save item note
  if (req.method === 'POST' && pathname === '/api/note') {
    let body = '';
    req.on('data', d => body += d);
    req.on('end', () => {
      const { date, id, note } = JSON.parse(body);
      const data = loadData();
      if (!data.logs[date]) data.logs[date] = { checked:{}, notes:{}, globalNote:'' };
      if (!data.logs[date].notes) data.logs[date].notes = {};
      data.logs[date].notes[id] = note;
      saveData(data);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    return;
  }

  // API — save global note
  if (req.method === 'POST' && pathname === '/api/global-note') {
    let body = '';
    req.on('data', d => body += d);
    req.on('end', () => {
      const { date, note } = JSON.parse(body);
      const data = loadData();
      if (!data.logs[date]) data.logs[date] = { checked:{}, notes:{}, globalNote:'' };
      data.logs[date].globalNote = note;
      saveData(data);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    return;
  }

  // API — get key dates
  if (req.method === 'GET' && pathname === '/api/keydates') {
    const dateKey = url.searchParams.get('date') || todayKey();
    const data = loadData();
    const kd = data.logs[dateKey]?.keyDates || { buyer: [], seller: [] };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(kd));
    return;
  }

  // API — save key dates
  if (req.method === 'POST' && pathname === '/api/keydates') {
    let body = '';
    req.on('data', d => body += d);
    req.on('end', () => {
      const { date, data: kd } = JSON.parse(body);
      const data = loadData();
      if (!data.logs[date]) data.logs[date] = { checked:{}, notes:{}, globalNote:'' };
      data.logs[date].keyDates = kd;
      saveData(data);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    return;
  }

  // API — get deal review
  if (req.method === 'GET' && pathname === '/api/dealreview') {
    const dateKey = url.searchParams.get('date') || todayKey();
    const data = loadData();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data.logs[dateKey]?.dealReview || {}));
    return;
  }

  // API — save deal review
  if (req.method === 'POST' && pathname === '/api/dealreview') {
    let body = '';
    req.on('data', d => body += d);
    req.on('end', () => {
      const { date, field, value } = JSON.parse(body);
      const data = loadData();
      if (!data.logs[date]) data.logs[date] = { checked:{}, notes:{}, globalNote:'' };
      if (!data.logs[date].dealReview) data.logs[date].dealReview = {};
      data.logs[date].dealReview[field] = value;
      saveData(data);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    return;
  }

  // API — get recaps
  if (req.method === 'GET' && pathname === '/api/recaps') {
    const dateKey = url.searchParams.get('date') || todayKey();
    const data = loadData();
    const recaps = data.logs[dateKey]?.recaps || {};
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(recaps));
    return;
  }

  // API — save recap
  if (req.method === 'POST' && pathname === '/api/recaps') {
    let body = '';
    req.on('data', d => body += d);
    req.on('end', () => {
      const { date, field, value } = JSON.parse(body);
      const data = loadData();
      if (!data.logs[date]) data.logs[date] = { checked:{}, notes:{}, globalNote:'' };
      if (!data.logs[date].recaps) data.logs[date].recaps = {};
      data.logs[date].recaps[field] = value;
      saveData(data);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    return;
  }

  // API — get tracker (buyers/sellers)
  if (req.method === 'GET' && pathname === '/api/tracker') {
    const dateKey = url.searchParams.get('date') || todayKey();
    const data = loadData();
    const tracker = data.logs[dateKey]?.tracker || { buyers: [], sellers: [] };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(tracker));
    return;
  }

  // API — save tracker
  if (req.method === 'POST' && pathname === '/api/tracker') {
    let body = '';
    req.on('data', d => body += d);
    req.on('end', () => {
      const { date, data: td } = JSON.parse(body);
      const data = loadData();
      if (!data.logs[date]) data.logs[date] = { checked:{}, notes:{}, globalNote:'' };
      data.logs[date].tracker = td;
      saveData(data);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, () => console.log(`QC Checklist running on http://localhost:${PORT}`));
