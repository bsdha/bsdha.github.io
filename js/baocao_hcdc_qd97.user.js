// ==UserScript==
// @name         Báo cáo QĐ 97 - Tự điền Mẫu 2 từ Excel
// @namespace    baocaohcdc
// @version      1.3
// @match        https://baocaohcdc.com/*
// @grant        none
// @updateURL    https://raw.githubusercontent.com/bsdha/bsdha.github.io/refs/heads/main/js/baocao_hcdc_qd97.meta.js
// @downloadURL  https://raw.githubusercontent.com/bsdha/bsdha.github.io/refs/heads/main/js/baocao_hcdc_qd97.user.js
// ==/UserScript==
(function () {
  'use strict';

  const DEDUPE_DAYS = 30;
  const DISEASES = {
    hypertension:  { name: 'Tăng huyết áp',          icd: [['I', 10, 15]] },
    diabetes:      { name: 'Đái tháo đường',         icd: [['E', 10, 14]] },
    copd:          { name: 'Bệnh phổi tắc nghẽn MT', icd: [['J', 43, 44]] },
    asthma:        { name: 'Hen phế quản',           icd: [['J', 45, 46]] },
    cancer:        { name: 'Ung thư',                icd: [['C', 0, 97]] },
    stroke:        { name: 'Đột quỵ',                icd: [['I', 60, 64], ['I', 69, 69]] },
    schizophrenia: { name: 'Tâm thần phân liệt',     icd: [['F', 20, 29]] },
    depression:    { name: 'Rối loạn trầm cảm',      icd: [['F', 32, 33]] },
    dementia:      { name: 'Sa sút trí tuệ',         icd: [['F', 0, 3], ['G', 30, 30]] },
  };
  const FILL_FIELDS = ['visit_12_months', 'visit_3_months', 'visit_period'];
  const FIELD_VALUE = {
    visit_12_months: (r) => r.c12,
    visit_3_months: (r) => r.c3,
    visit_period: (r) => r.c1,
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
  async function readRows(file) {
    await loadSheetJS();
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellStyles: false, cellHTML: false });
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '', blankrows: false });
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

  // Chỉ đọc file đã ghép theo mẫu HELIX (Danh sách thăm khám ngoại trú):
  // STT | Tên khu vực | PID | Mã BA | Họ tên | Giới tính | Ngày sinh | Địa chỉ | Số thẻ BHYT | Ưu tiên | Trạng thái | Chẩn đoán | Hướng điều trị | TT khám | Bác sĩ | Ngày tạo
  function detectLayout(rows) {
    let h = -1;
    for (let i = 0; i < Math.min(rows.length, 60); i++) {
      const r = rows[i].map(norm);
      if (r.includes('chẩn đoán') && r.includes('ngày tạo') && r.includes('họ tên')) { h = i; break; }
    }
    if (h < 0) throw new Error('Sai dạng file: cần file theo mẫu HELIX (cột Họ tên, Chẩn đoán, Hướng điều trị, Ngày tạo).');
    const hr = rows[h].map(norm);
    const L = {
      header: h,
      name: hr.indexOf('họ tên'),
      pid: hr.indexOf('pid'),
      diag: hr.indexOf('chẩn đoán'),
      tx: hr.indexOf('hướng điều trị'),
      date: hr.indexOf('ngày tạo'),
      dob: hr.indexOf('ngày sinh'),
    };
    if (L.tx < 0) throw new Error('Không thấy cột "Hướng điều trị".');
    if (L.pid < 0) throw new Error('Không thấy cột "PID".');
    return L;
  }

  function parseDate(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date) return new Date(v.getFullYear(), v.getMonth(), v.getDate());
    if (typeof v === 'number') {
      const d = new Date(Math.round((v - 25569) * DAY));
      return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    }
    const s = String(v).trim();
    let m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
    m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  const dayNo = (d) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
  const monthNo = (d) => d.getFullYear() * 12 + d.getMonth();
  const monthLabel = (n) => (n % 12 + 1) + '/' + Math.floor(n / 12);

  // Cửa sổ cộng dồn: 12 tháng = tháng báo cáo + 11 tháng trước; 3 tháng = tháng báo cáo + 2 tháng trước.
  // Không lùi quá tháng đầu tiên có trong file (file bắt đầu từ tháng 7 thì 12 tháng của tháng 11 = T7..T11).
  function analyze(rows, L, month, year) {
    const st = { totalRows: 0, inMonth: 0, inMonthRx: 0, ncdRows: 0 };
    const keys = Object.keys(DISEASES);
    const visits = {};
    keys.forEach((k) => { visits[k] = new Map(); });
    let first = Infinity;

    for (let i = L.header + 1; i < rows.length; i++) {
      const r = rows[i];
      const name = String(r[L.name] || '').trim();
      const pid = String(r[L.pid] || '').trim();
      if (!name || /^\d{1,3}$/.test(name) || !pid) continue;
      const d = parseDate(r[L.date]);
      if (!d) continue;
      st.totalRows++;
      const mn = monthNo(d);
      if (mn < first) first = mn;
      const inMonth = d.getFullYear() === year && d.getMonth() + 1 === month;
      const rx = /kê đơn|thuốc/i.test(String(r[L.tx] || ''));
      const ds = diseasesOf(r[L.diag]);
      if (inMonth) { st.inMonth++; if (rx) st.inMonthRx++; if (ds.size) st.ncdRows++; }
      if (!rx || !ds.size) continue;
      for (const k of ds) {
        if (!visits[k].has(pid)) visits[k].set(pid, []);
        visits[k].get(pid).push({ t: dayNo(d), m: mn });
      }
    }

    const cur = year * 12 + month - 1;
    const win = {
      first, cur,
      from12: Math.max(cur - 11, first),
      from3: Math.max(cur - 2, first),
    };
    const result = {};
    for (const k of keys) {
      const r = { raw: 0, c12: 0, c3: 0, c1: 0, p12: 0 };
      for (const arr of visits[k].values()) {
        arr.sort((a, b) => a.t - b.t);
        let last = null, any12 = false;
        for (const v of arr) {
          if (v.m >= win.from12 && v.m <= cur) r.raw++;
          // Cùng bệnh nhân, cùng bệnh, các lần lấy thuốc cách nhau < DEDUPE_DAYS ngày chỉ tính 1 lượt
          if (last === null || v.t - last >= DEDUPE_DAYS) {
            last = v.t;
            if (v.m >= win.from12 && v.m <= cur) { r.c12++; any12 = true; }
            if (v.m >= win.from3 && v.m <= cur) r.c3++;
            if (v.m === cur) r.c1++;
          }
        }
        if (any12) r.p12++;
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

  function pickFile() {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.xls,.xlsx'; inp.style.display = 'none';
    inp.addEventListener('change', () => { const f = inp.files[0]; inp.remove(); if (f) run(f); });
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
      b.onclick = () => { if (busy) return; if (isActivated()) pickFile(); else showActivation(); };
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

  async function run(file) {
    if (!isActivated()) return showActivation();
    busy = true;
    try {
      let { month, year } = pageMonthYear();
      if (!month || !year) {
        const m = (prompt('Nhập tháng/năm báo cáo (MM/YYYY):', '') || '').match(/(\d{1,2})\D+(\d{4})/);
        if (!m) return fail('Chưa có tháng/năm báo cáo.');
        month = +m[1]; year = +m[2];
      }
      setLabel('⏳ Đang đọc file...'); await sleep(30);
      const rows = await readRows(file);
      const L = detectLayout(rows);
      const { st, result, win } = analyze(rows, L, month, year);
      if (!st.inMonth) return fail('Không có dữ liệu tháng đã chọn');
      await ensureFormOpen();
      const filled = fillForm(result);

      const trs = Object.entries(DISEASES).map(([k, d]) => {
        const r = result[k];
        return `<tr><td>${d.name}</td><td class=n>${r.raw}</td><td class=n>${r.p12}</td><td class=n><b>${r.c12}</b></td><td class=n><b>${r.c3}</b></td><td class=n><b>${r.c1}</b></td></tr>`;
      }).join('');
      const w12 = monthLabel(win.from12) + ' - ' + monthLabel(win.cur);
      const w3 = monthLabel(win.from3) + ' - ' + monthLabel(win.cur);
      modal(`<b style="color:#0f766e;font-size:15px">Đã điền ${filled} ô - tháng ${month}/${year}</b>
        <div style="margin:4px 0;color:#334155">Tổng dòng: ${st.totalRows} | Thuộc tháng ${month}: ${st.inMonth} | Có kê thuốc: ${st.inMonthRx} | Có mã bệnh KLN: ${st.ncdRows}</div>
        <div style="margin:4px 0;color:#334155">Cộng dồn 12 tháng: ${w12} | 3 tháng: ${w3} | Gộp lần lấy thuốc cách nhau &lt;${DEDUPE_DAYS} ngày thành 1 lượt</div>
        <table><tr><th>Bệnh</th><th class=n>Lần lấy thuốc (12T, chưa gộp)</th><th class=n>Số bệnh nhân (12T)</th><th class=n>Lượt 12 tháng</th><th class=n>Lượt 3 tháng</th><th class=n>Lượt trong tháng</th></tr>${trs}</table>`, true);
    } catch (e) {
      console.error(e); fail(e.message || String(e));
    } finally { busy = false; setLabel(curLabel()); }
  }
})();
