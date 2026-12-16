// ==UserScript==
// @name         Báo cáo QĐ 97 - Tự điền Mẫu 2 từ Excel
// @namespace    baocaohcdc
// @version      1.4
// @match        https://baocaohcdc.com/*
// @grant        none
// @updateURL    https://raw.githubusercontent.com/bsdha/bsdha.github.io/refs/heads/main/js/baocao_hcdc_qd97.meta.js
// @downloadURL  https://raw.githubusercontent.com/bsdha/bsdha.github.io/refs/heads/main/js/baocao_hcdc_qd97.user.js
// ==/UserScript==
(function () {
  'use strict';

    const DISEASES = {
    hypertension:  { name: 'Tăng huyết áp',          icd: [['I', 10, 15]] },
    diabetes:      { name: 'Đái tháo đường',         icd: [['E', 10, 14]] },
    copd:          { name: 'Bệnh phổi tắc nghẽn MT', icd: [['J', 43, 44]] },
    asthma:        { name: 'Hen phế quản',           icd: [['J', 45, 46]] },
    cancer:        { name: 'Ung thư',                icd: [['C', 0, 97]], anyVisit: true }, // mẫu hỏi mọi hoạt động khám/điều trị/theo dõi, không cần kê thuốc
    stroke:        { name: 'Đột quỵ',                icd: [['I', 60, 64], ['I', 69, 69]] },
    schizophrenia: { name: 'Tâm thần phân liệt',     icd: [['F', 20, 29]] },
    depression:    { name: 'Rối loạn trầm cảm',      icd: [['F', 32, 33]] },
    dementia:      { name: 'Sa sút trí tuệ',         icd: [['F', 0, 3], ['G', 30, 30]] },
  };
  const FILL_FIELDS = ['visit_12_months', 'visit_3_months', 'visit_period'];
  // Mẫu 2 hỏi SỐ NGƯỜI BỆNH (mỗi người đếm 1 lần trong kỳ), không phải số lượt khám
  const FIELD_VALUE = {
    visit_12_months: (r) => r.p12,
    visit_3_months: (r) => r.p3,
    visit_period: (r) => r.p1,
  };
  const SKIP_FIELDS = ['target_reached', 'rehabilitation_good'];
  const SHEETJS = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
  const LABEL = '📥 Nạp Excel & điền Mẫu 2';

  // ---- Kích hoạt: mã máy -> mã kích hoạt 4 ký tự (admin dùng hcdc97-admin.html, cùng SALT) ----
  const SALT = '92a899f95f0a12e7';
  const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function actCode(mid) {
    const s = SALT + '|' + String(mid).toUpperCase().replace(/[^A-Z0-9]/g, '');
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    let n = (h1 ^ h2) >>> 0, out = '';
    for (let i = 0; i < 4; i++) { out += ALPHA[n & 31]; n >>>= 5; }
    return out;
  }
  const ADMIN_CONTACT = 'Liên hệ admin để nhận mã kích hoạt.'; // sửa thành Zalo/SĐT của bạn
  const store = {
    get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  function machineId() {
    let id = store.get('bc97_mid').replace(/[^A-Z0-9]/g, '');
    if (id.length !== 8) {
      const a = new Uint8Array(8);
      (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(a) : a.forEach((_, i) => (a[i] = Math.random() * 256));
      id = [...a].map((x) => ALPHA[x & 31]).join('');
      store.set('bc97_mid', id);
    }
    return id.slice(0, 4) + '-' + id.slice(4);
  }
  const isActivated = () => store.get('bc97_act') === actCode(machineId());
  const curLabel = () => LABEL + (isActivated() ? '' : ' 🔒');

  const DAY = 86400000;
  const norm = (v) => String(v == null ? '' : v).normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
  const isVisible = (el) => !!(el && (el.offsetParent !== null || el.getClientRects().length));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function readSelect(suffix) {
    const s = [...document.querySelectorAll('select')].filter((x) => x.id && x.id.endsWith(suffix)).find(isVisible);
    return s ? { value: s.value, text: s.options[s.selectedIndex] ? s.options[s.selectedIndex].text : '' } : null;
  }
  function pageMonthYear() {
    const m = readSelect('_qd97_month') || readSelect('_month');
    const y = readSelect('_qd97_year') || readSelect('_month_year');
    const num = (o, lo, hi) => {
      if (!o) return null;
      for (const t of [o.value, o.text])
        for (const x of String(t).match(/\d+/g) || []) if (+x >= lo && +x <= hi) return +x;
      return null;
    };
    return { month: num(m, 1, 12), year: num(y, 2000, 2100) };
  }

  function loadSheetJS() {
    if (window.XLSX) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = SHEETJS; s.onload = res;
      s.onerror = () => rej(new Error('Không tải được thư viện đọc Excel.'));
      document.head.appendChild(s);
    });
  }
  async function readSheets(file) {
    await loadSheetJS();
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellStyles: false, cellHTML: false });
    return wb.SheetNames.map((n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '', blankrows: false }));
  }

  const ICD_RE = /^\s*\(?([A-Z])(\d{2})(?:\.\d+)?\)?\s*[-\s]/;
  function icdCodes(text) {
    const out = [];
    String(text || '').split(';').forEach((seg) => { const m = ICD_RE.exec(seg); if (m) out.push([m[1], +m[2]]); });
    return out;
  }
  function diseasesOf(text) {
    const set = new Set();
    for (const [L, n] of icdCodes(text))
      for (const [k, d] of Object.entries(DISEASES))
        if (d.icd.some(([l, lo, hi]) => l === L && n >= lo && n <= hi)) set.add(k);
    return set;
  }

  // ---- Nhận diện cột theo TÊN cột (không phụ thuộc vị trí). Thêm tên khác vào ALIAS nếu file mới đặt tên khác. ----
  const ALIAS = {
    name: ['họ tên', 'họ và tên', 'tên bệnh nhân', 'ten_benh_nhan', 'tên bn'],
    pid: ['pid', 'mã bn', 'mã bệnh nhân', 'ma_benh_nhan', 'mã người bệnh'],
    diag: ['chẩn đoán', 'chẩn đoán chính', 'chan_doan'],
    tx: ['hướng điều trị'],
    date: ['ngày tạo', 'ngày khám', 'ngày ra', 'ngayra', 'ngày vào khám'],
    bhyt: ['số thẻ bhyt', 'so_the_bhyt', 'số thẻ bảo hiểm y tế', 'mã thẻ bhyt'],
  };
  const findCol = (hr, names) => { for (const n of names) { const i = hr.indexOf(n); if (i >= 0) return i; } return -1; };
  function detectLayout(rows) {
    for (let i = 0; i < Math.min(rows.length, 60); i++) {
      const hr = rows[i].map(norm);
      const L = { header: i };
      for (const k of Object.keys(ALIAS)) L[k] = findCol(hr, ALIAS[k]);
      if (L.name >= 0 && L.diag >= 0 && L.date >= 0 && L.pid >= 0) return L;
    }
    return null;
  }

  // Trả về { ymd:'YYYY-MM-DD', hm:'HH:MM' | '' }
  const p2 = (n) => String(n).padStart(2, '0');
  function parseDT(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date) return { ymd: `${v.getFullYear()}-${p2(v.getMonth() + 1)}-${p2(v.getDate())}`, hm: `${p2(v.getHours())}:${p2(v.getMinutes())}` };
    if (typeof v === 'number') {
      const d = new Date(Math.round(v * DAY) - 25569 * DAY);
      const hm = v % 1 ? `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}` : '';
      return { ymd: `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`, hm };
    }
    const s = String(v).trim();
    let m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\D+(\d{1,2}):(\d{2}))?/);
    if (m) return { ymd: `${m[3]}-${p2(m[2])}-${p2(m[1])}`, hm: m[4] ? `${p2(m[4])}:${m[5]}` : '' };
    m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:\D+(\d{1,2}):(\d{2}))?/);
    return m ? { ymd: `${m[1]}-${p2(m[2])}-${p2(m[3])}`, hm: m[4] ? `${p2(m[4])}:${m[5]}` : '' } : null;
  }
  const ymdParts = (ymd) => ymd.split('-').map(Number);
  const dayNo = (ymd) => { const [y, m, d] = ymdParts(ymd); return Math.round(Date.UTC(y, m - 1, d) / DAY); };
  const monthNo = (ymd) => { const [y, m] = ymdParts(ymd); return y * 12 + m - 1; };
  const monthLabel = (n) => (n % 12 + 1) + '/' + Math.floor(n / 12);

  // File Excel -> danh sách lượt khám chuẩn hoá (mỗi lượt 1 bản ghi, khoá k = PID + ngày giờ)
  function toRecords(sheets, fname) {
    let L = null, rows = null;
    for (const sh of sheets) { const l = detectLayout(sh); if (l) { L = l; rows = sh; break; } }
    if (!L) throw new Error('Không nhận ra cột trong file "' + fname + '". Cần có các cột: PID (hoặc Mã BN), Họ tên, Chẩn đoán, Ngày tạo (và nên có Hướng điều trị).');
    const recs = [], seen = new Map(); let skipped = 0;
    for (let i = L.header + 1; i < rows.length; i++) {
      const r = rows[i];
      const name = String(r[L.name] || '').trim();
      const pid = String(r[L.pid] || '').trim();
      if (!name || /^\d{1,3}$/.test(name) || !pid) { skipped++; continue; }
      const dt = parseDT(r[L.date]);
      if (!dt) { skipped++; continue; }
      const diag = String(r[L.diag] || '').trim();
      const tx = L.tx >= 0 ? String(r[L.tx] || '').trim() : '';
      const bhyt = L.bhyt >= 0 ? String(r[L.bhyt] || '').replace(/\s+/g, '').toUpperCase() : '';
      // Nhiều dòng cùng PID + cùng ngày giờ trong 1 file vẫn là các lượt riêng: đánh số thứ tự để nạp lại file không bị đếm đôi
      const bk = pid + '|' + dt.ymd + '|' + dt.hm + (dt.hm ? '' : '|' + norm(diag));
      const n = seen.get(bk) || 0; seen.set(bk, n + 1);
      recs.push({ k: n ? bk + '#' + n : bk, pid, name, bhyt, ymd: dt.ymd, hm: dt.hm, diag, tx, noTx: L.tx < 0, src: fname });
    }
    return { recs, skipped, hasTx: L.tx >= 0 };
  }

  // ---- Kho lưu lâu dài trong trình duyệt (IndexedDB, theo trang baocaohcdc.com) ----
  const DB_NAME = 'bc97_db', STORE = 'visits';
  let _db = null;
  function dbOpen() {
    if (_db) return Promise.resolve(_db);
    return new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('Trình duyệt không hỗ trợ lưu dữ liệu (IndexedDB).'));
      const q = indexedDB.open(DB_NAME, 2);
      q.onupgradeneeded = () => {
        const d = q.result;
        if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'k' });
        if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta');
      };
      q.onsuccess = () => { _db = q.result; res(_db); };
      q.onerror = () => rej(q.error || new Error('Không mở được kho dữ liệu.'));
    });
  }
  const idbDone = (tx) => new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error); });
  async function dbAll() {
    const db = await dbOpen();
    return new Promise((res, rej) => { const q = db.transaction(STORE).objectStore(STORE).getAll(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  }
  async function dbPut(list) {
    if (!list.length) return;
    const db = await dbOpen(), tx = db.transaction(STORE, 'readwrite'), os = tx.objectStore(STORE);
    list.forEach((x) => os.put(x));
    await idbDone(tx);
  }
  async function dbClear() { const db = await dbOpen(), tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).clear(); await idbDone(tx); }

  // ---- Thư mục sao lưu trên máy (File System Access API: Chrome/Edge). Chọn thư mục nằm trong Google Drive / OneDrive
  // (bản cài trên máy) thì file còn được đồng bộ lên online. ----
  const BACKUP_NAME = 'bc97_backup.json';
  const hasFS = () => typeof window.showDirectoryPicker === 'function';
  async function metaGet(k) { const db = await dbOpen(); return new Promise((res) => { const q = db.transaction('meta').objectStore('meta').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); }
  async function metaSet(k, v) { const db = await dbOpen(), tx = db.transaction('meta', 'readwrite'); tx.objectStore('meta').put(v, k); await idbDone(tx); }
  const getDir = () => metaGet('dir');
  // Quyền: cần gọi trong thao tác bấm chuột (request=true) thì trình duyệt mới hiện hộp xin quyền
  async function dirPerm(h, request) {
    if (!h) return false;
    try {
      const o = { mode: 'readwrite' };
      if ((await h.queryPermission(o)) === 'granted') return true;
      return request ? (await h.requestPermission(o)) === 'granted' : false;
    } catch (e) { return false; }
  }
  async function chooseDir() {
    const h = await window.showDirectoryPicker({ id: 'bc97', mode: 'readwrite' });
    await metaSet('dir', h);
    return h;
  }
  async function writeFileTo(dir, name, data) {
    const fh = await dir.getFileHandle(name, { create: true });
    const w = await fh.createWritable(); await w.write(data); await w.close();
  }
  async function dirHas(dir, name) { try { await dir.getFileHandle(name); return true; } catch (e) { return false; } }
  async function listDirFiles(dir, depth = 0) {
    const out = [];
    for await (const [name, h] of dir.entries()) {
      if (h.kind === 'file') {
        if (/^~\$/.test(name)) continue;
        if (/\.(xlsx|xls)$/i.test(name) || /^bc97_backup.*\.json$/i.test(name)) out.push(await h.getFile());
      } else if (depth < 2) out.push(...(await listDirFiles(h, depth + 1)));
    }
    return out;
  }
  // Ghi toàn bộ kho ra bc97_backup.json trong thư mục (gọi sau mỗi lần nạp)
  async function backupToDir(dir) {
    const all = await dbAll();
    await writeFileTo(dir, BACKUP_NAME, JSON.stringify({ app: 'bc97', v: 1, at: new Date().toISOString(), visits: all }));
    return all.length;
  }

  // Gộp bản ghi mới vào kho: trùng khoá thì lấy bản mới (nạp lại cùng tháng / file chồng ngày không bị đếm đôi),
  // trừ khi bản mới thiếu chẩn đoán còn bản cũ đã có.
  async function mergeRecords(recs) {
    const have = new Map((await dbAll()).map((x) => [x.k, x]));
    const put = []; let added = 0, updated = 0, same = 0;
    for (const r of recs) {
      const o = have.get(r.k);
      if (!o) { added++; put.push(r); have.set(r.k, r); }
      else if (r.diag || !o.diag) {
        if (o.diag === r.diag && o.tx === r.tx && (o.bhyt || '') === (r.bhyt || '')) same++; else { updated++; put.push(r); have.set(r.k, r); }
      } else same++;
    }
    await dbPut(put);
    return { added, updated, same };
  }

  // Mẫu 2 đếm SỐ NGƯỜI BỆNH khác nhau: 12 tháng = tháng báo cáo + 11 tháng trước; 3 tháng = tháng báo cáo + 2 tháng trước;
  // p1 = người có lượt khám trong chính tháng báo cáo. Không lùi quá tháng đầu tiên có trong kho dữ liệu.
  // Một người = 1 số thẻ BHYT (nếu có), không thì 1 PID. Các bệnh khác ung thư chỉ tính lượt có kê thuốc.
  function analyze(all, month, year) {
    const st = { totalRows: all.length, inMonth: 0, inMonthRx: 0, ncdRows: 0 };
    const keys = Object.keys(DISEASES);
    const people = {};
    keys.forEach((k) => { people[k] = new Map(); });
    let first = Infinity;
    const months = new Set();
    const cur = year * 12 + month - 1;

    for (const r of all) {
      const mn = monthNo(r.ymd);
      months.add(mn);
      if (mn < first) first = mn;
      const inMonth = mn === cur;
      const rx = r.noTx || /kê đơn|thuốc/i.test(r.tx);
      const ds = diseasesOf(r.diag);
      if (inMonth) { st.inMonth++; if (rx) st.inMonthRx++; if (ds.size) st.ncdRows++; }
      if (!ds.size) continue;
      const id = r.bhyt ? 'B:' + r.bhyt : 'P:' + r.pid;
      for (const k of ds) {
        if (!rx && !DISEASES[k].anyVisit) continue;
        let o = people[k].get(id);
        if (!o) people[k].set(id, (o = { ms: new Set(), n: 0 }));
        o.ms.add(mn);
        if (mn <= cur && mn >= cur - 11) o.n++;
      }
    }

    const win = { first, cur, from12: Math.max(cur - 11, first), from3: Math.max(cur - 2, first), missing: [] };
    for (let m = win.from12; m <= cur; m++) if (!months.has(m)) win.missing.push(monthLabel(m));
    const result = {};
    for (const k of keys) {
      const r = { visits: 0, p12: 0, p3: 0, p1: 0 };
      for (const o of people[k].values()) {
        let a12 = false, a3 = false;
        for (const m of o.ms) { if (m >= win.from12 && m <= cur) a12 = true; if (m >= win.from3 && m <= cur) a3 = true; }
        if (a12) r.p12++;
        if (a3) r.p3++;
        if (o.ms.has(cur)) r.p1++;
        r.visits += o.n;
      }
      result[k] = r;
    }
    return { st, result, win };
  }

  function setValue(el, val) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    el.focus();
    setter.call(el, String(val));
    ['input', 'change', 'blur'].forEach((t) => el.dispatchEvent(new Event(t, { bubbles: true })));
  }
  function fillForm(result) {
    const inputs = [...document.querySelectorAll('input[id*="_qd97_mau2_"]')].filter(isVisible);
    if (!inputs.length) throw new Error('Không thấy bảng Mẫu 2 - Phụ lục II. Hãy bấm "Nhập báo cáo" trước.');
    let filled = 0;
    for (const el of inputs) {
      const m = el.id.match(/_qd97_mau2_([a-z]+)_(.+)$/);
      if (!m) continue;
      const [, dk, field] = m;
      if (DISEASES[dk] && FILL_FIELDS.includes(field)) {
        setValue(el, FIELD_VALUE[field](result[dk]));
        el.style.outline = '2px solid #16a34a';
        filled++;
      } else if (SKIP_FIELDS.includes(field)) el.style.outline = '2px dashed #f59e0b';
    }
    return filled;
  }

  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  let busy = false;

  function pickFiles(accept, multiple, cb) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = accept; inp.multiple = !!multiple; inp.style.display = 'none';
    inp.addEventListener('change', () => { const f = [...inp.files]; inp.remove(); if (f.length) cb(f); });
    document.body.appendChild(inp);
    inp.click();
  }
  const setLabel = (t) => document.querySelectorAll('.bc97-btn').forEach((b) => (b.textContent = t));

  function mountButtons() {
    document.querySelectorAll('.role-actions').forEach((box) => {
      if (box.querySelector('.bc97-btn')) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn btn-secondary bc97-btn';
      b.textContent = curLabel();
      b.style.cssText = 'border-color:#0f766e;color:#0f766e;font-weight:600';
      b.onclick = () => { if (busy) return; if (isActivated()) showMenu(); else showActivation(); };
      box.appendChild(b);
    });
  }
  if (window.__bc97_obs) window.__bc97_obs.disconnect();
  document.querySelectorAll('.bc97-btn').forEach((b) => b.remove());
  mountButtons();
  window.__bc97_obs = new MutationObserver(mountButtons);
  window.__bc97_obs.observe(document.documentElement, { childList: true, subtree: true });

  function modal(html, ok) {
    const old = document.getElementById('bc97-modal'); if (old) old.remove();
    const m = document.createElement('div');
    m.id = 'bc97-modal';
    m.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center';
    m.innerHTML = `<style>
      #bc97-modal .bc-box{box-sizing:border-box;background:#fff;border-radius:12px;width:min(920px,96vw);max-height:96vh;padding:14px 20px 12px;border-top:5px solid ${ok ? '#0f766e' : '#b91c1c'};font:14px/1.4 system-ui,Arial,sans-serif;color:#111;box-shadow:0 10px 40px rgba(0,0,0,.35)}
      #bc97-modal table{width:100%!important;min-width:0!important;margin:8px 0!important;border-collapse:collapse!important;table-layout:auto!important}
      #bc97-modal th,#bc97-modal td{padding:3px 10px!important;margin:0!important;height:auto!important;line-height:1.3!important;font-size:13.5px!important;border:1px solid #cbd5e1!important;white-space:nowrap!important;text-align:left!important;background:none!important;color:#111!important}
      #bc97-modal th{background:#f1f5f9!important;font-weight:600!important}
      #bc97-modal td.n,#bc97-modal th.n{text-align:right!important;width:1%}
      #bc97-modal .bc-close{background:#0f766e;color:#fff;border:0;border-radius:8px;padding:6px 22px;cursor:pointer;font-size:14px}
    </style><div class="bc-box">${html}<div style="text-align:right;margin-top:6px"><button class="bc-close">Đóng</button></div></div>`;
    m.addEventListener('click', (e) => { if (e.target === m || e.target.classList.contains('bc-close')) m.remove(); });
    document.body.appendChild(m);
  }
  const fail = (msg) => modal(`<b style="color:#b91c1c;font-size:15px">${esc(msg)}</b>`, false);

  function showActivation() {
    const mid = machineId();
    modal(`<b style="color:#b45309;font-size:15px">🔒 Tiện ích chưa được kích hoạt</b>
      <div style="margin:10px 0 4px">Mã máy của bạn: <b id="bc-mid" style="font-size:20px;letter-spacing:2px;user-select:all">${mid}</b>
        <button id="bc-copy" style="margin-left:8px;cursor:pointer">Sao chép</button></div>
      <div style="margin:4px 0;color:#334155">Gửi mã máy này cho admin để nhận mã kích hoạt (4 ký tự), rồi nhập vào ô dưới. ${esc(ADMIN_CONTACT)}</div>
      <div style="margin:10px 0"><input id="bc-act" maxlength="6" placeholder="Mã kích hoạt" autocomplete="off" style="font:700 18px monospace;letter-spacing:3px;text-transform:uppercase;width:130px;padding:5px 8px;border:1px solid #94a3b8;border-radius:8px">
        <button id="bc-act-ok" style="margin-left:8px;padding:6px 16px;border:0;border-radius:8px;background:#0f766e;color:#fff;cursor:pointer;font-size:14px">Kích hoạt</button>
        <span id="bc-act-msg" style="margin-left:10px;font-weight:600"></span></div>`, true);
    const $ = (id) => document.getElementById(id);
    $('bc-copy').onclick = () => { try { navigator.clipboard.writeText(mid); $('bc-copy').textContent = 'Đã chép'; } catch (e) {} };
    const submit = () => {
      const code = $('bc-act').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (code && code === actCode(mid)) {
        store.set('bc97_act', code); setLabel(curLabel());
        $('bc-act-msg').style.color = '#0f766e'; $('bc-act-msg').textContent = '✔ Đã kích hoạt';
        setTimeout(() => { const m = document.getElementById('bc97-modal'); if (m) m.remove(); }, 900);
      } else { $('bc-act-msg').style.color = '#b91c1c'; $('bc-act-msg').textContent = 'Mã không đúng'; }
    };
    $('bc-act-ok').onclick = submit;
    $('bc-act').onkeydown = (e) => { if (e.key === 'Enter') submit(); };
    $('bc-act').focus();
  }

  async function ensureFormOpen() {
    const open = () => [...document.querySelectorAll('input[id*="_qd97_mau2_"]')].some(isVisible);
    if (open()) return;
    const btn = [...document.querySelectorAll('.role-actions [data-role-action="submit"]')].find(isVisible);
    if (btn) btn.click();
    for (let i = 0; i < 20 && !open(); i++) await sleep(150);
  }

  const closeModal = () => { const m = document.getElementById('bc97-modal'); if (m) m.remove(); };
  function monthsSummary(all) {
    const c = new Map();
    all.forEach((r) => { const m = monthNo(r.ymd); c.set(m, (c.get(m) || 0) + 1); });
    return [...c.entries()].sort((a, b) => a[0] - b[0]);
  }

  async function showMenu() {
    let all = [], dir = null;
    try { all = await dbAll(); dir = hasFS() ? await getDir() : null; } catch (e) { return fail(e.message || String(e)); }
    const ms = monthsSummary(all);
    const btn = 'display:block;width:100%;text-align:left;margin:6px 0;padding:9px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;cursor:pointer;font-size:14px';
    const fsNote = !hasFS() ? '<div style="color:#b45309;margin:4px 0">Trình duyệt này không hỗ trợ chọn thư mục (hãy dùng Chrome/Edge). Vẫn có thể sao lưu thủ công bằng file .json.</div>'
      : !dir ? '<div style="color:#b45309;margin:4px 0">⚠ Chưa chọn thư mục sao lưu - nếu xoá dữ liệu trình duyệt sẽ mất kho. Nên chọn 1 thư mục (tốt nhất nằm trong Google Drive/OneDrive trên máy).</div>'
      : `<div style="margin:4px 0;color:#334155">📁 Thư mục sao lưu: <b>${esc(dir.name)}</b>${all.length ? '' : ' - <b style="color:#b91c1c">kho đang trống, bấm "Đọc toàn bộ thư mục" để khôi phục</b>'}</div>`;
    modal(`<b style="color:#0f766e;font-size:15px">Báo cáo QĐ 97 - Mẫu 2</b>
      <div style="margin:6px 0;color:#334155">Đã lưu trong trình duyệt: <b>${all.length}</b> lượt khám${ms.length ? ' | ' + ms.map(([m, n]) => `T${monthLabel(m)}: ${n}`).join(' · ') : ' (chưa có dữ liệu)'}</div>
      ${fsNote}
      <button id="bc-m-import" style="${btn}">📥 <b>Nạp thêm file Excel</b> (chọn 1 hoặc nhiều file) rồi điền Mẫu 2${dir ? ' - tự chép file + sao lưu vào thư mục' : ''}</button>
      ${hasFS() ? `<button id="bc-m-dir" style="${btn}">📁 <b>${dir ? 'Đổi' : 'Chọn'} thư mục</b> lưu file Excel & sao lưu</button>` : ''}
      ${dir ? `<button id="bc-m-readdir" style="${btn}">🔄 <b>Đọc toàn bộ thư mục</b> (mọi file Excel + bản sao lưu) rồi điền Mẫu 2</button>` : ''}
      <button id="bc-m-fill" style="${btn}">▶ <b>Điền Mẫu 2</b> từ dữ liệu đã lưu (không nạp file mới)</button>
      <button id="bc-m-backup" style="${btn}">💾 Tải file sao lưu (.json) về máy</button>
      <button id="bc-m-restore" style="${btn}">♻ Khôi phục dữ liệu từ file sao lưu (.json)</button>
      <button id="bc-m-clear" style="${btn};color:#b91c1c">🗑 Xoá toàn bộ dữ liệu đã lưu</button>`, true);
    const $ = (id) => document.getElementById(id);
    $('bc-m-import').onclick = async () => { const ok = dir ? await dirPerm(dir, true) : false; closeModal(); pickFiles('.xls,.xlsx', true, (fs) => run(fs, { dir: ok ? dir : null })); };
    if ($('bc-m-dir')) $('bc-m-dir').onclick = async () => {
      try {
        const h = await chooseDir(); let n = 0;
        if (all.length) n = await backupToDir(h);
        closeModal(); modal(`<b style="color:#0f766e;font-size:15px">Đã chọn thư mục "${esc(h.name)}"${n ? ' và sao lưu ' + n + ' lượt vào ' + BACKUP_NAME : ''}.</b>
          <div style="margin:6px 0;color:#334155">Từ giờ mỗi lần nạp file, tiện ích tự chép file Excel và cập nhật ${BACKUP_NAME} vào thư mục này. Sau khi mở lại trình duyệt, Chrome có thể hỏi lại quyền truy cập thư mục - hãy chọn cho phép.</div>`, true);
      } catch (e) { if (e && e.name !== 'AbortError') fail(e.message || String(e)); }
    };
    if ($('bc-m-readdir')) $('bc-m-readdir').onclick = async () => {
      if (!(await dirPerm(dir, true))) { closeModal(); return fail('Chưa được cấp quyền đọc thư mục "' + dir.name + '".'); }
      closeModal(); setLabel('⏳ Đang đọc thư mục...');
      try { const fs = await listDirFiles(dir); setLabel(curLabel()); if (!fs.length) return fail('Thư mục không có file Excel hay bản sao lưu nào.'); run(fs, { fromDir: true, dir }); }
      catch (e) { setLabel(curLabel()); fail(e.message || String(e)); }
    };
    $('bc-m-fill').onclick = () => { closeModal(); run([]); };
    $('bc-m-backup').onclick = () => {
      const blob = new Blob([JSON.stringify({ app: 'bc97', v: 1, at: new Date().toISOString(), visits: all })], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = 'bc97_backup_' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    };
    $('bc-m-restore').onclick = () => { closeModal(); pickFiles('.json', false, async ([f]) => {
      try {
        const r = await mergeBackupJson(await f.text());
        modal(`<b style="color:#0f766e;font-size:15px">Đã khôi phục: ${r.added} lượt mới, ${r.updated} lượt cập nhật, ${r.same} lượt trùng</b>`, true);
      } catch (e) { fail(e.message || String(e)); }
    }); };
    $('bc-m-clear').onclick = async () => {
      if (!confirm('Xoá toàn bộ dữ liệu đã lưu trong trình duyệt (' + all.length + ' lượt)? Thư mục sao lưu (nếu có) không bị xoá.')) return;
      try { await dbClear(); closeModal(); modal('<b style="color:#0f766e;font-size:15px">Đã xoá dữ liệu đã lưu trong trình duyệt.</b>', true); } catch (e) { fail(e.message || String(e)); }
    };
  }

  async function mergeBackupJson(text) {
    const j = JSON.parse(text);
    if (!j || j.app !== 'bc97' || !Array.isArray(j.visits)) throw new Error('File không phải bản sao lưu của tiện ích này.');
    return mergeRecords(j.visits);
  }

  async function run(files, opt = {}) {
    if (!isActivated()) return showActivation();
    busy = true;
    try {
      let { month, year } = pageMonthYear();
      if (!month || !year) {
        const m = (prompt('Nhập tháng/năm báo cáo (MM/YYYY):', '') || '').match(/(\d{1,2})\D+(\d{4})/);
        if (!m) return fail('Chưa có tháng/năm báo cáo.');
        month = +m[1]; year = +m[2];
      }
      const rep = [];
      let copied = 0;
      for (const f of files) {
        setLabel('⏳ Đang đọc ' + f.name + '...'); await sleep(30);
        try {
          if (/\.json$/i.test(f.name)) {
            const r = await mergeBackupJson(await f.text());
            rep.push(`<tr><td>${esc(f.name)} (sao lưu)</td><td class=n>${r.added + r.updated + r.same}</td><td class=n>${r.added}</td><td class=n>${r.updated}</td><td class=n>${r.same}</td><td></td></tr>`);
            continue;
          }
          const { recs, skipped, hasTx } = toRecords(await readSheets(f), f.name);
          const r = await mergeRecords(recs);
          rep.push(`<tr><td>${esc(f.name)}</td><td class=n>${recs.length}</td><td class=n>${r.added}</td><td class=n>${r.updated}</td><td class=n>${r.same}</td><td>${hasTx ? '' : '⚠ không có cột Hướng điều trị: coi mọi dòng là có kê thuốc'}</td></tr>`);
          if (opt.dir && !opt.fromDir) { await writeFileTo(opt.dir, f.name, f); copied++; } // trùng tên thì ghi đè bằng bản mới
        } catch (e) {
          rep.push(`<tr><td>${esc(f.name)}</td><td colspan=5 style="color:#b91c1c!important">${esc(e.message || String(e))}</td></tr>`);
        }
      }
      let bk = '';
      if (opt.dir) {
        try { const n = await backupToDir(opt.dir); bk = `💾 Đã sao lưu ${n} lượt vào thư mục "${opt.dir.name}"${copied ? ` và chép ${copied} file Excel` : ''}.`; }
        catch (e) { bk = '⚠ Không ghi được vào thư mục sao lưu: ' + (e.message || e); }
      } else if (files.length && !opt.fromDir) bk = '⚠ Chưa sao lưu ra thư mục (chưa chọn thư mục hoặc chưa cấp quyền) - dữ liệu mới chỉ nằm trong trình duyệt.';
      setLabel('⏳ Đang tổng hợp...'); await sleep(30);
      const all = await dbAll();
      const { st, result, win } = analyze(all, month, year);
      if (!st.inMonth) return fail('Không có dữ liệu tháng ' + month + '/' + year + ' trong kho (đã lưu ' + all.length + ' lượt). Hãy nạp file của tháng này.');
      await ensureFormOpen();
      const filled = fillForm(result);

      const trs = Object.entries(DISEASES).map(([k, d]) => {
        const r = result[k];
        return `<tr><td>${d.name}${d.anyVisit ? ' (mọi lượt khám)' : ''}</td><td class=n><b>${r.p12}</b></td><td class=n><b>${r.p3}</b></td><td class=n><b>${r.p1}</b></td><td class=n>${r.visits}</td></tr>`;
      }).join('');
      const w12 = monthLabel(win.from12) + ' - ' + monthLabel(win.cur);
      const w3 = monthLabel(win.from3) + ' - ' + monthLabel(win.cur);
      const warn = [];
      if (win.cur - win.first < 11) warn.push(`Dữ liệu mới có từ tháng ${monthLabel(win.first)} nên "12 tháng" thực tế chỉ là ${w12}.`);
      if (win.missing.length) warn.push(`Thiếu dữ liệu các tháng: ${win.missing.join(', ')} - số liệu cộng dồn có thể thấp.`);
      modal(`<b style="color:#0f766e;font-size:15px">Đã điền ${filled} ô - tháng ${month}/${year}</b>
        ${rep.length ? `<table><tr><th>File vừa nạp</th><th class=n>Lượt trong file</th><th class=n>Mới</th><th class=n>Cập nhật</th><th class=n>Trùng</th><th></th></tr>${rep.join('')}</table>` : ''}
        ${bk ? `<div style="margin:4px 0;color:#334155">${esc(bk)}</div>` : ''}
        ${warn.length ? `<div style="margin:4px 0;color:#b45309;font-weight:600">⚠ ${warn.map(esc).join('<br>⚠ ')}</div>` : ''}
        <div style="margin:4px 0;color:#334155">Kho dữ liệu: ${st.totalRows} lượt | Thuộc tháng ${month}: ${st.inMonth} | Có kê thuốc: ${st.inMonthRx} | Có mã bệnh KLN: ${st.ncdRows}</div>
        <div style="margin:4px 0;color:#334155">Cộng dồn 12 tháng: ${w12} | 3 tháng: ${w3} | Mỗi người bệnh đếm 1 lần trong kỳ (theo số thẻ BHYT, không có thì theo PID)</div>
        <table><tr><th>Bệnh</th><th class=n>Số người 12 tháng</th><th class=n>Số người 3 tháng</th><th class=n>Số người trong tháng</th><th class=n>Lượt khám 12T (tham khảo)</th></tr>${trs}</table>`, !warn.length);
    } catch (e) {
      console.error(e); fail(e.message || String(e));
    } finally { busy = false; setLabel(curLabel()); }
  }
})();
