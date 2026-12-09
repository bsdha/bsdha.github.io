// ==UserScript==
// @name         Báo cáo QĐ 97 - Tự điền Mẫu 2 từ Excel
// @namespace    baocaohcdc
// @version      1.1
// @match        https://baocaohcdc.com/*
// @grant        none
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
  const SKIP_FIELDS = ['target_reached', 'rehabilitation_good'];
  const SHEETJS = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
  const LABEL = '📥 Nạp Excel & điền Mẫu 2';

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

  function detectLayout(rows) {
    const isDiag = (c) => c === 'chan_doan' || c.includes('chẩn đoán');
    let h = -1;
    for (let i = 0; i < Math.min(rows.length, 60); i++)
      if (rows[i].some((c) => isDiag(norm(c)))) { h = i; break; }
    if (h < 0) throw new Error('Sai dạng file: không thấy cột chẩn đoán.');
    const hr = rows[h].map(norm);
    const find = (...keys) => hr.findIndex((c) => keys.some((k) => c.includes(k)));
    const L = {
      header: h,
      name: find('họ tên', 'ten_benh_nhan'),
      pid: hr.findIndex((c) => c === 'pid' || c.includes('mã y tế') || c === 'ma_benh_nhan'),
      date: find('ngày tạo', 'ngày khám', 'ngayra'),
      tx: find('hướng điều trị', 'chỉ định điều trị', 'chan_doan_kkb'),
      dob: find('ngày sinh'),
    };
    const cands = [];
    hr.forEach((c, i) => { if (isDiag(c) && c !== 'chan_doan_kkb') cands.push(i); });
    let best = cands[0], bestScore = -1;
    for (const c of cands) {
      let sc = 0;
      for (let i = h + 1; i < Math.min(rows.length, h + 400); i++) sc += icdCodes(rows[i][c]).length;
      if (sc > bestScore) { bestScore = sc; best = c; }
    }
    L.diag = best;
    if (L.date < 0) throw new Error('File không có cột ngày khám.');
    if (L.tx < 0) throw new Error('Không thấy cột điều trị/kê thuốc.');
    if (L.name < 0 && L.pid < 0) throw new Error('Không thấy cột họ tên / mã bệnh nhân.');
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

  function analyze(rows, L, month, year) {
    const st = { totalRows: 0, inMonth: 0, inMonthRx: 0, ncdRows: 0 };
    const keys = Object.keys(DISEASES);
    const visits = {}, rawInMonth = {};
    keys.forEach((k) => { visits[k] = new Map(); rawInMonth[k] = 0; });

    for (let i = L.header + 1; i < rows.length; i++) {
      const r = rows[i];
      const name = L.name >= 0 ? String(r[L.name] || '').trim() : '';
      const pid = L.pid >= 0 ? String(r[L.pid] || '').trim() : '';
      if (!name || /^\d{1,3}$/.test(name)) continue;
      if (L.pid >= 0 && !pid) continue;
      st.totalRows++;
      const d = parseDate(r[L.date]);
      if (!d) continue;
      const inMonth = d.getFullYear() === year && d.getMonth() + 1 === month;
      const rx = /kê đơn|thuốc/i.test(String(r[L.tx] || ''));
      const ds = diseasesOf(r[L.diag]);
      if (inMonth) { st.inMonth++; if (rx) st.inMonthRx++; if (ds.size) st.ncdRows++; }
      if (!rx || !ds.size) continue;
      const pkey = pid || (name + '|' + (r[L.dob] || ''));
      for (const k of ds) {
        if (inMonth) rawInMonth[k]++;
        if (!visits[k].has(pkey)) visits[k].set(pkey, []);
        visits[k].get(pkey).push({ t: dayNo(d), inM: inMonth });
      }
    }

    const result = {};
    for (const k of keys) {
      let counted = 0, patients = 0;
      for (const arr of visits[k].values()) {
        arr.sort((a, b) => a.t - b.t);
        let last = null, any = false;
        for (const v of arr) {
          if (last === null || v.t - last >= DEDUPE_DAYS) {
            last = v.t;
            if (v.inM) { counted++; any = true; }
          }
        }
        if (any) patients++;
      }
      result[k] = { raw: rawInMonth[k], counted, patients };
    }
    return { st, result };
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
        setValue(el, result[dk].counted);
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
      b.textContent = LABEL;
      b.style.cssText = 'border-color:#0f766e;color:#0f766e;font-weight:600';
      b.onclick = () => { if (!busy) pickFile(); };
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

  async function ensureFormOpen() {
    const open = () => [...document.querySelectorAll('input[id*="_qd97_mau2_"]')].some(isVisible);
    if (open()) return;
    const btn = [...document.querySelectorAll('.role-actions [data-role-action="submit"]')].find(isVisible);
    if (btn) btn.click();
    for (let i = 0; i < 20 && !open(); i++) await sleep(150);
  }

  async function run(file) {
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
      const { st, result } = analyze(rows, L, month, year);
      if (!st.inMonth) return fail('Không có dữ liệu tháng đã chọn');
      await ensureFormOpen();
      const filled = fillForm(result);

      const trs = Object.entries(DISEASES).map(([k, d]) => {
        const r = result[k];
        return `<tr><td>${d.name}</td><td class=n>${r.raw}</td><td class=n>${r.patients}</td><td class=n>${Math.max(0, r.raw - r.counted)}</td><td class=n><b>${r.counted}</b></td></tr>`;
      }).join('');
      modal(`<b style="color:#0f766e;font-size:15px">Đã điền ${filled} ô - tháng ${month}/${year}</b>
        <div style="margin:4px 0;color:#334155">Tổng dòng: ${st.totalRows} | Thuộc tháng ${month}: ${st.inMonth} | Có kê thuốc: ${st.inMonthRx} | Có mã bệnh KLN: ${st.ncdRows}</div>
        <table><tr><th>Bệnh</th><th class=n>Lượt khám có thuốc</th><th class=n>Số bệnh nhân</th><th class=n>Gộp (&lt;${DEDUPE_DAYS} ngày)</th><th class=n>Đã điền</th></tr>${trs}</table>`, true);
    } catch (e) {
      console.error(e); fail(e.message || String(e));
    } finally { busy = false; setLabel(LABEL); }
  }
})();
