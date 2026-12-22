// ==UserScript==
// @name         Helixfast
// @namespace    https://his.benhvienbinhduong.org.vn/
// @version      2.52
// @description  Tiện ích Helix
// @match        https://his.benhvienbinhduong.org.vn/*
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      rxnav.nlm.nih.gov
// @connect      api.fda.gov
// @connect      workers.dev
// @require      https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js
// @updateURL    https://raw.githubusercontent.com/bsdha/bsdha.github.io/refs/heads/main/helix/helixfast.meta.js
// @downloadURL  https://raw.githubusercontent.com/bsdha/bsdha.github.io/refs/heads/main/helix/helixfast.user.js
// ==/UserScript==
(function hlxBoot() {
  if (window.__hlxBooted) return;
  window.__hlxBooted = true;
  try {
    const apiSeen = (performance.getEntriesByType ? performance.getEntriesByType('resource') : []).some((e) => /\/api\/adapter\/execute/.test(e.name));
    const late = document.readyState === 'complete' || apiSeen;
    const off = localStorage.getItem('helixfast_enabled') === '0';

    if (late && !off && window.top === window.self) {
      const last = parseInt(sessionStorage.getItem('hlx-late-reload') || '0', 10);
      if (!last || Date.now() - last > 300000) {
        sessionStorage.setItem('hlx-late-reload', String(Date.now()));

        window.__hlxBooted = false;
        location.reload();
        return;
      }
    }
  } catch (e) {}
  const HLX_EARLY = []; let hlxEarlyOn = true;
  try {
    const UW = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    const XP = UW.XMLHttpRequest && UW.XMLHttpRequest.prototype;
    if (XP && !XP.__hlxEarly) {
      const oOpen = XP.open, oSet = XP.setRequestHeader, oSend = XP.send;
      XP.open = function (m, u) { try { this.__he = { u: String(u || ''), h: {} }; } catch (e) {} return oOpen.apply(this, arguments); };
      XP.setRequestHeader = function (k, v) { try { if (this.__he) this.__he.h[k] = v; } catch (e) {} return oSet.apply(this, arguments); };
      XP.send = function (body) {
        try {
          const meta = this.__he;
          if (hlxEarlyOn && meta && /\/api\/adapter\/execute/.test(meta.u) && typeof body === 'string' && HLX_EARLY.length < 60) {
            const rec = { meta: meta, body: body, text: '' };
            HLX_EARLY.push(rec);
            this.addEventListener('load', () => { try { rec.text = this.responseText; } catch (e) {} });
          }
        } catch (e) {}
        return oSend.apply(this, arguments);
      };
      XP.__hlxEarly = 1;
    }
  } catch (e) {}
  function run() {
    const setInterval = (fn, ms, ...args) => {
      let skip = 0;
      return window.setInterval(function () {
        if (document.hidden) return;
        if (skip > 0) { skip--; return; }
        const t0 = performance.now();
        try {
          return fn.apply(this, arguments);
        } finally {
          const d = performance.now() - t0;
          if (d > 5 && ms > 0) skip = Math.max(0, Math.min(Math.ceil(d * 10 / ms) - 1, Math.floor(1500 / ms) - 1));
        }
      }, ms, ...args);
    };
    let HLX_STATS = null;

(function () {
  'use strict';

  const HELIXFAST_VERSION = '2.52';
  const HLX_UPDATE_META_URL = 'https://raw.githubusercontent.com/bsdha/bsdha.github.io/refs/heads/main/helix/helixfast.meta.js';
  const HLX_UPDATE_USER_URL = 'https://raw.githubusercontent.com/bsdha/bsdha.github.io/refs/heads/main/helix/helixfast.user.js';
  const hlxUpdState = { remote: null, hasNew: false, error: false, checked: false };

  const HLX_OFF = (() => {
    try { return localStorage.getItem('helixfast_enabled') === '0'; } catch (err) { return false; }
  })();
  const HLX_PAGE_GROUPS = [
    { id: 'exam', name: 'Khám bệnh (/his/medical-examination)', path: '/his/medical-examination' },
    { id: 'ipd', name: 'Nội trú (/his/ipd)', path: '/his/ipd' },
    { id: 'emerg', name: 'Cấp cứu (/his/emergency)', path: '/his/emergency' },
    { id: 'other', name: 'Các trang khác', path: '' },
  ];
  const HLX_FEATS = [
    { id: 'exam_auto', name: 'Tự điền / tự bấm khi khám (triệu chứng, Bắt đầu khám, chọn thuốc đầu, phân trang...)', pages: ['exam', 'ipd', 'emerg', 'other'],
      desc: ['Ô Lý do khám: tự focus, điền sẵn "Tái khám" và bôi đen khi ô mở và còn trống', 'Bấm đúp dòng bệnh nhân: tự bấm Bắt đầu khám', 'Tự chọn thuốc đầu trong danh sách, tự đặt phân trang 100 dòng'] },
    { id: 'quick', name: 'Chọn nhanh Toàn thân, Các bộ phận, CLS, Hướng điều trị', pages: ['exam', 'ipd', 'emerg'],
      desc: ['Hộp chọn nhanh Toàn thân / Các bộ phận', 'Hộp chọn nhanh CLS và Hướng điều trị', 'Tiền sử bản thân: nút chọn nhanh bệnh lý nền (đồng bộ với gõ tay) + chế độ tự điền theo mã ICD (chỉ khi ô trống hoặc "Chưa phát hiện bệnh bất thường")'] },
    { id: 'cap', name: 'Tự viết hoa chữ đầu dòng', pages: ['exam', 'ipd', 'emerg'],
      desc: ['Tự viết hoa chữ cái đầu dòng khi gõ'] },
    { id: 'icdfill', name: 'Tự điền Chẩn đoán ra viện / ICD từ Chẩn đoán ban đầu', pages: ['exam', 'ipd', 'emerg'],
      desc: ['Tự điền Chẩn đoán ra viện / ICD từ Chẩn đoán ban đầu'] },
    { id: 'icdname', name: 'Đổi tên ICD mặc định (tự thay tên ICD theo bảng quy tắc)', pages: ['exam', 'ipd', 'emerg', 'other'],
      desc: ['Khi chọn mã ICD có trong bảng quy tắc, tự thay tên ICD (chỉnh bảng: menu chuột phải → Đổi tên ICD mặc định)'] },
    { id: 'nsaidisch', name: 'Cảnh báo NSAID khi chẩn đoán thiếu máu cơ tim cục bộ (I20, I25)', pages: ['exam'],
      desc: ['Toa có thuốc NSAID mà phần chẩn đoán có mã ICD I20.x / I25.x: hiện cảnh báo và tô đỏ dòng thuốc (chỉnh danh sách: menu chuột phải → Cảnh báo NSAID + thiếu máu cơ tim)'] },
    { id: 'ipdsync', name: 'Tự đồng bộ triệu chứng ↔ Toàn thân/Bộ phận', pages: ['ipd', 'emerg'],
      desc: ['Đồng bộ triệu chứng ↔ Toàn thân / Bộ phận'] },
    { id: 'ipdvitals', name: 'Nội trú: nút "In phiếu theo dõi chức năng sống" (in bảng theo dõi từ danh sách bệnh nhân)', pages: ['ipd'],
      desc: ['Thêm nút ở đầu bảng danh sách bệnh nhân nội trú: lấy STT, Họ tên, Năm sinh từ danh sách, tạo phiếu theo dõi Mạch / Nhiệt độ / Huyết áp / Nhịp thở / SpO2 / Tình trạng khác để in'] },
    { id: 'benhan', name: 'Tab Bệnh án (vỏ bệnh án) tự điền + nút chọn nhanh', pages: ['ipd'],
      desc: ['Tự chọn Trực tiếp vào / Nơi giới thiệu; tự điền Vào ngày thứ, Quá trình bệnh lý, Bản thân, Gia đình, Toàn thân, các cơ quan, CLS cần làm',
        'Nút chọn nhanh Tiên lượng, Phương pháp điều trị, Tình trạng người bệnh ra viện; điền sẵn Hướng dẫn điều trị, Hướng điều trị tiếp theo',
        'Nút ✨ Tạo tóm tắt bệnh án và ⤓ Trích xuất kết quả xét nghiệm; tự cộng Số tờ Toàn bộ hồ sơ',
        'Mục VI \"Chẩn đoán khi vào khoa điều trị\": tự điền Bệnh chính / Bệnh kèm theo từ mã ICD đã nhập ở mục II \"CHẨN ĐOÁN\" (chỉ điền khi ô còn trống)'] },
    { id: 'benhan_nt', name: 'Khám bệnh: popup Bệnh án ngoại trú tự điền từ tab Khám bệnh', pages: ['exam'],
      desc: ['Mở popup Bệnh án ngoại trú: tự lấy Toàn thân, Các bộ phận, Đã xử lý, Quá trình bệnh lý, Tóm tắt CLS, Phương pháp điều trị, Hướng điều trị tiếp theo, ngày khám (từ ngày / đến ngày), Nơi giới thiệu = Tự đến',
        'Tự chọn mã ICD: Chẩn đoán khi ra viện / Bệnh chính / Bệnh kèm theo theo danh sách ICD của tab Khám bệnh'] },
    { id: 'ipdtreat', name: 'Xuất viện nội trú: nút chọn nhanh Phương pháp điều trị, điền sẵn "Nội khoa"', pages: ['ipd'],
      desc: ['Hàng nút bên dưới ô Phương pháp điều trị (Nội khoa, Ngoại khoa, Xạ trị, Hoá trị, Xạ trị + Nội khoa)', 'Ô đang mở và trống thì tự điền "Nội khoa"'] },
    { id: 'rx', name: 'Kê đơn: liều dùng, cách dùng tự động, sắp xếp thuốc', pages: ['exam', 'ipd', 'emerg', 'other'],
      desc: ['Liều dùng tự động (Sáng/Trưa/Chiều/Tối) và Cách dùng tự động (Đ.Dùng)', 'Tổng S.Lg tự tính, hỗ trợ thuốc "Bỏ phần dư"', 'Cột Số ngày trong bảng đơn; ngày Tái khám tự theo số ngày lớn nhất', 'Sắp xếp thứ tự thuốc'] },
    { id: 'history', name: 'Popup lịch sử khám', pages: ['exam', 'ipd', 'emerg', 'other'],
      desc: ['Popup xem lịch sử khám'] },
    { id: 'ddi', name: 'Kiểm tra tương tác thuốc', pages: ['exam', 'ipd', 'emerg', 'other'],
      desc: ['Rà soát tương tác giữa các thuốc trong đơn'] },
    { id: 'room', name: 'Chọn phòng nhanh / ghim phòng / tự bấm Tìm kiếm', pages: ['other', 'exam'],
      desc: ['Chọn phòng nhanh, ghim phòng mặc định', 'Tự bấm Tìm kiếm khi đổi phòng'] },
    { id: 'misc', name: 'Tiện ích chung (cuộn lên đầu, con trỏ tay, kéo cột, in...)', pages: ['exam', 'ipd', 'emerg', 'other'],
      desc: ['Cuộn lên đầu, con trỏ tay, kéo cột, nút in', 'Nút ⟳ Làm mới sau ô Họ tên: xóa Họ tên rồi tự bấm Tìm kiếm'] },
  ];
  const HLX_FEAT_CACHE_KEY = 'hlx_feat_cache_v1';
  const HLX_FEAT_ADMIN_SEED = 'helixfast-admin-config-v1';
  const HLX_FEAT_ITEM = 'hlx_feat_tiers_v1';
  const HLX_ADMIN_DEFAULT_PW = 'bsdha';
  let hlxFeatCfg = null;
  function hlxDocListen() {
    if (HLX_OFF) return;
    document.addEventListener.apply(document, arguments);
  }
  const SYMPTOM_SELECTOR = 'textarea[formcontrolname="symptom"]';
  const PROGRESSION_SELECTOR = 'textarea[formcontrolname="progression"]';
  const NOTE_TEXTAREA_SELECTOR = '.width-per88 textarea.form-control';
  const ICD_INPUT_SELECTOR = '.icd-search-container input[role="combobox"]';
  const ICD_CONTAINER_SELECTOR = '.icd-search-container';
  const ICD_ENTER_FOCUS_DELAY = 80;
  const HS_DEST = 'Bệnh viện Đa khoa Bình Dương - Cơ sở 2';

  function setNativeValue(element, value) {
    const proto = Object.getPrototypeOf(element);
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && descriptor.set) {
      descriptor.set.call(element, value);
    } else {
      element.value = value;
    }
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }

  const HELIXFAST_LICENSE_SECRET = '3780ca6bca82cf7389f693dfc26a3ff69dde2433c2649c9e122598af5d7be435';
  const HELIXFAST_LICENSE_TOKEN_KEY = 'helixfast_license_token';

  function hlxSha256Bytes(messageBytes) {
    const K = new Uint32Array([
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2,
    ]);
    let H = new Uint32Array([
      0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19,
    ]);
    const bitLen = messageBytes.length * 8;
    const withOne = new Uint8Array(((messageBytes.length + 9 + 63) >> 6) << 6);
    withOne.set(messageBytes);
    withOne[messageBytes.length] = 0x80;
    const dv = new DataView(withOne.buffer);
    dv.setUint32(withOne.length - 4, bitLen >>> 0, false);
    dv.setUint32(withOne.length - 8, Math.floor(bitLen / 4294967296), false);

    function rotr(x, n) {
      return (x >>> n) | (x << (32 - n));
    }

    for (let offset = 0; offset < withOne.length; offset += 64) {
      const w = new Uint32Array(64);
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(offset + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }

    const out = new Uint8Array(32);
    const outDv = new DataView(out.buffer);
    for (let i = 0; i < 8; i++) outDv.setUint32(i * 4, H[i], false);
    return out;
  }

  function hlxConcatBytes(a, b) {
    const out = new Uint8Array(a.length + b.length);
    out.set(a, 0);
    out.set(b, a.length);
    return out;
  }

  function hlxHmacSha256Hex(secretStr, messageStr) {
    const blockSize = 64;
    let key = new TextEncoder().encode(secretStr);
    if (key.length > blockSize) key = hlxSha256Bytes(key);
    if (key.length < blockSize) {
      const padded = new Uint8Array(blockSize);
      padded.set(key);
      key = padded;
    }
    const oKeyPad = new Uint8Array(blockSize);
    const iKeyPad = new Uint8Array(blockSize);
    for (let i = 0; i < blockSize; i++) {
      oKeyPad[i] = key[i] ^ 0x5c;
      iKeyPad[i] = key[i] ^ 0x36;
    }
    const msgBytes = new TextEncoder().encode(messageStr);
    const inner = hlxSha256Bytes(hlxConcatBytes(iKeyPad, msgBytes));
    const digest = hlxSha256Bytes(hlxConcatBytes(oKeyPad, inner));
    return Array.from(digest).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function hlxBase64UrlDecode(b64url) {
    let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    return decodeURIComponent(escape(atob(b64)));
  }

  function hlxDjb2(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) {
      h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  }

  function hlxFpWebGL() {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      if (!gl) return 'nogl';
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const vendor = dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
      const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      return (vendor || '') + '|' + (renderer || '');
    } catch (err) {
      return 'errgl';
    }
  }

  function hlxFpCanvas() {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 240;
      canvas.height = 40;
      const ctx = canvas.getContext('2d');
      if (!ctx) return 'noctx';
      ctx.textBaseline = 'top';
      ctx.font = '15px Arial';
      ctx.fillStyle = '#f60';
      ctx.fillRect(0, 0, 90, 22);
      ctx.fillStyle = '#069';
      ctx.fillText('Helixfast \u00c1\u00c2\u00caO \u0111\u1eb7c 0123', 2, 16);
      ctx.fillStyle = 'rgba(102, 200, 0, 0.65)';
      ctx.fillText('Helixfast \u00c1\u00c2\u00caO \u0111\u1eb7c 0123', 4, 19);
      return canvas.toDataURL();
    } catch (err) {
      return 'errcanvas';
    }
  }

  function hlxFpFonts() {
    try {
      if (!document.body) return 'nobody';
      const testFonts = [
        'Arial', 'Times New Roman', 'Courier New', 'Verdana', 'Tahoma',
        'Segoe UI', 'Calibri', 'Cambria', 'Consolas', 'Comic Sans MS',
        'Vni-Times', 'VNI-Times', '.VnTime', 'UTM Avo', 'Roboto Condensed',
      ];
      const baseFonts = ['monospace', 'sans-serif', 'serif'];
      const testString = 'mmmmmmmmmmlli0123';
      const span = document.createElement('span');
      span.style.position = 'absolute';
      span.style.left = '-9999px';
      span.style.top = '-9999px';
      span.style.fontSize = '72px';
      span.textContent = testString;
      document.body.appendChild(span);
      const baseWidths = {};
      baseFonts.forEach((bf) => {
        span.style.fontFamily = bf;
        baseWidths[bf] = span.offsetWidth;
      });
      const detected = [];
      testFonts.forEach((font) => {
        const found = baseFonts.some((bf) => {
          span.style.fontFamily = '"' + font + '", ' + bf;
          return span.offsetWidth !== baseWidths[bf];
        });
        if (found) detected.push(font);
      });
      document.body.removeChild(span);
      return detected.join(',');
    } catch (err) {
      return 'errfont';
    }
  }

  let hlxMachineCodeCache = null;

  const HLX_MID_KEY = 'helixfast_mid_v1';
  function hlxStoreGet(key) {
    let v = null;
    try { if (typeof GM_getValue === 'function') v = GM_getValue(key, null); } catch (err) {}
    if (v === null || v === undefined || v === '') {
      v = null;
      try { v = localStorage.getItem(key); } catch (err) {}
    }
    return v === undefined || v === '' ? null : v;
  }
  function hlxStoreSetRaw(key, val) {
    try { if (typeof GM_setValue === 'function') GM_setValue(key, val); } catch (err) {}
    try { localStorage.setItem(key, val); } catch (err) {}
  }
  function hlxStoreSet(key, val) {
    hlxStoreSetRaw(key, val);
    try { hlxSyncMark(key); } catch (err) {}
  }
  function hlxIsValidMid(v) {
    return typeof v === 'string' && /^HLF-[0-9A-Fa-f]{8}$/.test(v);
  }

  function hlxMidFromStoredToken() {
    try {
      const token = hlxStoreGet(HELIXFAST_LICENSE_TOKEN_KEY);
      if (!token || token.indexOf('.') === -1) return null;
      const dot = token.lastIndexOf('.');
      const payloadB64 = token.slice(0, dot);
      if (token.slice(dot + 1) !== hlxHmacSha256Hex(HELIXFAST_LICENSE_SECRET, payloadB64)) return null;
      const payload = JSON.parse(hlxBase64UrlDecode(payloadB64));
      return payload && hlxIsValidMid(payload.m) ? payload.m : null;
    } catch (err) {
      return null;
    }
  }
  function hlxComputeFingerprintMid() {
    const raw = [
      navigator.platform || '',
      (screen.width || 0) + 'x' + (screen.height || 0),
      (screen.availWidth || 0) + 'x' + (screen.availHeight || 0),
      (screen.colorDepth || 0) + '',
      (window.devicePixelRatio || 1) + '',
      navigator.language || '',
      (navigator.languages || []).join(','),
      (navigator.hardwareConcurrency || 0) + '',
      (navigator.deviceMemory || 0) + '',
      (navigator.maxTouchPoints || 0) + '',
      new Date().getTimezoneOffset() + '',
      hlxFpWebGL(),
      hlxFpCanvas(),
      hlxFpFonts(),
    ].join('||');
    return 'HLF-' + hlxDjb2(raw).toUpperCase();
  }

  function hlxGetMachineCode() {
    if (hlxMachineCodeCache) return hlxMachineCodeCache;
    let mid = hlxStoreGet(HLX_MID_KEY);
    if (!hlxIsValidMid(mid)) mid = null;
    if (!mid) mid = hlxMidFromStoredToken();
    if (!mid) mid = hlxComputeFingerprintMid();
    hlxMachineCodeCache = mid;
    hlxStoreSet(HLX_MID_KEY, mid);
    return mid;
  }

  function hlxParseLicenseToken(token) {
    if (!token || typeof token !== 'string' || token.indexOf('.') === -1) {
      return { ok: false, reason: 'Mã kích hoạt không đúng định dạng.' };
    }
    const dot = token.lastIndexOf('.');
    const payloadB64 = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    let expectedSig;
    try {
      expectedSig = hlxHmacSha256Hex(HELIXFAST_LICENSE_SECRET, payloadB64);
    } catch (err) {
      return { ok: false, reason: 'Không tính được chữ ký (trình duyệt không hỗ trợ).' };
    }
    if (sig !== expectedSig) {
      return { ok: false, reason: 'Chữ ký không khớp — mã kích hoạt sai hoặc bị sửa.' };
    }
    let payload;
    try {
      payload = JSON.parse(hlxBase64UrlDecode(payloadB64));
    } catch (err) {
      return { ok: false, reason: 'Không đọc được nội dung mã kích hoạt.' };
    }
    if (!payload || typeof payload.m !== 'string' || typeof payload.exp !== 'number') {
      return { ok: false, reason: 'Nội dung mã kích hoạt thiếu dữ liệu.' };
    }
    if (payload.m !== hlxGetMachineCode()) {
      return { ok: false, reason: 'Mã kích hoạt này dành cho MÁY KHÁC, không phải máy hiện tại.' };
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec > payload.exp) {
      return { ok: false, reason: 'Mã kích hoạt đã HẾT HẠN.', exp: payload.exp };
    }
    return { ok: true, exp: payload.exp, tier: payload.t === 'adv' ? 'adv' : 'basic' };
  }

  var hlxLicCache = null;
  function hlxGetLicenseStatus() {
    let tk = null;
    try { tk = localStorage.getItem(HELIXFAST_LICENSE_TOKEN_KEY); } catch (err) {}
    const now = Date.now();
    if (hlxLicCache && hlxLicCache.tk === tk && now - hlxLicCache.t < 3000) return hlxLicCache.v;
    const v = hlxGetLicenseStatusRaw();
    hlxLicCache = { tk, t: now, v };
    return v;
  }
  function hlxGetLicenseStatusRaw() {
    let token = null;
    try {
      token = localStorage.getItem(HELIXFAST_LICENSE_TOKEN_KEY);
    } catch (err) {
    }
    if (!token) {

      token = hlxStoreGet(HELIXFAST_LICENSE_TOKEN_KEY);
      if (token) { try { localStorage.setItem(HELIXFAST_LICENSE_TOKEN_KEY, token); } catch (err) {} }
    }
    if (!token) return { valid: false, expired: false, reason: 'Chưa kích hoạt bản quyền cho máy này.' };
    const res = hlxParseLicenseToken(token);
    if (!res.ok) return { valid: false, expired: !!res.exp, exp: res.exp, reason: res.reason };
    const daysLeft = Math.ceil((res.exp - Date.now() / 1000) / 86400);
    return { valid: true, exp: res.exp, daysLeft, tier: res.tier };
  }

  function hlxActivateLicense(token) {
    const res = hlxParseLicenseToken((token || '').trim());
    if (!res.ok) return { ok: false, reason: res.reason };
    hlxStoreSet(HELIXFAST_LICENSE_TOKEN_KEY, (token || '').trim());
    hlxLicCache = null;
    return { ok: true, exp: res.exp, tier: res.tier };
  }

  let boundSymptomEl = null;

  let hsQuickVariantIndex = 0;
  let hsQuickLastText = '';

  const HS_TAIKHAM_DEFAULT_TEXT = 'Bệnh nhân đến khám theo lịch hẹn tái khám của bác sĩ, tại Cơ sở 2 - Bệnh viện Đa khoa Bình Dương';
  function hsIsPlainTaiKham(text) {
    return String(text || '').trim().replace(/[.\s]+$/, '').toLowerCase() === 'tái khám';
  }

  function hsQuickVariants(text) {
    if (hsIsPlainTaiKham(text)) return [HS_TAIKHAM_DEFAULT_TEXT];
    return [
      `Bệnh nhân đến khám vì ${text}, đến khám tại ${HS_DEST}.`,
      `Ghi nhận bệnh nhân ${text}, nên đến khám tại ${HS_DEST}.`,
      `Bệnh nhân vào viện với lý do: ${text}. Đến khám tại ${HS_DEST}.`,
    ];
  }

  function getVisibleNoteTextarea() {
    const candidates = Array.from(document.querySelectorAll(NOTE_TEXTAREA_SELECTOR));
    return candidates.find((el) => el.offsetParent !== null) || null;
  }

  function setNoteTextareaValue(text) {
    const noteEl = getVisibleNoteTextarea();
    if (!noteEl) return;
    setNativeValue(noteEl, text);
  }

  const EXAM_IDX = { general: 1, organs: 2, mirrorA: 3, mirrorB: 4 };
  const EXAM_GENERAL_TEXT = 'Bệnh tỉnh, tiếp xúc tốt, da niêm hồng\nHạch ngoại vi không sờ chạm';
  const EXAM_ORGANS_TEXT = 'Tim đều\nPhổi không rale\nBụng mềm';

  function getExamTextareas() {
    return Array.from(document.querySelectorAll(NOTE_TEXTAREA_SELECTOR));
  }

  function fillExamFields(attemptsLeft) {
    if (attemptsLeft === undefined) attemptsLeft = 10;
    const list = getExamTextareas();
    const gen = list[EXAM_IDX.general];
    const org = list[EXAM_IDX.organs];
    if (!gen || !org) {
      if (attemptsLeft > 0) setTimeout(() => fillExamFields(attemptsLeft - 1), 100);
      return;
    }
    if (!gen.value.trim()) setNativeValue(gen, EXAM_GENERAL_TEXT);
    if (!org.value.trim()) setNativeValue(org, EXAM_ORGANS_TEXT);
  }

  let examMirrorBusy = false;
  hlxDocListen(
    'input',
    (e) => {
      if (examMirrorBusy || !hlxFeatOn('exam_auto')) return;
      const t = e.target;
      if (!t || t.tagName !== 'TEXTAREA') return;
      const list = getExamTextareas();
      const a = list[EXAM_IDX.mirrorA];
      const b = list[EXAM_IDX.mirrorB];
      if (!a || !b) return;
      const other = t === a ? b : t === b ? a : null;
      if (!other || other.value === t.value) return;
      examMirrorBusy = true;
      try {
        setNativeValue(other, t.value);
      } finally {
        examMirrorBusy = false;
      }
    },
    true
  );

  const RX_STYLE_ID = 'his-rx-style';
  let rxDrag = null;

  function injectRxCss() {
    if (document.getElementById(RX_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = RX_STYLE_ID;
    style.textContent = `
      .his-rx-table th.his-rx-stt-head,
      .his-rx-table td.his-rx-stt-cell {
        width: 104px !important;
        min-width: 104px !important;
        white-space: nowrap !important;
      }
      .his-rx-table td.his-rx-stt-cell input {
        width: 30px !important;
        display: inline-block !important;
        vertical-align: middle;
        padding-left: 2px !important;
        padding-right: 2px !important;
      }
      .his-rx-ctrl {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        vertical-align: middle;
        margin-right: 4px;
      }
      .his-rx-grip {
        cursor: grab;
        user-select: none;
        font-size: 15px;
        line-height: 1;
        padding: 0 3px;
        color: #5b6472;
      }
      .his-rx-grip:hover { color: #1a56db; }
      .his-rx-btn {
        border: 1px solid #c7cdd6;
        background: #fff;
        color: #1a56db;
        border-radius: 3px;
        width: 18px;
        height: 18px;
        padding: 0;
        font-size: 9px;
        line-height: 1;
        cursor: pointer;
      }
      .his-rx-btn:hover:not(:disabled) { background: #1a56db; color: #fff; }
      .his-rx-btn:disabled { opacity: 0.3; cursor: default; }
      .his-rx-table .p-datatable-tbody > tr > td {
        transition: padding 0.12s ease;
      }
      .his-rx-table .p-datatable-tbody > tr.his-rx-spacer > td {
        padding: 0 !important;
        border: 0 !important;
        background: transparent !important;
      }
      .his-rx-spacer-box {
        box-sizing: border-box;
        margin: 0 4px;
        overflow: hidden;
        border: 2px dashed #1a56db;
        border-radius: 6px;
        background: rgba(26, 86, 219, 0.08);
        color: #1a56db;
        font-size: 12px;
        font-weight: 700;
        text-align: center;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .his-rx-table .p-datatable-tbody > tr.his-rx-dragging {
        display: none !important;
      }
      .his-rx-table .p-datatable-tbody > tr.his-rx-flash > td {
        background-color: #e6f4ea !important;
      }
      body.his-rx-noselect, body.his-rx-noselect * {
        user-select: none !important;
        cursor: grabbing !important;
      }
      .his-rx-ghost {
        position: fixed;
        z-index: 2147483647;
        pointer-events: none;
        background: #1a56db;
        color: #fff;
        font-size: 12px;
        font-weight: 600;
        padding: 5px 10px;
        border-radius: 4px;
        box-shadow: 0 4px 14px rgba(0,0,0,.3);
        max-width: 320px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
    `;
    document.head.appendChild(style);
  }

  function findRxTables() {
    return Array.from(document.querySelectorAll('p-table table')).filter((t) => {
      const heads = Array.from(t.querySelectorAll('thead th')).map((th) =>
        th.textContent.replace(/\s+/g, ' ').trim()
      );
      return heads.indexOf('Tên thuốc') !== -1 && heads.indexOf('Tổng S.Lg') !== -1;
    });
  }

  function rxGetColIndex(table, label, cacheKey) {
    if (table.dataset[cacheKey] !== undefined) {
      return parseInt(table.dataset[cacheKey], 10);
    }
    const ths = Array.from(table.querySelectorAll('thead th'));
    let idx = ths.findIndex((th) => th.textContent.replace(/\s+/g, ' ').trim() === label);
    if (idx === -1) idx = 0;
    table.dataset[cacheKey] = String(idx);
    return idx;
  }

  function rxGetSttIndex(table) {
    const idx = rxGetColIndex(table, 'STT', 'hisRxSttIdx');
    const th = table.querySelectorAll('thead th')[idx];
    if (th) th.classList.add('his-rx-stt-head');
    return idx;
  }

  function rxGetNameIndex(table) {
    return rxGetColIndex(table, 'Tên thuốc', 'hisRxNameIdx');
  }

  function rxSttCell(row) {
    const table = row.closest('table');
    if (!table) return row.cells[0] || null;
    const idx = rxGetSttIndex(table);
    return row.cells[idx] || null;
  }

  function rxNameCell(row) {
    const table = row.closest('table');
    if (!table) return row.cells[1] || null;
    const idx = rxGetNameIndex(table);
    return row.cells[idx] || null;
  }

  function getRxRows(tbody) {
    const table = tbody.closest('table');
    const idx = table ? rxGetSttIndex(table) : 0;
    return Array.from(tbody.children).filter(
      (el) => el.tagName === 'TR' && el.cells && el.cells.length > idx && el.cells[idx].querySelector('input')
    );
  }

  function rxRenumber(tbody) {
    const rows = getRxRows(tbody);
    rows.forEach((row, i) => {
      const cell = rxSttCell(row);
      const inp = cell && cell.querySelector('input');
      if (inp) inp.value = String(i + 1);
      const up = row.querySelector('.his-rx-up');
      const down = row.querySelector('.his-rx-down');
      if (up) up.disabled = i === 0;
      if (down) down.disabled = i === rows.length - 1;
    });
  }

  function rxBuildCtrl() {
    const wrap = document.createElement('span');
    wrap.className = 'his-rx-ctrl';

    const grip = document.createElement('span');
    grip.className = 'his-rx-grip';
    grip.textContent = '⠿';
    grip.title = 'Giữ chuột kéo để đổi vị trí';

    const up = document.createElement('button');
    up.type = 'button';
    up.className = 'his-rx-btn his-rx-up';
    up.textContent = '▲';
    up.title = 'Lên 1 dòng';

    const down = document.createElement('button');
    down.type = 'button';
    down.className = 'his-rx-btn his-rx-down';
    down.textContent = '▼';
    down.title = 'Xuống 1 dòng';

    wrap.appendChild(grip);
    wrap.appendChild(up);
    wrap.appendChild(down);
    return wrap;
  }

  function rxFlash(row) {
    row.classList.add('his-rx-flash');
    setTimeout(() => row.classList.remove('his-rx-flash'), 500);
  }

  function rxCommitStt(row, newStt, tbody) {
    const cell = rxSttCell(row);
    if (!cell) return;
    const input0 = cell.querySelector('input');
    if (!input0) return;

    const rowsBefore = getRxRows(tbody);
    const orderBefore = rowsBefore.map((r) => r.textContent.replace(/\s+/g, ' ').trim());

    function fireEditSequence(input) {
      try {
        input.focus();
      } catch (err) {
      }
      setNativeValue(input, String(newStt));

      const enterOpts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
      input.dispatchEvent(new KeyboardEvent('keydown', enterOpts));
      input.dispatchEvent(new KeyboardEvent('keypress', enterOpts));
      input.dispatchEvent(new KeyboardEvent('keyup', enterOpts));
      input.dispatchEvent(new Event('change', { bubbles: true }));

      input.dispatchEvent(new FocusEvent('blur', { bubbles: false }));
      input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      try {
        input.blur();
      } catch (err) {
      }
      document.body.focus();

      const mo = new MutationObserver(() => {
        mo.disconnect();
        clearTimeout(fallbackTimer);
        setupRxReorder();
        rxRenumber(tbody);
        if (tbody.contains(row)) {
          rxFlash(row);
          row.scrollIntoView({ block: 'nearest' });
        }
      });
      mo.observe(tbody, { childList: true });

      const fallbackTimer = setTimeout(() => {
        mo.disconnect();
        const rowsAfter = getRxRows(tbody);
        const orderAfter = rowsAfter.map((r) => r.textContent.replace(/\s+/g, ' ').trim());
        const changed = JSON.stringify(orderBefore) !== JSON.stringify(orderAfter);
        if (!changed) {

        }
      }, 1200);
    }

    if (input0.disabled) {
      cell.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      cell.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
      cell.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      cell.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
      input0.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));

      setTimeout(() => {
        const input1 = cell.querySelector('input');
        if (!input1 || input1.disabled) {

          return;
        }
        fireEditSequence(input1);
      }, 80);
      return;
    }

    fireEditSequence(input0);
  }

  window.hisRxInspect = function () {
    const tables = findRxTables();
    if (!tables.length) {

      return;
    }
    const tbody = tables[0].querySelector('tbody');
    const rows = tbody ? getRxRows(tbody) : [];
    if (!rows.length) {

      return;
    }
    const cell = rxSttCell(rows[0]);
    const input = cell && cell.querySelector('input');
    window.$hisRxInput = input;

  };

  function rxReorder(row, newIndex) {
    const tbody = row.parentElement;
    if (!tbody) return;
    const rows = getRxRows(tbody);
    const from = rows.indexOf(row);
    if (from === -1 || newIndex === from || newIndex < 0 || newIndex >= rows.length) return;
    rxCommitStt(row, newIndex + 1, tbody);
  }

  function rxMoveRow(row, dir) {
    const tbody = row.parentElement;
    if (!tbody) return;
    const rows = getRxRows(tbody);
    const i = rows.indexOf(row);
    const j = i + dir;
    if (i === -1 || j < 0 || j >= rows.length) return;
    rxCommitStt(row, j + 1, tbody);
  }

  function rxCleanupDrag() {
    if (!rxDrag) return;
    rxDrag.rows.forEach((r) => r.classList.remove('his-rx-dragging'));
    if (rxDrag.spacer) rxDrag.spacer.remove();
    rxDrag.tbody.style.overflowAnchor = '';
    rxDrag.rows.forEach((r) => { r.style.transition = ''; r.style.transform = ''; });
    if (rxDrag.ghost) rxDrag.ghost.remove();
    document.body.classList.remove('his-rx-noselect');
    rxDrag = null;
  }

  function rxShowGap(k) {
    const d = rxDrag;
    const rows = d.rows;
    let sp = d.spacer;
    const first = !sp;
    if (first) {
      sp = document.createElement('tr');
      sp.className = 'his-rx-spacer';
      const td = document.createElement('td');
      td.colSpan = Math.max(1, rows[0] ? rows[0].cells.length : 1);
      const box = document.createElement('div');
      box.className = 'his-rx-spacer-box';
      box.style.height = Math.max(30, d.rowH) + 'px';
      box.textContent = '⤓ Thả vào đây';
      td.appendChild(box);
      sp.appendChild(td);
      d.spacer = sp;
      d.tbody.style.overflowAnchor = 'none';
    }
    const before = new Map();
    if (!first) rows.forEach((r) => before.set(r, r.getBoundingClientRect().top));
    const below = rows[k];
    const ref = below || rows[rows.length - 1].nextSibling;
    if (sp.parentNode !== d.tbody || (sp.nextSibling !== ref && sp !== ref)) d.tbody.insertBefore(sp, ref);
    if (first) return;
    rows.forEach((r) => {
      if (r === d.row) return;
      const dy = before.get(r) - r.getBoundingClientRect().top;
      if (!dy) return;
      r.style.transition = 'none';
      r.style.transform = 'translateY(' + dy + 'px)';
      r.getBoundingClientRect();
      r.style.transition = 'transform 0.14s ease';
      r.style.transform = '';
    });
  }

  function rxInsertIndex(clientY) {
    const d = rxDrag;
    const base = d.tbody.getBoundingClientRect().top - d.tbody.offsetTop;
    let k = 0;
    for (let j = 0; j < d.rows.length; j++) {
      if (j === d.idx) continue;
      const r = d.rows[j];
      if (base + r.offsetTop + r.offsetHeight / 2 < clientY) k = j + 1;
    }
    return k;
  }

  hlxDocListen(
    'mousedown',
    (e) => {
      if (e.button !== 0 || !hlxFeatOn('rx')) return;
      const grip = e.target.closest && e.target.closest('.his-rx-grip');
      if (!grip) return;
      const row = grip.closest('tr');
      const tbody = row && row.parentElement;
      if (!tbody) return;
      e.preventDefault();
      e.stopPropagation();

      const rows = getRxRows(tbody);
      const idx = rows.indexOf(row);
      if (idx === -1) return;
      const rowH = row.getBoundingClientRect().height;

      const ghost = document.createElement('div');
      ghost.className = 'his-rx-ghost';
      const nameCell = rxNameCell(row);
      ghost.textContent = '☰ ' + (nameCell ? nameCell.textContent.replace(/\s+/g, ' ').trim() : 'Thuốc');
      ghost.style.left = e.clientX + 12 + 'px';
      ghost.style.top = e.clientY + 8 + 'px';
      document.body.appendChild(ghost);

      row.classList.add('his-rx-dragging');
      document.body.classList.add('his-rx-noselect');
      rxDrag = { row, tbody, rows, idx, rowH, ghost, k: idx, spacer: null };
      rxShowGap(idx);
    },
    true
  );

  hlxDocListen(
    'mousemove',
    (e) => {
      if (!rxDrag) return;
      rxDrag.ghost.style.left = e.clientX + 12 + 'px';
      rxDrag.ghost.style.top = e.clientY + 8 + 'px';
      if (e.clientY < 60) window.scrollBy(0, -15);
      else if (e.clientY > window.innerHeight - 60) window.scrollBy(0, 15);
      const k = rxInsertIndex(e.clientY);
      if (k !== rxDrag.k) {
        rxDrag.k = k;
        rxShowGap(k);
      }
    },
    true
  );

  hlxDocListen(
    'mouseup',
    (e) => {
      if (!rxDrag) return;
      const { row, tbody, rows, idx } = rxDrag;
      const k = rxDrag.k;
      rxCleanupDrag();
      if (k !== idx && k !== idx + 1) {
        rxReorder(row, k > idx ? k - 1 : k);
      }
      const swallow = (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      document.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => document.removeEventListener('click', swallow, true), 0);
    },
    true
  );

  hlxDocListen(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && rxDrag) rxCleanupDrag();
    },
    true
  );

  hlxDocListen(
    'click',
    (e) => {
      const btn = e.target.closest && e.target.closest('.his-rx-up, .his-rx-down');
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      if (!hlxFeatOn('rx')) return;
      const row = btn.closest('tr');
      if (row) rxMoveRow(row, btn.classList.contains('his-rx-up') ? -1 : 1);
    },
    true
  );

  function setupRxReorder() {
    if (!hlxFeatOn('rx')) return;
    const tables = findRxTables();
    if (!tables.length) return;
    injectRxCss();
    tables.forEach((t) => {
      t.classList.add('his-rx-table');
      const tbody = t.querySelector('tbody');
      if (!tbody) return;
      getRxRows(tbody).forEach((row) => {
        const td = rxSttCell(row);
        if (!td) return;
        td.classList.add('his-rx-stt-cell');
        if (!td.querySelector('.his-rx-ctrl')) {
          td.insertBefore(rxBuildCtrl(), td.firstChild);
        }
      });
      rxRenumber(tbody);
    });
  }

  function removeRxControls() {
    rxCleanupDrag();
    document.querySelectorAll('.his-rx-ctrl').forEach((n) => n.remove());
    document.querySelectorAll('.his-rx-table').forEach((t) => t.classList.remove('his-rx-table'));
  }

  let hsProgressionLocked = false;

  let hsLastProg = null;
  function hsProgIsUserText(el) {
    const v = (el.value || '').trim();
    return !!v && v !== String(hsLastProg == null ? '' : hsLastProg).trim();
  }

  function hsApplyQuickVariant(text, index) {
    const progressionEl = document.querySelector(PROGRESSION_SELECTOR);
    if (!progressionEl) return;
    if (hsProgIsUserText(progressionEl)) return;
    const variants = hsQuickVariants(text);
    const generated = variants[index % variants.length];
    setNativeValue(progressionEl, generated);
    hsLastProg = generated;
    hsProgressionLocked = true;
    setNoteTextareaValue(generated);
  }

  function syncToProgression(symptomEl) {
    const progressionEl = document.querySelector(PROGRESSION_SELECTOR);
    if (!progressionEl) return;
    if (progressionEl.value.trim() === '') {
      hsProgressionLocked = false;
    }
    if (hsProgressionLocked) return;
    if (hsProgIsUserText(progressionEl)) return;
    if (progressionEl.value !== symptomEl.value) {
      setNativeValue(progressionEl, symptomEl.value);
      hsLastProg = symptomEl.value;
    }
  }

  function closeIcdDropdownIfEmpty(inputEl) {
    if (!inputEl || inputEl.value.trim() !== '') return;
    const escEvent = new KeyboardEvent('keydown', {
      key: 'Escape',
      code: 'Escape',
      keyCode: 27,
      which: 27,
      bubbles: true,
      cancelable: true,
    });
    const host = inputEl.closest('ng-select') || inputEl.closest(ICD_CONTAINER_SELECTOR);
    const stopFakeEsc = (ev) => { if (!ev.isTrusted) ev.stopPropagation(); };
    if (host) host.addEventListener('keydown', stopFakeEsc);
    try {
      inputEl.dispatchEvent(escEvent);
    } finally {
      if (host) host.removeEventListener('keydown', stopFakeEsc);
    }
  }

  function suppressIcdFlicker(inputEl) {
    if (!inputEl || inputEl.value.trim() !== '') return;
    document.body.classList.add('icd-flicker-guard');
    setTimeout(() => {
      try { closeIcdDropdownIfEmpty(inputEl); } catch (err) {}
      setTimeout(() => {
        document.body.classList.remove('icd-flicker-guard');
      }, 120);
    }, 0);
  }

  let hlxIcdGuardTimer = null;
  let hlxIcdGuardInput = null;
  let hlxIcdGuardUntil = 0;
  function hlxEndIcdGuard() {
    if (hlxIcdGuardTimer) { clearInterval(hlxIcdGuardTimer); hlxIcdGuardTimer = null; }
    document.removeEventListener('keydown', hlxIcdGuardKey, true);
    document.removeEventListener('mousedown', hlxIcdGuardMouse, true);
    document.body.classList.remove('icd-flicker-guard');
  }
  function hlxIcdGuardKey(ev) {

    if (!ev.isTrusted) return;
    if (ev.key === 'Enter' || ev.key === 'Tab' || ev.key === 'Shift' || ev.key === 'Control' || ev.key === 'Alt') return;
    hlxEndIcdGuard();
  }
  function hlxIcdGuardMouse() { hlxEndIcdGuard(); }
  function hlxSuppressIcdLong(inputEl) {
    if (!inputEl || inputEl.value.trim() !== '') return;
    hlxIcdGuardInput = inputEl;
    hlxIcdGuardUntil = Date.now() + 1400;
    document.body.classList.add('icd-flicker-guard');
    if (hlxIcdGuardTimer) return;
    document.addEventListener('keydown', hlxIcdGuardKey, true);
    document.addEventListener('mousedown', hlxIcdGuardMouse, true);
    hlxIcdGuardTimer = setInterval(() => {
      const inp = hlxIcdGuardInput;
      if (!inp || !inp.isConnected || inp.value.trim() !== '' || Date.now() > hlxIcdGuardUntil) {
        hlxEndIcdGuard();
        return;
      }
      const c = inp.closest(ICD_CONTAINER_SELECTOR);
      const opened = (c && c.querySelector('.ng-select-opened')) || document.querySelector('.ng-dropdown-panel');
      if (opened) closeIcdDropdownIfEmpty(inp);
    }, 40);
  }

  hlxDocListen(
    'input',
    (e) => {
      const t = e.target;
      if (!t || !t.matches || !t.matches(ICD_INPUT_SELECTOR)) return;
      if ((t.value || '').trim() !== '') {
        try { hlxEndIcdGuard(); } catch (err) {} document.body.classList.remove('icd-flicker-guard');
        if (e.isTrusted) hlxIcdHealSchedule(t);
      }
    },
    true
  );
  function hlxIcdPanelInfo(pn) {
    const cs = getComputedStyle(pn), r = pn.getBoundingClientRect();
    const inView = r.width > 40 && r.height > 12 && r.bottom > 0 && r.top < (window.innerHeight || 0) && r.right > 0 && r.left < (window.innerWidth || 0);
    return {
      ok: cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity || '1') > 0.05 && inView,
      desc: 'rect=' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ', opacity=' + cs.opacity +
        ', visibility=' + cs.visibility + ', display=' + cs.display + ', z=' + cs.zIndex + ', pos=' + cs.position + ', top=' + cs.top + ', left=' + cs.left +
        ', số option=' + pn.querySelectorAll('.ng-option').length + ', cuộn=' + Math.round(window.pageYOffset || 0)
    };
  }
  function hlxIcdPanelVisible() {
    return Array.from(document.querySelectorAll('.ng-dropdown-panel')).some((pn) => hlxIcdPanelInfo(pn).ok);
  }
  const hlxIcdHealTimers = new WeakMap();
  function hlxIcdHealSchedule(inp) {
    const old = hlxIcdHealTimers.get(inp);
    if (old) clearTimeout(old);
    let step = 0;
    const tick = () => {
      try {
        if (!inp.isConnected || (inp.value || '').trim() === '' || document.activeElement !== inp) return;
        if (hlxIcdPanelVisible()) return;
        step++;
        const pns = Array.from(document.querySelectorAll('.ng-dropdown-panel'));
        try {
          const c = inp.closest(ICD_CONTAINER_SELECTOR);

        } catch (err) {}
        document.body.classList.remove('icd-flicker-guard');
        if (step === 1) {
          pns.forEach((pn) => { pn.style.setProperty('opacity', '1', 'important'); pn.style.setProperty('visibility', 'visible', 'important'); });
          try { window.dispatchEvent(new Event('resize')); window.dispatchEvent(new Event('scroll')); } catch (err) {}
        } else {
          if (step === 3) { try { inp.blur(); inp.focus(); } catch (err) {} }
          inp.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (step < 4) hlxIcdHealTimers.set(inp, setTimeout(tick, 450));
      } catch (err) {}
    };
    hlxIcdHealTimers.set(inp, setTimeout(tick, 450));
  }
  if (!HLX_OFF) {
    let hlxGuardSeenAt = 0;
    setInterval(() => {
      try {
        if (!document.body || !document.body.classList.contains('icd-flicker-guard')) { hlxGuardSeenAt = 0; return; }
        const now = Date.now();
        if (!hlxGuardSeenAt) { hlxGuardSeenAt = now; return; }
        if (now - hlxGuardSeenAt > 1800) { try { hlxEndIcdGuard(); } catch (err) {} document.body.classList.remove('icd-flicker-guard'); hlxGuardSeenAt = 0; }
      } catch (err) {}
    }, 300);
  }

  hlxDocListen(
    'input',
    (e) => {
      if (!e.isTrusted || !hlxFeatOn('exam_auto') || !examIsPage()) return;
      const t = e.target;
      if (!t || t.tagName !== 'TEXTAREA') return;
      const prog = document.querySelector(PROGRESSION_SELECTOR);
      const note = getVisibleNoteTextarea();
      if (!prog || !note) return;
      const other = t === prog ? note : t === note ? prog : null;
      if (!other || other.value === t.value) return;
      setNativeValue(other, t.value);
      hsLastProg = null;
      hsProgressionLocked = true;
    },
    true
  );

  function focusIcdInput() {
    const tryFocus = (attemptsLeft) => {
      const icdInput = document.querySelector(ICD_INPUT_SELECTOR);
      if (icdInput) {
        icdInput.focus();
        suppressIcdFlicker(icdInput);
        return;
      }
      if (attemptsLeft > 0) {
        setTimeout(() => tryFocus(attemptsLeft - 1), 100);
      }
    };
    tryFocus(10);
  }

  function onSymptomInput(e) {
    if (!hlxFeatOn('exam_auto')) return;
    capitalizeFirstChar(e.target);
    syncToProgression(e.target);
    hsHandleSymptomTextChange(e.target.value, { advanceVariant: false });
  }

  function hsHandleSymptomTextChange(rawText, opts) {
    const text = (rawText || '').trim();
    if (!text) return;
    if (text !== hsQuickLastText) {
      hsQuickLastText = text;
      hsQuickVariantIndex = 0;
    }
    hsApplyQuickVariant(text, hsQuickVariantIndex);
    if (opts && opts.advanceVariant) hsQuickVariantIndex++;
    fillExamFields();
  }

  function capitalizeFirstChar(el) {
    const val = el.value;
    const match = val.match(/^(\s*)(\S)/);
    if (!match) return;
    const idx = match[1].length;
    const ch = match[2];
    const upperCh = ch.toLocaleUpperCase('vi-VN');
    if (ch === upperCh) return;
    const selStart = el.selectionStart;
    const selEnd = el.selectionEnd;
    const newVal = val.slice(0, idx) + upperCh + val.slice(idx + 1);
    setNativeValue(el, newVal);
    try {
      el.setSelectionRange(selStart, selEnd);
    } catch (err) {
    }
  }

  function onSymptomKeydown(e) {
    if (!hlxFeatOn('exam_auto')) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      hsHandleSymptomTextChange(e.target.value, { advanceVariant: true });
      focusIcdInput();
    }
  }

  function bindSymptomEl() {
    const symptomEl = document.querySelector(SYMPTOM_SELECTOR);
    if (!symptomEl || symptomEl === boundSymptomEl) return;

    if (boundSymptomEl) {
      boundSymptomEl.removeEventListener('input', onSymptomInput);
      boundSymptomEl.removeEventListener('keydown', onSymptomKeydown);
    }

    symptomEl.addEventListener('input', onSymptomInput);
    symptomEl.addEventListener('keydown', onSymptomKeydown);
    boundSymptomEl = symptomEl;
    setupHistoryPopup(symptomEl);
  }

  function updateOverflowTitle(el) {
    if (!el || (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA')) return;
    if (el.scrollWidth > el.clientWidth + 1) {
      if (el.title !== el.value) el.title = el.value;
    } else if (el.title) {
      el.removeAttribute('title');
    }
  }

  function updateTableCellOverflowTitle(td) {
    if (!td) return;
    const text = td.textContent.replace(/\s+/g, ' ').trim();
    if (td.scrollWidth > td.clientWidth + 1) {
      if (td.title !== text) td.title = text;
    } else if (td.title) {
      td.removeAttribute('title');
    }
  }

  hlxDocListen(
    'mouseover',
    (e) => {
      updateOverflowTitle(e.target);
      const td = e.target.closest && e.target.closest('.p-datatable-tbody td');
      if (td) updateTableCellOverflowTitle(td);
    },
    true
  );
  hlxDocListen(
    'input',
    (e) => updateOverflowTitle(e.target),
    true
  );
  hlxDocListen(
    'focus',
    (e) => updateOverflowTitle(e.target),
    true
  );

  function injectIcdWideningCss() {
    if (document.getElementById('his-icd-widen-style')) return;
    const style = document.createElement('style');
    style.id = 'his-icd-widen-style';
    style.textContent = `
      .icd-search-container .ng-select-container {
        height: auto !important;
        min-height: 34px;
      }
      .icd-search-container .ng-value-container {
        flex-wrap: wrap;
      }
      .icd-search-container .ng-value {
        white-space: normal !important;
        overflow: visible !important;
        text-overflow: unset !important;
        word-break: break-word;
        line-height: 1.3;
      }
      .icd-search-container .ng-input > input {
        min-width: 60px;
      }

      .ng-dropdown-panel {
        width: 90vw !important;
        max-width: 90vw !important;
        min-width: 380px !important;
      }
      .ng-dropdown-panel .ng-dropdown-panel-items {
        width: 100% !important;
      }
      .ng-dropdown-panel {
        border: 1px solid #c9c9c9 !important;
        border-radius: 4px;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18) !important;
        overflow: hidden;
      }
      .ng-dropdown-panel .ng-option {
        padding: 8px 12px !important;
        border-bottom: 1px solid #e5e5e5;
        white-space: nowrap !important;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .ng-dropdown-panel .ng-option:last-child {
        border-bottom: none;
      }
      .ng-dropdown-panel .ng-option:hover,
      .ng-dropdown-panel .ng-option.ng-option-marked {
        background-color: #cfe8ff !important;
        color: #0b3d91 !important;
        font-weight: 500;
      }
      .ng-dropdown-panel .ng-option.ng-option-selected {
        background-color: #e6f4ea !important;
      }
      .ng-dropdown-panel .ng-option.icd-option-duplicate {
        background-color: #fff8e1 !important;
        box-shadow: inset 3px 0 0 #f59e0b;
      }
      .ng-dropdown-panel .ng-option.icd-option-duplicate::after {
        content: 'đã chọn' attr(data-hlx-dup-row);
        float: right;
        margin-left: 12px;
        padding: 0 8px;
        border-radius: 10px;
        background: #f59e0b;
        color: #fff;
        font-size: 11px;
        font-weight: 700;
        line-height: 18px;
      }
      .icd-search-container.icd-row-focused .ng-select-container {
        border: 3px solid #1a56db !important;
        background-color: #eaf2ff !important;
        box-shadow: 0 0 0 3px rgba(26, 86, 219, 0.28) !important;
      }
      .icd-search-container.icd-row-focused .ng-value {
        font-weight: 800 !important;
        color: #0b3d91 !important;
      }
      body.icd-flicker-guard .ng-dropdown-panel {
        visibility: hidden !important;
      }

      .p-datatable-tbody > tr > td {
        white-space: nowrap !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
        padding-top: 2px !important;
        padding-bottom: 2px !important;
        line-height: 1.15 !important;
      }
      .p-datatable-thead > tr > th {
        padding-top: 4px !important;
        padding-bottom: 4px !important;
      }
      /* Bảng PHIẾU CHỈ ĐỊNH (cận lâm sàng): tên dịch vụ dài KHÔNG được nowrap, nếu không cột
         "Dịch vụ" phình ra ép cột "Ghi chú" nhỏ lại (rõ nhất khi zoom 100%).
         Nhận diện bảng qua tiêu đề cột TLTT (title="Tỷ lệ thanh toán theo dịch vụ"). */
      .p-datatable:has(th[title="Tỷ lệ thanh toán theo dịch vụ"]) .p-datatable-tbody > tr > td {
        white-space: normal !important;
        overflow: visible !important;
        text-overflow: clip !important;
        word-break: break-word;
      }
      .p-datatable:has(th[title="Tỷ lệ thanh toán theo dịch vụ"]) .p-datatable-tbody > tr > td textarea {
        width: 100% !important;
        min-width: 150px !important;
        box-sizing: border-box !important;
      }
      /* Bỏ giới hạn chiều cao (hiện hết dòng) nhưng GIỮ thanh trượt ngang.
         Trước đây overflow:visible làm bảng width:max-content tràn ra ngoài
         và mất scrollbar ngang + sticky cột Tác vụ. */
      /* Bỏ giới hạn chiều cao cho MỌI bảng: hiện đủ tất cả dòng (vd. chọn 100 người/trang thì
         hiện đủ 100 dòng, cả trang cuộn xuống), không còn khung dọc hẹp có thanh trượt riêng. */
      .p-datatable-wrapper {
        height: auto !important;
        max-height: none !important;
        overflow-x: auto !important;
        overflow-y: hidden !important;
      }
      .p-datatable:has(.p-paginator),
      .p-datatable:has(.p-paginator) .p-datatable-wrapper,
      .p-datatable:has(.p-paginator) .p-datatable-scrollable-body,
      .p-datatable:has(.p-paginator) .p-datatable-scrollable-view {
        height: auto !important;
        max-height: none !important;
      }
      .p-datatable:has(.p-paginator) .p-datatable-wrapper,
      .p-datatable:has(.p-paginator) .p-datatable-scrollable-body {
        overflow-y: visible !important;
      }
      /* Bảng có ô chứa dropdown (ng-select ICD...) thì giữ visible để
         panel không bị cắt như hành vi cũ. */
      .p-datatable-wrapper:has(.ng-select, .icd-search-container, .dropdown-menu.open) {
        overflow: visible !important;
      }

      .ui.dropdown .menu .item.selected {
        background-color: #cfe8ff !important;
        color: #0b3d91 !important;
        font-weight: 700 !important;
      }

      .his-treatment-buttons {
        margin-top: 6px;
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
        width: 100%;
        flex-basis: 100%;
        max-width: 100%;
      }
      .his-treatment-btn {
        font-size: 11px;
        padding: 3px 10px;
        height: 26px;
        border-radius: 4px;
        border: 1px solid #1a56db;
        background-color: #fff;
        color: #1a56db;
        cursor: pointer;
      }
      .his-treatment-btn:hover {
        background-color: #1a56db;
        color: #fff;
      }
      .his-hs-toggle-btn {
        margin-top: 6px;
        font-size: 11px;
        padding: 4px 10px;
        height: 26px;
        border-radius: 4px;
        border: 1px solid #0f9d78;
        background-color: #fff;
        color: #0f9d78;
        cursor: pointer;
      }
      .his-hs-toggle-btn:hover {
        background-color: #0f9d78;
        color: #fff;
      }
      .his-hs-panel {
        position: fixed;
        top: 5vh;
        left: 50%;
        transform: translateX(-50%);
        width: 88vw;
        max-width: 1400px;
        height: 88vh;
        max-height: 88vh;
        overflow-y: auto;
        background: #ffffff;
        color: #1c1f26;
        border: 1px solid #d8dce2;
        border-radius: 10px;
        box-shadow: 0 6px 24px rgba(0,0,0,.25);
        z-index: 99999;
        flex-direction: column;
        font-size: 16px;
      }
      .his-hs-header {
        background: #0f9d78;
        color: #fff;
        padding: 12px 16px;
        border-radius: 10px 10px 0 0;
        cursor: move;
        font-weight: 600;
        font-size: 19px;
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .his-hs-close { cursor: pointer; padding: 0 6px; font-size: 20px; }
      .his-hs-body { padding: 18px 22px; display: flex; flex-direction: column; gap: 10px; }
      .his-hs-label { font-size: 14px; color: #0f9d78; font-weight: 600; margin-top: 6px; }
      .his-hs-search-wrap { position: relative; display: inline-block; width: 340px; max-width: 100%; margin: 4px 0 2px; }
      .his-hs-search { width: 100%; height: 32px; box-sizing: border-box; padding: 0 30px 0 10px; font-size: 13px;
        border: 1.5px solid #0f9d78; border-radius: 8px; outline: none; background: #fff; }
      .his-hs-search:focus { box-shadow: 0 0 0 3px rgba(15,157,120,.2); }
      .his-hs-search-clear { position: absolute; right: 9px; top: 50%; transform: translateY(-50%); cursor: pointer;
        color: #94a3b8; font-size: 13px; display: none; }
      .his-hs-search-clear:hover { color: #ef4444; }
      .his-hs-search-hint { font-size: 12.5px; color: #b45309; font-weight: 600; margin: 2px 0 4px; display: none; }
      .his-hs-reason-hl { background: #fff4d6; border-radius: 6px; box-shadow: 0 0 0 2px #f59e0b inset; font-weight: 700 !important; padding: 2px 6px !important; }
      .his-hs-row { display: flex; flex-direction: column; gap: 4px; }
      .his-hs-field {
        width: 100%;
        box-sizing: border-box;
        background: #fff;
        color: #1c1f26;
        border: 1px solid #c7cdd6;
        border-radius: 5px;
        padding: 8px 10px;
        font-size: 15px;
      }
      .his-hs-preview {
        width: 100%;
        box-sizing: border-box;
        background: #f7f9fa;
        color: #1c1f26;
        border: 1px solid #c7cdd6;
        border-radius: 5px;
        padding: 10px;
        font-size: 15px;
        resize: vertical;
        min-height: 120px;
      }
      .his-hs-actions { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 6px; }
      .his-hs-btn {
        flex: 1 1 auto;
        font-size: 14px;
        padding: 9px 12px;
        border-radius: 5px;
        border: 1px solid #c7cdd6;
        background: #fff;
        color: #1c1f26;
        cursor: pointer;
      }
      .his-hs-btn:hover {
        background: #eef1f4;
      }
      .his-hs-btn-primary {
        border-color: #0f9d78;
        background: #0f9d78;
        color: #fff;
        font-weight: 600;
      }
      .his-hs-btn-primary:hover {
        background: #0c8265;
      }
      .his-hs-panel input[type="checkbox"] {
        cursor: pointer !important;
        width: 16px;
        height: 16px;
      }
      .his-hs-checkbox-group label,
      .his-hs-panel #his-hs-reason-group label {
        color: #1c1f26;
        font-size: 14px;
      }
      #his-hs-reason-group {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
        gap: 2px 14px;
      }
      #his-hs-fields {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(360px, 1fr));
        gap: 0 24px;
        align-items: start;
      }
      .hs-reason-block { min-width: 0; }
    `;
    document.head.appendChild(style);
  }

  if (!HLX_OFF) injectIcdWideningCss();

  hlxDocListen(
    'focus',
    (e) => {
      if (e.target && e.target.matches && e.target.matches(ICD_INPUT_SELECTOR)) {
        suppressIcdFlicker(e.target);
      }
    },
    true
  );

  hlxDocListen(
    'mousedown',
    (e) => {
      const container = e.target.closest && e.target.closest(ICD_CONTAINER_SELECTOR);
      if (!container) return;
      const input = container.querySelector(ICD_INPUT_SELECTOR);
      if (input) suppressIcdFlicker(input);
    },
    true
  );

  function hlxIsVisible(el) {
    return !!(el && (el.offsetParent !== null || (el.getClientRects && el.getClientRects().length)));
  }

  function hlxIcdScopeOf(ref) {
    if (!ref || !ref.closest) return null;
    return ref.closest('table') || ref.closest('.p-datatable') || ref.closest('tbody') || null;
  }

  function hlxIcdInputs(scope) {
    let all = Array.from(document.querySelectorAll(ICD_INPUT_SELECTOR)).filter(hlxIsVisible);
    if (scope && scope.isConnected) {
      const inScope = all.filter((i) => scope.contains(i));
      if (inScope.length) all = inScope;
    }
    return all;
  }

  function findAddIcdRowButton(refInput) {
    const SEL = 'button[icon="fa fa-plus"], button.ui-button-success .fa-plus';
    const toBtn = (el) => (el && el.tagName !== 'BUTTON' ? el.closest('button') : el);
    const usable = (b) => b && hlxIsVisible(b) && !b.disabled;
    const pickFrom = (node) => {
      for (let depth = 0; node && depth < 10; depth++, node = node.parentElement) {
        const cand = Array.from(node.querySelectorAll(SEL)).map((el) => toBtn(el)).filter(usable);
        if (cand.length) return cand[0];
      }
      return null;
    };
    let btn = null;
    if (refInput && refInput.isConnected) btn = pickFrom(refInput.parentElement);
    if (!btn) {
      const first = Array.from(document.querySelectorAll(ICD_CONTAINER_SELECTOR)).find(hlxIsVisible);
      if (first) btn = pickFrom(first.parentElement);
    }
    if (btn) return btn;
    const all = Array.from(document.querySelectorAll(SEL)).map((el) => toBtn(el)).filter(Boolean);
    return all.find(usable) || all[0] || null;
  }

  function waitForNewIcdInput(previousCount, callback, attemptsLeft, onFail, listFn) {
    if (attemptsLeft === undefined) attemptsLeft = 20;
    const icdInputs = listFn ? listFn() : hlxIcdInputs(null);
    if (icdInputs.length > previousCount) {
      callback(icdInputs[icdInputs.length - 1]);
      return;
    }
    if (attemptsLeft > 0) {
      setTimeout(() => waitForNewIcdInput(previousCount, callback, attemptsLeft - 1, onFail, listFn), 100);
    } else if (onFail) {
      onFail();
    }
  }

  hlxDocListen(
    'keydown',
    function (e) {
      if (e.key !== 'Enter') return;
      if (!e.target || !e.target.matches || !e.target.matches(ICD_INPUT_SELECTOR)) return;
      if (!hlxFeatOn('misc')) return;

      const currentInput = e.target;
      let icdScope = hlxIcdScopeOf(currentInput);
      const idxAtKey = hlxIcdInputs(icdScope).indexOf(currentInput);

      {
        const ownContainer0 = currentInput.closest(ICD_CONTAINER_SELECTOR);
        const hasCode = !!(ownContainer0 && ownContainer0.querySelector('.ng-value'));
        const typedText = (currentInput.value || '').trim();
        if (hasCode && typedText === '') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          setTimeout(() => advance(), 0);
          return;
        }
      }

      const openPanel = Array.from(document.querySelectorAll('.ng-dropdown-panel'))
        .find((pn) => pn.offsetParent !== null || pn.getClientRects().length) || null;

      {
        const oc = currentInput.closest(ICD_CONTAINER_SELECTOR);
        const emptyRow = oc && !oc.querySelector('.ng-value') && (currentInput.value || '').trim() === '';
        if (emptyRow && !openPanel) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          return;
        }
      }

      function advance() {

        if (!icdScope || !icdScope.isConnected) {
          const firstVis = Array.from(document.querySelectorAll(ICD_INPUT_SELECTOR)).find(hlxIsVisible);
          icdScope = hlxIcdScopeOf(currentInput.isConnected ? currentInput : firstVis);
        }
        const listFn = () => hlxIcdInputs(icdScope);
        const icdInputs = listFn();
        if (!icdInputs.length) return;
        let idx = icdInputs.indexOf(currentInput);

        if (idx === -1) idx = idxAtKey >= 0 ? Math.min(idxAtKey, icdInputs.length - 1) : icdInputs.length - 1;

        if (idx + 1 < icdInputs.length) {
          const nextInput = icdInputs[idx + 1];
          nextInput.focus();
          hlxSuppressIcdLong(nextInput);
        } else {
          const countBefore = icdInputs.length;
          const focusNew = (newInput) => {
            hlxSuppressIcdLong(newInput);
            newInput.focus();
          };
          const refInput = icdInputs[icdInputs.length - 1];
          const addBtn = findAddIcdRowButton(refInput);
          if (addBtn) {
            addBtn.click();

            waitForNewIcdInput(countBefore, focusNew, 20, () => {
              const retryBtn = findAddIcdRowButton(refInput);
              if (retryBtn) {
                retryBtn.click();
                waitForNewIcdInput(countBefore, focusNew, 20, null, listFn);
              }
            }, listFn);
          }
        }
      }

      let advWaited = 0;
      const tryAdvance = () => {
        const own = currentInput.closest(ICD_CONTAINER_SELECTOR);
        if (own && !own.querySelector('.ng-value')) {
          if (advWaited < 400) { advWaited += 80; setTimeout(tryAdvance, 80); }
          return;
        }
        advance();
      };
      setTimeout(tryAdvance, ICD_ENTER_FOCUS_DELAY);
    },
    true
  );

  hlxDocListen(
    'focus',
    (e) => {
      if (!e.target || !e.target.matches || !e.target.matches(ICD_INPUT_SELECTOR)) return;
      document
        .querySelectorAll(ICD_CONTAINER_SELECTOR + '.icd-row-focused')
        .forEach((c) => c.classList.remove('icd-row-focused'));
      const container = e.target.closest(ICD_CONTAINER_SELECTOR);
      if (container) container.classList.add('icd-row-focused');
    },
    true
  );
  hlxDocListen(
    'blur',
    (e) => {
      if (!e.target || !e.target.matches || !e.target.matches(ICD_INPUT_SELECTOR)) return;
      const container = e.target.closest(ICD_CONTAINER_SELECTOR);
      if (container) container.classList.remove('icd-row-focused');
    },
    true
  );

  function hlxIcdDupScope(container) {
    try {
      const sec = container && container.closest ? container.closest('section.lc-modern-section, .lc-modern-section__body') : null;
      if (sec) return sec;
    } catch (err) {}
    return document;
  }
  function getSelectedIcdCodes(excludeContainer) {
    const codes = [];
    hlxIcdDupScope(excludeContainer).querySelectorAll(ICD_CONTAINER_SELECTOR).forEach((container) => {
      if (container === excludeContainer) return;
      const valueEl = container.querySelector('.ng-value');
      const code = valueEl ? valueEl.textContent.trim() : '';
      if (code) codes.push(code);
    });
    return codes;
  }

  function hlxCurrentIcdContainer() {
    const activeInput = document.activeElement;
    if (activeInput && activeInput.matches && activeInput.matches(ICD_INPUT_SELECTOR)) {
      const c = activeInput.closest(ICD_CONTAINER_SELECTOR);
      if (c) return c;
    }
    const opened = document.querySelector(ICD_CONTAINER_SELECTOR + ' .ng-select-opened, ' + ICD_CONTAINER_SELECTOR + ' .ng-select-focused');
    if (opened) {
      const c = opened.closest(ICD_CONTAINER_SELECTOR);
      if (c) return c;
    }
    const openedOuter = document.querySelector('.ng-select-opened');
    if (openedOuter) {
      const c = openedOuter.closest(ICD_CONTAINER_SELECTOR);
      if (c) return c;
    }
    return document.querySelector(ICD_CONTAINER_SELECTOR + '.icd-row-focused');
  }

  function hlxDupIcdWhere(code, excludeContainer) {
    const cs = Array.from(hlxIcdDupScope(excludeContainer).querySelectorAll(ICD_CONTAINER_SELECTOR));
    for (let i = 0; i < cs.length; i++) {
      if (cs[i] === excludeContainer) continue;
      const v = cs[i].querySelector('.ng-value');
      if (v && v.textContent.replace(/[×x]\s*$/i, '').trim() === code) {
        const fld = cs[i].closest('app-icd-selector-field');
        const lb = fld ? fld.querySelector('label') : null;
        const nm = lb ? (lb.textContent || '').replace(/\s+/g, ' ').trim() : '';
        return nm ? ' ở ô "' + nm + '"' : ' ở dòng ' + (i + 1);
      }
    }
    return '';
  }
  function markDuplicateIcdOptions(panel) {
    if (!hlxFeatOn('misc')) return;
    const currentContainer = hlxCurrentIcdContainer();
    const selectedCodes = getSelectedIcdCodes(currentContainer);

    const applyMarks = () => {
      panel.querySelectorAll('.ng-option').forEach((opt) => {
        const text = opt.textContent || '';
        const code = text.split(' - ')[0].trim();
        if (selectedCodes.length && selectedCodes.indexOf(code) !== -1) {
          const want = hlxDupIcdWhere(code, currentContainer);
          if (opt.getAttribute('data-hlx-dup-row') !== want) opt.setAttribute('data-hlx-dup-row', want);
          opt.classList.add('icd-option-duplicate');
        } else {
          opt.classList.remove('icd-option-duplicate');
        }
      });
    };

    applyMarks();

    const optionObserver = new MutationObserver(applyMarks);
    optionObserver.observe(panel, { childList: true, subtree: true });

    const cleanupObserver = new MutationObserver((muts) => {
      for (const mu of muts) {
        for (const rn of mu.removedNodes) {
          if (rn === panel || (rn.contains && rn.contains(panel))) {
            optionObserver.disconnect();
            cleanupObserver.disconnect();
            return;
          }
        }
      }
    });
    cleanupObserver.observe(document.body, { childList: true, subtree: true });
  }

  const dropdownWatchObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node.nodeType !== 1) continue;
        let panel = null;
        if (node.matches && node.matches('.ng-dropdown-panel')) {
          panel = node;
        } else if (node.querySelector) {
          panel = node.querySelector('.ng-dropdown-panel');
        }
        if (panel) markDuplicateIcdOptions(panel);
      }
    }
  });
  if (!HLX_OFF) dropdownWatchObserver.observe(document.body, { childList: true, subtree: true });
  const HLX_DEFAULT_SYMPTOM = 'Tái khám';
  function hlxFocusSymptomPrefill(el, withFocus) {
    if (withFocus === undefined) withFocus = true;
    if (el.disabled) { if (withFocus) { try { el.focus(); } catch (err) {} } return false; }
    let filled = false;
    try {
      if (hlxFeatOn('exam_auto') && !el.readOnly && !(el.value || '').trim()) {
        setNativeValue(el, HLX_DEFAULT_SYMPTOM);
        filled = true;
      }
    } catch (err) {}
    if (withFocus) el.focus();
    if (!filled || !withFocus) return filled;
    try { el.select(); } catch (err) {}
    [60, 250].forEach((d) => setTimeout(() => {
      try {
        if (document.activeElement === el && el.value === HLX_DEFAULT_SYMPTOM) el.select();
      } catch (err) {}
    }, d));
    return true;
  }

  function focusSymptomFieldOnly(attemptsLeft) {
    if (!hlxFeatOn('exam_auto')) return;
    if (attemptsLeft === undefined) attemptsLeft = 30;
    const el = document.querySelector(SYMPTOM_SELECTOR);
    if (el) {
      hlxFocusSymptomPrefill(el);
      return;
    }
    if (attemptsLeft > 0) {
      setTimeout(() => focusSymptomFieldOnly(attemptsLeft - 1), 150);
    }
  }

  let lastAutoFocusedSymptomEl = null;
  function autoFocusSymptomFieldIfNew() {
    if (!hlxFeatOn('exam_auto')) return;
    const el = document.querySelector(SYMPTOM_SELECTOR);
    if (el && el !== lastAutoFocusedSymptomEl) {
      lastAutoFocusedSymptomEl = el;
      hlxFocusSymptomPrefill(el, true);
    } else if (el) {
      if (el.disabled) { el.dataset.hlxPrev = 'd'; return; }
      const justEnabled = el.dataset.hlxPrev === 'd';
      el.dataset.hlxPrev = '';
      if ((el.value || '').trim() || el.readOnly) return;
      const ae = document.activeElement;
      if (ae === el && !justEnabled) return;
      const free = !ae || ae === document.body || ae === el;
      hlxFocusSymptomPrefill(el, justEnabled || free);
    } else {
      lastAutoFocusedSymptomEl = null;
    }
  }
  if (!HLX_OFF) setInterval(() => { try { autoFocusSymptomFieldIfNew(); } catch (err) {} }, 400);

  const START_EXAM_BUTTON_SELECTOR = 'button[data-sk="control.T"]';
  const START_EXAM_AUTO_CLICK_RETRY_GAP_MS = 150;

  function tryAutoClickStartExamButton(attemptsLeft) {
    if (!hlxFeatOn('exam_auto')) return;
    if (attemptsLeft === undefined) attemptsLeft = 40;
    const btn = document.querySelector(START_EXAM_BUTTON_SELECTOR);
    if (btn) {
      if (!btn.disabled) btn.click();
      return;
    }
    if (attemptsLeft > 1) {
      setTimeout(() => tryAutoClickStartExamButton(attemptsLeft - 1), START_EXAM_AUTO_CLICK_RETRY_GAP_MS);
    }
  }

  hlxDocListen(
    'dblclick',
    (e) => {
      const row = e.target.closest && e.target.closest('tr.cur-pointer');
      if (!row) return;
      if (!hlxFeatOn('exam_auto')) return;
      focusSymptomFieldOnly();
      tryAutoClickStartExamButton();
    },
    true
  );

  function getVisiblePharmacyItems(menuEl) {
    return Array.from(menuEl.querySelectorAll(':scope > .item')).filter(
      (el) => el.offsetParent !== null
    );
  }

  function ensureFirstPharmacyItemSelected(menuEl) {
    if (!hlxFeatOn('exam_auto')) return;
    if (!menuEl) return;
    if (menuEl.querySelector(':scope > .item.selected')) return;
    const items = getVisiblePharmacyItems(menuEl);
    if (items.length) items[0].classList.add('selected');
  }

  const pharmacyMenuObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'attributes' && m.attributeName === 'class') {
        const el = m.target;
        if (el.classList && el.classList.contains('menu') && el.classList.contains('visible')) {
          ensureFirstPharmacyItemSelected(el);
        }
      }
    }
  });
  if (!HLX_OFF) pharmacyMenuObserver.observe(document.body, {
    attributes: true,
    attributeFilter: ['class'],
    subtree: true,
  });

  hlxDocListen(
    'keydown',
    (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      if (!hlxFeatOn('exam_auto')) return;
      const dropdownRoot =
        e.target.closest && e.target.closest('.ui.dropdown.search, .ui.search.dropdown, .ui.dropdown');
      if (!dropdownRoot) return;
      const menu = dropdownRoot.querySelector('.menu');
      if (!menu) return;

      const items = getVisiblePharmacyItems(menu);
      if (!items.length) return;

      const currentIndex = items.findIndex((it) => it.classList.contains('selected'));
      const wrapTo = e.key === 'ArrowUp'
        ? (currentIndex === 0 ? items[items.length - 1] : null)
        : (currentIndex === items.length - 1 && items.length > 1 ? items[0] : null);
      if (wrapTo) {
        e.preventDefault();
        e.stopPropagation();
        items[currentIndex].classList.remove('selected');
        wrapTo.classList.add('selected');
        wrapTo.scrollIntoView({ block: 'nearest' });
      }
    },
    true
  );

  const TREATMENT_DIALOG_SCOPE_SELECTOR = '.p-dialog, .clinic-complete-dialog';
  const TREATMENT_LABEL_TEXT = 'Phương pháp điều trị';
  const TREATMENT_DEFAULT_VALUE = 'Nội khoa';
  const TREATMENT_OPTIONS = ['Nội khoa', 'Ngoại khoa', 'Nội - Ngoại khoa'];

  function findTreatmentTextareas() {
    const results = [];
    document.querySelectorAll(TREATMENT_DIALOG_SCOPE_SELECTOR).forEach((dialog) => {
      dialog.querySelectorAll('.ui-form-group').forEach((group) => {
        const labelEl = group.querySelector('.inline-label');
        if (!labelEl) return;
        const labelText = labelEl.textContent.replace(/\s+/g, ' ').trim();
        if (labelText !== TREATMENT_LABEL_TEXT) return;
        const textarea = group.querySelector('textarea.p-inputtextarea');
        if (textarea) results.push(textarea);
      });
    });
    return results;
  }

  function setupTreatmentButtons(textarea) {
    if (textarea.dataset.hisTreatmentSetup) return;
    textarea.dataset.hisTreatmentSetup = '1';

    const wrapper = document.createElement('div');
    wrapper.className = 'his-treatment-buttons';
    wrapper.style.flex = '1 1 100%';
    wrapper.style.width = '100%';

    TREATMENT_OPTIONS.forEach((label) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.className = 'his-treatment-btn';
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (!hlxFeatOn('misc')) return;
        setNativeValue(textarea, label);
      });
      wrapper.appendChild(btn);
    });

    textarea.insertAdjacentElement('afterend', wrapper);
  }

  function scanForTreatmentTextareas() {
    if (!hlxFeatOn('misc')) return;
    findTreatmentTextareas().forEach((textarea) => {
      setupTreatmentButtons(textarea);
      if (!textarea.value || textarea.value.trim() === '') {
        setNativeValue(textarea, TREATMENT_DEFAULT_VALUE);
      }
    });
  }

  const HS_BLANK = '— chưa chọn —';

  const HS_COMMON = {
    thoigian: ['vài giờ', '1 ngày', '2 ngày', '3 ngày', 'vài ngày', '1 tuần'],
    mucdo: ['nhẹ (2-3/10)', 'vừa (4-6/10)', 'nặng (7-8/10)', 'rất nặng (9-10/10)'],
    dienbien: ['tăng dần', 'không đổi', 'giảm dần', 'từng cơn'],
    xutri: [
      'chưa xử trí gì',
      'đã tự mua thuốc uống nhưng không đỡ',
      'đã tự mua thuốc uống có đỡ nhưng không hết hẳn',
      'đã điều trị tại cơ sở y tế khác nhưng chưa cải thiện',
    ],
  };

  const HS_REASONS = {
    dau_bung: { label: 'đau bụng', vitri: ['vùng thượng vị', 'quanh rốn', 'vùng hạ vị', 'hố chậu phải', 'hố chậu trái', 'khắp bụng'], tinhchat: ['âm ỉ', 'quặn từng cơn', 'dữ dội'], lan: ['không lan', 'lan ra sau lưng', 'lan xuống hạ vị'], kemtheo: ['đầy bụng', 'buồn nôn/nôn', 'tiêu chảy', 'táo bón', 'chán ăn', 'không kèm triệu chứng khác'] },
    dau_dau: { label: 'đau đầu', vitri: ['hai bên đầu', 'nửa đầu một bên', 'vùng trán', 'vùng chẩm', 'lan tỏa toàn đầu'], tinhchat: ['âm ỉ', 'giật theo nhịp mạch', 'căng tức'], kemtheo: ['chóng mặt', 'buồn nôn/nôn', 'sợ ánh sáng/tiếng động', 'nhìn mờ', 'không kèm triệu chứng khác'] },
    chong_mat: { label: 'chóng mặt', tinhchat: ['choáng váng', 'cảm giác xoay tròn', 'mất thăng bằng'], vitri: ['xuất hiện khi thay đổi tư thế', 'xuất hiện liên tục không phụ thuộc tư thế', 'xuất hiện khi gắng sức'], kemtheo: ['buồn nôn/nôn', 'ù tai', 'nhìn mờ', 'yếu tay chân', 'đau đầu', 'không kèm triệu chứng khác'] },
    dau_nguc: { label: 'đau ngực', vitri: ['sau xương ức', 'vùng ngực trái', 'vùng ngực phải', 'lan lên vai/hàm'], tinhchat: ['đè nặng', 'nhói', 'bỏng rát'], lan: ['liên quan đến gắng sức', 'không liên quan đến gắng sức'], kemtheo: ['khó thở', 'hồi hộp/đánh trống ngực', 'vã mồ hôi', 'không kèm triệu chứng khác'] },
    dau_vaigay: { label: 'đau vai gáy', vitri: ['vai phải', 'vai trái', 'hai vai', 'lan xuống cánh tay'], tinhchat: ['âm ỉ', 'nhức mỏi', 'tê bì kèm theo'], lan: ['xuất hiện sau vận động/mang vác', 'tự nhiên xuất hiện', 'xuất hiện sau khi ngủ dậy'], kemtheo: ['hạn chế vận động', 'tê tay', 'không kèm triệu chứng khác'] },
    tieu_kho: { label: 'tiểu khó', tinhchat: ['tiểu buốt', 'tiểu rắt', 'tiểu ngắt quãng, khó bắt đầu dòng tiểu'], kemtheo: ['tiểu máu', 'sốt', 'đau vùng hông lưng', 'đau bụng dưới', 'không kèm triệu chứng khác'] },
    tieu_long: { label: 'tiêu lỏng', vitri: ['2-3 lần/ngày', '4-6 lần/ngày', 'trên 6 lần/ngày'], tinhchat: ['phân lỏng toàn nước', 'phân nhầy', 'phân có máu'], kemtheo: ['đau bụng', 'sốt', 'nôn', 'không kèm triệu chứng khác'] },
    ho: { label: 'ho', tinhchat: ['ho khan', 'ho có đờm'], kemtheo: ['sốt', 'đau họng', 'khó thở', 'đau ngực khi ho', 'không kèm triệu chứng khác'] },
    sot: { label: 'sốt', tinhchat: ['sốt nhẹ (37.5-38°C)', 'sốt vừa (38-39°C)', 'sốt cao (trên 39°C)'], vitri: ['sốt liên tục', 'sốt thành từng cơn'], kemtheo: ['ớn lạnh/rét run', 'đau đầu', 'đau cơ', 'phát ban', 'không kèm triệu chứng khác'] },
    kho_tho: { label: 'khó thở', vitri: ['khi gắng sức', 'cả khi nghỉ ngơi', 'khi nằm, phải kê cao gối'], kemtheo: ['ho', 'đau ngực', 'phù chân', 'tím tái', 'không kèm triệu chứng khác'] },
    dau_khop: { label: 'đau khớp', vitri: ['khớp gối', 'khớp cổ tay/bàn tay', 'khớp cổ chân/bàn chân', 'nhiều khớp'], tinhchat: ['sưng, nóng, đỏ, đau', 'chỉ đau, không sưng'], lan: ['xuất hiện sau vận động', 'xuất hiện vào buổi sáng khi ngủ dậy', 'không rõ yếu tố khởi phát'], kemtheo: ['hạn chế vận động', 'sốt', 'không kèm triệu chứng khác'] },
    dau_lung: { label: 'đau lưng', vitri: ['vùng thắt lưng', 'lan xuống mông/chân một bên', 'lan xuống hai chân'], tinhchat: ['âm ỉ', 'nhức nhối', 'tê bì kèm theo'], lan: ['xuất hiện sau mang vác nặng', 'tự nhiên xuất hiện', 'xuất hiện sau chấn thương'], kemtheo: ['tê chân', 'hạn chế vận động', 'không kèm triệu chứng khác'] },
    non: { label: 'buồn nôn/nôn', vitri: ['nôn 1-2 lần', 'nôn 3-5 lần', 'nôn trên 5 lần'], tinhchat: ['liên quan đến bữa ăn', 'không liên quan đến bữa ăn'], kemtheo: ['đau bụng', 'sốt', 'tiêu chảy', 'đau đầu', 'không kèm triệu chứng khác'] },
    phu: { label: 'phù', vitri: ['hai chân', 'vùng mặt', 'toàn thân'], tinhchat: ['phù mềm, ấn lõm', 'phù cứng'], kemtheo: ['tiểu ít', 'khó thở', 'tăng cân nhanh', 'không kèm triệu chứng khác'] },
    met_moi: { label: 'mệt mỏi', tinhchat: ['mệt nhẹ, vẫn sinh hoạt được', 'mệt nhiều, hạn chế sinh hoạt'], kemtheo: ['chán ăn', 'sụt cân', 'mất ngủ', 'không kèm triệu chứng khác'] },
    dau_hong: { label: 'đau họng', tinhchat: ['rát họng', 'nuốt đau', 'nuốt vướng'], kemtheo: ['ho', 'sốt', 'khàn tiếng', 'sưng hạch cổ', 'không kèm triệu chứng khác'] },
    ngua_diung: { label: 'ngứa, nổi mẩn da', vitri: ['khu trú một vùng', 'lan toàn thân'], tinhchat: ['mẩn đỏ', 'sẩn phù', 'mụn nước'], kemtheo: ['sốt', 'sưng môi/mắt', 'khó thở', 'không kèm triệu chứng khác'] },
    mat_ngu: { label: 'mất ngủ', tinhchat: ['khó vào giấc', 'ngủ không sâu giấc, hay tỉnh giấc', 'thức dậy sớm, khó ngủ lại'], kemtheo: ['lo âu, căng thẳng', 'đau đầu', 'mệt mỏi ban ngày', 'không kèm triệu chứng khác'] },
    chan_an: { label: 'chán ăn, sụt cân', tinhchat: ['sụt cân dưới 5% trọng lượng cơ thể', 'sụt cân trên 5% trọng lượng cơ thể'], kemtheo: ['mệt mỏi', 'sốt kéo dài', 'đau bụng', 'không kèm triệu chứng khác'] },
    tao_bon: { label: 'táo bón', tinhchat: ['đại tiện dưới 3 lần/tuần', 'phân cứng, khó rặn'], kemtheo: ['đau bụng', 'chướng bụng', 'đại tiện ra máu', 'không kèm triệu chứng khác'] },
    dau_mat_do: { label: 'đau mắt đỏ', vitri: ['một bên mắt', 'hai bên mắt'], tinhchat: ['cộm, ngứa mắt', 'chảy nước mắt, tiết dử'], kemtheo: ['nhìn mờ', 'sợ ánh sáng', 'sưng mí mắt', 'không kèm triệu chứng khác'] },
    u_tai: { label: 'ù tai, nghe kém', vitri: ['một bên tai', 'hai bên tai'], kemtheo: ['chóng mặt', 'đau tai', 'chảy dịch tai', 'không kèm triệu chứng khác'] },
    te_bi: { label: 'tê bì tay chân', vitri: ['đầu chi hai tay', 'đầu chi hai chân', 'nửa người một bên'], kemtheo: ['yếu cơ', 'đau', 'không kèm triệu chứng khác'] },
    chan_thuong: { label: 'chấn thương, té ngã', vitri: ['vùng tay', 'vùng chân', 'vùng đầu mặt', 'vùng lưng/hông'], tinhchat: ['xây xát da', 'bầm tím, sưng nề', 'nghi ngờ gãy xương'], kemtheo: ['đau nhiều khi vận động', 'chảy máu vết thương', 'hạn chế vận động', 'không kèm triệu chứng khác'] },
    dau_rang: { label: 'đau răng, đau miệng', vitri: ['một răng', 'nhiều răng', 'vùng nướu/lợi'], kemtheo: ['sưng nướu', 'sốt', 'hôi miệng', 'không kèm triệu chứng khác'] },
    chay_mau: { label: 'chảy máu bất thường', vitri: ['chảy máu cam', 'chảy máu chân răng', 'xuất huyết dưới da', 'ra huyết âm đạo bất thường'], kemtheo: ['chóng mặt', 'mệt mỏi', 'không kèm triệu chứng khác'] },
  };
  const HS_REASON_ORDER = [
    'tai_kham', 'dau_bung', 'dau_dau', 'chong_mat', 'dau_nguc', 'dau_vaigay', 'tieu_kho', 'tieu_long',
    'ho', 'dau_hong', 'sot', 'kho_tho', 'dau_khop', 'dau_lung', 'non', 'phu', 'met_moi',
    'ngua_diung', 'mat_ngu', 'chan_an', 'tao_bon', 'dau_mat_do', 'u_tai', 'te_bi', 'chan_thuong', 'dau_rang', 'chay_mau',
    'khac',
  ];
  const HS_REASON_LABELS = {
    tai_kham: 'Tái khám (bệnh mạn tính)', dau_bung: 'Đau bụng', dau_dau: 'Đau đầu', chong_mat: 'Chóng mặt',
    dau_nguc: 'Đau ngực', dau_vaigay: 'Đau vai gáy', tieu_kho: 'Tiểu khó', tieu_long: 'Tiêu lỏng', ho: 'Ho',
    dau_hong: 'Đau họng', sot: 'Sốt', kho_tho: 'Khó thở', dau_khop: 'Đau khớp', dau_lung: 'Đau lưng',
    non: 'Buồn nôn/nôn', phu: 'Phù', met_moi: 'Mệt mỏi', ngua_diung: 'Ngứa, nổi mẩn da', mat_ngu: 'Mất ngủ',
    chan_an: 'Chán ăn, sụt cân', tao_bon: 'Táo bón', dau_mat_do: 'Đau mắt đỏ', u_tai: 'Ù tai, nghe kém',
    te_bi: 'Tê bì tay chân', chan_thuong: 'Chấn thương, té ngã', dau_rang: 'Đau răng, đau miệng',
    chay_mau: 'Chảy máu bất thường', khac: 'Khác (tự nhập)',
  };
  const HS_TAIKHAM = {
    benhnen: ['Đái tháo đường', 'Tăng huyết áp', 'COPD', 'Hen phế quản', 'Rối loạn lipid máu', 'Gout', 'Bệnh tuyến giáp', 'Bệnh thận mạn'],
    tinhtrang: ['ổn định', 'chưa ổn định, còn triệu chứng', 'có triệu chứng mới xuất hiện'],
    dapung: ['đáp ứng điều trị tốt', 'đáp ứng điều trị kém', 'chưa đánh giá được đáp ứng điều trị'],
  };

  function hsJoin(parts) {
    return parts.filter((p) => p && p.trim()).join(' ');
  }

  function hsJoinList(items) {
    const list = (items || []).filter((x) => x && x.trim());
    if (list.length === 0) return '';
    if (list.length === 1) return list[0];
    return list.slice(0, -1).join(', ') + ' và ' + list[list.length - 1];
  }

  function hsBuildSentence(reasonKey, values, variant) {
    if (reasonKey === 'khac') return values.freetext || '';

    if (reasonKey === 'tai_kham') {
      const benhnen = values.benhnen ? `theo dõi ${values.benhnen}` : 'theo dõi bệnh mạn tính';
      const tinhtrang = values.tinhtrang ? `, tình trạng hiện tại ${values.tinhtrang}` : '';
      const dapung = values.dapung ? `, ${values.dapung}` : '';
      const variants = [
        `Bệnh nhân đến tái khám theo lịch hẹn để ${benhnen}${tinhtrang}${dapung}, tiếp tục điều trị theo hướng dẫn trước đó tại ${HS_DEST}.`,
        `Bệnh nhân đến ${HS_DEST} tái khám định kỳ, ${benhnen}${tinhtrang}${dapung}.`,
        `Theo lịch hẹn, bệnh nhân tái khám để ${benhnen}${tinhtrang}${dapung} tại ${HS_DEST}.`,
      ];
      return variants[variant % variants.length];
    }

    const def = HS_REASONS[reasonKey];
    if (!def) return '';

    const vitriClause = values.vitri ? ` ${values.vitri}` : '';
    const tinhchatClause = values.tinhchat ? `, tính chất ${values.tinhchat}` : '';
    const lanClause = values.lan ? `, ${values.lan}` : '';
    const kemtheoList = Array.isArray(values.kemtheo)
      ? values.kemtheo.filter((x) => x && x !== 'không kèm triệu chứng khác')
      : (values.kemtheo && values.kemtheo !== 'không kèm triệu chứng khác' ? [values.kemtheo] : []);
    const kemtheoNone = Array.isArray(values.kemtheo)
      ? values.kemtheo.indexOf('không kèm triệu chứng khác') !== -1
      : values.kemtheo === 'không kèm triệu chứng khác';
    const kemtheoClause = kemtheoList.length
      ? ` Kèm theo ${hsJoinList(kemtheoList)}.`
      : (kemtheoNone ? ' Không ghi nhận triệu chứng kèm theo khác.' : '');
    const mucdoClause = values.mucdo ? `, mức độ ${values.mucdo}` : '';
    const dienbienClause = values.dienbien ? ` Triệu chứng ${values.dienbien}` : '';
    const xutriClause = values.xutri ? `, bệnh nhân ${values.xutri}` : '';

    const variants = [
      hsJoin([
        values.thoigian ? `Cách nhập viện ${values.thoigian}, bệnh nhân xuất hiện ${def.label}${vitriClause}${tinhchatClause}${mucdoClause}${lanClause}.` : `Bệnh nhân xuất hiện ${def.label}${vitriClause}${tinhchatClause}${mucdoClause}${lanClause}.`,
        kemtheoClause,
        hsJoin([dienbienClause + (xutriClause ? xutriClause + ',' : (dienbienClause ? '.' : '')), !dienbienClause && xutriClause ? `Bệnh nhân${xutriClause},` : '']),
        `nên đến khám tại ${HS_DEST}.`,
      ]),
      hsJoin([
        values.thoigian ? `Khoảng ${values.thoigian} trước khi vào viện, bệnh nhân bắt đầu ${def.label}${vitriClause}${tinhchatClause}${mucdoClause}${lanClause}.` : `Bệnh nhân bắt đầu ${def.label}${vitriClause}${tinhchatClause}${mucdoClause}${lanClause}.`,
        kemtheoClause,
        dienbienClause ? `Diễn tiến${dienbienClause.replace(' Triệu chứng', '')}${xutriClause ? xutriClause + ',' : '.'}` : (xutriClause ? `Bệnh nhân${xutriClause},` : ''),
        `bệnh nhân đến ${HS_DEST} để được thăm khám.`,
      ]),
      hsJoin([
        `Bệnh nhân ${def.label}${vitriClause}${values.thoigian ? ` khoảng ${values.thoigian} nay` : ''}${tinhchatClause}${mucdoClause}${lanClause}.`,
        kemtheoClause,
        dienbienClause ? `Triệu chứng${dienbienClause.replace(' Triệu chứng', '')}${xutriClause ? ', ' + values.xutri : ''}.` : (xutriClause ? `Bệnh nhân${xutriClause}.` : ''),
        `Vào viện tại ${HS_DEST}.`,
      ]),
    ];
    return variants[variant % variants.length].replace(/\s+/g, ' ').replace(/\s([.,])/g, '$1').trim();
  }

  function hsBuildCore(reasonKey, values, variant) {
    const def = HS_REASONS[reasonKey];
    if (!def) return '';

    const vitriClause = values.vitri ? ` ${values.vitri}` : '';
    const tinhchatClause = values.tinhchat ? `, tính chất ${values.tinhchat}` : '';
    const lanClause = values.lan ? `, ${values.lan}` : '';
    const mucdoClause = values.mucdo ? `, mức độ ${values.mucdo}` : '';
    const dienbienClause = values.dienbien ? ` Triệu chứng ${values.dienbien}` : '';
    const xutriClause = values.xutri ? `, bệnh nhân ${values.xutri}` : '';

    const variants = [
      hsJoin([
        values.thoigian ? `Cách nhập viện ${values.thoigian}, bệnh nhân xuất hiện ${def.label}${vitriClause}${tinhchatClause}${mucdoClause}${lanClause}.` : `Bệnh nhân xuất hiện ${def.label}${vitriClause}${tinhchatClause}${mucdoClause}${lanClause}.`,
        dienbienClause ? `${dienbienClause.trim()}${xutriClause ? xutriClause + '.' : '.'}` : (xutriClause ? `Bệnh nhân${xutriClause}.` : ''),
      ]),
      hsJoin([
        values.thoigian ? `Khoảng ${values.thoigian} trước khi vào viện, bệnh nhân bắt đầu ${def.label}${vitriClause}${tinhchatClause}${mucdoClause}${lanClause}.` : `Bệnh nhân bắt đầu ${def.label}${vitriClause}${tinhchatClause}${mucdoClause}${lanClause}.`,
        dienbienClause ? `Diễn tiến${dienbienClause.replace(' Triệu chứng', '')}${xutriClause ? xutriClause + '.' : '.'}` : (xutriClause ? `Bệnh nhân${xutriClause}.` : ''),
      ]),
      hsJoin([
        `Bệnh nhân ${def.label}${vitriClause}${values.thoigian ? ` khoảng ${values.thoigian} nay` : ''}${tinhchatClause}${mucdoClause}${lanClause}.`,
        dienbienClause ? `Triệu chứng${dienbienClause.replace(' Triệu chứng', '')}${xutriClause ? ', ' + values.xutri : ''}.` : (xutriClause ? `Bệnh nhân${xutriClause}.` : ''),
      ]),
    ];
    return variants[variant % variants.length].replace(/\s+/g, ' ').replace(/\s([.,])/g, '$1').trim();
  }

  function hsBuildTaiKhamCore(values, variant) {
    const benhnen = values.benhnen ? `theo dõi ${values.benhnen}` : 'theo dõi bệnh mạn tính';
    const tinhtrang = values.tinhtrang ? `, tình trạng hiện tại ${values.tinhtrang}` : '';
    const dapung = values.dapung ? `, ${values.dapung}` : '';
    const variants = [
      `Bệnh nhân đến tái khám theo lịch hẹn để ${benhnen}${tinhtrang}${dapung}, tiếp tục điều trị theo hướng dẫn trước đó.`,
      `Bệnh nhân tái khám định kỳ, ${benhnen}${tinhtrang}${dapung}.`,
      `Theo lịch hẹn, bệnh nhân tái khám để ${benhnen}${tinhtrang}${dapung}.`,
    ];
    return variants[variant % variants.length];
  }

  const HS_DEST_VARIANTS = [
    `Bệnh nhân đến khám tại ${HS_DEST}.`,
    `Bệnh nhân đến ${HS_DEST} để được thăm khám.`,
    `Bệnh nhân vào viện tại ${HS_DEST}.`,
  ];

  const HS_MAX_REASONS = 4;

  function hsMakeSelect(id, options, withBlank) {
    const sel = document.createElement('select');
    sel.className = 'his-hs-field';
    sel.id = id;
    if (withBlank !== false) {
      const optBlank = document.createElement('option');
      optBlank.value = '';
      optBlank.textContent = HS_BLANK;
      sel.appendChild(optBlank);
    }
    options.forEach((opt) => {
      const o = document.createElement('option');
      o.value = opt;
      o.textContent = opt;
      sel.appendChild(o);
    });
    return sel;
  }

  function hsMakeSelectWithOther(id, options, placeholder) {
    const wrap = document.createElement('div');
    wrap.style.display = 'flex';
    wrap.style.flexDirection = 'column';
    wrap.style.gap = '3px';

    const sel = hsMakeSelect(id, options);
    wrap.appendChild(sel);

    const other = document.createElement('input');
    other.type = 'text';
    other.className = 'his-hs-field';
    other.id = `${id}-other`;
    other.placeholder = placeholder || 'Khác (tự gõ nếu danh sách không có)';
    other.style.fontSize = '12px';
    other.style.boxSizing = 'border-box';
    other.addEventListener('input', () => {
      sel.disabled = !!other.value.trim();
    });
    wrap.appendChild(other);

    return wrap;
  }

  function hsMakeCheckboxGroup(idPrefix, options, exclusiveValue) {
    const wrap = document.createElement('div');
    wrap.className = 'his-hs-checkbox-group';
    wrap.id = idPrefix;
    wrap.style.display = 'flex';
    wrap.style.flexDirection = 'column';
    wrap.style.gap = '3px';
    wrap.style.background = '#f7f9fa';
    wrap.style.border = '1px solid #c7cdd6';
    wrap.style.borderRadius = '4px';
    wrap.style.padding = '6px';

    const checkboxes = [];
    options.forEach((opt, i) => {
      const row = document.createElement('label');
      row.style.display = 'flex';
      row.style.alignItems = 'center';
      row.style.gap = '6px';
      row.style.fontSize = '12px';
      row.style.cursor = 'pointer';
      row.style.fontWeight = 'normal';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = opt;
      cb.id = `${idPrefix}-${i}`;
      cb.style.setProperty('cursor', 'pointer', 'important');

      row.appendChild(cb);
      row.appendChild(document.createTextNode(opt));
      wrap.appendChild(row);
      checkboxes.push(cb);
    });

    if (exclusiveValue) {
      checkboxes.forEach((cb) => {
        cb.addEventListener('change', () => {
          if (cb.value === exclusiveValue && cb.checked) {
            checkboxes.forEach((other) => {
              if (other !== cb) {
                other.checked = false;
                other.disabled = true;
              }
            });
          } else if (cb.value === exclusiveValue && !cb.checked) {
            checkboxes.forEach((other) => {
              other.disabled = false;
            });
          } else if (cb.checked) {
            const exclusiveCb = checkboxes.find((c) => c.value === exclusiveValue);
            if (exclusiveCb) {
              exclusiveCb.checked = false;
              exclusiveCb.disabled = true;
            }
          } else if (!checkboxes.some((c) => c.value !== exclusiveValue && c.checked)) {
            const exclusiveCb = checkboxes.find((c) => c.value === exclusiveValue);
            if (exclusiveCb) exclusiveCb.disabled = false;
          }
        });
      });
    }

    const otherRow = document.createElement('div');
    otherRow.style.marginTop = '4px';
    otherRow.style.paddingTop = '4px';
    otherRow.style.borderTop = '1px dashed #dfe3e8';
    const otherInput = document.createElement('input');
    otherInput.type = 'text';
    otherInput.className = 'his-hs-field';
    otherInput.id = `${idPrefix}-other`;
    otherInput.placeholder = 'Khác (ghi thêm, cách nhau bằng dấu phẩy)';
    otherInput.style.fontSize = '12px';
    otherInput.style.width = '100%';
    otherInput.style.boxSizing = 'border-box';
    otherRow.appendChild(otherInput);
    wrap.appendChild(otherRow);

    return wrap;
  }

  function hsGetOtherKemTheo(idPrefix) {
    const input = document.getElementById(`${idPrefix}-other`);
    if (!input || !input.value) return [];
    return input.value
      .split(/[,;]/)
      .map((s) => s.trim())
      .filter((s) => s);
  }

  function hsGetCheckedValues(idPrefix) {
    const wrap = document.getElementById(idPrefix);
    if (!wrap) return [];
    return Array.from(wrap.querySelectorAll('input[type="checkbox"]:checked')).map((cb) => cb.value);
  }

  function setupHistoryPopup(symptomEl) {
    if (document.getElementById('his-hs-toggle-btn')) return;

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.id = 'his-hs-toggle-btn';
    toggleBtn.className = 'his-hs-toggle-btn';
    toggleBtn.textContent = '🩺 Tạo bệnh sử nâng cao';
    symptomEl.insertAdjacentElement('afterend', toggleBtn);

    const panel = document.createElement('div');
    panel.id = 'his-hs-panel';
    panel.className = 'his-hs-panel';
    panel.style.display = 'none';
    panel.innerHTML =
      '<div class="his-hs-header" id="his-hs-drag-handle">🩺 Tạo bệnh sử nâng cao <span class="his-hs-close" id="his-hs-close-btn">✕</span></div>' +
      '<div class="his-hs-body">' +
      '<label class="his-hs-label">Lý do vào viện (chọn tối đa 2)</label>' +
      '<div><div class="his-hs-search-wrap">' +
      '<input type="text" id="his-hs-search" class="his-hs-search" placeholder="🔍 Tìm lý do vào viện (vd: đau, ho, sốt...)" autocomplete="off">' +
      '<span id="his-hs-search-clear" class="his-hs-search-clear" title="Xóa từ khóa">✕</span>' +
      '</div></div>' +
      '<div id="his-hs-search-hint" class="his-hs-search-hint"></div>' +
      '<div id="his-hs-reason-group"></div>' +
      '<div id="his-hs-fields"></div>' +
      '<label class="his-hs-label">Xem trước</label>' +
      '<textarea id="his-hs-preview" class="his-hs-preview" rows="4" readonly></textarea>' +
      '<div class="his-hs-actions">' +
      '<button type="button" id="his-hs-gen" class="his-hs-btn his-hs-btn-primary">🎲 Tạo bệnh sử</button>' +
      '<button type="button" id="his-hs-insert" class="his-hs-btn">📋 Chèn vào bệnh sử</button>' +
      '<button type="button" id="his-hs-reset" class="his-hs-btn">🗑️ Xóa</button>' +
      '</div>' +
      '</div>';
    document.body.appendChild(panel);

    const reasonGroupEl = panel.querySelector('#his-hs-reason-group');
    const reasonCheckboxes = [];
    const reasonRows = [];
    let selectedReasons = [];

    HS_REASON_ORDER.forEach((key) => {
      const row = document.createElement('label');
      row.style.display = 'flex';
      row.style.alignItems = 'center';
      row.style.gap = '6px';
      row.style.fontSize = '12px';
      row.style.cursor = 'pointer';
      row.style.fontWeight = 'normal';
      row.style.padding = '2px 0';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = key;
      cb.id = `hs-reason-${key}`;
      cb.style.setProperty('cursor', 'pointer', 'important');

      row.appendChild(cb);
      row.appendChild(document.createTextNode(HS_REASON_LABELS[key]));
      reasonGroupEl.appendChild(row);
      reasonCheckboxes.push(cb);
      reasonRows.push({ key, row, label: HS_REASON_LABELS[key], cb });

      cb.addEventListener('change', () => {
        if (cb.checked) {
          if (selectedReasons.length >= HS_MAX_REASONS) {
            cb.checked = false;
            return;
          }
          selectedReasons.push(key);
        } else {
          selectedReasons = selectedReasons.filter((k) => k !== key);
        }
        updateReasonCheckboxAvailability();
        renderFields();
      });
    });

    const searchInput = panel.querySelector('#his-hs-search');
    const searchClear = panel.querySelector('#his-hs-search-clear');
    const searchHint = panel.querySelector('#his-hs-search-hint');
    const hsNorm = (str) =>
      String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();

    function applyReasonFilter() {
      const q = hsNorm(searchInput.value);
      searchClear.style.display = q ? 'block' : 'none';
      let matched = 0;
      reasonRows.forEach((r) => {
        const isOther = r.key === 'khac';
        r.row.classList.remove('his-hs-reason-hl');
        if (!q) { r.row.style.display = 'flex'; return; }
        const hit = hsNorm(r.label).includes(q);
        if (hit && !isOther) matched++;

        r.row.style.display = (hit || isOther || r.cb.checked) ? 'flex' : 'none';
      });
      const noMatch = !!q && matched === 0;
      searchHint.style.display = noMatch ? 'block' : 'none';
      if (noMatch) {
        searchHint.textContent = 'Không có lý do nào khớp "' + searchInput.value.trim() + '". Hãy chọn mục "Khác (tự nhập)" để tự nhập lý do.';
        const other = reasonRows.find((r) => r.key === 'khac');
        if (other) other.row.classList.add('his-hs-reason-hl');
      }
    }
    searchInput.addEventListener('input', applyReasonFilter);
    searchInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { searchInput.value = ''; applyReasonFilter(); }
    });
    searchInput.addEventListener('keyup', (e) => e.stopPropagation());
    searchClear.addEventListener('click', () => {
      searchInput.value = '';
      applyReasonFilter();
      searchInput.focus();
    });

    function updateReasonCheckboxAvailability() {
      const atMax = selectedReasons.length >= HS_MAX_REASONS;
      reasonCheckboxes.forEach((cb) => {
        if (!cb.checked) cb.disabled = atMax;
      });
    }

    const fieldsWrap = panel.querySelector('#his-hs-fields');
    const preview = panel.querySelector('#his-hs-preview');
    let variantCounter = 0;

    function fieldRow(labelText, fieldEl) {
      const row = document.createElement('div');
      row.className = 'his-hs-row';
      const lbl = document.createElement('label');
      lbl.className = 'his-hs-label';
      lbl.textContent = labelText;
      row.appendChild(lbl);
      row.appendChild(fieldEl);
      return row;
    }

    function renderReasonBlock(key) {
      const block = document.createElement('div');
      block.className = 'hs-reason-block';
      block.dataset.reasonKey = key;
      block.style.borderTop = '1px dashed #c7cdd6';
      block.style.marginTop = '6px';
      block.style.paddingTop = '6px';

      const heading = document.createElement('div');
      heading.textContent = HS_REASON_LABELS[key];
      heading.style.color = '#0f9d78';
      heading.style.fontWeight = '600';
      heading.style.fontSize = '12.5px';
      heading.style.marginBottom = '4px';
      block.appendChild(heading);

      if (key === 'khac') {
        const ta = document.createElement('textarea');
        ta.className = 'his-hs-field';
        ta.id = `hs-f-${key}-freetext`;
        ta.rows = 3;
        ta.placeholder = 'Nhập lý do vào viện...';
        block.appendChild(fieldRow('Nội dung', ta));
        return block;
      }

      if (key === 'tai_kham') {
        block.appendChild(fieldRow('Bệnh nền đang theo dõi', hsMakeSelect(`hs-f-${key}-benhnen`, HS_TAIKHAM.benhnen)));
        block.appendChild(fieldRow('Tình trạng hiện tại', hsMakeSelect(`hs-f-${key}-tinhtrang`, HS_TAIKHAM.tinhtrang)));
        block.appendChild(fieldRow('Đáp ứng điều trị', hsMakeSelect(`hs-f-${key}-dapung`, HS_TAIKHAM.dapung)));
        return block;
      }

      const def = HS_REASONS[key];
      block.appendChild(fieldRow('Thời gian', hsMakeSelect(`hs-f-${key}-thoigian`, HS_COMMON.thoigian)));
      if (def.vitri) block.appendChild(fieldRow('Vị trí / hoàn cảnh', hsMakeSelectWithOther(`hs-f-${key}-vitri`, def.vitri)));
      if (def.tinhchat) block.appendChild(fieldRow('Tính chất', hsMakeSelectWithOther(`hs-f-${key}-tinhchat`, def.tinhchat)));
      block.appendChild(fieldRow('Mức độ', hsMakeSelect(`hs-f-${key}-mucdo`, HS_COMMON.mucdo)));
      if (def.lan) block.appendChild(fieldRow('Đặc điểm thêm', hsMakeSelectWithOther(`hs-f-${key}-lan`, def.lan)));
      if (def.kemtheo) {
        block.appendChild(
          fieldRow(
            'Kèm theo (chọn nhiều)',
            hsMakeCheckboxGroup(`hs-f-${key}-kemtheo`, def.kemtheo, 'không kèm triệu chứng khác')
          )
        );
      }
      block.appendChild(fieldRow('Diễn tiến', hsMakeSelect(`hs-f-${key}-dienbien`, HS_COMMON.dienbien)));
      block.appendChild(fieldRow('Xử trí trước viện', hsMakeSelect(`hs-f-${key}-xutri`, HS_COMMON.xutri)));
      return block;
    }

    function renderFields() {
      fieldsWrap.innerHTML = '';
      variantCounter = 0;

      if (selectedReasons.length === 0) {
        const hint = document.createElement('div');
        hint.className = 'his-hs-label';
        hint.textContent = 'Chọn ít nhất 1 lý do vào viện ở trên.';
        fieldsWrap.appendChild(hint);
        return;
      }

      selectedReasons.forEach((key) => {
        fieldsWrap.appendChild(renderReasonBlock(key));
      });
    }

    function collectValuesForReason(key) {
      const values = {};
      const prefix = `hs-f-${key}-`;
      fieldsWrap.querySelectorAll(`select[id^="${prefix}"], textarea[id^="${prefix}"]`).forEach((el) => {
        values[el.id.replace(prefix, '')] = el.value;
      });
      ['vitri', 'tinhchat', 'lan'].forEach((field) => {
        const otherEl = document.getElementById(`${prefix}${field}-other`);
        if (otherEl && otherEl.value.trim()) values[field] = otherEl.value.trim();
      });
      const kemtheoId = `${prefix}kemtheo`;
      if (document.getElementById(kemtheoId)) {
        values.kemtheo = hsGetCheckedValues(kemtheoId).concat(hsGetOtherKemTheo(kemtheoId));
      }
      return values;
    }

    function generate() {
      if (selectedReasons.length === 0) {
        preview.value = '';
        return;
      }

      if (selectedReasons.length === 1) {
        const key = selectedReasons[0];
        const values = collectValuesForReason(key);
        preview.value = hsBuildSentence(key, values, variantCounter);
        variantCounter++;
        return;
      }

      const parts = [];
      let allKem = [];
      let hasNoneKem = false;
      let hasKemField = false;

      selectedReasons.forEach((key) => {
        const values = collectValuesForReason(key);
        if (key === 'khac') {
          if (values.freetext) parts.push(values.freetext);
          return;
        }
        if (key === 'tai_kham') {
          parts.push(hsBuildTaiKhamCore(values, variantCounter));
          return;
        }
        parts.push(hsBuildCore(key, values, variantCounter));
        if (Array.isArray(values.kemtheo)) {
          hasKemField = true;
          const nonExclusive = values.kemtheo.filter((x) => x && x !== 'không kèm triệu chứng khác');
          allKem = allKem.concat(nonExclusive);
          if (values.kemtheo.indexOf('không kèm triệu chứng khác') !== -1) hasNoneKem = true;
        }
      });

      const seen = new Set();
      const dedupKem = allKem.filter((x) => {
        if (seen.has(x)) return false;
        seen.add(x);
        return true;
      });
      if (dedupKem.length) {
        parts.push(`Kèm theo ${hsJoinList(dedupKem)}.`);
      } else if (hasKemField && hasNoneKem) {
        parts.push('Không ghi nhận triệu chứng kèm theo khác.');
      }

      parts.push(HS_DEST_VARIANTS[variantCounter % HS_DEST_VARIANTS.length]);

      preview.value = parts.filter((p) => p && p.trim()).join(' ');
      variantCounter++;
    }

    panel.querySelector('#his-hs-gen').addEventListener('click', () => {
      if (!hlxFeatOn('history')) return;
      generate();
    });
    panel.querySelector('#his-hs-insert').addEventListener('click', () => {
      if (!hlxFeatOn('history')) return;
      const text = preview.value.trim();
      if (!text) return;

      if (symptomEl) {
        const shortLabels = selectedReasons.map((key) => {
          if (key === 'khac') {
            const ft = document.getElementById(`hs-f-${key}-freetext`);
            return ft && ft.value ? ft.value.trim().split(/\s+/).slice(0, 2).join(' ') : '';
          } else if (key === 'tai_kham') {
            return 'tái khám';
          } else if (HS_REASONS[key]) {
            return HS_REASONS[key].label;
          }
          return '';
        }).filter((s) => s);
        if (shortLabels.length) setNativeValue(symptomEl, shortLabels.join(', '));
      }

      const progressionEl = document.querySelector(PROGRESSION_SELECTOR);
      if (progressionEl) {
        setNativeValue(progressionEl, text);
        hsProgressionLocked = true;
      } else {
        setNativeValue(symptomEl, text);
      }
      setNoteTextareaValue(text);
    });
    panel.querySelector('#his-hs-reset').addEventListener('click', () => {
      if (!hlxFeatOn('history')) return;
      reasonCheckboxes.forEach((cb) => {
        cb.checked = false;
        cb.disabled = false;
      });
      selectedReasons = [];
      searchInput.value = '';
      applyReasonFilter();
      renderFields();
      preview.value = '';
    });
    panel.querySelector('#his-hs-close-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      panel.style.display = 'none';
    });

    toggleBtn.addEventListener('click', () => {
      if (!hlxFeatOn('history')) return;
      const showing = panel.style.display !== 'none';
      panel.style.display = showing ? 'none' : 'flex';
      if (!showing && !panel.dataset.hsInit) {
        panel.dataset.hsInit = '1';
        renderFields();
      }
    });

    document.addEventListener(
      'mousedown',
      (e) => {
        if (panel.style.display === 'none') return;
        if (panel.contains(e.target)) return;
        if (e.target === toggleBtn || toggleBtn.contains(e.target)) return;
        panel.style.display = 'none';
      },
      true
    );

    const handle = panel.querySelector('#his-hs-drag-handle');
    let dragging = false, offX = 0, offY = 0;
    handle.addEventListener('mousedown', (e) => {
      if (e.target.closest('#his-hs-close-btn')) return;
      dragging = true;
      const rect = panel.getBoundingClientRect();
      offX = e.clientX - rect.left;
      offY = e.clientY - rect.top;
      panel.style.left = `${rect.left}px`;
      panel.style.top = `${rect.top}px`;
      panel.style.right = 'auto';
      panel.style.transform = 'none';
    });
    document.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      panel.style.left = `${e.clientX - offX}px`;
      panel.style.top = `${e.clientY - offY}px`;
    });
    document.addEventListener('mouseup', () => { dragging = false; });

    renderFields();
  }

  const PHARMACY_SEARCH_SELECTOR = 'ng-selector[formcontrolname="pharmacy"] input.search';
  const SUPPLY_DAY_SELECTOR = 'input[formcontrolname="immediate_dispense_day"]';
  const SUPPLY_QTY_SELECTOR = 'input[formcontrolname="immediate_dispense_qty"]';
  const QUANTITY_UNIT_SELECTOR =
    'input[formcontrolname="quantity_unit_s"], input[formcontrolname="quantity_unit_tr"], input[formcontrolname="quantity_unit_c"], input[formcontrolname="quantity_unit_t"]';

  function findExactTextElement(root, text) {
    const attrMatch = root.querySelector(`[title="${text}"]`);
    if (attrMatch) return attrMatch;
    const candidates = root.querySelectorAll('span, div, label');
    for (const el of candidates) {
      if (el.children.length === 0 && el.textContent.trim() === text) return el;
    }
    return null;
  }

  function findSharedAncestor(a, b) {
    let p = a;
    while (p) {
      if (p.contains(b)) return p;
      p = p.parentElement;
    }
    return null;
  }

  function directChildContaining(parent, descendant) {
    let el = descendant;
    while (el && el.parentElement !== parent) el = el.parentElement;
    return el;
  }

  function isAnyDropdownMenuOpen() {
    return !!document.querySelector(
      '.ui.dropdown .menu.visible, .ng-dropdown-panel, .p-dropdown-panel, .p-autocomplete-panel'
    );
  }

  function fixPharmacyDosageRow() {
    if (!hlxFeatOn('rx')) return;
    if (isAnyDropdownMenuOpen()) return;

    const roots = [];
    const pharmacyMain = document.getElementById('pharmacy');
    if (pharmacyMain) roots.push(pharmacyMain);
    document.querySelectorAll('.p-dialog').forEach((d) => {
      if (roots.indexOf(d) === -1 && d.querySelector('input[formcontrolname="quantity_unit_s"]')) roots.push(d);
    });
    roots.forEach(fixPharmacyDosageRowIn);
  }

  function fixPharmacyDosageRowIn(pharmacyTab) {

    const dosageLabelRaw = findExactTextElement(pharmacyTab, 'S/Tr/C/T');
    if (dosageLabelRaw) dosageLabelRaw.textContent = 'Cách dùng';
    const dosageLabelEl = dosageLabelRaw || findExactTextElement(pharmacyTab, 'Cách dùng');

    const dayLabel = findExactTextElement(pharmacyTab, 'Số ngày');
    const dayInput = pharmacyTab.querySelector(SUPPLY_DAY_SELECTOR);
    const sangInput = pharmacyTab.querySelector('input[formcontrolname="quantity_unit_s"]');
    if (!dayLabel || !dayInput || !sangInput) return;

    const row = findSharedAncestor(dayLabel, sangInput);
    if (!row || row === dayLabel || row === sangInput) return;

    const anchor = directChildContaining(row, sangInput);
    const dayLabelChild = directChildContaining(row, dayLabel);
    const dayInputChild = directChildContaining(row, dayInput);
    const dosageLabelChild = dosageLabelEl ? directChildContaining(row, dosageLabelEl) : null;

    if (!anchor || !dayLabelChild || !dayInputChild) return;
    if (anchor === dayLabelChild || anchor === dayInputChild) return;

    const nextAfterDayInput = dosageLabelChild || anchor;
    const alreadyInPlace =
      dayLabelChild.nextElementSibling === dayInputChild &&
      dayInputChild.nextElementSibling === nextAfterDayInput &&
      (!dosageLabelChild || dosageLabelChild.nextElementSibling === anchor);
    if (alreadyInPlace) return;

    row.insertBefore(dayLabelChild, anchor);
    row.insertBefore(dayInputChild, anchor);
    if (
      dosageLabelChild &&
      dosageLabelChild !== anchor &&
      dosageLabelChild !== dayLabelChild &&
      dosageLabelChild !== dayInputChild
    ) {
      row.insertBefore(dosageLabelChild, anchor);
    }
  }

  if (!HLX_OFF) fixPharmacyDosageRow();
  if (!HLX_OFF) setInterval(fixPharmacyDosageRow, 300);
  const hlxMoThrottle = (fn, gap) => {
    let t = 0, last = 0;
    return () => {
      if (t) return;
      const w = gap - (performance.now() - last);
      const run = () => { t = 0; last = performance.now(); try { fn(); } catch (err) {} };
      t = w > 0 ? setTimeout(run, w) : requestAnimationFrame(run);
    };
  };
  if (!HLX_OFF) new MutationObserver(hlxMoThrottle(fixPharmacyDosageRow, 150)).observe(document.body, {
    childList: true,
    subtree: true,
  });

  function findCompletedCheckbox() {
    const checkboxes = Array.from(document.querySelectorAll('p-checkbox'));
    return checkboxes.find((cb) => {
      const labelEl = cb.querySelector('.p-checkbox-label');
      return labelEl && labelEl.textContent.replace(/\s+/g, ' ').trim() === 'Đã hoàn thành';
    }) || null;
  }

  let completedCheckboxHandled = false;
  let lastCompletedCheckboxEl = null;

  function tryCheckCompletedCheckbox() {
    if (!hlxFeatOn('exam_auto')) return;
    if (isAnyDropdownMenuOpen()) return;
    const cb = findCompletedCheckbox();
    if (!cb) {
      completedCheckboxHandled = false;
      lastCompletedCheckboxEl = null;
      return;
    }
    if (cb !== lastCompletedCheckboxEl) {
      lastCompletedCheckboxEl = cb;
      completedCheckboxHandled = false;
    }
    if (completedCheckboxHandled) return;
    const box = cb.querySelector('.p-checkbox-box');
    if (!box) return;
    if (!box.classList.contains('p-highlight')) {
      box.click();
    }
    completedCheckboxHandled = true;
  }

  let autoSearchDone = false;
  let autoSearchBusy = false;
  let autoSearchSince = 0;
  let autoSearchTries = 0;
  let autoSearchMutAt = Date.now();
  let autoSearchObs = null;
  function findExamSearchButton() {
    return Array.from(document.querySelectorAll('button[type="submit"]')).find((b) =>
      b.querySelector('.fa-search') && /Tìm kiếm/i.test(b.textContent || '') && b.closest('.ui-g-12.ui-md-2') && b.offsetParent !== null
    ) || null;
  }
  function examListHasRows() {
    return Array.from(document.querySelectorAll('.p-datatable-tbody > tr')).some((tr) =>
      !tr.classList.contains('p-datatable-emptymessage') && !tr.querySelector('.p-datatable-emptymessage') && tr.querySelectorAll('td').length > 2
    );
  }
  function examPageLoading() {
    return Array.from(document.querySelectorAll('.p-datatable-loading-overlay, .p-datatable-loading-icon, .p-blockui, .p-progress-spinner, .spinner, .loading, .ngx-spinner-overlay, .fa-spinner'))
      .some((el) => el.offsetParent !== null || getComputedStyle(el).position === 'fixed');
  }
  function tryAutoSearchOnEnter() {
    if (!hlxFeatOn('exam_auto')) return;
    if (!examIsPage()) { autoSearchDone = false; autoSearchBusy = false; autoSearchSince = 0; autoSearchTries = 0; return; }
    if (autoSearchDone || autoSearchBusy) return;
    if (!autoSearchObs) {
      autoSearchObs = new MutationObserver(() => { autoSearchMutAt = Date.now(); });
      autoSearchObs.observe(document.documentElement, { childList: true, subtree: true });
    }
    const btn = findExamSearchButton();
    if (!btn || btn.disabled) return;
    const now = Date.now();
    if (!autoSearchSince) autoSearchSince = now;
    const waited = now - autoSearchSince;
    if (waited < 1500) return;
    if (!completedCheckboxHandled && waited < 6000) return;
    if (waited < 10000 && (now - autoSearchMutAt < 700 || examPageLoading())) return;
    autoSearchBusy = true;
    autoSearchTries++;
    setTimeout(() => {
      try { (findExamSearchButton() || btn).click(); } catch (err) {}
      setTimeout(() => {
        paginatorAutoSet = false;
        if (examListHasRows() || autoSearchTries >= 3) autoSearchDone = true;
        else autoSearchSince = Date.now() - 1000;
        autoSearchBusy = false;
      }, 3500);
    }, 300);
  }

  let paginatorAutoSet = false;
  let paginatorAttemptInProgress = false;
  let paginatorPanelObserver = null;

  let paginatorFail = 0;
  let paginatorFailPath = '';
  function trySetPaginatorTo100(attemptsLeft) {
    if (!hlxFeatOn('exam_auto')) return;
    if (attemptsLeft === undefined) attemptsLeft = 0;
    if (paginatorAttemptInProgress) return;
    const pathKey = location.pathname;
    if (paginatorFailPath !== pathKey) { paginatorFailPath = pathKey; paginatorFail = 0; }
    if (paginatorFail >= 3) return;

    const dropdown = document.querySelector('.p-paginator-rpp-options');
    if (!dropdown) {
      if (attemptsLeft < 50) setTimeout(() => trySetPaginatorTo100(attemptsLeft + 1), 300);
      return;
    }
    if (dropdown.offsetParent === null || dropdown.classList.contains('p-disabled') || dropdown.querySelector('.p-disabled, [aria-disabled="true"]')) return;
    if (document.querySelector('.dropdown.open, li.open > .dropdown-menu, .dropdown-menu.show, .p-menu, .p-overlaypanel') || isAnyDropdownMenuOpen()) return;

    const label = dropdown.querySelector('.p-dropdown-label');
    if (label && label.textContent.trim() === '100') {
      paginatorAutoSet = true;
      return;
    }

    if (document.querySelector('.p-dropdown-panel')) return;

    paginatorAttemptInProgress = true;

    if (paginatorPanelObserver) {
      paginatorPanelObserver.disconnect();
      paginatorPanelObserver = null;
    }

    let guardTimeout = null;

    paginatorPanelObserver = new MutationObserver((mutations, obs) => {
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (!node.querySelector) continue;
          const candidates = [
            ...(node.matches && node.matches('.p-dropdown-panel') ? [node] : []),
            ...Array.from(node.querySelectorAll('.p-dropdown-panel')),
          ];
          for (const panel of candidates) {
            const items = Array.from(
              panel.querySelectorAll('li[role="option"], li.p-dropdown-item, .p-dropdown-item')
            );
            const item100 = items.find((it) => it.textContent.trim() === '100');
            if (item100) {
              obs.disconnect();
              paginatorPanelObserver = null;
              clearTimeout(guardTimeout);
              item100.click();
              paginatorAutoSet = true;
              paginatorAttemptInProgress = false;
              return;
            }
          }
        }
      }
    });

    paginatorPanelObserver.observe(document.body, { childList: true, subtree: true });

    guardTimeout = setTimeout(() => {
      if (paginatorPanelObserver) {
        paginatorPanelObserver.disconnect();
        paginatorPanelObserver = null;
      }
      if (document.querySelector('.p-dropdown-panel')) {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
        );
      }
      paginatorFail++;
      paginatorAttemptInProgress = false;
    }, 2000);

    const trigger = dropdown.querySelector('.p-dropdown-trigger');
    (trigger || dropdown).click();
  }

  function hlxQ(sel) {
    const ae = document.activeElement;
    const root = ae && ae.closest ? ae.closest('app-medical-pharmacy') : null;
    if (root) { const r = root.querySelector(sel); if (r) return r; }
    const vis = Array.from(document.querySelectorAll(sel)).filter((e) => e.getClientRects().length > 0);
    if (vis.length) {
      const inDlg = vis.filter((e) => e.closest('.p-dialog'));
      return inDlg.length ? inDlg[inDlg.length - 1] : vis[vis.length - 1];
    }
    return document.querySelector(sel);
  }

  let hlxUserKeyAt = 0;
  const hlxTypingNow = (ms) => Date.now() - hlxUserKeyAt < (ms || 700);
  if (!HLX_OFF) {
    ['keydown', 'input'].forEach((evn) => hlxDocListen(evn, (e) => {
      if (e.isTrusted && (evn === 'input' || (e.key && e.key.length === 1) || e.key === 'Backspace' || e.key === 'Delete')) hlxUserKeyAt = Date.now();
    }, true));
  }

  function focusFieldBySelector(selector, attemptsLeft) {
    if (attemptsLeft === undefined) attemptsLeft = 10;
    const el = hlxQ(selector);
    if (el) {
      if (document.activeElement === el && (hlxTypingNow(1500) || (el.value && el.selectionStart === el.selectionEnd && el.selectionStart > 0))) return;
      el.focus();
      if (typeof el.select === 'function') el.select();
      return;
    }
    if (attemptsLeft > 0) {
      setTimeout(() => focusFieldBySelector(selector, attemptsLeft - 1), 50);
    }
  }

  const HLX_DAY_HOLD_MS = 1500;
  let hlxDayHoldTimer = null;
  let hlxDayHoldCleanup = null;
  function hlxStopDayHold() {
    if (hlxDayHoldTimer) { clearInterval(hlxDayHoldTimer); hlxDayHoldTimer = null; }
    if (hlxDayHoldCleanup) { hlxDayHoldCleanup(); hlxDayHoldCleanup = null; }
  }
  function hlxHoldDayFocus() {
    hlxStopDayHold();
    const until = Date.now() + HLX_DAY_HOLD_MS;
    const release = () => hlxStopDayHold();
    const onKey = (e) => { if (e.isTrusted) release(); };
    const onMouse = (e) => { if (e.isTrusted) release(); };

    const attachTimer = setTimeout(() => {
      document.addEventListener('keydown', onKey, true);
      document.addEventListener('mousedown', onMouse, true);
    }, 30);
    hlxDayHoldCleanup = () => {
      clearTimeout(attachTimer);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('mousedown', onMouse, true);
    };
    hlxDayHoldTimer = setInterval(() => {
      if (Date.now() > until) { hlxStopDayHold(); return; }
      const el = hlxQ(SUPPLY_DAY_SELECTOR);
      if (!el || el.disabled) return;
      if (hlxTypingNow(1500)) { hlxStopDayHold(); return; }
      if (document.activeElement !== el) {
        try { el.focus({ preventScroll: true }); } catch (err) { el.focus(); }
        if (typeof el.select === 'function') el.select();
      } else if (el.value && (el.selectionStart !== 0 || el.selectionEnd !== el.value.length)) {

        if (typeof el.select === 'function') el.select();
      }
    }, 40);
  }

  let hlxThuocHoldTimer = null;
  let hlxThuocHoldCleanup = null;
  let hlxFocusGuardOn = false;
  (function installFocusGuard() {
    try {
      const pw = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
      const proto = pw.HTMLElement && pw.HTMLElement.prototype;
      if (!proto || proto.__hlxFocusGuard) return;
      const orig = proto.focus;
      proto.focus = function () {
        try {
          if (hlxFocusGuardOn && this !== document.activeElement && !this.matches(PHARMACY_SEARCH_SELECTOR) &&
              !(this.closest && this.closest('.p-dialog, .modal, [role="dialog"]'))) return;
        } catch (err) {}
        return orig.apply(this, arguments);
      };
      Object.defineProperty(proto, '__hlxFocusGuard', { value: true });
    } catch (err) {}
  })();
  function hlxStopThuocHold() {
    hlxFocusGuardOn = false;
    if (hlxThuocHoldTimer) { clearInterval(hlxThuocHoldTimer); hlxThuocHoldTimer = null; }
    if (hlxThuocHoldCleanup) { hlxThuocHoldCleanup(); hlxThuocHoldCleanup = null; }
  }
  function hlxHoldThuocFocus(durationMs) {
    hlxStopThuocHold();
    const until = Date.now() + (durationMs || 4000);
    hlxFocusGuardOn = true;
    const release = () => hlxStopThuocHold();
    const onKey = (e) => { if (e.isTrusted) release(); };
    const onMouse = (e) => { if (e.isTrusted) release(); };
    const attachTimer = setTimeout(() => {
      document.addEventListener('keydown', onKey, true);
      document.addEventListener('mousedown', onMouse, true);
    }, 400);
    hlxThuocHoldCleanup = () => {
      clearTimeout(attachTimer);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('mousedown', onMouse, true);
    };
    hlxThuocHoldTimer = setInterval(() => {
      if (Date.now() > until) { hlxStopThuocHold(); return; }
      const el = hlxQ(PHARMACY_SEARCH_SELECTOR);
      if (!el || el.disabled) return;
      if (document.activeElement !== el) {
        try { el.focus({ preventScroll: true }); } catch (err) { el.focus(); }
      }
    }, 80);
  }

  function getTabbableElements() {
    const nodes = Array.from(
      document.querySelectorAll('input, select, textarea, button, [tabindex]')
    );
    return nodes.filter((el) => {
      if (el.disabled) return false;
      if (el.type === 'hidden') return false;
      if (el.tabIndex === -1) return false;
      if (el.closest && el.closest('p-autocomplete[formcontrolname="patient_note"]')) return false;
      const style = window.getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') return false;
      if (el.offsetParent === null) return false;
      return true;
    });
  }

  function focusNextTabbable(current) {
    const tabbables = getTabbableElements();
    const idx = tabbables.indexOf(current);
    if (idx === -1) return;
    for (let i = idx + 1; i < tabbables.length; i++) {
      tabbables[i].focus();
      if (document.activeElement === tabbables[i]) return;
    }
  }

  const DOSE_FIELDS = [
    { sel: 'input[formcontrolname="quantity_unit_s"]', label: 'Sáng' },
    { sel: 'input[formcontrolname="quantity_unit_tr"]', label: 'Trưa' },
    { sel: 'input[formcontrolname="quantity_unit_c"]', label: 'Chiều' },
    { sel: 'input[formcontrolname="quantity_unit_t"]', label: 'Tối' },
  ];

  function hlxSetInputValue(el, val) {
    const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (desc && desc.set) desc.set.call(el, val); else el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function hlxDoseUnitText() {
    const first = hlxQ(DOSE_FIELDS[0].sel);
    if (!first) return '';

    let node = first.parentElement;
    for (let i = 0; node && i < 5; i++, node = node.parentElement) {
      const t = node.querySelector('ng-selector .text');
      if (t) return (t.textContent || '').replace(/\s+/g, ' ').trim();
    }
    return '';
  }

  function hlxDoseIncomplete() {
    const ae = document.activeElement;
    if (!ae || !ae.matches || !ae.matches(QUANTITY_UNIT_SELECTOR)) return false;
    return /^[\/.,]|[\/.,]$/.test((ae.value || '').trim());
  }

  function hlxParseNum(raw) {
    const v = String(raw || '').trim().replace(',', '.');
    if (!v) return 0;
    const fr = v.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
    if (fr) return parseFloat(fr[2]) ? parseFloat(fr[1]) / parseFloat(fr[2]) : 0;
    const n = parseFloat(v);
    return isFinite(n) ? n : 0;
  }
  let hlxDaysIntent = { val: 0, drug: '' };
  function hlxSyncTotal(force) {
    if (hlxDoseNative()) return;
    if (hlxDoseIncomplete()) return;
    const qty = hlxQ(SUPPLY_QTY_SELECTOR);
    const day = hlxQ(SUPPLY_DAY_SELECTOR);
    if (!qty || !day || qty.disabled || qty.readOnly) return;
    if (document.activeElement === qty) return;
    let days = hlxParseNum(day.value);
    let hlxIsDisc = false;
    try { const d0 = hlxDoseLookup(hlxPharmacySelectedText(), true); hlxIsDisc = !!(d0 && d0.disc); } catch (err) {}
    const intentOk = hlxIsDisc && hlxDaysIntent.val > 0 && hlxDaysIntent.drug === hlxPharmacySelectedText();
    if (intentOk && days !== hlxDaysIntent.val) days = hlxDaysIntent.val;
    let perDay = 0;
    for (const f of DOSE_FIELDS) {
      const el = hlxQ(f.sel);
      if (el) perDay += hlxParseNum(el.value);
    }
    if (!(days > 0) || !(perDay > 0)) return;
    try {
      const dd = hlxDoseLookup(hlxPharmacySelectedText(), true);
      if (dd && dd.disc) { perDay = Math.ceil(perDay - 1e-9); }
    } catch (err) {}
    const total = String(Math.ceil(days * perDay - 1e-9));
    if (!force && (qty.value || '').trim() === total) return;

    hlxSetInputValue(qty, total);
    if (intentOk) {
      [40, 150, 400].forEach((ms) => setTimeout(() => {
        try {
          const dEl = hlxQ(SUPPLY_DAY_SELECTOR);
          if (!dEl || document.activeElement === dEl) return;
          if (hlxParseNum(dEl.value) === hlxDaysIntent.val) return;
          const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
          if (desc && desc.set) desc.set.call(dEl, String(hlxDaysIntent.val)); else dEl.value = String(hlxDaysIntent.val);
          dEl.dispatchEvent(new Event('input', { bubbles: true }));
        } catch (err) {}
      }, ms));
    }
  }
  let hlxTotalGen = 0;
  function hlxScheduleTotalSync(delays) {
    const gen = ++hlxTotalGen;
    delays.forEach((d) => setTimeout(() => {
      if (gen !== hlxTotalGen) return;
      try { if (hlxFeatOn('rx')) hlxSyncTotal(); } catch (err) {}
    }, d));
  }

  if (!HLX_OFF) {
    hlxDocListen('input', (e) => {
      if (!e.isTrusted) return;
      const t = e.target;
      if (!t || !t.matches || !hlxFeatOn('rx')) return;
      if (t.matches(SUPPLY_DAY_SELECTOR)) { try { hlxDaysIntent = { val: hlxParseNum(t.value), drug: hlxPharmacySelectedText() }; } catch (err) {} }
      if (t.matches(QUANTITY_UNIT_SELECTOR) || t.matches(SUPPLY_DAY_SELECTOR)) {
        hlxScheduleTotalSync([0, 120, 400, 900, 1600]);
      }
    }, true);
    ['change', 'focusout'].forEach((evn) => hlxDocListen(evn, (e) => {
      const t = e.target;
      if (!t || !t.matches || !hlxFeatOn('rx')) return;
      if (t.matches(QUANTITY_UNIT_SELECTOR) || t.matches(SUPPLY_DAY_SELECTOR)) hlxScheduleTotalSync([0, 150, 500, 1000]);
    }, true));

    hlxDocListen('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('button[type="submit"]') : null;
      if (!btn || btn.textContent.replace(/\s+/g, ' ').trim() !== 'Nạp') return;
      try { if (hlxFeatOn('rx')) hlxSyncTotal(true); } catch (err) {}
      setTimeout(() => { hlxDaysIntent = { val: 0, drug: '' }; }, 1800);
    }, true);
  }

  if (!HLX_OFF) {
    hlxDocListen('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!btn || btn.type !== 'submit' || btn.textContent.replace(/\s+/g, ' ').trim() !== 'Nạp') return;
      try { if (hlxDdiLearnHook) hlxDdiLearnHook(hlxPharmacySelectedText()); } catch (err) {}
    }, true);
  }

  let hlxDdiLearnHook = null;
  const SUPPLY_QTY_RECALC_DELAY_MS = 50;
  const NAP_BUTTON_WAIT_RETRY_GAP_MS = 150;

  function findNapButton() {
    const label = (btn) => btn.textContent.replace(/\s+/g, ' ').trim();
    const candidates = Array.from(document.querySelectorAll('button[type="submit"]'));
    const nap = candidates.find((btn) => label(btn) === 'Nạp');
    if (nap) return nap;
    const anchor = hlxQ(SUPPLY_DAY_SELECTOR) || hlxQ(PHARMACY_SEARCH_SELECTOR);
    const form = anchor && anchor.closest ? anchor.closest('form') : null;
    const scope = form || (anchor && anchor.closest ? anchor.closest('app-medical-pharmacy, .p-dialog') : null);
    if (scope) {
      const inScope = Array.from(scope.querySelectorAll('button[type="submit"]')).filter((btn) => btn.offsetParent !== null);
      const edit = inScope.find((btn) => /^(Lưu lại|Cập nhật|Lưu)$/.test(label(btn)) && btn.classList.contains('btn-success'))
        || inScope.find((btn) => /^(Lưu lại|Cập nhật|Lưu)$/.test(label(btn)));
      if (edit) return edit;
    }
    return null;
  }

  function tryClickNapButton(attemptsLeft) {
    if (attemptsLeft === undefined) attemptsLeft = 10;
    const napBtn = findNapButton();
    if (napBtn) {
      if (napBtn.disabled) {
        if (attemptsLeft > 1) {
          setTimeout(() => tryClickNapButton(attemptsLeft - 1), NAP_BUTTON_WAIT_RETRY_GAP_MS);
        }
        return;
      }
      napBtn.click();
      return;
    }
    if (attemptsLeft > 1) {
      setTimeout(() => tryClickNapButton(attemptsLeft - 1), NAP_BUTTON_WAIT_RETRY_GAP_MS);
    }
  }

  hlxDocListen(
    'keydown',
    (e) => {
      if (e.key !== 'Enter') return;
      if (!hlxFeatOn('rx')) return;
      const target = e.target;
      if (!target || !target.matches) return;

      if (target.matches(PHARMACY_SEARCH_SELECTOR)) {
        setTimeout(() => focusFieldBySelector(SUPPLY_DAY_SELECTOR), 100);
        hlxHoldDayFocus();
        if (!(hlxRouteNative() && hlxDoseNative())) hlxRouteOnPharmacyEnter(target);
        return;
      }

      if (target.matches(SUPPLY_DAY_SELECTOR) || target.matches(QUANTITY_UNIT_SELECTOR) || target.matches(SUPPLY_QTY_SELECTOR)) {
        e.preventDefault();
        e.stopPropagation();
        if (hlxRouteSt && !hlxRouteSt.done) { hlxRouteSt.wantNap = true; return; }
        try {
          target.dispatchEvent(new Event('input', { bubbles: true }));
          target.dispatchEvent(new Event('change', { bubbles: true }));
        } catch (err) {}
        hlxScheduleTotalSync([0, 60, 110]);
        setTimeout(() => {
          try { hlxSyncTotal(true); } catch (err) {}
          rxNapAndRefocus();
        }, 120);
        return;
      }
    },
    true
  );

  const HLX_DOSE_BACK_ORDER = [
    SUPPLY_DAY_SELECTOR,
    'input[formcontrolname="quantity_unit_s"]',
    'input[formcontrolname="quantity_unit_tr"]',
    'input[formcontrolname="quantity_unit_c"]',
    'input[formcontrolname="quantity_unit_t"]',
    SUPPLY_QTY_SELECTOR
  ];
  hlxDocListen(
    'keydown',
    (e) => {
      if (e.key !== 'Backspace' || !e.isTrusted || e.isComposing) return;
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      if (!hlxFeatOn('rx')) return;
      const t = e.target;
      if (!t || !t.matches || t.tagName !== 'INPUT') return;
      let idx = -1;
      for (let i = 0; i < HLX_DOSE_BACK_ORDER.length; i++) {
        if (t.matches(HLX_DOSE_BACK_ORDER[i])) { idx = i; break; }
      }
      if (idx < 0) return;
      if (idx === 0) {
        if (t.value !== '') return;
        const rootD = t.closest('#pharmacy, .p-dialog') || document;
        const drug = rootD.querySelector(PHARMACY_SEARCH_SELECTOR) || hlxQ(PHARMACY_SEARCH_SELECTOR);
        if (!drug || drug.disabled || drug.readOnly || drug.offsetParent === null) return;
        e.preventDefault();
        e.stopPropagation();
        try { hlxStopDayHold(); } catch (err) {}
        drug.focus();
        if (typeof drug.select === 'function') drug.select();
        return;
      }
      if (t.value !== '') return;
      const root = t.closest('#pharmacy, .p-dialog') || document;
      for (let j = idx - 1; j >= 0; j--) {
        const prev = root.querySelector(HLX_DOSE_BACK_ORDER[j]);
        if (!prev || prev.disabled || prev.readOnly || prev.offsetParent === null) continue;
        e.preventDefault();
        e.stopPropagation();
        prev.focus();
        if (typeof prev.select === 'function') prev.select();
        return;
      }
    },
    true
  );

  const HLX_ROUTE_NATIVE_KEY = 'hlx_route_native_v1';
  const HLX_DOSE_NATIVE_KEY = 'hlx_dose_native_v1';
  function hlxRouteNative() { return hlxStoreGet(HLX_ROUTE_NATIVE_KEY) === '1'; }
  function hlxDoseNative() { return hlxStoreGet(HLX_DOSE_NATIVE_KEY) === '1'; }
  const HLX_NATIVE_HTML = (id, sub) =>
    '<div class="hlx-nat-row"><label class="hlx-nat-sw"><input type="checkbox" class="hlx-nat-cb" id="' + id + '">' +
    '<span class="hlx-nat-tk"></span></label><div><div class="hlx-nat-t">Sử dụng chức năng tự động của Helixfast</div>' +
    '<div class="hlx-nat-sub">' + sub + '</div></div></div>';
  const HLX_NATIVE_CSS = `
      .hlx-nat-row { display: flex; align-items: center; gap: 14px; padding: 12px 22px; background: #fff7ed; border-bottom: 1px solid #fdba74; color: #0f172a; }
      .hlx-nat-t { font-weight: 800; font-size: 14px; color: #0f172a; }
      .hlx-nat-sub { font-size: 12.5px; color: #1e293b; margin-top: 2px; }
      .hlx-nat-sw { position: relative; display: inline-block; width: 46px; height: 26px; flex: 0 0 auto; cursor: pointer; }
      .hlx-nat-cb { position: absolute; opacity: 0; width: 100%; height: 100%; margin: 0; cursor: pointer; }
      .hlx-nat-tk { position: absolute; inset: 0; background: #94a3b8; border-radius: 26px; transition: .15s; }
      .hlx-nat-tk::after { content: ''; position: absolute; left: 3px; top: 3px; width: 20px; height: 20px; background: #fff; border-radius: 50%; transition: .15s; }
      .hlx-nat-cb:checked + .hlx-nat-tk { background: #ea580c; }
      .hlx-nat-cb:checked + .hlx-nat-tk::after { transform: translateX(20px); }
      .hlx-dim { opacity: .35 !important; pointer-events: none !important; filter: grayscale(1); user-select: none; }
  `;

  const HLX_CRC_T = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function hlxCrc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = HLX_CRC_T[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function hlxZipStore(files) {
    const enc = new TextEncoder();
    const parts = []; const central = []; let offset = 0;
    files.forEach((f) => {
      const nameB = enc.encode(f.name); const data = enc.encode(f.data); const crc = hlxCrc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true); lh.setUint32(14, crc, true);
      lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nameB.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), nameB, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, 0, true); ch.setUint16(12, 0, true); ch.setUint16(14, 0x21, true); ch.setUint32(16, crc, true);
      ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nameB.length, true);
      ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), nameB);
      offset += 30 + nameB.length + data.length;
    });
    let cdSize = 0; central.forEach((p) => { cdSize += p.length; });
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function hlxXlsxBlob(o) {
    const esc = (v) => String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const colL = (i) => String.fromCharCode(65 + i);
    const nC = o.header.length, lastCol = colL(nC - 1);
    const cell = (v, r, c, st) => {
      const ref = colL(c) + (r + 1);
      if (v === '' || v == null) return '<c r="' + ref + '" s="' + st + '"/>';
      if (typeof v === 'number' || /^\d+(\.\d+)?$/.test(String(v))) return '<c r="' + ref + '" s="' + st + '"><v>' + v + '</v></c>';
      return '<c r="' + ref + '" s="' + st + '" t="inlineStr"><is><t xml:space="preserve">' + esc(v) + '</t></is></c>';
    };
    const HR = 4;
    let sd = '';
    sd += '<row r="1" ht="32" customHeight="1">' + cell(o.title, 0, 0, 2) + '</row>';
    sd += '<row r="2" ht="18" customHeight="1">' + cell(o.subtitle, 1, 0, 3) + '</row>';
    sd += '<row r="3" ht="18" customHeight="1">' + cell(o.legend, 2, 0, 3) + '</row>';
    sd += '<row r="' + HR + '" ht="28" customHeight="1">' + o.header.map((h, i) => cell(h, HR - 1, i, 1)).join('') + '</row>';
    o.rows.forEach((row, ri) => {
      const base = row.kind === 'new' ? 8 : row.kind === 'has' ? 6 : 4;
      sd += '<row r="' + (HR + 1 + ri) + '" ht="22" customHeight="1">' +
        row.v.map((v, ci) => cell(v, HR + ri, ci, base + (o.center.indexOf(ci) !== -1 ? 1 : 0))).join('') + '</row>';
    });
    const lastRow = HR + o.rows.length;
    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const thin = '<border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border>';
    const xf = (font, fill, border, h, wrap) => '<xf numFmtId="0" fontId="' + font + '" fillId="' + fill + '" borderId="' + border + '" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="' + h + '" vertical="center"' + (wrap ? ' wrapText="1"' : '') + '/></xf>';
    const styles = X + '<styleSheet xmlns="' + NS + '">' +
      '<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="18"/><color rgb="FF1E3A8A"/><name val="Calibri"/></font><font><i/><sz val="10"/><color rgb="FF334155"/><name val="Calibri"/></font></fonts>' +
      '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF2D6FC9"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFE3F4E8"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF1BF"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' + thin + '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="10"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      xf(1, 2, 1, 'center', true) + xf(2, 0, 0, 'left', false) + xf(3, 0, 0, 'left', false) +
      xf(0, 0, 1, 'left', true) + xf(0, 0, 1, 'center', true) + xf(0, 3, 1, 'left', true) + xf(0, 3, 1, 'center', true) +
      xf(0, 4, 1, 'left', true) + xf(0, 4, 1, 'center', true) + '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    const sheet = X + '<worksheet xmlns="' + NS + '"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
      '<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="' + HR + '" topLeftCell="A' + (HR + 1) + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      '<cols>' + o.widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols>' +
      '<sheetData>' + sd + '</sheetData>' +
      '<autoFilter ref="A' + HR + ':' + lastCol + lastRow + '"/>' +
      '<mergeCells count="3"><mergeCell ref="A1:' + lastCol + '1"/><mergeCell ref="A2:' + lastCol + '2"/><mergeCell ref="A3:' + lastCol + '3"/></mergeCells>' +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>' +
      '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
    return hlxZipStore([
      { name: '[Content_Types].xml', data: X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
      { name: '_rels/.rels', data: X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', data: X + '<workbook xmlns="' + NS + '" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + esc(o.sheetName) + '" sheetId="1" r:id="rId1"/></sheets>' +
        '<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">\'' + esc(o.sheetName) + '\'!$A$' + HR + ':$' + lastCol + '$' + lastRow + '</definedName></definedNames></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', data: X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: 'xl/styles.xml', data: styles },
      { name: 'xl/worksheets/sheet1.xml', data: sheet },
    ]);
  }
  function hlxDownloadBlob(blob, filename) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  const HLX_ROUTE_KEY = 'hlx_route_rules_v1';
  const HLX_ROUTE_LIST = ["Đường hô hấp", "Khí dung", "Uống", "Bơm âm đạo", "Áp ngoài da", "Áp sát khối u", "Bình khí lỏng hoặc nén", "Bình khí nén", "Bôi trực tràng", "Bột đông khô để pha hỗn dịch", "Bột hít", "Cấy vào khối u", "Chiếu ngoài", "Đánh tưa lưỡi", "Đặt dưới lưỡi", "Dung dịch", "Dung dịch rửa", "Dung dịch thẩm phân", "Đường nội khí quản", "Hỗn dịch", "Liposome", "Ngậm", "Ngậm dưới lưỡi", "Nhai", "Nhỏ mũi", "Nhỏ tai", "Phun", "Phun mù", "Polymeric micelle", "Thuốc mắt", "Thuốc mũi", "Tra mắt", "Túi", "Xịt họng", "Xịt mũi", "Tiêm bắp", "Tiêm dưới da", "Tiêm trong da", "Tiêm nội nhãn cầu", "Tiêm tĩnh mạch", "Tiêm trong dịch kính của mắt", "Tiêm truyền tĩnh mạch", "Tiêm vào các khoang của cơ thể", "Tiêm vào ổ khớp", "Nhỏ", "Tiêm", "Tiêm động mạch khối u", "Tiêm vào khoang tự nhiên", "Tiêm vào khối u", "Truyền tĩnh mạch", "Tiêm truyền", "Bôi", "Xoa ngoài", "Dùng ngoài", "Đặt", "Đặt âm đạo", "Đặt hậu môn", "Đặt tử cung", "Thụt", "Thụt hậu môn - trực tràng", "Hít qua đường miệng", "Xịt", "Dán trên da", "nhỏ mắt", "Pha tiêm", "Pha truyền", "Pha truyền qua bơm tiêm điện 1 ml/h", "Pha truyền qua bơm tiêm điện 10 ml/h", "Pha truyền qua bơm tiêm điện 2 ml/h", "Pha truyền qua bơm tiêm điện 20 ml/h", "Pha truyền qua bơm tiêm điện 3 ml/h", "Pha truyền qua bơm tiêm điện 30 ml/h", "Pha truyền qua bơm tiêm điện 40 ml/h", "Pha truyền qua bơm tiêm điện 5 ml/h", "Pha truyền qua bơm tiêm điện 50 ml/h", "Pha truyền qua PCA 1 ml/h", "Pha truyền qua PCA 10 ml/h", "Pha truyền qua PCA 2 ml/h", "Pha truyền qua PCA 20 ml/h", "Pha truyền qua PCA 3 ml/h", "Pha truyền qua PCA 30 ml/h", "Pha truyền qua PCA 40 ml/h", "Pha truyền qua PCA 5 ml/h", "Pha truyền qua PCA 50 ml/h", "Pha truyền tĩnh mạch 10 giọt / phút", "Pha truyền tĩnh mạch 100 giọt / phút", "Pha truyền tĩnh mạch 20 giọt / phút", "Pha truyền tĩnh mạch 30 giọt / phút", "Pha truyền tĩnh mạch 40 giọt / phút", "Pha truyền tĩnh mạch 60 giọt / phút", "Pha truyền tĩnh mạch 80 giọt / phút", "Phun khí dung", "Thở Oxy", "Truyền tĩnh mạch 10 giọt / phút", "Truyền tĩnh mạch 100 giọt / phút", "Truyền tĩnh mạch 20 giọt / phút", "Truyền tĩnh mạch 30 giọt / phút", "Truyền tĩnh mạch 40 giọt / phút", "Truyền tĩnh mạch 60 giọt / phút", "Truyền tĩnh mạch 80 giọt / phút", "Uống sáng trước ăn", "Uống sau ăn", "Uống tối trước ngủ", "Uống trước ăn", "Xịt ngoài da"];
  const HLX_ROUTE_VER = 4;
  const HLX_ROUTE_DEFAULT_RULES = {
    ver: HLX_ROUTE_VER,
    def: 'Uống sau ăn',
    rules: [
      { keywords: ['omeprazol', 'esomeprazol', 'pantoprazol', 'lansoprazol', 'rabeprazol', 'dexlansoprazol', 'ilaprazol',
                   'ranitidin', 'famotidin', 'cimetidin', 'nizatidin',
                   'captopril', 'gliclazid', 'glimepirid', 'repaglinid', 'nateglinid', 'acarbose',
                   'sắt', 'ferrous', 'domperidon', 'metoclopramid', 'sucralfat'], route: 'Uống trước ăn' },
      { keywords: ['magnesi hydroxyd', 'nhôm hydroxyd', 'antacid'], route: 'Uống sau ăn' },
      { keywords: ['diosmec'], route: 'Uống' },
      { keywords: ['attapulgite'], route: 'Nhai' },
      { keywords: ['levothyroxin', 'thyroxin', 'alendronat', 'risedronat', 'ibandronat'], route: 'Uống sáng trước ăn' },
      { keywords: ['simvastatin', 'lovastatin', 'pravastatin', 'zolpidem', 'zopiclon', 'statin', 'fibrat', 'gemfibrozil'], route: 'Uống tối trước ngủ' },
      { keywords: ['nystatin'], route: 'Uống sau ăn' },
      { keywords: ['viên ngậm', 'lozenge'], route: 'Ngậm' },

      { keywords: ['insulin', 'scilin', 'mixtard', 'actrapid', 'insulatard', 'humulin', 'humalog', 'novorapid', 'novomix',
                   'lantus', 'levemir', 'tresiba', 'toujeo', 'apidra', 'basaglar', 'gensulin', 'wosulin', 'insuman', 'ryzodeg', 'fiasp',
                   'liraglutid', 'victoza', 'saxenda', 'semaglutid', 'ozempic', 'dulaglutid', 'trulicity', 'exenatid', 'tirzepatid', 'mounjaro', 'lyxumia',
                   'glucagon',
                   'enoxaparin', 'lovenox', 'clexane', 'nadroparin', 'fraxiparin', 'dalteparin', 'fragmin', 'fondaparinux', 'arixtra', 'bemiparin',
                   'filgrastim', 'epoetin', 'darbepoetin', 'teriparatid', 'denosumab', 'adalimumab', 'etanercept',
                   'bút tiêm'], route: 'Tiêm dưới da' },
      { keywords: ['benzathin', 'bicillin'], route: 'Tiêm bắp' },
      { keywords: ['tuberculin'], route: 'Tiêm trong da' },
      { keywords: ['ceftriaxon', 'cefotaxim', 'ceftazidim', 'cefazolin', 'cefoperazon', 'cefepim', 'cefuroxim natri', 'meropenem', 'imipenem', 'ertapenem',
                   'piperacillin', 'amikacin', 'heparin', 'adrenalin', 'epinephrin'], route: 'Tiêm' },

      { keywords: ['Salbutamol (dưới dạng salbutamol sulfat)', 'khí dung', 'nebul'], route: 'Phun khí dung' },
      { keywords: ['Salbutamol (dưới dạng Salbutamol Sulfate)', 'xịt họng'], route: 'Xịt họng' },
      { keywords: ['budesonide', 'fluticasone', 'xịt mũi', 'nasal spray'], route: 'Xịt mũi' },
      { keywords: ['bột hít', 'inhaler', 'turbuhaler', 'accuhaler', 'symbicort', 'seretide', 'spiriva'], route: 'Hít qua đường miệng' },
      { keywords: ['Fluorometholon', 'nhỏ mắt', 'eye drop'], route: 'nhỏ mắt' },
      { keywords: ['tra mắt', 'mỡ tra mắt'], route: 'Tra mắt' },
      { keywords: ['nhỏ mũi', 'xylometazolin', 'oxymetazolin'], route: 'Nhỏ mũi' },
      { keywords: ['nhỏ tai'], route: 'Nhỏ tai' },

      { keywords: ['kem bôi', 'thuốc mỡ', 'gel bôi', 'thuốc bôi', 'cream', 'ointment', 'mupirocin'], route: 'Bôi' },
      { keywords: ['dùng ngoài', 'povidon'], route: 'Dùng ngoài' },
      { keywords: ['đặt âm đạo'], route: 'Đặt âm đạo' },
      { keywords: ['đặt hậu môn', 'viên đạn', 'suppository'], route: 'Đặt hậu môn' },
      { keywords: ['miếng dán'], route: 'Dán trên da' },
    ],
  };

  function hlxRouteNorm(s) {
    return String(s == null ? '' : s).replace(/ /g, ' ').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function hlxRouteMigrate(cfg) {
    const ver = cfg.ver || 1;
    const dropNeo = () => {
      cfg.rules.forEach((r) => { r.keywords = r.keywords.filter((k) => hlxRouteNorm(k) !== 'neomycin'); });
      cfg.rules = cfg.rules.filter((r) => r.keywords.length);
    };
    const addV4 = () => {
      const have = new Set();
      cfg.rules.forEach((r) => r.keywords.forEach((k) => have.add(hlxRouteNorm(k))));
      [['Uống tối trước ngủ', ['statin', 'fibrat', 'gemfibrozil']], ['Uống sau ăn', ['nystatin']]].forEach((g) => {
        const add = g[1].filter((k) => !have.has(k));
        if (!add.length) return;
        const same = cfg.rules.find((r) => r.route === g[0] && r.keywords.some((k) => hlxRouteNorm(k) === (g[0] === 'Uống sau ăn' ? '\u0000' : 'simvastatin')));
        if (same) same.keywords = same.keywords.concat(add);
        else cfg.rules.push({ keywords: add, route: g[0] });
      });
    };
    if (ver >= 2) { dropNeo(); addV4(); cfg.ver = HLX_ROUTE_VER; return cfg; }
    const SPLIT = {
      prazol: ['omeprazol', 'esomeprazol', 'pantoprazol', 'lansoprazol', 'rabeprazol', 'dexlansoprazol', 'ilaprazol'],
      tidin: ['ranitidin', 'famotidin', 'cimetidin', 'nizatidin'],
    };
    cfg.rules.forEach((r) => {
      const out = [];
      r.keywords.forEach((k) => {
        const nk = hlxRouteNorm(k);
        if (SPLIT[nk]) SPLIT[nk].forEach((x) => out.push(x)); else out.push(k);
      });
      r.keywords = out;
    });
    const have = new Set();
    cfg.rules.forEach((r) => r.keywords.forEach((k) => have.add(hlxRouteNorm(k))));
    HLX_ROUTE_DEFAULT_RULES.rules.forEach((d) => {
      const add = d.keywords.filter((k) => !have.has(hlxRouteNorm(k)));
      if (!add.length) return;
      add.forEach((k) => have.add(hlxRouteNorm(k)));
      const same = cfg.rules.find((r) => r.route === d.route);
      if (same) same.keywords = same.keywords.concat(add);
      else cfg.rules.push({ keywords: add, route: d.route });
    });
    dropNeo();
    addV4();
    cfg.ver = HLX_ROUTE_VER;
    return cfg;
  }

  function hlxRouteLoad() {
    let cfg = null;
    try {
      const raw = hlxStoreGet(HLX_ROUTE_KEY);
      if (raw) cfg = JSON.parse(raw);
    } catch (err) { cfg = null; }
    if (!cfg || !Array.isArray(cfg.rules)) return JSON.parse(JSON.stringify(HLX_ROUTE_DEFAULT_RULES));
    if (HLX_ROUTE_LIST.indexOf(cfg.def) === -1) cfg.def = 'Uống sau ăn';
    cfg.rules = cfg.rules.filter(
      (r) => r && Array.isArray(r.keywords) && HLX_ROUTE_LIST.indexOf(r.route) !== -1
    );
    if ((cfg.ver || 1) < HLX_ROUTE_VER) {
      cfg = hlxRouteMigrate(cfg);
      try { hlxRouteSave(cfg); } catch (err) {}
    }
    return cfg;
  }

  function hlxRouteSave(cfg) {
    hlxStoreSet(HLX_ROUTE_KEY, JSON.stringify(cfg));
  }

  const HLX_ORAL_ROUTE_RE = /^(uống|nhai|ngậm|đặt dưới lưỡi)/;
  function hlxRouteIsInjectable(nameNorm, unitNorm) {
    const n = nameNorm || '';
    const u = unitNorm || '';
    if (/uống|siro|sirô|syrup|viên|nang|\bgói\b|cốm|nhai|ngậm|hỗn dịch|\boral\b|tablet|capsule|sachet|nhỏ mắt|nhỏ mũi|nhỏ tai|xịt|khí dung|\bbôi\b|đặt /.test(n)) return false;
    if (/tiêm|\binj\b|injection|\bvial\b|pha tiêm|truyền|infusion|lyophil|đông khô/.test(n)) return true;
    const amp = /^(ống|lọ|bơm tiêm|ống tiêm|vial)$/.test(u) || /(^|[-–(]\s*)(ống|lọ)\b/.test(n) || /x\s*\d+\s*(ống|lọ)\b/.test(n);
    return amp && /\d\s*(mg|mcg|µg|g|ui|iu|%|mmol|meq)\b/.test(n);
  }

  function hlxRouteResolve(name, cfgIn, unitIn) {
    const cfg = cfgIn || hlxRouteLoad();
    const n = hlxRouteNorm(name);
    let u = hlxRouteNorm(unitIn);
    if (/^chọn/.test(u)) u = '';
    const inj = hlxRouteIsInjectable(n, u);
    let best = null;
    cfg.rules.forEach((r) => {
      r.keywords.forEach((k) => {
        const kk = hlxRouteNorm(k);
        if (kk && n.indexOf(kk) !== -1 && (!best || kk.length > best.kw.length)) best = { route: r.route, kw: kk };
      });
    });
    if (best) {
      if (inj && HLX_ORAL_ROUTE_RE.test(hlxRouteNorm(best.route))) return { route: 'Tiêm', kw: best.kw, inj: true };
      return { route: best.route, kw: best.kw };
    }
    if (inj) return { route: 'Tiêm', kw: null, inj: true };
    const isTablet = u ? u === 'viên' : /viên|nang|tablet|capsule/.test(n);
    if (isTablet) return { route: cfg.def, kw: null };
    return { route: null, kw: null, webDefault: true };
  }

  function hlxRouteEnsureCss() {
    if (document.getElementById('hlx-route-css')) return;
    const st = document.createElement('style');
    st.id = 'hlx-route-css';
    st.textContent = `
      body.hlx-route-guard .ng-dropdown-panel { visibility: hidden !important; }
      #hlx-ctx-menu { position: fixed; z-index: 2147483647; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px;
        box-shadow: 0 12px 32px rgba(15,23,42,.28), 0 2px 6px rgba(15,23,42,.12); padding: 0 0 6px; min-width: 244px; overflow: hidden;
        font-family: -apple-system,Segoe UI,Roboto,Arial,sans-serif; animation: hlx-cm-in .12s ease-out; transform-origin: top left; }
      @keyframes hlx-cm-in { from { opacity: 0; transform: scale(.96) translateY(-4px); } to { opacity: 1; transform: none; } }
      #hlx-ctx-menu .hlx-cm-head { display: flex; align-items: center; gap: 8px; padding: 10px 14px; margin-bottom: 6px; color: #fff;
        background: linear-gradient(135deg,#1d4ed8 0%,#7c3aed 55%,#db2777 100%); font-size: 13px; font-weight: 700; letter-spacing: .3px; }
      #hlx-ctx-menu .hlx-cm-head small { margin-left: auto; font-size: 11px; font-weight: 600; background: rgba(255,255,255,.22); padding: 1px 8px; border-radius: 999px; }
      #hlx-ctx-menu .hlx-cm-sep { height: 1px; margin: 5px 10px; background: #e2e8f0; }
      #hlx-ctx-menu button { --c: #475569; --bg: #e2e8f0; --hv: #f1f5f9; display: flex; align-items: center; gap: 10px; width: calc(100% - 12px);
        margin: 1px 6px; border: none; background: transparent; padding: 6px 8px; font-size: 13px; font-weight: 500; color: #1e293b;
        cursor: pointer; border-radius: 8px; text-align: left; transition: background .12s, transform .12s; }
      #hlx-ctx-menu button .hlx-cm-ico { flex: 0 0 auto; width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center;
        border-radius: 8px; background: var(--bg); color: var(--c); font-size: 15px; line-height: 1; transition: background .12s, color .12s; }
      #hlx-ctx-menu button .hlx-cm-lbl { flex: 1 1 auto; }
      #hlx-ctx-menu button .hlx-cm-badge { flex: 0 0 auto; font-size: 10.5px; font-weight: 700; color: #fff; background: #16a34a; padding: 1px 7px; border-radius: 999px; }
      #hlx-ctx-menu button:hover { background: var(--hv); color: var(--c); transform: translateX(2px); }
      #hlx-ctx-menu button:hover .hlx-cm-ico { background: var(--c); color: #fff; }
      #hlx-ctx-menu button[data-c="blue"]   { --c: #2563eb; --bg: #dbeafe; --hv: #eff6ff; }
      #hlx-ctx-menu button[data-c="green"]  { --c: #059669; --bg: #d1fae5; --hv: #ecfdf5; }
      #hlx-ctx-menu button[data-c="amber"]  { --c: #d97706; --bg: #fef3c7; --hv: #fffbeb; }
      #hlx-ctx-menu button[data-c="violet"] { --c: #7c3aed; --bg: #ede9fe; --hv: #f5f3ff; }
      #hlx-ctx-menu button[data-c="rose"]   { --c: #e11d48; --bg: #ffe4e6; --hv: #fff1f2; }
      #hlx-ctx-menu button[data-c="slate"]  { --c: #475569; --bg: #e2e8f0; --hv: #f1f5f9; }
      #hlx-ctx-menu button[data-c="teal"]   { --c: #0d9488; --bg: #ccfbf1; --hv: #f0fdfa; }
      .hlx-rt-overlay { position: fixed; inset: 0; background: rgba(15,23,42,.5); z-index: 999998; }
      .hlx-rt-box { position: fixed; top: 50%; left: 50%; transform: translate(-50%,-50%); width: 780px; max-width: 94vw;
        max-height: 88vh; display: flex; flex-direction: column; background: #fff; border-radius: 14px; overflow: hidden;
        z-index: 999999; box-shadow: 0 24px 64px rgba(15,23,42,.35); color: #0f172a; font-size: 14px;
        font-family: -apple-system,Segoe UI,Roboto,Arial,sans-serif; }
      .hlx-rt-head { background: linear-gradient(135deg,#0f766e,#0f9d78); color: #fff; padding: 14px 20px; display: flex;
        align-items: center; justify-content: space-between; font-weight: 700; font-size: 15px; }
      .hlx-rt-x { cursor: pointer; font-size: 18px; padding: 0 4px; }
      .hlx-rt-body { padding: 14px 20px; overflow-y: auto; flex: 1 1 auto; }
      .hlx-rt-note { font-size: 13px; color: #1e293b; margin-bottom: 10px; line-height: 1.5; }
      .hlx-rt-defrow { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; font-weight: 600; }
      .hlx-rt-h { display: grid; grid-template-columns: 1fr 220px 32px; gap: 8px; font-size: 12px; font-weight: 800;
        color: #0f172a; text-transform: uppercase; letter-spacing: .3px; margin-bottom: 4px; }
      .hlx-rt-row { display: grid; grid-template-columns: 1fr 220px 32px; gap: 8px; align-items: start; margin-bottom: 8px; }
      .hlx-rt-row textarea { width: 100%; box-sizing: border-box; min-height: 56px; resize: vertical; padding: 7px 9px;
        border: 1.5px solid #94a3b8; border-radius: 7px; font-size: 14px; line-height: 1.45; font-family: inherit; background: #fff; }
      .hlx-rt-row textarea:focus, .hlx-rt-sel:focus, .hlx-rt-test:focus { outline: none; border-color: #0f9d78;
        box-shadow: 0 0 0 3px rgba(15,157,120,.18); background: #fff; }
      .hlx-rt-sel { width: 100%; box-sizing: border-box; height: 36px; padding: 0 6px; border: 1.5px solid #94a3b8;
        border-radius: 7px; background: #fff; font-size: 14px; }
      .hlx-rt-del { height: 36px; border: 1px solid #fecaca; background: #fff; color: #dc2626; border-radius: 7px; cursor: pointer; }
      .hlx-rt-del:hover { background: #fee2e2; }
      .hlx-rt-add { border: 1.5px dashed #0f9d78; background: #f0fdf9; color: #0f766e; border-radius: 7px; padding: 6px 14px;
        font-weight: 600; cursor: pointer; margin: 2px 0 14px; }
      .hlx-rt-test-wrap { border-top: 1px solid #eef1f5; padding-top: 12px; }
      .hlx-rt-test { width: 100%; box-sizing: border-box; height: 36px; padding: 0 10px; border: 1.5px solid #94a3b8;
        border-radius: 7px; font-size: 14px; background: #fff; }
      .hlx-rt-res { margin-top: 6px; font-weight: 600; min-height: 18px; color: #0f766e; }
      .hlx-rt-foot { padding: 12px 20px; border-top: 1px solid #eef1f5; background: #fafbfc; display: flex; gap: 8px;
        align-items: center; }
      .hlx-rt-msg { font-weight: 600; font-size: 12.5px; margin-right: auto; margin-left: 8px; }
      .hlx-rt-btn { padding: 8px 16px; border-radius: 8px; font-size: 12.5px; font-weight: 700; cursor: pointer;
        border: 1.5px solid #94a3b8; background: #fff; color: #0f172a; }
      .hlx-rt-btn:hover { background: #f1f5f9; }
      .hlx-rt-btn.primary { background: #0f9d78; border-color: #0f9d78; color: #fff; }
      .hlx-rt-btn.primary:hover { background: #0c8265; }
      .hlx-rt-box textarea, .hlx-rt-box select, .hlx-rt-box input:not([type=checkbox]) { color: #000 !important; -webkit-text-fill-color: #000 !important; opacity: 1 !important; font-weight: 500; }
      .hlx-rt-box select option { color: #000; background: #fff; }
      .hlx-rt-box ::placeholder { color: #475569 !important; opacity: 1 !important; }
      .hlx-rt-box .hlx-rt-btn.primary { color: #fff !important; -webkit-text-fill-color: #fff !important; }
      .hlx-rt-defrow { font-size: 14px; color: #0f172a; }
      .hlx-rt-box { width: 880px; }
      .hlx-rt-body { background: #f8fafc; padding: 14px 20px 8px; }
      .hlx-rt-flow { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 14px; }
      .hlx-rt-step { display: flex; gap: 9px; align-items: flex-start; background: #fff; border: 1px solid #e2e8f0; border-radius: 10px;
        padding: 10px 12px; font-size: 12.5px; line-height: 1.45; color: #1e293b; }
      .hlx-rt-step b { flex: 0 0 22px; height: 22px; border-radius: 50%; background: #0f9d78; color: #fff; display: flex;
        align-items: center; justify-content: center; font-size: 12px; }
      .hlx-rt-step em { color: #64748b; font-style: normal; }
      .hlx-rt-step select { margin-top: 5px; display: block; }
      .hlx-rt-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; margin-bottom: 14px; }
      .hlx-rt-cap { font-size: 12px; font-weight: 800; color: #0f172a; margin-bottom: 6px; }
      .hlx-rt-bar { display: flex; gap: 8px; margin-bottom: 10px; position: sticky; top: -14px; z-index: 2; background: #f8fafc; padding: 6px 0; }
      .hlx-rt-bar input { flex: 1; height: 36px; box-sizing: border-box; padding: 0 12px; border: 1.5px solid #94a3b8; border-radius: 8px; font-size: 14px; background: #fff; }
      .hlx-rt-bar .hlx-rt-add { margin: 0; white-space: nowrap; }
      .hlx-rt-sec { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 10px; overflow: hidden; }
      .hlx-rt-sec > summary { cursor: pointer; list-style: none; padding: 9px 14px; font-weight: 800; font-size: 13.5px;
        display: flex; align-items: center; gap: 8px; background: #f1f5f9; border-left: 5px solid var(--c, #0f9d78); color: #0f172a; }
      .hlx-rt-sec > summary::-webkit-details-marker { display: none; }
      .hlx-rt-sec > summary::before { content: '▸'; transition: transform .12s; display: inline-block; }
      .hlx-rt-sec[open] > summary::before { transform: rotate(90deg); }
      .hlx-rt-cnt { margin-left: auto; font-weight: 700; font-size: 12px; background: #fff; border: 1px solid #cbd5e1;
        border-radius: 999px; padding: 1px 9px; color: #475569; }
      .hlx-rt-secbody { padding: 10px 12px 4px; }
      .hlx-rt-row { grid-template-columns: 1fr 220px 34px; padding: 8px; border: 1px solid #e2e8f0; border-left: 4px solid var(--c, #0f9d78);
        border-radius: 8px; background: #fff; margin-bottom: 8px; }
      .hlx-rt-row[hidden] { display: none; }
      .hlx-rt-row textarea { min-height: 0; background: #fafcff; }
      .hlx-rt-arrow { display: none; }
      .hlx-rt-compact { padding: 8px 12px; margin-bottom: 8px; }
      .hlx-rt-line { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
      .hlx-rt-line .hlx-rt-cap { margin: 0; white-space: nowrap; }
      .hlx-rt-line .hlx-rt-test { flex: 1; }
      .hlx-rt-res { margin-top: 0; }
      .hlx-rt-help { margin-top: 4px; font-size: 12.5px; color: #1e293b; }
      .hlx-rt-help > summary { cursor: pointer; font-weight: 700; color: #0f766e; }
      .hlx-rt-help ol { margin: 6px 0 0; padding-left: 20px; line-height: 1.5; }
      .hlx-rt-empty { text-align: center; color: #64748b; padding: 14px; font-size: 13px; }
      @media (max-width: 820px) { .hlx-rt-flow { grid-template-columns: 1fr; } .hlx-rt-row { grid-template-columns: 1fr; } }
    ` + HLX_NATIVE_CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function hlxCloseRouteDialog() {
    ['hlx-rt-overlay', 'hlx-rt-box'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) { hlxKeepDrop(el); el.remove(); }
    });
    document.removeEventListener('keydown', hlxRouteDialogEsc, true);
  }
  function hlxRouteDialogEsc(e) {
    if (!e.isTrusted) return;
    if (e.key === 'Escape') hlxCloseRouteDialog();
  }

  function hlxOpenRouteDialog() {
    hlxCloseRouteDialog();
    hlxRouteEnsureCss();
    const cfg = hlxRouteLoad();

    const overlay = document.createElement('div');
    overlay.id = 'hlx-rt-overlay';
    overlay.className = 'hlx-rt-overlay';
    const box = document.createElement('div');
    box.id = 'hlx-rt-box';
    box.className = 'hlx-rt-box';
    box.innerHTML =
      '<div class="hlx-rt-head"><span>💊 Cách dùng tự động (Đ.Dùng)</span><span class="hlx-rt-x" id="hlx-rt-x">✕</span></div>' +
      HLX_NATIVE_HTML('hlx-rt-nat', 'Bật: dùng các quy tắc bên dưới (script tự chọn Đ.Dùng). Tắt: dùng mặc định của máy, script không can thiệp.') +
      '<div class="hlx-rt-body">' +
      '<div class="hlx-rt-card hlx-rt-compact">' +
        '<div class="hlx-rt-line"><span class="hlx-rt-cap">Thuốc viên không khớp từ khóa → dùng:</span><span id="hlx-rt-def"></span></div>' +
        '<div class="hlx-rt-line"><span class="hlx-rt-cap">🔎 Thử nhanh:</span>' +
        '<input type="text" class="hlx-rt-test" id="hlx-rt-test" placeholder="Gõ tên thuốc, vd: Omeprazol 20mg - Viên"></div>' +
        '<div class="hlx-rt-res" id="hlx-rt-res"></div>' +
        '<details class="hlx-rt-help"><summary>ℹ Cách hoạt động</summary>' +
        '<ol><li><strong>Tên thuốc có chứa từ khóa</strong> trong bảng bên dưới → chọn cách dùng của quy tắc đó (nhiều từ khóa cùng khớp thì lấy từ khóa dài nhất).</li>' +
        '<li><strong>Không chứa từ khóa nào</strong> → xem ô <strong>Đơn vị</strong> của thuốc: nếu là <strong>Viên</strong> thì dùng cách dùng mặc định ở trên.</li>' +
        '<li>Đơn vị khác (Chai, Lọ, Ống, Bút...) → để nguyên mặc định của máy.</li></ol></details>' +
      '</div>' +
      '<div class="hlx-rt-bar"><input type="search" id="hlx-rt-q" placeholder="Lọc quy tắc theo từ khóa hoặc cách dùng...">' +
      '<button type="button" class="hlx-rt-add" id="hlx-rt-add">+ Thêm quy tắc</button></div>' +
      '<div id="hlx-rt-rules"></div>' +
      '</div>' +
      '<div class="hlx-rt-foot">' +
      '<button type="button" class="hlx-rt-btn" id="hlx-rt-reset">Khôi phục mặc định</button>' +
      '<span class="hlx-rt-msg" id="hlx-rt-msg"></span>' +
      '<button type="button" class="hlx-rt-btn" id="hlx-rt-close">Đóng</button>' +
      '<button type="button" class="hlx-rt-btn primary" id="hlx-rt-save">Lưu</button>' +
      '</div>';
    document.body.appendChild(overlay);
    document.body.appendChild(box);
    hlxKeepAdd(overlay, hlxRouteEnsureCss);
    hlxKeepAdd(box, hlxRouteEnsureCss);
    box.addEventListener('keydown', (e) => e.stopPropagation());
    box.addEventListener('keyup', (e) => e.stopPropagation());
    document.addEventListener('keydown', hlxRouteDialogEsc, true);

    const rulesEl = box.querySelector('#hlx-rt-rules');
    const msgEl = box.querySelector('#hlx-rt-msg');
    const resEl = box.querySelector('#hlx-rt-res');
    const testEl = box.querySelector('#hlx-rt-test');

    const makeSelect = (val) => {
      const sel = document.createElement('select');
      sel.className = 'hlx-rt-sel';
      HLX_ROUTE_LIST.forEach((r) => {
        const o = document.createElement('option');
        o.value = r;
        o.textContent = r;
        sel.appendChild(o);
      });
      sel.value = val;
      return sel;
    };
    const defSel = makeSelect(cfg.def);
    defSel.style.width = '200px';
    box.querySelector('#hlx-rt-def').appendChild(defSel);

    const parseKw = (v) => String(v || '').split(/[\n;,]+/).map((x) => x.trim()).filter(Boolean);
    const collect = () => ({
      ver: HLX_ROUTE_VER,
      def: defSel.value,
      rules: Array.from(rulesEl.querySelectorAll('.hlx-rt-row'))
        .map((row) => ({ keywords: parseKw(row._ta.value), route: row._sel.value }))
        .filter((r) => r.keywords.length),
    });
    const updTest = () => {
      const name = testEl.value.trim();
      if (!name) { resEl.textContent = ''; return; }
      const r = hlxRouteResolve(name, collect());
      resEl.textContent = '→ ' + (r.route || 'giữ mặc định của máy') + (r.kw ? '   (khớp từ khóa "' + r.kw + '")' : (r.guess ? '   (đoán theo dạng bào chế)' : (r.webDefault ? '   (không phải thuốc viên)' : '   (thuốc viên → mặc định)')));
    };
    const CATS = [
      { k: 'new', t: '✨ Quy tắc mới thêm', c: '#0f9d78' },
      { k: 'oral', t: '💊 Thuốc uống (theo bữa ăn)', c: '#0f766e' },
      { k: 'inj', t: '💉 Thuốc tiêm / truyền', c: '#b45309' },
      { k: 'resp', t: '👁 Hô hấp · Mắt · Mũi · Tai · Họng', c: '#1d4ed8' },
      { k: 'top', t: '🧴 Dùng ngoài · Đặt · Dán', c: '#7c3aed' },
    ];
    const catOf = (route) => {
      const r = hlxRouteNorm(route);
      if (/^(uống|nhai|ngậm|đặt dưới lưỡi)/.test(r)) return 'oral';
      if (/^(tiêm|pha |truyền)/.test(r)) return 'inj';
      if (/(phun|xịt|hít|nhỏ|tra mắt|thuốc mắt|thuốc mũi|khí dung|thở)/.test(r)) return 'resp';
      return 'top';
    };
    const secs = {};
    const buildSections = () => {
      rulesEl.innerHTML = '';
      CATS.forEach((c) => {
        const d = document.createElement('details');
        d.className = 'hlx-rt-sec';
        d.open = c.k !== 'new';
        d.style.setProperty('--c', c.c);
        d.innerHTML = '<summary><span>' + c.t + '</span><span class="hlx-rt-cnt">0</span></summary><div class="hlx-rt-secbody"></div>';
        rulesEl.appendChild(d);
        secs[c.k] = d;
      });
    };
    const updCounts = () => {
      CATS.forEach((c) => {
        const d = secs[c.k];
        const n = d.querySelectorAll('.hlx-rt-row').length;
        d.querySelector('.hlx-rt-cnt').textContent = n;
        d.style.display = n ? '' : 'none';
      });
    };
    const growTa = (ta) => { ta.rows = Math.max(2, Math.min(7, ta.value.split('\n').length)); };
    const addRow = (rule, catKey) => {
      const ck = catKey || catOf(rule.route || cfg.def);
      const sec = secs[ck];
      const row = document.createElement('div');
      row.className = 'hlx-rt-row';
      row.style.setProperty('--c', (CATS.find((c) => c.k === ck) || CATS[1]).c);
      const ta = document.createElement('textarea');
      ta.placeholder = 'Mỗi từ khóa 1 dòng';
      ta.value = (rule.keywords || []).join('\n');
      growTa(ta);
      ta.addEventListener('input', () => growTa(ta));
      const sel = makeSelect(rule.route || cfg.def);
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'hlx-rt-del';
      del.textContent = '🗑';
      del.title = 'Xóa quy tắc';
      del.addEventListener('click', () => { row.remove(); updCounts(); updTest(); });
      row._ta = ta;
      row._sel = sel;
      row.appendChild(ta);
      row.appendChild(sel);
      row.appendChild(del);
      sec.querySelector('.hlx-rt-secbody').appendChild(row);
      sec.style.display = '';
      return row;
    };
    buildSections();
    cfg.rules.forEach((r) => addRow(r));
    updCounts();

    const qEl = box.querySelector('#hlx-rt-q');
    qEl.addEventListener('input', () => {
      const q = hlxRouteNorm(qEl.value);
      CATS.forEach((c) => {
        const d = secs[c.k];
        let vis = 0;
        d.querySelectorAll('.hlx-rt-row').forEach((row) => {
          const hit = !q || hlxRouteNorm(row._ta.value + ' ' + row._sel.value).indexOf(q) !== -1;
          row.hidden = !hit;
          if (hit) vis++;
        });
        const total = d.querySelectorAll('.hlx-rt-row').length;
        if (q) { d.open = vis > 0; d.style.display = vis > 0 ? '' : 'none'; }
        else { d.style.display = total ? '' : 'none'; d.open = c.k !== 'new'; }
      });
    });

    box.addEventListener('input', updTest);
    box.addEventListener('change', updTest);
    box.querySelector('#hlx-rt-add').addEventListener('click', () => {
      qEl.value = '';
      qEl.dispatchEvent(new Event('input'));
      secs.new.open = true;
      const row = addRow({ keywords: [], route: defSel.value }, 'new');
      row._ta.focus();
    });
    box.querySelector('#hlx-rt-reset').addEventListener('click', () => {
      if (!window.confirm('Khôi phục toàn bộ quy tắc về mặc định ban đầu? (chưa lưu cho đến khi bấm Lưu)')) return;
      buildSections();
      HLX_ROUTE_DEFAULT_RULES.rules.forEach((r) => addRow(r));
      updCounts();
      defSel.value = HLX_ROUTE_DEFAULT_RULES.def;
      updTest();
      msgEl.style.color = '#b45309';
      msgEl.textContent = 'Đã khôi phục — bấm Lưu để áp dụng.';
    });
    box.querySelector('#hlx-rt-save').addEventListener('click', () => {
      hlxRouteSave(collect());
      msgEl.style.color = '#0f9d78';
      msgEl.textContent = '✅ Đã lưu.';
      setTimeout(hlxCloseRouteDialog, 700);
    });
    box.querySelector('#hlx-rt-close').addEventListener('click', hlxCloseRouteDialog);
    box.querySelector('#hlx-rt-x').addEventListener('click', hlxCloseRouteDialog);

    const natCb = box.querySelector('#hlx-rt-nat');
    const applyNat = () => {
      const on = !natCb.checked;
      const body = box.querySelector('.hlx-rt-body');
      body.classList.toggle('hlx-dim', on);
      body.inert = on;
      ['#hlx-rt-reset', '#hlx-rt-save'].forEach((sel) => { const b = box.querySelector(sel); b.disabled = on; b.classList.toggle('hlx-dim', on); });
    };
    natCb.checked = !hlxRouteNative();
    applyNat();
    natCb.addEventListener('change', () => { hlxStoreSet(HLX_ROUTE_NATIVE_KEY, natCb.checked ? '0' : '1'); applyNat(); });
  }

  const HLX_DOSE_KEY = 'hlx_dose_rules_v1';
  const HLX_DOSE_FIELDS = [['s', 'Sáng'], ['tr', 'Trưa'], ['c', 'Chiều'], ['t', 'Tối']];
  let hlxDoseCache = null;
  let hlxDoseScanStop = false;

  function hlxDoseLoad() {
    if (hlxDoseCache) return hlxDoseCache;
    let cfg = null;
    try { const raw = hlxStoreGet(HLX_DOSE_KEY); if (raw) cfg = JSON.parse(raw); } catch (err) { cfg = null; }
    if (!cfg || !Array.isArray(cfg.drugs)) cfg = { updated: 0, drugs: [] };
    hlxDoseCache = cfg;
    return cfg;
  }
  function hlxDoseSave(cfg) {
    try { hlxDoseKeyMemo.clear(); } catch (err) {}
    try {
      let prev = null;
      try { prev = JSON.parse(hlxStoreGet(HLX_DOSE_KEY) || 'null'); } catch (err) { prev = null; }
      const sig = (d) => HLX_DOSE_FIELDS.map((f) => String(d[f[0]] == null ? '' : d[f[0]]).trim()).join('|') + '|' + (d.disc ? 1 : 0);
      const pm = new Map(((prev && prev.drugs) || []).map((d) => [hlxDoseKey(d.name), d]));
      (cfg.drugs || []).forEach((d) => {
        const pd = pm.get(hlxDoseKey(d.name));
        if (pd) d.mt = sig(pd) === sig(d) ? (d.mt || pd.mt || 0) : Date.now();
        else d.mt = d.mt || (hlxDoseHas(d) || d.disc ? Date.now() : 0);
      });
    } catch (err) {}
    hlxDoseCache = cfg;
    hlxStoreSet(HLX_DOSE_KEY, JSON.stringify(cfg));
  }
  function hlxDoseClean(raw) {
    let t = hlxRouteClean(raw);
    t = t.replace(/^[A-Za-z]*\d+[A-Za-z0-9]*\s+-\s+/, '');
    t = t.replace(/\)((\s+[\d.,]+)+)$/, ')');
    t = t.replace(/(\s-\s[^-()]+?)\s*\([^()]*\)$/, '$1');
    t = t.trim();
    if (hlxDoseGrp(raw) === 'yhct') {
      const p = t.indexOf('(');
      if (p > 0) {
        const name = t.slice(0, p).trim();
        const i = t.lastIndexOf(' - ');
        let form = i >= p ? t.slice(i + 3) : '';
        form = form.replace(/\s*\(.*$/, '').trim();
        t = form ? name + ' - ' + form : name;
      }
    }
    return t;
  }
  const hlxDoseKeyMemo = new Map();
  function hlxDoseKey(raw) {
    const r = String(raw == null ? '' : raw);
    let k = hlxDoseKeyMemo.get(r);
    if (k === undefined) {
      k = hlxRouteNorm(hlxDoseClean(raw));
      if (hlxDoseKeyMemo.size > 20000) hlxDoseKeyMemo.clear();
      hlxDoseKeyMemo.set(r, k);
    }
    return k;
  }
  function hlxDoseIsYhct(raw) {
    const t = String(raw || '');
    return /chứa\s*:|dược liệu/i.test(t) || (t.match(/;/g) || []).length >= 2 || t.length > 220;
  }
  function hlxDoseGrpKey(raw) {
    const t = hlxRouteClean(raw).replace(/^[A-Za-z]*\d+[A-Za-z0-9]*\s+-\s+/, '');
    const p = t.indexOf('(');
    return hlxRouteNorm(p > 0 ? t.slice(0, p) : t);
  }
  const HLX_DOSE_GRP_DEFAULTS = { "Tot'hema": 'tay', 'Tot\u2019hema': 'tay' };
  let hlxDoseGrpDefMap = null;
  function hlxDoseAutoGrp(raw) {
    if (!hlxDoseGrpDefMap) {
      hlxDoseGrpDefMap = {};
      Object.keys(HLX_DOSE_GRP_DEFAULTS).forEach((n) => { hlxDoseGrpDefMap[hlxDoseGrpKey(n)] = HLX_DOSE_GRP_DEFAULTS[n]; });
    }
    const d = hlxDoseGrpDefMap[hlxDoseGrpKey(raw)];
    if (d) return d;
    return hlxDoseIsYhct(raw) ? 'yhct' : 'tay';
  }
  function hlxDoseGrp(raw) {
    const g = hlxDoseLoad().grp;
    const k = g ? g[hlxDoseGrpKey(raw)] : null;
    if (k === 'tay' || k === 'yhct') return k;
    return hlxDoseAutoGrp(raw);
  }
  function hlxDosePrefs() {
    const cfg = hlxDoseLoad();
    if (!cfg.prefs) cfg.prefs = { hideYhct: true, norm: true };
    if (!cfg.prefs.show) cfg.prefs.show = cfg.prefs.hideYhct === false ? 'all' : 'tay';
    return cfg.prefs;
  }
  function hlxDoseHas(d) {
    return HLX_DOSE_FIELDS.some((f) => {
      const v = String(d[f[0]] == null ? '' : d[f[0]]).trim();
      return v !== '' && !/^0+([.,]0+)?$/.test(v);
    });
  }
  function hlxDoseLookup(name, any) {
    const n = hlxDoseKey(name);
    if (!n) return null;
    let best = null;
    hlxDoseLoad().drugs.forEach((d) => {
      if (!any && !hlxDoseHas(d)) return;
      const k = hlxDoseKey(d.name);
      if (!k) return;
      let score = 0;
      if (k === n) score = 100000;
      else if (n.indexOf(k) !== -1 || k.indexOf(n) !== -1) score = Math.min(k.length, n.length);
      if (score && (!best || score > best.score)) best = { d, score };
    });
    return best ? best.d : null;
  }
  function hlxDoseApply(name) {
    if (hlxDoseNative()) return;
    const d = hlxDoseLookup(name);
    if (!d) return;

    const run = () => {
      HLX_DOSE_FIELDS.forEach((f) => {
        const el = hlxQ('input[formcontrolname="quantity_unit_' + f[0] + '"]');
        if (!el || el === document.activeElement) return;
        const want = String(d[f[0]] == null || String(d[f[0]]).trim() === '' ? '0' : d[f[0]]).trim();
        if (el.value !== want) setNativeValue(el, want);
      });
    };
    run();
    setTimeout(run, 500);
    setTimeout(run, 1200);
  }

  const hlxDoseSleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function hlxDoseReadItems(dd) {
    const out = [];
    dd.querySelectorAll('.menu .item').forEach((it) => {
      if (it.classList.contains('message')) return;
      const t = hlxRouteClean(it.textContent);
      if (t && !/^(không tìm thấy|no results)/i.test(t)) out.push(t);
    });
    return out;
  }
  async function hlxDoseQuery(input, dd, q) {
    setNativeValue(input, q);
    ['keydown', 'keyup'].forEach((tp) =>
      input.dispatchEvent(new KeyboardEvent(tp, { key: q ? q.slice(-1) : 'Backspace', bubbles: true }))
    );
    await hlxDoseSleep(450);
    let last = -1, same = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < 3000 && same < 2) {
      const menu = dd.querySelector('.menu');
      if (menu) menu.scrollTop = menu.scrollHeight;
      await hlxDoseSleep(200);
      const n = hlxDoseReadItems(dd).length;
      if (n === last) same++; else { same = 0; last = n; }
    }
    return hlxDoseReadItems(dd);
  }
  async function hlxDoseCloseDropdown(input, dd) {
    try {
      setNativeValue(input, '');
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true }));
      input.blur();
      document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      document.body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    } catch (err) {}
    await hlxDoseSleep(250);
    try {
      const menus = dd.querySelectorAll('.menu');
      const still = Array.prototype.some.call(menus, (m) => m.offsetParent !== null);
      if (still || dd.classList.contains('active') || dd.classList.contains('visible')) {
        if (!document.getElementById('hlx-ds-hide-css')) {
          const st = document.createElement('style');
          st.id = 'hlx-ds-hide-css';
          st.textContent = '.hlx-ds-hide { display: none !important; }';
          document.head.appendChild(st);
        }
        dd.classList.remove('active', 'visible');
        menus.forEach((m) => { m.classList.remove('visible', 'transition', 'animating'); m.classList.add('hlx-ds-hide'); });
        setTimeout(() => menus.forEach((m) => m.classList.remove('hlx-ds-hide')), 600);
      }
    } catch (err) {}
  }
  async function hlxDoseScan(progress) {
    const input = hlxQ(PHARMACY_SEARCH_SELECTOR);
    if (!input) return { error: 'Không thấy ô "Thuốc". Hãy mở tab Đơn thuốc rồi bấm lại.' };
    const dd = input.closest('.ui.dropdown') || input.parentElement;
    const found = new Map();
    const add = (arr) => arr.forEach((t) => { const k = hlxRouteNorm(t); if (!found.has(k)) found.set(k, t); });
    const prevActive = document.activeElement;
    hlxDoseScanStop = false;
    try {
      input.focus();
      dd.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      dd.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      progress('Đang đọc danh sách...');
      add(await hlxDoseQuery(input, dd, ''));
      const first = found.size;
      const keys = 'abcdefghijklmnopqrstuvwxyz0123456789'.split('');
      for (let i = 0; i < keys.length && !hlxDoseScanStop; i++) {
        progress('Đang quét "' + keys[i] + '" (' + (i + 1) + '/' + keys.length + ') — ' + found.size + ' thuốc');
        add(await hlxDoseQuery(input, dd, keys[i]));
      }
      await hlxDoseQuery(input, dd, '');
    } finally {
      await hlxDoseCloseDropdown(input, dd);
      try { if (prevActive && prevActive.focus && document.contains(prevActive)) prevActive.focus(); } catch (err) {}
    }
    return { list: Array.from(found.values()), stopped: hlxDoseScanStop };
  }

  function hlxDoseEnsureCss() {
    if (document.getElementById('hlx-ds-css')) return;
    const st = document.createElement('style');
    st.id = 'hlx-ds-css';
    st.textContent = `
      .hlx-ds-overlay { position: fixed; inset: 0; background: rgba(15,23,42,.5); z-index: 999998; }
      .hlx-ds-box { position: fixed; top: 50%; left: 50%; transform: translate(-50%,-50%); width: 1200px; max-width: 96vw;
        height: 88vh; display: flex; flex-direction: column; background: #fff; border-radius: 16px; overflow: hidden;
        z-index: 999999; box-shadow: 0 24px 64px rgba(15,23,42,.4); color: #0f172a; font-size: 14px;
        border: 2px solid #3b82f6; font-family: -apple-system,Segoe UI,Roboto,Arial,sans-serif; }
      .hlx-ds-head { background: linear-gradient(135deg,#3b6fd4,#7b4fb8); color: #fff; padding: 16px 22px; display: flex;
        align-items: center; justify-content: space-between; font-weight: 800; font-size: 19px; }
      .hlx-ds-table .hlx-ds-dc { cursor: default !important; user-select: none; }
      .hlx-ds-table .hlx-ds-dc input { cursor: pointer !important; }
      .hlx-ds-x { cursor: pointer; font-size: 20px; padding: 0 4px; }
      .hlx-ds-bar { display: flex; align-items: center; gap: 14px; padding: 16px 22px 12px; flex-wrap: wrap; }
      .hlx-ds-search { flex: 0 0 300px; height: 40px; box-sizing: border-box; padding: 0 12px; border: 1.5px solid #cbd5e1;
        border-radius: 8px; font-size: 14px; }
      .hlx-ds-search:focus { outline: none; border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59,130,246,.2); }
      .hlx-ds-stat { color: #0f172a; font-size: 14px; font-weight: 500; }
      .hlx-ds-stat b { color: #2563eb; }
      .hlx-ds-upd { margin-left: auto; background: #2d8fdd; color: #fff; border: none; border-radius: 6px; padding: 10px 16px;
        font-weight: 700; font-size: 13px; cursor: pointer; }
      .hlx-ds-upd:hover { background: #1f7ac4; }
      .hlx-ds-upd:disabled { opacity: .6; cursor: default; }
      .hlx-ds-msg { padding: 0 22px 8px; min-height: 18px; font-size: 12.5px; font-weight: 600; color: #0f766e; }
      .hlx-ds-wrap { flex: 1 1 auto; overflow-y: auto; margin: 0 22px; border-top: 1px solid #e2e8f0; }
      .hlx-ds-table { width: 100%; border-collapse: collapse; }
      .hlx-ds-table th { position: sticky; top: 0; background: #f1f5f9; z-index: 1; text-align: center; font-size: var(--fs,14px); color: #000; font-weight: 800;
        padding: 11px 8px; border-bottom: 2px solid #3b82f6; }
      .hlx-ds-table th:first-child, .hlx-ds-table td:first-child { text-align: left; padding-left: 8px; }
      .hlx-ds-table td { color: #000; font-size: var(--fs,14px); padding: var(--py,9px) 8px; border-bottom: 1px solid #eef1f5; text-align: center; }
      .hlx-ds-table tr.has td { background: #eaf7ee; }
      .hlx-ds-table tr.edit td { background: #fff8e1; }
      .hlx-ds-in { width: var(--iw,62px); height: var(--ih,36px); box-sizing: border-box; text-align: center; font-size: var(--fs,14px); border: 1.5px solid #cbd5e1;
        border-radius: 7px; background: #fff; }
      .hlx-ds-in { color: #000 !important; -webkit-text-fill-color: #000 !important; opacity: 1 !important; font-weight: 700; border-color: #94a3b8 !important; }
      .hlx-ds-in::placeholder { color: #475569 !important; opacity: 1 !important; -webkit-text-fill-color: #475569 !important; }
      .hlx-ds-in:disabled { background: #f1f5f9; }
      .hlx-ds-search { color: #000 !important; border-color: #94a3b8 !important; }
      .hlx-ds-search::placeholder { color: #475569; opacity: 1; }
      .hlx-ds-in:not(:disabled):focus { outline: none; border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59,130,246,.2); }
      .hlx-ds-act { min-width: 118px; white-space: nowrap; border: none; border-radius: 6px; padding: var(--ap,9px) 14px; font-weight: 800; font-size: calc(var(--fs,14px) - 2px);
        letter-spacing: .3px; cursor: pointer; background: #2d8fdd; color: #fff; text-transform: uppercase; }
      .hlx-ds-act.save { background: #16a34a; }
      .hlx-ds-tg { border: 1.5px solid #94a3b8; background: #fff; color: #0f172a; border-radius: 6px; padding: 9px 12px;
        font-weight: 700; font-size: 12.5px; cursor: pointer; }
      .hlx-ds-tg.on { background: #eaf2ff; border-color: #3b82f6; color: #1d4ed8; }
      .hlx-ds-stat { flex: 1 1 100%; }
      .hlx-ds-empty { padding: 30px; text-align: center; color: #0f172a; }
      .hlx-ds-xls { background: #16a34a; color: #fff; border: none; border-radius: 8px; padding: 11px 18px; font-weight: 700; cursor: pointer; }
      .hlx-ds-xls:hover { background: #15803d; }
      .hlx-ds-foot-l { display: flex; gap: 10px; }
      .hlx-ds-bar2 { display: flex; align-items: center; gap: 22px; padding: 0 22px 8px; flex-wrap: wrap; color: #0f172a; font-weight: 700; font-size: 13.5px; }
      .hlx-ds-bar2 label, .hlx-ds-fsw { display: inline-flex; align-items: center; gap: 8px; }
      .hlx-ds-grp { height: var(--ih,36px); font-size: var(--fs,14px) !important; }
      .hlx-ds-sort { height: 36px; border: 1.5px solid #94a3b8; border-radius: 7px; background: #fff; color: #000 !important; font-size: 13.5px; padding: 0 8px; font-weight: 600; }
      .hlx-ds-fsr { width: 150px; accent-color: #2563eb; cursor: pointer; }
      .hlx-ds-fsv { min-width: 40px; text-align: center; color: #1d4ed8; }
      .hlx-ds-fsb { border: 1.5px solid #94a3b8; background: #fff; color: #0f172a; border-radius: 6px; width: 32px; height: 30px; font-weight: 800; cursor: pointer; }
      .hlx-ds-fsb:hover { background: #eaf2ff; }
      .hlx-ds-hint { font-weight: 500; color: #334155; font-size: 12.5px; }
      .hlx-ds-table tr.new td { background: #fff4c2; }
      .hlx-ds-badge { display: inline-block; margin-left: 8px; padding: 1px 7px; border-radius: 10px; background: #f59e0b; color: #000; font-size: 11px; font-weight: 800; vertical-align: middle; }
      .hlx-ds-foot { padding: 14px 22px; display: flex; justify-content: space-between; align-items: center; }
      .hlx-ds-clear { background: #e5473b; color: #fff; border: none; border-radius: 8px; padding: 11px 18px; font-weight: 700; cursor: pointer; }
      .hlx-ds-close { background: #475569; color: #fff; border: none; border-radius: 8px; padding: 11px 26px; font-weight: 700; cursor: pointer; }
    ` + HLX_NATIVE_CSS;
    document.head.appendChild(st);
  }
  function hlxCloseDoseDialog() {
    hlxDoseScanStop = true;
    ['hlx-ds-overlay', 'hlx-ds-box'].forEach((id) => { const el = document.getElementById(id); if (el) { hlxKeepDrop(el); el.remove(); } });
    document.removeEventListener('keydown', hlxDoseDialogEsc, true);
  }
  function hlxDoseDialogEsc(e) {
    if (!e.isTrusted) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hlxCloseDoseDialog(); }
  }
  function hlxOpenDoseDialog() {
    hlxDoseEnsureCss();
    hlxCloseDoseDialog();
    const overlay = document.createElement('div');
    overlay.id = 'hlx-ds-overlay';
    overlay.className = 'hlx-ds-overlay';
    const box = document.createElement('div');
    box.id = 'hlx-ds-box';
    box.className = 'hlx-ds-box';
    box.innerHTML =
      '<div class="hlx-ds-head"><span>📋 Liều dùng tự động</span><span class="hlx-ds-x" id="hlx-ds-x">✕</span></div>' +
      HLX_NATIVE_HTML('hlx-ds-nat', 'Bật: dùng liều đã cài bên dưới (script tự điền Sáng/Trưa/Chiều/Tối, Cách dùng, Ghi chú). Tắt: dùng mặc định của máy, script không can thiệp.') +
      '<div class="hlx-ds-bar"><input class="hlx-ds-search" id="hlx-ds-q" placeholder="Tìm tên thuốc...">' +
      '<label class="hlx-ds-showl">Hiển thị thuốc: <select class="hlx-ds-sort" id="hlx-ds-show">' +
      '<option value="all">Tất cả</option><option value="tay">Thuốc Tây Y</option><option value="yhct">Thuốc YHCT</option></select></label>' +
      '<button type="button" class="hlx-ds-tg" id="hlx-ds-norm"></button>' +
      '<button type="button" class="hlx-ds-upd" id="hlx-ds-upd">⟳ Cập nhật danh sách thuốc</button>' +
      '<span class="hlx-ds-stat" id="hlx-ds-stat"></span></div>' +
      '<div class="hlx-ds-bar2">' +
      '<label>Sắp xếp: <select class="hlx-ds-sort" id="hlx-ds-sort">' +
      '<option value="abc">Tên A → Z (mặc định)</option><option value="zba">Tên Z → A</option>' +
      '<option value="newest">Mới thêm nhất trước</option><option value="oldest">Cũ nhất trước</option>' +
      '<option value="dose">Đã cài liều trước</option><option value="nodose">Chưa cài liều trước</option></select></label>' +
      '<span class="hlx-ds-fsw">Cỡ chữ: <button type="button" class="hlx-ds-fsb" id="hlx-ds-fsm">A−</button>' +
      '<input type="range" class="hlx-ds-fsr" id="hlx-ds-fsr" min="10" max="20" step="1">' +
      '<button type="button" class="hlx-ds-fsb" id="hlx-ds-fsp">A+</button><span class="hlx-ds-fsv" id="hlx-ds-fsv"></span></span>' +
      '<span class="hlx-ds-hint">Thuốc mới dò được luôn nằm đầu danh sách.</span></div>' +
      '<div class="hlx-ds-msg" id="hlx-ds-msg"></div>' +
      '<div class="hlx-ds-wrap"><table class="hlx-ds-table"><thead><tr><th>Tên thuốc</th><th>Nhóm</th>' +
      HLX_DOSE_FIELDS.map((f) => '<th>' + f[1] + '</th>').join('') +
      '<th title="Thuốc ống/gói dùng 1 lần: phần dư trong ngày bỏ đi, không dùng sang ngày sau. Tổng S.Lg = Số ngày × làm tròn lên (liều 1 ngày)">Bỏ phần dư</th><th>Hành động</th></tr></thead><tbody id="hlx-ds-body"></tbody></table></div>' +
      '<div class="hlx-ds-foot"><div class="hlx-ds-foot-l"><button type="button" class="hlx-ds-clear" id="hlx-ds-clear">🗑 Xóa toàn bộ liều đã cài</button>' +
      '<button type="button" class="hlx-ds-xls" id="hlx-ds-xls">📥 Xuất danh sách thuốc (Excel)</button></div>' +
      '<button type="button" class="hlx-ds-close" id="hlx-ds-close">Đóng</button></div>';
    document.body.appendChild(overlay);
    document.body.appendChild(box);
    hlxKeepAdd(overlay, hlxDoseEnsureCss);
    hlxKeepAdd(box, hlxDoseEnsureCss);
    document.addEventListener('keydown', hlxDoseDialogEsc, true);
    overlay.addEventListener('mousedown', hlxCloseDoseDialog);

    const body = box.querySelector('#hlx-ds-body');
    const qEl = box.querySelector('#hlx-ds-q');
    const msg = box.querySelector('#hlx-ds-msg');
    const stat = box.querySelector('#hlx-ds-stat');
    const updBtn = box.querySelector('#hlx-ds-upd');
    const showEl = box.querySelector('#hlx-ds-show');
    const normBtn = box.querySelector('#hlx-ds-norm');

    let lastRows = [];
    const fmtAge = (ts) => (ts ? new Date(ts).toLocaleString('vi-VN') : 'chưa cập nhật');
    function render() {
      const cfg = hlxDoseLoad();
      const pf = hlxDosePrefs();
      const q = hlxRouteNorm(qEl.value);
      const yhctAll = cfg.drugs.filter((d) => hlxDoseGrp(d.name) === 'yhct');
      const rows = cfg.drugs.filter(
        (d) => (pf.show === 'all' || (pf.show === 'yhct') === (hlxDoseGrp(d.name) === 'yhct')) &&
          (!q || hlxRouteNorm(d.name).indexOf(q) !== -1 || hlxDoseKey(d.name).indexOf(q) !== -1)
      );
      const cmpName = (a, b) => hlxDoseClean(a.name).localeCompare(hlxDoseClean(b.name), 'vi');
      const mode = hlxDosePrefs().sort || 'abc';
      const cmp = {
        abc: cmpName,
        zba: (a, b) => cmpName(b, a),
        newest: (a, b) => (b.added || 0) - (a.added || 0) || cmpName(a, b),
        oldest: (a, b) => (a.added || 0) - (b.added || 0) || cmpName(a, b),
        dose: (a, b) => (hlxDoseHas(b) ? 1 : 0) - (hlxDoseHas(a) ? 1 : 0) || cmpName(a, b),
        nodose: (a, b) => (hlxDoseHas(a) ? 1 : 0) - (hlxDoseHas(b) ? 1 : 0) || cmpName(a, b),
      }[mode] || cmpName;
      rows.sort((a, b) => (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0) || cmp(a, b));
      lastRows = rows;
      const withDose = cfg.drugs.filter(hlxDoseHas).length;
      const nNew = cfg.drugs.filter((d) => d.isNew).length;
      showEl.value = pf.show;
      showEl.options[1].textContent = 'Thuốc Tây Y (' + (cfg.drugs.length - yhctAll.length) + ')';
      showEl.options[2].textContent = 'Thuốc YHCT (' + yhctAll.length + ')';
      normBtn.textContent = pf.norm ? '✔ Chuẩn hóa tên thuốc: BẬT' : '✖ Chuẩn hóa tên thuốc: TẮT';
      normBtn.classList.toggle('on', pf.norm);
      stat.innerHTML = 'Tổng: <b>' + cfg.drugs.length + '</b> | Hiển thị: <b>' + rows.length + '</b> | Thuốc mới: <b style="color:#16a34a">' + nNew +
        '</b> | Thuốc cũ: <b>' + (cfg.drugs.length - nNew) + '</b> | Đã cài liều: <b>' + withDose + '</b> | Cập nhật: ' + fmtAge(cfg.updated);
      body.textContent = '';
      if (!rows.length) {
        const tr = document.createElement('tr');
        tr.innerHTML = '<td colspan="8" class="hlx-ds-empty">' +
          (cfg.drugs.length ? 'Không có thuốc phù hợp.' : 'Chưa có danh sách. Mở tab Đơn thuốc rồi bấm "Cập nhật danh sách thuốc".') + '</td>';
        body.appendChild(tr);
        return;
      }
      const frag = document.createDocumentFragment();
      rows.forEach((d) => {
        const tr = document.createElement('tr');
        const tdN = document.createElement('td');
        tdN.textContent = hlxDosePrefs().norm ? hlxDoseClean(d.name) : d.name;
        tdN.title = d.name;
        if (d.isNew) { const bd = document.createElement('span'); bd.className = 'hlx-ds-badge'; bd.textContent = 'MỚI'; tdN.appendChild(bd); }
        tr.appendChild(tdN);
        const tdG = document.createElement('td');
        const gSel = document.createElement('select');
        gSel.className = 'hlx-ds-sort hlx-ds-grp';
        gSel.innerHTML = '<option value="tay">Tây Y</option><option value="yhct">YHCT</option>';
        gSel.value = hlxDoseGrp(d.name);
        gSel.title = 'Phân loại nhóm thuốc (chọn lại nếu máy nhận diện sai)';
        gSel.addEventListener('change', () => {
          const c = hlxDoseLoad();
          if (!c.grp) c.grp = {};
          const k = hlxDoseGrpKey(d.name);
          if (hlxDoseAutoGrp(d.name) === gSel.value) delete c.grp[k]; else c.grp[k] = gSel.value;
          hlxDoseSave(c);
          render();
        });
        tdG.appendChild(gSel);
        tr.appendChild(tdG);
        const inputs = {};
        HLX_DOSE_FIELDS.forEach((f) => {
          const td = document.createElement('td');
          const inp = document.createElement('input');
          inp.className = 'hlx-ds-in';
          inp.disabled = true;
          inp.value = d[f[0]] == null ? '' : d[f[0]];
          inp.placeholder = '0';
          inputs[f[0]] = inp;
          td.appendChild(inp);
          tr.appendChild(td);
        });
        const tdD = document.createElement('td');
        tdD.style.textAlign = 'center';
        tdD.className = 'hlx-ds-dc';
        const discCb = document.createElement('input');
        discCb.type = 'checkbox';
        discCb.checked = !!d.disc;
        discCb.disabled = true;
        discCb.style.cssText = 'width:18px;height:18px;cursor:pointer;accent-color:#2563eb';
        discCb.title = 'Ví dụ ống Desloratadin: 0.5 ống/ngày × 5 ngày = 5 ống (không phải 2.5)';
        tdD.appendChild(discCb);
        tr.appendChild(tdD);
        const tdA = document.createElement('td');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hlx-ds-act';
        btn.textContent = 'Chỉnh sửa';
        let editing = false;
        const refreshCls = () => { tr.className = editing ? 'edit' : d.isNew ? 'new' : hlxDoseHas(d) ? 'has' : ''; };
        refreshCls();
        btn.addEventListener('click', () => {
          if (!editing) {
            editing = true;
            HLX_DOSE_FIELDS.forEach((f) => { inputs[f[0]].disabled = false; });
            discCb.disabled = false;
            btn.textContent = 'Lưu';
            btn.classList.add('save');
            inputs.s.focus();
            inputs.s.select();
          } else {
            HLX_DOSE_FIELDS.forEach((f) => {
              d[f[0]] = inputs[f[0]].value.trim().replace(',', '.');
              inputs[f[0]].value = d[f[0]];
              inputs[f[0]].disabled = true;
            });
            d.disc = discCb.checked;
            discCb.disabled = true;
            editing = false;
            btn.textContent = 'Chỉnh sửa';
            btn.classList.remove('save');
            hlxDoseSave(hlxDoseLoad());
            refreshCls();
            stat.innerHTML = stat.innerHTML.replace(/Đã cài liều: <b>\d+<\/b>/, 'Đã cài liều: <b>' + hlxDoseLoad().drugs.filter(hlxDoseHas).length + '</b>');
          }
          refreshCls();
        });
        tr.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && editing) { e.preventDefault(); btn.click(); }
        });
        tdA.appendChild(btn);
        tr.appendChild(tdA);
        frag.appendChild(tr);
      });
      body.appendChild(frag);
    }

    let t = null;
    qEl.addEventListener('input', () => { clearTimeout(t); t = setTimeout(render, 120); });
    showEl.addEventListener('change', () => { const pf = hlxDosePrefs(); pf.show = showEl.value; pf.hideYhct = pf.show !== 'all'; hlxDoseSave(hlxDoseLoad()); render(); });
    normBtn.addEventListener('click', () => { const pf = hlxDosePrefs(); pf.norm = !pf.norm; hlxDoseSave(hlxDoseLoad()); render(); });
    box.querySelector('#hlx-ds-close').addEventListener('click', hlxCloseDoseDialog);
    box.querySelector('#hlx-ds-x').addEventListener('click', hlxCloseDoseDialog);
    box.querySelector('#hlx-ds-clear').addEventListener('click', () => {
      if (!confirm('Xóa liều đã cài của tất cả thuốc? (danh sách thuốc vẫn giữ)')) return;
      const cfg = hlxDoseLoad();
      cfg.drugs.forEach((d) => { HLX_DOSE_FIELDS.forEach((f) => { d[f[0]] = ''; }); });
      hlxDoseSave(cfg);
      render();
    });
    const sortEl = box.querySelector('#hlx-ds-sort');
    const fsR = box.querySelector('#hlx-ds-fsr');
    const fsV = box.querySelector('#hlx-ds-fsv');
    const applyFs = () => {
      const pf = hlxDosePrefs();
      const fs = Math.max(10, Math.min(20, Number(pf.fs) || 14));
      const py = Math.max(2, Math.min(12, Math.round((fs - 9) * 1.6)));
      box.style.setProperty('--fs', fs + 'px');
      box.style.setProperty('--py', py + 'px');
      box.style.setProperty('--ih', Math.round(fs * 2.2) + 'px');
      box.style.setProperty('--iw', Math.round(fs * 3.6 + 14) + 'px');
      box.style.setProperty('--ap', Math.max(3, Math.round(py * 0.9)) + 'px');
      fsR.value = fs;
      fsV.textContent = fs + 'px';
    };
    const setFs = (v) => { hlxDosePrefs().fs = Math.max(10, Math.min(20, v)); hlxDoseSave(hlxDoseLoad()); applyFs(); };
    sortEl.value = hlxDosePrefs().sort || 'abc';
    sortEl.addEventListener('change', () => { hlxDosePrefs().sort = sortEl.value; hlxDoseSave(hlxDoseLoad()); render(); });
    fsR.addEventListener('input', () => setFs(Number(fsR.value)));
    box.querySelector('#hlx-ds-fsm').addEventListener('click', () => setFs((Number(hlxDosePrefs().fs) || 14) - 1));
    box.querySelector('#hlx-ds-fsp').addEventListener('click', () => setFs((Number(hlxDosePrefs().fs) || 14) + 1));
    applyFs();

    box.querySelector('#hlx-ds-xls').addEventListener('click', () => {
      if (!lastRows.length) { msg.style.color = '#dc2626'; msg.textContent = 'Chưa có danh sách thuốc để xuất. Hãy bấm "Cập nhật danh sách thuốc" trước.'; return; }
      const rt = hlxRouteLoad();
      const rows = lastRows.map((d, i) => {
        const r = hlxRouteResolve(d.name, rt);
        const kind = d.isNew ? 'new' : hlxDoseHas(d) ? 'has' : '';
        return { kind, v: [i + 1, hlxDoseClean(d.name), d.name, d.s || '', d.tr || '', d.c || '', d.t || '',
          r.route || '(mặc định của máy)', r.kw ? 'Từ khóa: ' + r.kw : (r.guess ? 'Đoán theo dạng bào chế' : (r.webDefault ? 'Để mặc định của máy' : 'Mặc định')),
          d.isNew ? 'Thuốc mới' : hlxDoseHas(d) ? 'Đã cài liều' : 'Chưa cài liều'] };
      });
      const p = (n) => String(n).padStart(2, '0');
      const dt = new Date();
      const fn = 'Danh_sach_thuoc_' + dt.getFullYear() + p(dt.getMonth() + 1) + p(dt.getDate()) + '_' + p(dt.getHours()) + p(dt.getMinutes()) + '.xlsx';
      const sortName = { abc: 'Tên A → Z', zba: 'Tên Z → A', newest: 'Mới thêm nhất trước', oldest: 'Cũ nhất trước', dose: 'Đã cài liều trước', nodose: 'Chưa cài liều trước' }[hlxDosePrefs().sort || 'abc'];
      const nDose = rows.filter((r) => r.kind === 'has').length;
      const nNew = rows.filter((r) => r.kind === 'new').length;
      hlxDownloadBlob(hlxXlsxBlob({
        sheetName: 'Danh sách thuốc',
        title: 'DANH SÁCH THUỐC & LIỀU DÙNG TỰ ĐỘNG',
        subtitle: 'Xuất lúc ' + p(dt.getHours()) + ':' + p(dt.getMinutes()) + ' ngày ' + p(dt.getDate()) + '/' + p(dt.getMonth() + 1) + '/' + dt.getFullYear() +
          '   |   Tổng: ' + rows.length + ' thuốc   |   Đã cài liều: ' + nDose + '   |   Thuốc mới: ' + nNew + '   |   Sắp xếp: ' + sortName,
        legend: 'Chú thích màu:  xanh lá = đã cài liều   |   vàng = thuốc mới dò được   |   Sáng / Trưa / Chiều / Tối là số viên mỗi lần uống',
        header: ['STT', 'Tên thuốc (chuẩn hóa)', 'Tên đầy đủ (HIS)', 'Sáng', 'Trưa', 'Chiều', 'Tối', 'Cách dùng tự chọn (Đ.Dùng)', 'Nguồn quy tắc', 'Trạng thái'],
        rows, widths: [7, 46, 62, 9, 9, 9, 9, 24, 30, 16], center: [0, 3, 4, 5, 6, 7, 9],
      }), fn);
      msg.style.color = '#0f766e';
      msg.textContent = '✅ Đã xuất ' + rows.length + ' thuốc → ' + fn;
    });

    const natCb = box.querySelector('#hlx-ds-nat');
    const applyNat = () => {
      const on = !natCb.checked;
      ['.hlx-ds-bar', '.hlx-ds-bar2', '.hlx-ds-msg', '.hlx-ds-wrap', '#hlx-ds-clear'].forEach((sel) => {
        const el = box.querySelector(sel); el.classList.toggle('hlx-dim', on); el.inert = on;
      });
    };
    natCb.checked = !hlxDoseNative();
    applyNat();
    natCb.addEventListener('change', () => { hlxStoreSet(HLX_DOSE_NATIVE_KEY, natCb.checked ? '0' : '1'); applyNat(); });

    updBtn.addEventListener('click', async () => {
      if (updBtn.dataset.busy) { hlxDoseScanStop = true; msg.textContent = 'Đang dừng...'; return; }
      updBtn.dataset.busy = '1';
      updBtn.textContent = '■ Dừng';
      msg.style.color = '#0f766e';
      const res = await hlxDoseScan((m) => { if (document.getElementById('hlx-ds-msg')) msg.textContent = m; });
      delete updBtn.dataset.busy;
      updBtn.textContent = '⟳ Cập nhật danh sách thuốc';
      if (!document.getElementById('hlx-ds-box')) return;
      if (res.error) { msg.style.color = '#dc2626'; msg.textContent = res.error; return; }
      if (!res.list.length) { msg.style.color = '#dc2626'; msg.textContent = 'Không đọc được thuốc nào từ ô "Thuốc".'; return; }
      const cfg = hlxDoseLoad();
      const hadList = cfg.drugs.length > 0;
      const old = new Map(cfg.drugs.map((d) => [hlxDoseKey(d.name), d]));
      const seen = new Set();
      const nd = [];
      res.list.forEach((name) => {
        const k = hlxDoseKey(name);
        if (seen.has(k)) return;
        seen.add(k);
        const o = old.get(k);
        nd.push(o ? { name, s: o.s || '', tr: o.tr || '', c: o.c || '', t: o.t || '', disc: !!o.disc, isNew: false, added: o.added || 0 }
          : { name, s: '', tr: '', c: '', t: '', isNew: hadList, added: Date.now() });
      });
      cfg.drugs.forEach((d) => { if ((hlxDoseHas(d) || d.disc) && !seen.has(hlxDoseKey(d.name))) nd.push(Object.assign({}, d, { isNew: false })); });
      nd.sort((a, b) => hlxDoseClean(a.name).localeCompare(hlxDoseClean(b.name), 'vi'));
      const added = nd.filter((d) => d.isNew).length;
      hlxDoseSave({ updated: Date.now(), drugs: nd, prefs: hlxDosePrefs(), grp: hlxDoseLoad().grp || {} });
      msg.style.color = '#0f766e';
      const dup = res.list.length - seen.size;
      msg.textContent = '✅ Đã cập nhật: ' + nd.length + ' thuốc (' + added + ' thuốc mới)' + (dup > 0 ? ' — đọc được ' + res.list.length + ' dòng, ' + dup + ' dòng trùng tên đã gộp' : '') + (res.stopped ? ' — quét chưa đủ vì đã dừng.' : '.');
      render();
    });
    render();
  }

  let hlxKeepList = [];
  let hlxKeepTimer = null;
  function hlxKeepTick() {
    hlxKeepList.forEach((k) => {
      try {
        if (k.cssFn) k.cssFn();
        if (!k.el.isConnected && document.body) document.body.appendChild(k.el);
      } catch (err) {}
    });
  }
  function hlxKeepAdd(el, cssFn) {
    hlxKeepList.push({ el, cssFn });
    if (!hlxKeepTimer) hlxKeepTimer = setInterval(hlxKeepTick, 100);
  }
  function hlxKeepDrop(el) {
    hlxKeepList = hlxKeepList.filter((k) => k.el !== el);
    if (!hlxKeepList.length && hlxKeepTimer) { clearInterval(hlxKeepTimer); hlxKeepTimer = null; }
  }

  const HLX_ICD_KEY = 'hlx_icd_names_v1';
  const HLX_ICD_DEFAULTS = {
    'I20.8': 'Cơn đau thắt ngực ổn định chưa được kiểm soát đầy đủ với các điều trị khác',
    'I25.9': 'Bệnh tim thiếu máu cục bộ mạn tính, chưa được kiểm soát đầy đủ với các điều trị khác',
  };
  let hlxIcdCache = null;
  function hlxIcdLoad() {
    if (hlxIcdCache) return hlxIcdCache;
    let cfg = null;
    try { const raw = hlxStoreGet(HLX_ICD_KEY); if (raw) cfg = JSON.parse(raw); } catch (err) { cfg = null; }
    if (!cfg || typeof cfg.map !== 'object' || !cfg.map) cfg = { on: true, map: Object.assign({}, HLX_ICD_DEFAULTS) };
    Object.keys(HLX_ICD_DEFAULTS).forEach((c) => { if (!cfg.map[c]) cfg.map[c] = HLX_ICD_DEFAULTS[c]; });
    hlxIcdCache = cfg;
    return cfg;
  }
  function hlxIcdSave(cfg) {
    hlxIcdCache = cfg;
    hlxStoreSet(HLX_ICD_KEY, JSON.stringify(cfg));
  }
  function hlxIcdSetInput(inp, val) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(inp, val);
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const hlxIcdRowState = new WeakMap();
  function hlxIcdTick() {
    if (document.hidden) return;
    const sel = document.querySelector('app-icd-selector');
    if (!sel) return;
    if (!hlxFeatOn('icdname')) return;
    const cfg = hlxIcdLoad();
    const now = Date.now();
    sel.querySelectorAll('tbody tr').forEach((tr) => {
      const valEl = tr.querySelector('.ng-value');
      const inp = tr.querySelector('input.abccc');
      if (!inp) return;
      const m = valEl ? (valEl.textContent || '').trim().match(/^[A-Za-z]\d{2}(?:\.[A-Za-z0-9]+)?/) : null;
      const code = m ? m[0].toUpperCase() : '';
      let st = hlxIcdRowState.get(tr);
      if (!st) {
        st = { code, pending: false, until: 0, target: '' };
        hlxIcdRowState.set(tr, st);
        return;
      }
      if (code !== st.code) {
        st.code = code;
        st.pending = !!code;
        st.until = 0;
      }
      if (!cfg.on || !code || inp.disabled || inp.readOnly) return;
      const target = cfg.map[code];
      if (!target) { st.pending = false; return; }
      if (st.pending) {
        if (inp.value && inp.value !== target) {
          hlxIcdSetInput(inp, target);
          st.pending = false;
          st.target = target;
          st.until = now + 2500;
        }
      } else if (st.until > now && st.target === target && inp.value !== target && document.activeElement !== inp) {
        hlxIcdSetInput(inp, target);
      }
    });
  }
  setInterval(hlxIcdTick, 300);

  function hlxIcdEnsureCss() {
    if (document.getElementById('hlx-icd-css')) return;
    const st = document.createElement('style');
    st.id = 'hlx-icd-css';
    st.textContent = `
      .hlx-icd-overlay { position: fixed; inset: 0; background: rgba(15,23,42,.5); z-index: 999998; }
      .hlx-icd-box { position: fixed; top: 50%; left: 50%; transform: translate(-50%,-50%); width: 900px; max-width: 96vw; max-height: 86vh;
        display: flex; flex-direction: column; background: #fff; border-radius: 16px; overflow: hidden; z-index: 999999;
        box-shadow: 0 24px 64px rgba(15,23,42,.4); color: #0f172a; font-size: 14px; font-family: inherit; }
      .hlx-icd-head { display: flex; justify-content: space-between; align-items: center; padding: 16px 22px; color: #fff; font-weight: 800; font-size: 18px;
        background: linear-gradient(90deg,#3b5bdb,#7048c8); }
      .hlx-icd-x { cursor: pointer; font-size: 20px; }
      .hlx-icd-tip { padding: 12px 22px 4px; font-size: 13px; color: #334155; }
      .hlx-icd-on { padding: 6px 22px 10px; font-weight: 700; display: flex; align-items: center; gap: 8px; cursor: pointer; }
      .hlx-icd-on input { position: absolute; opacity: 0; pointer-events: none; }
      .hlx-icd-sw { position: relative; width: 46px; height: 26px; border-radius: 13px; background: #94a3b8; transition: background .15s; flex: 0 0 auto; }
      .hlx-icd-sw::after { content: ''; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; transition: left .15s; box-shadow: 0 1px 3px rgba(0,0,0,.3); }
      .hlx-icd-on input:checked + .hlx-icd-sw { background: #16a34a; }
      .hlx-icd-on input:checked + .hlx-icd-sw::after { left: 23px; }
      .hlx-icd-cf-ov { position: fixed; inset: 0; background: rgba(15,23,42,.55); z-index: 1000000; }
      .hlx-icd-cf { position: fixed; top: 50%; left: 50%; transform: translate(-50%,-50%); width: 420px; max-width: 92vw; background: #fff; border-radius: 14px;
        z-index: 1000001; padding: 24px; box-shadow: 0 24px 64px rgba(15,23,42,.45); color: #0f172a; font-size: 15px; text-align: center; font-family: inherit; }
      .hlx-icd-cf-t { font-weight: 800; font-size: 17px; margin-bottom: 8px; }
      .hlx-icd-cf-b { display: flex; gap: 10px; justify-content: center; margin-top: 18px; }
      .hlx-icd-cf-b button { border: none; border-radius: 8px; padding: 10px 24px; font-weight: 700; font-size: 14px; cursor: pointer; color: #fff; }
      .hlx-icd-cf-y { background: #16a34a; } .hlx-icd-cf-n { background: #64748b; }
      .hlx-icd-c { text-transform: uppercase; }
      .hlx-icd-wrap { flex: 1 1 auto; overflow-y: auto; margin: 0 22px; border-top: 1px solid #e2e8f0; }
      .hlx-icd-table { width: 100%; border-collapse: collapse; }
      .hlx-icd-table th { position: sticky; top: 0; background: #f1f5f9; text-align: left; padding: 10px 8px; font-weight: 800; color: #000; border-bottom: 2px solid #3b82f6; }
      .hlx-icd-table td { padding: 6px 8px; border-bottom: 1px solid #eef1f5; vertical-align: top; }
      .hlx-icd-in { width: 100%; box-sizing: border-box; border: 1.5px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; font-size: 14px; color: #000; background: #fff; font-family: inherit; }
      .hlx-icd-in:focus { outline: none; border-color: #3b82f6; }
      textarea.hlx-icd-in { resize: vertical; min-height: 38px; }
      .hlx-icd-del { background: #ef4444; color: #fff; border: none; border-radius: 6px; padding: 8px 12px; font-weight: 700; cursor: pointer; }
      .hlx-icd-foot { display: flex; justify-content: space-between; padding: 14px 22px; }
      .hlx-icd-add { background: #16a34a; color: #fff; border: none; border-radius: 6px; padding: 10px 16px; font-weight: 700; cursor: pointer; }
      .hlx-icd-del:disabled { opacity: .35; cursor: not-allowed; }
      .hlx-icd-in[readonly] { background: #f1f5f9; color: #475569; }
      .hlx-icd-close { background: #334155; color: #fff; border: none; border-radius: 6px; padding: 10px 22px; font-weight: 700; cursor: pointer; }
    `;
    document.head.appendChild(st);
  }
  function hlxCloseIcdDialog() {
    ['hlx-icd-overlay', 'hlx-icd-box'].forEach((id) => { const el = document.getElementById(id); if (el) { hlxKeepDrop(el); el.remove(); } });
    document.removeEventListener('keydown', hlxIcdDialogEsc, true);
  }
  function hlxIcdDialogEsc(e) {
    if (!e.isTrusted) return;
    if (document.querySelector('.hlx-icd-cf')) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hlxCloseIcdDialog(); }
  }
  function hlxIcdConfirm(title, text, onYes) {
    const ov = document.createElement('div');
    ov.className = 'hlx-icd-cf-ov';
    const dlg = document.createElement('div');
    dlg.className = 'hlx-icd-cf';
    dlg.innerHTML = '<div class="hlx-icd-cf-t"></div><div class="hlx-icd-cf-x"></div>' +
      '<div class="hlx-icd-cf-b"><button type="button" class="hlx-icd-cf-y">Xác nhận</button><button type="button" class="hlx-icd-cf-n">Hủy</button></div>';
    dlg.querySelector('.hlx-icd-cf-t').textContent = title;
    dlg.querySelector('.hlx-icd-cf-x').textContent = text;
    document.body.appendChild(ov);
    document.body.appendChild(dlg);
    hlxKeepAdd(ov, hlxIcdEnsureCss);
    hlxKeepAdd(dlg, hlxIcdEnsureCss);
    const done = () => { hlxKeepDrop(ov); hlxKeepDrop(dlg); ov.remove(); dlg.remove(); document.removeEventListener('keydown', onKey, true); };
    const onKey = (e) => {
      if (!e.isTrusted) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); }
    };
    document.addEventListener('keydown', onKey, true);
    dlg.querySelector('.hlx-icd-cf-y').addEventListener('click', () => { done(); onYes(); });
    dlg.querySelector('.hlx-icd-cf-n').addEventListener('click', done);
    ov.addEventListener('mousedown', done);
    dlg.querySelector('.hlx-icd-cf-y').focus();
  }
  function hlxOpenIcdDialog() {
    hlxIcdEnsureCss();
    hlxCloseIcdDialog();
    const overlay = document.createElement('div');
    overlay.id = 'hlx-icd-overlay';
    overlay.className = 'hlx-icd-overlay';
    const box = document.createElement('div');
    box.id = 'hlx-icd-box';
    box.className = 'hlx-icd-box';
    box.innerHTML =
      '<div class="hlx-icd-head"><span>🏷 Đổi tên ICD mặc định</span><span class="hlx-icd-x" id="hlx-icd-x">✕</span></div>' +
      '<div class="hlx-icd-tip">Ở tab Khám bệnh, khi chọn mã ICD nằm trong danh sách dưới đây, ô tên ICD sẽ tự được thay bằng tên bạn đặt. Thay đổi được lưu tự động.</div>' +
      '<label class="hlx-icd-on"><input type="checkbox" id="hlx-icd-on"><span class="hlx-icd-sw"></span><span id="hlx-icd-onl"></span></label>' +
      '<div class="hlx-icd-wrap"><table class="hlx-icd-table"><thead><tr><th style="width:140px">Mã ICD</th><th>Tên hiển thị mới</th><th style="width:70px"></th></tr></thead><tbody id="hlx-icd-body"></tbody></table></div>' +
      '<div class="hlx-icd-foot"><button type="button" class="hlx-icd-add" id="hlx-icd-add">＋ Thêm ICD</button><button type="button" class="hlx-icd-close" id="hlx-icd-close">Đóng</button></div>';
    document.body.appendChild(overlay);
    document.body.appendChild(box);
    hlxKeepAdd(overlay, hlxIcdEnsureCss);
    hlxKeepAdd(box, hlxIcdEnsureCss);
    document.addEventListener('keydown', hlxIcdDialogEsc, true);
    overlay.addEventListener('mousedown', hlxCloseIcdDialog);

    const body = box.querySelector('#hlx-icd-body');
    const onCb = box.querySelector('#hlx-icd-on');
    const onLbl = box.querySelector('#hlx-icd-onl');
    const paintOn = () => { onLbl.textContent = onCb.checked ? 'Tự đổi tên ICD: BẬT' : 'Tự đổi tên ICD: TẮT'; };
    onCb.checked = !!hlxIcdLoad().on;
    paintOn();
    function collect() {
      const map = {};
      body.querySelectorAll('tr').forEach((tr) => {
        const c = tr.querySelector('.c').value.trim().toUpperCase();
        const n = tr.querySelector('.n').value.trim();
        if (c && n) map[c] = n;
      });
      Object.keys(HLX_ICD_DEFAULTS).forEach((c) => { if (!map[c]) map[c] = HLX_ICD_DEFAULTS[c]; });
      hlxIcdSave({ on: onCb.checked, map });
    }
    function addRow(code, name, focus) {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td><input class="hlx-icd-in c" placeholder="VD: I10"></td><td><textarea class="hlx-icd-in n" rows="2" placeholder="Tên mới"></textarea></td><td><button type="button" class="hlx-icd-del">Xóa</button></td>';
      const cIn = tr.querySelector('.c');
      cIn.classList.add('hlx-icd-c');
      cIn.value = (code || '').toUpperCase();
      cIn.addEventListener('input', () => {
        const pos = cIn.selectionStart;
        const up = cIn.value.toUpperCase();
        if (up !== cIn.value) { cIn.value = up; try { cIn.setSelectionRange(pos, pos); } catch (err) {} }
      });
      tr.querySelector('.n').value = name || '';
      tr.addEventListener('input', collect);
      const delBtn = tr.querySelector('.hlx-icd-del');
      if (HLX_ICD_DEFAULTS[code]) {
        delBtn.disabled = true;
        delBtn.title = 'Mã mặc định, không thể xóa';
        tr.querySelector('.c').readOnly = true;
      }
      delBtn.addEventListener('click', () => { if (delBtn.disabled) return; tr.remove(); collect(); });
      body.appendChild(tr);
      if (focus) tr.querySelector('.c').focus();
    }
    Object.keys(hlxIcdLoad().map).forEach((c) => addRow(c, hlxIcdLoad().map[c]));
    onCb.addEventListener('change', () => {
      const want = onCb.checked;
      onCb.checked = !want;
      paintOn();
      hlxIcdConfirm(want ? 'Bật tự đổi tên ICD?' : 'Tắt tự đổi tên ICD?',
        want ? 'Tên ICD sẽ được tự thay theo danh sách bên dưới.' : 'Tên ICD sẽ giữ nguyên mặc định của máy.',
        () => { onCb.checked = want; paintOn(); collect(); });
    });
    box.querySelector('#hlx-icd-add').addEventListener('click', () => {
      addRow('', '', true);
      const w = box.querySelector('.hlx-icd-wrap'); w.scrollTop = w.scrollHeight;
    });
    box.querySelector('#hlx-icd-close').addEventListener('click', hlxCloseIcdDialog);
    box.querySelector('#hlx-icd-x').addEventListener('click', hlxCloseIcdDialog);
  }

  const HLX_SYNC_CFG_KEY = 'hlx_sync_cfg_v1';
  const HLX_SYNC_META_KEY = 'hlx_sync_meta_v1';
  const HLX_SYNC_DEFAULT_URL = 'https://helixfast-sync.dhabolero.workers.dev';
  const HLX_SYNC_KEYS = ['hlx_dose_rules_v1', 'hlx_route_rules_v1', 'hlx_icd_names_v1', 'hlx_ban_icd_v1', 'hlx_ban_svc_v1'];
  const HLX_SYNC_LABELS = { hlx_dose_rules_v1: 'Liều dùng tự động', hlx_route_rules_v1: 'Cách dùng', hlx_icd_names_v1: 'Đổi tên ICD', hlx_ban_icd_v1: 'Mã ICD làm bệnh án ngoại trú', hlx_ban_svc_v1: 'Từ khóa dịch vụ làm bệnh án ngoại trú' };
  function hlxSyncSelKeys() { const c = hlxSyncCfg(); return Array.isArray(c.sel) ? HLX_SYNC_KEYS.filter((k) => c.sel.indexOf(k) >= 0) : HLX_SYNC_KEYS.slice(); }
  const hlxSyncRt = { timer: null, busy: false, again: false, id: null, idFor: '', msg: '', msgErr: false };

  function hlxSyncJson(key, def) {
    try { const raw = hlxStoreGet(key); if (raw) { const o = JSON.parse(raw); if (o && typeof o === 'object') return o; } } catch (err) {}
    return def;
  }
  function hlxSyncCfg() { return Object.assign({ on: false, code: '', url: '', last: 0 }, hlxSyncJson(HLX_SYNC_CFG_KEY, {})); }
  function hlxSyncCfgSave(cfg) { hlxStoreSetRaw(HLX_SYNC_CFG_KEY, JSON.stringify(cfg)); }
  function hlxSyncMeta() { return hlxSyncJson(HLX_SYNC_META_KEY, {}); }
  function hlxSyncMetaSave(m) { hlxStoreSetRaw(HLX_SYNC_META_KEY, JSON.stringify(m)); }
    function hlxSyncAccount() {
    let best = '';
    try {
      document.querySelectorAll('span,div,a,li,p,label,button').forEach((el) => {
        if (el.children.length > 3) return;
        const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (t.length > 120 || !/^Xin\s*chào/i.test(t)) return;
        if (!best || t.length < best.length) best = t;
      });
    } catch (err) {}
    const name = best.replace(/^Xin\s*chào\s*[,:]?\s*/i, '').trim();
    const norm = (n) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
    if (name) {
      const c = hlxSyncCfg();
      if (c.acct !== name) { c.acct = name; hlxSyncCfgSave(c); }
      return { name, key: norm(name) };
    }
    const saved = hlxSyncCfg().acct;
    return saved ? { name: saved, key: norm(saved) } : null;
  }

  function hlxSyncMark(key) {
    if (HLX_SYNC_KEYS.indexOf(key) === -1) return;
    const m = hlxSyncMeta();
    if (!m.dirty) m.dirty = {};
    m.dirty[key] = Date.now();
    hlxSyncMetaSave(m);
    if (hlxSyncCfg().on) hlxSyncSchedule(2500);
  }
  function hlxSyncSchedule(ms) {
    clearTimeout(hlxSyncRt.timer);
    hlxSyncRt.timer = setTimeout(() => { hlxSyncRun('auto'); }, ms);
  }
  function hlxSyncInvalidate() {
    hlxDoseCache = null;
    hlxIcdCache = null;
  }
  async function hlxSyncId(code) {
    if (hlxSyncRt.id && hlxSyncRt.idFor === code) return hlxSyncRt.id;
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode('helixfast-sync-v1'), iterations: 100000, hash: 'SHA-256' }, key, 256);
    const hex = Array.from(new Uint8Array(bits)).map((b) => b.toString(16).padStart(2, '0')).join('');
    hlxSyncRt.id = hex;
    hlxSyncRt.idFor = code;
    return hex;
  }
  function hlxSyncReqRaw(base, id, payload) {
    return new Promise((resolve, reject) => {
      const body = JSON.stringify(payload);
      const done = (status, text) => {
        let j = null;
        try { j = JSON.parse(text); } catch (err) {}
        if (status >= 200 && status < 300 && j) resolve(j);
        else reject(new Error((j && j.error) || ('Lỗi máy chủ (HTTP ' + status + ')')));
      };
      const headers = { 'Content-Type': 'application/json', 'X-Sync-Id': id };
      if (typeof GM_xmlhttpRequest === 'function') {
        GM_xmlhttpRequest({
          method: 'POST', url: base + '/v1/sync', headers, data: body, timeout: 20000,
          onload: (r) => done(r.status, r.responseText),
          onerror: () => reject(new Error('Không kết nối được máy chủ đồng bộ')),
          ontimeout: () => reject(new Error('Máy chủ đồng bộ không phản hồi')),
        });
      } else {
        fetch(base + '/v1/sync', { method: 'POST', headers, body })
          .then((r) => r.text().then((t) => done(r.status, t)))
          .catch(() => reject(new Error('Không kết nối được máy chủ đồng bộ')));
      }
    });
  }
  function hlxSyncAskPw() {
    const rt = hlxSyncRt;
    if (rt.pw) return Promise.resolve(rt.pw);
    if (rt.auto && rt.pwDeclined) return Promise.resolve(null);
    if (rt.pwAsking) return rt.pwAsking;
    rt.pwAsking = new Promise((resolve) => {
      let fin = false;
      const end = (v) => { if (fin) return; fin = true; rt.pwAsking = null; if (v) { rt.pw = v; rt.pwDeclined = false; } else { rt.pwDeclined = true; } resolve(v); };
      hlxAdmPrompt('Mật khẩu tải lên đám mây', 'Nhập mật khẩu để ghi lên đám mây (tải xuống không cần mật khẩu)', async (val) => {
        val = String(val || '');
        if (!val) return 'Chưa nhập mật khẩu.';
        try {
          const res = await hlxSyncReqRaw(hlxFeatBaseUrl(), await hlxFeatCloudId(), { items: {}, pw: val });
          if (res.pwok === undefined) return 'Máy chủ đồng bộ chưa được cập nhật (cần deploy Worker mới).';
          if (res.pwok !== true) return 'Sai mật khẩu.';
        } catch (err) { return (err && err.message) || 'Không kiểm tra được mật khẩu.'; }
        end(val);
        return true;
      }, 'password', () => end(null));
    });
    return rt.pwAsking;
  }
  async function hlxSyncReq(base, id, payload) {
    const write = !!(payload && payload.items && Object.keys(payload.items).length > 0);
    if (!write) return hlxSyncReqRaw(base, id, payload);
    const pw = await hlxSyncAskPw();
    if (!pw) throw new Error('Chưa nhập mật khẩu tải lên đám mây, chỉ tải xuống, chưa ghi lên đám mây.');
    try { return await hlxSyncReqRaw(base, id, Object.assign({}, payload, { pw })); }
    catch (err) { if (/Sai mật khẩu/.test((err && err.message) || '')) hlxSyncRt.pw = ''; throw err; }
  }
  function hlxSyncMerge(key, localStr, remoteStr) {
    try {
      if (key === 'hlx_dose_rules_v1') {
        const L = JSON.parse(localStr), R = JSON.parse(remoteStr);
        const ld = Array.isArray(L.drugs) ? L.drugs : [], rd = Array.isArray(R.drugs) ? R.drugs : [];
        const rm = new Map(rd.map((d) => [hlxDoseKey(d.name), d]));
        const used = new Set();
        const out = ld.map((a) => {
          const k = hlxDoseKey(a.name);
          used.add(k);
          const b = rm.get(k);
          if (!b) return a;
          const ta = a.mt || 0, tb = b.mt || 0;
          if (ta !== tb) return ta > tb ? a : b;
          return (hlxDoseHas(a) || !hlxDoseHas(b)) ? a : b;
        });
        rd.forEach((b) => { if (!used.has(hlxDoseKey(b.name))) out.push(b); });
        return JSON.stringify(Object.assign({}, L, {
          drugs: out,
          updated: Math.max(L.updated || 0, R.updated || 0),
          grp: Object.assign({}, R.grp || {}, L.grp || {}),
        }));
      }
      if (key === 'hlx_route_rules_v1') {
        const L = JSON.parse(localStr), R = JSON.parse(remoteStr);
        if (!Array.isArray(L.rules) || !Array.isArray(R.rules)) return localStr;
        const sig = (r) => JSON.stringify([(r.keywords || []).slice().sort(), r.route]);
        const have = new Set(L.rules.map(sig));
        R.rules.forEach((r) => { if (!have.has(sig(r))) { L.rules.push(r); have.add(sig(r)); } });
        return JSON.stringify(L);
      }
      if (key === 'hlx_icd_names_v1') {
        const L = JSON.parse(localStr), R = JSON.parse(remoteStr);
        L.map = Object.assign({}, R.map || {}, L.map || {});
        return JSON.stringify(L);
      }
    } catch (err) {}
    return localStr;
  }
  async function hlxSyncRun(mode) {
    const rt = hlxSyncRt;
    const cfg = hlxSyncCfg();
    const fail = (msg) => { rt.msg = msg; rt.msgErr = true; return { ok: false, err: msg }; };
    if (mode === 'auto' && !cfg.on) return { ok: false };
    if (rt.busy) { if (mode === 'auto') rt.again = true; return { ok: false, err: 'Đang đồng bộ…' }; }
    const acct = hlxSyncAccount();
    if (!acct || acct.key.length < 3) return fail('Không đọc được tên tài khoản HIS (mục "Xin chào, …" ở góc phải). Hãy đăng nhập HIS rồi thử lại.');
    const code = 'acct:' + acct.key;
    const base = String(HLX_SYNC_DEFAULT_URL).trim().replace(/\/+$/, '');
    if (!/^https:\/\//i.test(base) || /TEN-CUA-BAN/.test(base)) return fail('Chưa cấu hình địa chỉ máy chủ đồng bộ.');
    rt.busy = true;
    rt.auto = (mode === 'auto');
    rt.msg = 'Đang đồng bộ…';
    rt.msgErr = false;
    try {
      const id = await hlxSyncId(code);
      const t0 = Date.now();
      const meta = hlxSyncMeta();
      if (!meta.dirty) meta.dirty = {};
      if (!meta.base) meta.base = {};
      const clearDirty = (k) => { if (meta.dirty[k] != null && meta.dirty[k] <= t0) delete meta.dirty[k]; };
      let applied = 0, merged = 0;
      const sel = hlxSyncSelKeys();
      if (!sel.length) return fail('Chưa chọn mục nào để đồng bộ.');
      const st = {};

      if (mode === 'push') {
        const items = {};
        sel.forEach((k) => { const v = hlxStoreGet(k); if (v != null) items[k] = { ts: Date.now(), v, base: 0 }; else st[k] = 'none'; });
        await hlxSyncReq(base, id, { items, force: true });
        Object.keys(items).forEach((k) => { meta.base[k] = items[k].ts; clearDirty(k); st[k] = 'up'; });
      } else {
        for (let attempt = 0; attempt < 4; attempt++) {
          const res = await hlxSyncReq(base, id, { items: {} });
          const remote = res.items || {};
          if (mode === 'probe') { rt.msg = ''; return { ok: true, remoteCount: Object.keys(remote).length }; }
          const push = {};
          sel.forEach((k) => {
            const r = remote[k];
            const lv = hlxStoreGet(k);
            const dirty = meta.dirty[k] != null;
            const take = () => { hlxStoreSetRaw(k, r.v); meta.base[k] = r.ts; if (!dirty || mode === 'pull') delete meta.dirty[k]; applied++; st[k] = 'down'; };
            if (r && typeof r.v !== 'string') { st[k] = 'none'; return; }
            if (mode === 'pull') { if (r) { if (lv === r.v) { meta.base[k] = r.ts; delete meta.dirty[k]; st[k] = 'same'; } else take(); } else st[k] = 'none'; return; }
            if (!r) { if (lv != null) { push[k] = { v: lv, base: 0, floor: 0 }; st[k] = 'up'; } else st[k] = 'none'; return; }
            if (lv == null) { take(); return; }
            if (lv === r.v) { meta.base[k] = r.ts; clearDirty(k); st[k] = 'same'; return; }
            const remoteChanged = meta.base[k] !== r.ts;
            st[k] = 'diff';
            if (!dirty && remoteChanged) { take(); return; }
            if (dirty && !remoteChanged) { push[k] = { v: lv, base: r.ts, floor: r.ts }; st[k] = 'up'; return; }
            if (dirty && remoteChanged) {
              const m = hlxSyncMerge(k, lv, r.v);
              if (m !== lv) { hlxStoreSetRaw(k, m); applied++; }
              merged++; st[k] = 'merge';
              if (m !== r.v) push[k] = { v: m, base: r.ts, floor: r.ts };
              else { meta.base[k] = r.ts; clearDirty(k); }
            }
          });
          const keys = Object.keys(push);
          if (!keys.length) break;
          const items = {};
          keys.forEach((k) => { items[k] = { ts: Math.max(Date.now(), push[k].floor + 1), v: push[k].v, base: push[k].base }; });
          const res2 = await hlxSyncReq(base, id, { items });
          const conflicts = res2.conflicts || [];
          keys.forEach((k) => { if (conflicts.indexOf(k) === -1) { meta.base[k] = items[k].ts; clearDirty(k); } });
          if (!conflicts.length) break;
        }
      }
      hlxSyncMetaSave(meta);
      if (applied) hlxSyncInvalidate();
      const c2 = hlxSyncCfg();
      c2.last = Date.now();
      hlxSyncCfgSave(c2);
      const by = { down: [], up: [], merge: [], same: [], none: [], diff: [] };
      sel.forEach((k) => { (by[st[k] || 'same'] || by.same).push(HLX_SYNC_LABELS[k] || k); });
      const lines = ['Đã kiểm tra ' + sel.length + '/' + HLX_SYNC_KEYS.length + ' mục đã chọn:'];
      if (by.down.length) lines.push('⬇ Đã cập nhật từ đám mây (' + by.down.length + '): ' + by.down.join(', '));
      if (by.up.length) lines.push('⬆ Đã đẩy lên đám mây (' + by.up.length + '): ' + by.up.join(', '));
      if (by.merge.length) lines.push('⇄ Đã gộp hai bên (' + by.merge.length + '): ' + by.merge.join(', '));
      if (by.same.length) lines.push('= Giống nhau, không cần đổi (' + by.same.length + '): ' + by.same.join(', '));
      if (by.none.length) lines.push('∅ Chưa có dữ liệu để đồng bộ (' + by.none.length + '): ' + by.none.join(', '));
      if (by.diff.length) lines.push('⚠ Khác nhau nhưng không rõ bên nào mới hơn (' + by.diff.length + '): ' + by.diff.join(', ') + ' — hãy dùng "Tải từ cloud" hoặc "Đẩy máy này".');
      rt.msg = lines.join('\n');
      rt.msgErr = false;
      return { ok: true, applied };
    } catch (err) {
      return fail(err && err.message ? err.message : 'Đồng bộ thất bại.');
    } finally {
      rt.busy = false;
      rt.auto = false;
      if (rt.again) { rt.again = false; hlxSyncSchedule(1500); }
    }
  }
  setTimeout(() => { if (hlxSyncCfg().on) hlxSyncRun('auto'); }, 4000);
  setInterval(() => { if (!document.hidden && hlxSyncCfg().on) hlxSyncRun('auto'); }, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { const c = hlxSyncCfg(); if (c.on && Date.now() - (c.last || 0) > 60000) hlxSyncRun('auto'); }
  });

  function hlxStEnsureCss() {
    hlxIcdEnsureCss();
    if (document.getElementById('hlx-st-css')) return;
    const st = document.createElement('style');
    st.id = 'hlx-st-css';
    st.textContent = `
      .hlx-st-box { width: 560px !important; }
      .hlx-st-body { padding: 6px 22px 8px; overflow-y: auto; }
      .hlx-st-h { font-weight: 800; font-size: 15px; margin: 10px 0 4px; }
      .hlx-st-lb { font-weight: 700; margin: 12px 0 4px; font-size: 13px; }
      .hlx-st-row { display: flex; gap: 8px; }
      .hlx-st-btn { border: none; border-radius: 6px; padding: 9px 14px; font-weight: 700; cursor: pointer; color: #fff; background: #2563eb; white-space: nowrap; font-size: 13px; }
      .hlx-st-btn.g { background: #16a34a; } .hlx-st-btn.o { background: #ea580c; } .hlx-st-btn.s { background: #64748b; }
      .hlx-st-btns { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px; }
      .hlx-st-btn.wide { width: 100%; padding: 11px 14px; font-size: 14px; }
      .hlx-st-cap { font-weight: 700; font-size: 12.5px; color: #475569; margin: 16px 0 6px; padding-top: 12px; border-top: 1px solid #e2e8f0; }
      .hlx-st-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .hlx-st-btn.out { background: #fff; color: #1d4ed8; border: 1.5px solid #2563eb; }
      .hlx-st-btn.out:hover { background: #eff6ff; }
      .hlx-st-btn.out.o { color: #c2410c; border-color: #ea580c; }
      .hlx-st-btn.out.o:hover { background: #fff7ed; }
      .hlx-st-sel { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 10px; margin: 4px 0 2px; }
      .hlx-st-chk { display: flex; gap: 6px; align-items: center; font-size: 13px; cursor: pointer; }
      .hlx-st-stat { white-space: pre-line; margin-top: 12px; font-size: 13px; color: #334155; min-height: 18px; }
      .hlx-st-stat.err { color: #dc2626; font-weight: 700; }
    `;
    document.head.appendChild(st);
  }
  function hlxStAsk(title, text, buttons) {
    hlxStEnsureCss();
    const ov = document.createElement('div');
    ov.className = 'hlx-icd-cf-ov';
    ov.style.zIndex = '1000002';
    const dlg = document.createElement('div');
    dlg.className = 'hlx-icd-cf';
    dlg.style.zIndex = '1000003';
    dlg.style.width = '460px';
    dlg.innerHTML = '<div class="hlx-icd-cf-t"></div><div class="hlx-icd-cf-x"></div><div class="hlx-icd-cf-b" style="flex-wrap:wrap"></div>';
    dlg.querySelector('.hlx-icd-cf-t').textContent = title;
    dlg.querySelector('.hlx-icd-cf-x').textContent = text;
    document.body.appendChild(ov);
    document.body.appendChild(dlg);
    hlxKeepAdd(ov, hlxStEnsureCss);
    hlxKeepAdd(dlg, hlxStEnsureCss);
    const done = () => { hlxKeepDrop(ov); hlxKeepDrop(dlg); ov.remove(); dlg.remove(); document.removeEventListener('keydown', onKey, true); };
    const onKey = (e) => { if (e.isTrusted && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); } };
    document.addEventListener('keydown', onKey, true);
    const bw = dlg.querySelector('.hlx-icd-cf-b');
    buttons.forEach((b) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = b.label;
      el.style.background = b.color || '#64748b';
      el.addEventListener('click', () => { done(); if (b.fn) b.fn(); });
      bw.appendChild(el);
    });
    ov.addEventListener('mousedown', done);
  }
  function hlxStAskOk(title, text, onYes) {
    hlxStEnsureCss();
    const ov = document.createElement('div');
    ov.className = 'hlx-icd-cf-ov';
    ov.style.zIndex = '1000002';
    const dlg = document.createElement('div');
    dlg.className = 'hlx-icd-cf';
    dlg.style.zIndex = '1000003';
    dlg.innerHTML = '<div class="hlx-icd-cf-t"></div><div class="hlx-icd-cf-x"></div>' +
      '<input class="hlx-icd-in" id="hlx-st-ok" autocomplete="off" placeholder="Gõ OK" style="margin-top:12px;text-align:center;font-weight:800;text-transform:uppercase">' +
      '<div class="hlx-icd-cf-b"><button type="button" class="hlx-icd-cf-y" disabled style="opacity:.4">Xác nhận</button><button type="button" class="hlx-icd-cf-n">Hủy</button></div>';
    dlg.querySelector('.hlx-icd-cf-t').textContent = title;
    dlg.querySelector('.hlx-icd-cf-x').textContent = text;
    document.body.appendChild(ov);
    document.body.appendChild(dlg);
    hlxKeepAdd(ov, hlxStEnsureCss);
    hlxKeepAdd(dlg, hlxStEnsureCss);
    const inp = dlg.querySelector('#hlx-st-ok');
    const yes = dlg.querySelector('.hlx-icd-cf-y');
    const done = () => { hlxKeepDrop(ov); hlxKeepDrop(dlg); ov.remove(); dlg.remove(); document.removeEventListener('keydown', onKey, true); };
    const ok = () => inp.value.trim().toUpperCase() === 'OK';
    const go = () => { if (!ok()) return; done(); onYes(); };
    const onKey = (e) => { if (e.isTrusted && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); } };
    document.addEventListener('keydown', onKey, true);
    inp.addEventListener('input', () => { yes.disabled = !ok(); yes.style.opacity = ok() ? '1' : '.4'; });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    yes.addEventListener('click', go);
    dlg.querySelector('.hlx-icd-cf-n').addEventListener('click', done);
    ov.addEventListener('mousedown', done);
    inp.focus();
  }
  function hlxCloseSettingsDialog() {
    ['hlx-st-overlay', 'hlx-st-box'].forEach((id) => { const el = document.getElementById(id); if (el) { hlxKeepDrop(el); el.remove(); } });
    document.removeEventListener('keydown', hlxStDialogEsc, true);
  }
  function hlxStDialogEsc(e) {
    if (!e.isTrusted || e.key !== 'Escape') return;
    if (document.querySelector('.hlx-icd-cf')) return;
    e.preventDefault(); e.stopPropagation();
    hlxCloseSettingsDialog();
  }
  let hlxFeatIdCache = null;
  async function hlxFeatCloudId() {
    if (hlxFeatIdCache) return hlxFeatIdCache;
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(HLX_FEAT_ADMIN_SEED), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode('helixfast-sync-v1'), iterations: 100000, hash: 'SHA-256' }, key, 256);
    hlxFeatIdCache = Array.from(new Uint8Array(bits)).map((b) => b.toString(16).padStart(2, '0')).join('');
    return hlxFeatIdCache;
  }
  function hlxFeatBaseUrl() {
    const base = String(HLX_SYNC_DEFAULT_URL).trim().replace(/\/+$/, '');
    if (!/^https:\/\//i.test(base)) throw new Error('Chưa cấu hình địa chỉ máy chủ.');
    return base;
  }
  async function hlxSha256(t) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
    return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  async function hlxFeatPull() {
    const res = await hlxSyncReq(hlxFeatBaseUrl(), await hlxFeatCloudId(), { items: {} });
    const r = (res.items || {})[HLX_FEAT_ITEM];
    if (r && typeof r.v === 'string') {
      const o = JSON.parse(r.v);
      if (o && typeof o === 'object') {
        o.tiers = o.tiers || {};
        o.ts = r.ts;
        hlxFeatCfg = o;
        hlxStoreSetRaw(HLX_FEAT_CACHE_KEY, JSON.stringify(o));
      }
    }
    return { ts: r ? r.ts : 0 };
  }
  async function hlxFeatPush(cfg) {
    const cur = await hlxFeatPull();
    const out = { tiers: cfg.tiers, pw: cfg.pw || '' };
    const ts = Math.max(Date.now(), (cur.ts || 0) + 1);
    const items = {};
    items[HLX_FEAT_ITEM] = { ts, v: JSON.stringify(out), base: 0 };
    await hlxSyncReq(hlxFeatBaseUrl(), await hlxFeatCloudId(), { items, force: true });
    out.ts = ts;
    hlxFeatCfg = out;
    hlxStoreSetRaw(HLX_FEAT_CACHE_KEY, JSON.stringify(out));
  }
  if (!HLX_OFF) {
    setTimeout(() => { hlxFeatPull().catch(() => {}); }, 2500);
    setInterval(() => { if (!document.hidden) hlxFeatPull().catch(() => {}); }, 5 * 60 * 1000);
  }

  function hlxAdmEnsureCss() {
    hlxStEnsureCss();
    if (document.getElementById('hlx-adm-css')) return;
    const st = document.createElement('style');
    st.id = 'hlx-adm-css';
    st.textContent =
      '.hlx-adm-grp{font-weight:800;color:#1d4ed8;margin:12px 0 4px;font-size:13px;border-bottom:1px solid #dbe3ee;padding-bottom:3px;}' +
      '.hlx-adm-row{display:flex;align-items:center;gap:8px;padding:4px 0;font-size:12.5px;}' +
      '.hlx-adm-row .n{flex:1;min-width:0;}' +
      '.hlx-adm-seg{display:inline-flex;border:1px solid #94a3b8;border-radius:6px;overflow:hidden;flex:none;}' +
      '.hlx-adm-seg button{border:0;background:#fff;color:#334155;padding:3px 12px;font-size:12px;cursor:pointer;font-weight:600;}' +
      '.hlx-adm-seg button.on.b{background:#16a34a;color:#fff;}' +
      '.hlx-adm-seg button.on.a{background:#7c3aed;color:#fff;}' +
      '.hlx-adm-msg{font-size:12px;padding:6px 0;color:#475569;}.hlx-adm-msg.err{color:#dc2626;}';
    (document.head || document.documentElement).appendChild(st);
  }
  function hlxAdmClose() {
    ['hlx-adm-overlay', 'hlx-adm-box'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) { hlxKeepDrop(el); el.remove(); }
    });
    document.removeEventListener('keydown', hlxAdmEsc, true);
  }
  function hlxAdmEsc(e) {
    if (e.isTrusted && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hlxAdmClose(); }
  }
  function hlxAdmPrompt(title, text, onOk, type, onCancel) {
    hlxAdmEnsureCss();
    const ov = document.createElement('div');
    ov.className = 'hlx-icd-cf-ov';
    ov.style.zIndex = '1000004';
    const dlg = document.createElement('div');
    dlg.className = 'hlx-icd-cf';
    dlg.style.cssText = 'z-index:1000005;width:460px;max-width:92vw;padding:24px 28px;box-sizing:border-box;';
    dlg.innerHTML = '<div class="hlx-icd-cf-t" style="font-size:18px;margin-bottom:6px"></div><div class="hlx-icd-cf-x" style="color:#64748b;margin-bottom:12px"></div>' +
      '<div style="position:relative"><input class="hlx-icd-in" autocomplete="off" style="width:100%;box-sizing:border-box;height:44px;font-size:16px;padding:0 46px 0 14px;border:1.5px solid #94a3b8;border-radius:8px">' +
      '<button type="button" data-k="eye" title="Hiện/ẩn" style="position:absolute;right:4px;top:4px;width:36px;height:36px;border:0;background:transparent;font-size:18px;cursor:pointer;line-height:1">👁</button></div>' +
      '<div class="hlx-adm-msg err" style="min-height:20px;padding:6px 2px 2px"></div>' +
      '<div style="display:flex;gap:10px;margin-top:8px"><button type="button" data-k="ok" style="flex:1;height:42px;border:0;border-radius:8px;background:#16a34a;color:#fff;font-size:14px;font-weight:700;cursor:pointer">Xác nhận</button><button type="button" data-k="no" style="flex:1;height:42px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#475569;font-size:14px;font-weight:600;cursor:pointer">Hủy</button></div>';
    dlg.querySelector('.hlx-icd-cf-t').textContent = title;
    dlg.querySelector('.hlx-icd-cf-x').textContent = text;
    document.body.appendChild(ov);
    document.body.appendChild(dlg);
    hlxKeepAdd(ov, hlxAdmEnsureCss);
    hlxKeepAdd(dlg, hlxAdmEnsureCss);
    const inp = dlg.querySelector('input');
    const masked = (type || 'password') === 'password';
    inp.type = 'text';
    inp.name = 'hlx_' + Math.random().toString(36).slice(2, 10);
    inp.setAttribute('autocomplete', 'off');
    inp.setAttribute('data-lpignore', 'true');
    inp.setAttribute('data-1p-ignore', 'true');
    inp.setAttribute('data-form-type', 'other');
    inp.setAttribute('autocapitalize', 'off');
    inp.setAttribute('spellcheck', 'false');
    inp.readOnly = true;
    if (masked) inp.style.setProperty('-webkit-text-security', 'disc');
    let typed = false;
    inp.addEventListener('focus', () => { inp.readOnly = false; });
    inp.addEventListener('input', (e) => { if (e.isTrusted && e.inputType) typed = true; });
    [0, 100, 300, 700, 1500].forEach((d) => setTimeout(() => { if (!typed && inp.value) inp.value = ''; }, d));
    const eye = dlg.querySelector('[data-k="eye"]');
    if (!masked) eye.style.display = 'none';
    eye.addEventListener('click', () => {
      const show = (inp.style.getPropertyValue('-webkit-text-security') || '') !== 'none';
      inp.style.setProperty('-webkit-text-security', show ? 'none' : 'disc');
      eye.textContent = show ? '🙈' : '👁';
      inp.focus();
    });
    const msg = dlg.querySelector('.hlx-adm-msg');
    const done = () => { hlxKeepDrop(ov); hlxKeepDrop(dlg); ov.remove(); dlg.remove(); };
    const cancel = () => { done(); try { if (onCancel) onCancel(); } catch (err) {} };
    const submit = async () => {
      const r = await onOk(inp.value);
      if (r === true) done(); else { msg.textContent = r || 'Không hợp lệ.'; inp.select(); }
    };
    dlg.querySelector('[data-k="ok"]').addEventListener('click', submit);
    dlg.querySelector('[data-k="no"]').addEventListener('click', cancel);
    ov.addEventListener('mousedown', cancel);
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
      else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
    });
    setTimeout(() => inp.focus(), 30);
  }
  function hlxOpenAdminLogin() {
    hlxAdmPrompt('Cấu hình của Admin', 'Nhập mật khẩu Admin', async (val) => {
      let cfg = hlxFeatCfgGet();
      try { await hlxFeatPull(); cfg = hlxFeatCfgGet(); } catch (err) {}
      const ok = cfg.pw ? (await hlxSha256(String(val))) === cfg.pw : String(val) === HLX_ADMIN_DEFAULT_PW;
      if (!ok) return 'Sai mật khẩu.';
      setTimeout(hlxOpenAdminPanel, 0);
      return true;
    });
  }
  function hlxOpenAdminPanel() {
    hlxAdmEnsureCss();
    hlxAdmClose();
    const draft = Object.assign({}, hlxFeatCfgGet().tiers);
    const overlay = document.createElement('div');
    overlay.id = 'hlx-adm-overlay';
    overlay.className = 'hlx-icd-overlay';
    const box = document.createElement('div');
    box.id = 'hlx-adm-box';
    box.className = 'hlx-icd-box hlx-st-box';
    box.style.width = '720px';
    box.style.maxWidth = '96vw';
    box.innerHTML =
      '<div class="hlx-icd-head"><span>🛠 Cấu hình của Admin</span><span class="hlx-icd-x" id="hlx-adm-x">✕</span></div>' +
      '<div class="hlx-st-body" style="max-height:68vh;overflow:auto">' +
      '<div class="hlx-icd-tip" style="padding:0 0 4px">Chọn từng chức năng là <b>Cơ bản</b> (mọi máy có bản quyền dùng được) hoặc <b>Nâng cao</b> (chỉ máy có mã Nâng cao). Mặc định: Cơ bản. Bấm <b>Lưu lên cloud</b> để áp dụng cho mọi máy, mọi phiên bản.</div>' +
      '<div id="hlx-adm-list"></div><div class="hlx-adm-msg" id="hlx-adm-msg"></div></div>' +
      '<div class="hlx-icd-foot" style="justify-content:space-between;gap:6px;flex-wrap:wrap">' +
      '<span><button type="button" class="hlx-st-btn out" id="hlx-adm-pw">🔑 Đổi mật khẩu</button> <button type="button" class="hlx-st-btn out" id="hlx-adm-reload">⟳ Tải lại từ cloud</button></span>' +
      '<span><button type="button" class="hlx-st-btn g" id="hlx-adm-save">💾 Lưu lên cloud</button> <button type="button" class="hlx-icd-close" id="hlx-adm-close">Đóng</button></span></div>';
    document.body.appendChild(overlay);
    document.body.appendChild(box);
    hlxKeepAdd(overlay, hlxAdmEnsureCss);
    hlxKeepAdd(box, hlxAdmEnsureCss);
    document.addEventListener('keydown', hlxAdmEsc, true);
    overlay.addEventListener('mousedown', hlxAdmClose);
    const q = (s) => box.querySelector(s);
    const msg = q('#hlx-adm-msg');
    const say = (t, err) => { msg.textContent = t || ''; msg.classList.toggle('err', !!err); };
    const flash = (btn, text, err) => {
      if (btn._hlxT) clearTimeout(btn._hlxT);
      if (btn._hlxOrig === undefined) { btn._hlxOrig = btn.textContent; btn._hlxBg = btn.style.background; }
      btn.textContent = text;
      btn.style.background = err ? '#dc2626' : '#16a34a';
      btn.style.color = '#fff';
      btn._hlxT = setTimeout(() => {
        btn.textContent = btn._hlxOrig; btn.style.background = btn._hlxBg; btn.style.color = '';
        btn._hlxOrig = undefined; btn._hlxT = null;
      }, 3000);
    };
    function render() {
      const list = q('#hlx-adm-list');
      list.innerHTML = '';
      HLX_PAGE_GROUPS.forEach((g) => {
        const feats = HLX_FEATS.filter((f) => f.pages.indexOf(g.id) !== -1);
        if (!feats.length) return;
        const h = document.createElement('div');
        h.className = 'hlx-adm-grp';
        h.textContent = g.name;
        list.appendChild(h);
        feats.forEach((f) => {
          const key = f.id + '@' + g.id;
          const adv = draft[key] === 'adv';
          const row = document.createElement('div');
          row.className = 'hlx-adm-row';
          row.innerHTML = '<span class="n"></span><span class="hlx-adm-seg"><button type="button" class="b">Cơ bản</button><button type="button" class="a">Nâng cao</button></span>';
          row.querySelector('.n').textContent = f.name;
          const bb = row.querySelector('button.b'), ba = row.querySelector('button.a');
          (adv ? ba : bb).classList.add('on');
          const set = (v) => { if (v === 'adv') draft[key] = 'adv'; else delete draft[key]; say('Có thay đổi chưa lưu.', false); render(); };
          bb.addEventListener('click', () => set('basic'));
          ba.addEventListener('click', () => set('adv'));
          list.appendChild(row);
        });
      });
    }
    render();
    q('#hlx-adm-x').addEventListener('click', hlxAdmClose);
    q('#hlx-adm-close').addEventListener('click', hlxAdmClose);
    q('#hlx-adm-save').addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      say('Đang lưu lên cloud…');
      try {
        const cfg = Object.assign({}, hlxFeatCfgGet(), { tiers: Object.assign({}, draft) });
        await hlxFeatPush(cfg);
        say('Đã lưu và áp dụng cho mọi máy (máy khác nhận trong tối đa 5 phút hoặc khi tải lại trang).');
        flash(btn, '✔ Đã sao lưu');
      } catch (err) { say(err && err.message ? err.message : 'Lưu thất bại.', true); flash(btn, '✖ Lỗi', true); }
    });
    q('#hlx-adm-reload').addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      say('Đang tải…');
      try {
        await hlxFeatPull();
        Object.keys(draft).forEach((k) => delete draft[k]);
        Object.assign(draft, hlxFeatCfgGet().tiers);
        render();
        say('Đã tải cấu hình từ cloud.');
        flash(btn, '✔ Đã phục hồi');
      } catch (err) { say(err && err.message ? err.message : 'Tải thất bại.', true); flash(btn, '✖ Lỗi', true); }
    });
    q('#hlx-adm-pw').addEventListener('click', () => {
      hlxAdmPrompt('Đổi mật khẩu Admin', 'Nhập mật khẩu mới (tối thiểu 4 ký tự)', async (val) => {
        const v = String(val);
        if (v.length < 4) return 'Mật khẩu quá ngắn.';
        try {
          const cfg = Object.assign({}, hlxFeatCfgGet(), { tiers: Object.assign({}, draft), pw: await hlxSha256(v) });
          await hlxFeatPush(cfg);
          say('Đã đổi mật khẩu và lưu lên cloud.');
          return true;
        } catch (err) { return err && err.message ? err.message : 'Lưu thất bại.'; }
      });
    });
    hlxFeatPull().then(() => {
      Object.keys(draft).forEach((k) => delete draft[k]);
      Object.assign(draft, hlxFeatCfgGet().tiers);
      render();
    }).catch(() => say('Không tải được cấu hình từ cloud, đang dùng bản lưu trên máy.', true));
  }
  let hlxFnTimer = null;
  function hlxFnClose() {
    ['hlx-fn-overlay', 'hlx-fn-box'].forEach((id) => { const el = document.getElementById(id); if (el) { hlxKeepDrop(el); el.remove(); } });
    document.removeEventListener('keydown', hlxFnEsc, true);
    if (hlxFnTimer) { clearInterval(hlxFnTimer); hlxFnTimer = null; }
  }
  function hlxFnEsc(e) {
    if (e.isTrusted && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hlxFnClose(); }
  }
  function hlxFnEnsureCss() {
    hlxAdmEnsureCss();
    if (document.getElementById('hlx-fn-css')) return;
    const st = document.createElement('style');
    st.id = 'hlx-fn-css';
    st.textContent =
      '.hlx-fn-sum{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 6px;font-size:12.5px;color:#334155;}' +
      '.hlx-fn-pill{display:inline-block;padding:2px 10px;border-radius:999px;font-weight:700;font-size:11.5px;color:#fff;}' +
      '.hlx-fn-pill.b{background:#16a34a;}.hlx-fn-pill.a{background:#7c3aed;}.hlx-fn-pill.k{background:#64748b;}' +
      '.hlx-fn-grp{font-weight:800;color:#1d4ed8;margin:14px 0 6px;font-size:13px;border-bottom:1px solid #dbe3ee;padding-bottom:3px;}' +
      '.hlx-fn-cols{display:grid;grid-template-columns:1fr 1fr;gap:10px;}' +
      '.hlx-fn-col{border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;background:#fff;}' +
      '.hlx-fn-colh{padding:6px 10px;font-weight:800;font-size:12.5px;color:#fff;display:flex;justify-content:space-between;align-items:center;}' +
      '.hlx-fn-col.b .hlx-fn-colh{background:linear-gradient(135deg,#16a34a,#22c55e);}' +
      '.hlx-fn-col.a .hlx-fn-colh{background:linear-gradient(135deg,#7c3aed,#a855f7);}' +
      '.hlx-fn-cnt{background:rgba(255,255,255,.25);border-radius:999px;padding:0 8px;font-size:11px;}' +
      '.hlx-fn-it{padding:6px 10px;border-top:1px solid #f1f5f9;font-size:12.5px;}' +
      '.hlx-fn-it:first-of-type{border-top:0;}' +
      '.hlx-fn-it .n{font-weight:600;color:#0f172a;}' +
      '.hlx-fn-it ul{margin:3px 0 0 16px;padding:0;color:#64748b;font-size:11.5px;}' +
      '.hlx-fn-it ul li{margin:1px 0;}' +
      '.hlx-fn-lock{display:inline-block;margin-left:6px;font-size:10.5px;font-weight:700;color:#b45309;background:#fef3c7;border-radius:999px;padding:0 7px;}' +
      '.hlx-fn-empty{padding:8px 10px;font-size:12px;color:#94a3b8;font-style:italic;}' +
      '@media (max-width:640px){.hlx-fn-cols{grid-template-columns:1fr;}}';
    (document.head || document.documentElement).appendChild(st);
  }
  function hlxOpenFeatureList() {
    hlxFnEnsureCss();
    hlxFnClose();
    const overlay = document.createElement('div');
    overlay.id = 'hlx-fn-overlay';
    overlay.className = 'hlx-icd-overlay';
    const box = document.createElement('div');
    box.id = 'hlx-fn-box';
    box.className = 'hlx-icd-box hlx-st-box';
    box.style.width = '900px';
    box.style.maxWidth = '96vw';
    box.innerHTML =
      '<div class="hlx-icd-head"><span>🧩 Chức năng của công cụ</span><span class="hlx-icd-x" id="hlx-fn-x">✕</span></div>' +
      '<div class="hlx-st-body" style="max-height:72vh;overflow:auto"><div id="hlx-fn-sum"></div><div id="hlx-fn-list"></div></div>' +
      '<div class="hlx-icd-foot" style="justify-content:space-between;gap:6px;flex-wrap:wrap">' +
      '<span class="hlx-adm-msg" id="hlx-fn-msg" style="align-self:center"></span>' +
      '<span><button type="button" class="hlx-st-btn out" id="hlx-fn-reload">⟳ Tải lại cấu hình</button> <button type="button" class="hlx-icd-close" id="hlx-fn-close">Đóng</button></span></div>';
    document.body.appendChild(overlay);
    document.body.appendChild(box);
    hlxKeepAdd(overlay, hlxFnEnsureCss);
    hlxKeepAdd(box, hlxFnEnsureCss);
    document.addEventListener('keydown', hlxFnEsc, true);
    overlay.addEventListener('mousedown', hlxFnClose);
    const q = (sel) => box.querySelector(sel);
    q('#hlx-fn-x').addEventListener('click', hlxFnClose);
    q('#hlx-fn-close').addEventListener('click', hlxFnClose);
    const msg = q('#hlx-fn-msg');
    function render() {
      const advOn = hlxAdvancedOn();
      let nb = 0, na = 0;
      const list = q('#hlx-fn-list');
      list.innerHTML = '';
      HLX_PAGE_GROUPS.forEach((g) => {
        const feats = HLX_FEATS.filter((f) => f.pages.indexOf(g.id) !== -1);
        if (!feats.length) return;
        const h = document.createElement('div');
        h.className = 'hlx-fn-grp';
        h.textContent = g.name;
        list.appendChild(h);
        const cols = document.createElement('div');
        cols.className = 'hlx-fn-cols';
        const mk = (cls, title) => {
          const c = document.createElement('div');
          c.className = 'hlx-fn-col ' + cls;
          c.innerHTML = '<div class="hlx-fn-colh"><span></span><span class="hlx-fn-cnt"></span></div>';
          c.querySelector('.hlx-fn-colh span').textContent = title;
          return c;
        };
        const cb = mk('b', 'Cơ bản'), ca = mk('a', 'Nâng cao');
        let cntB = 0, cntA = 0;
        feats.forEach((f) => {
          const adv = hlxFeatTier(f.id, g.id) === 'adv';
          const it = document.createElement('div');
          it.className = 'hlx-fn-it';
          const n = document.createElement('div');
          n.className = 'n';
          n.textContent = f.name;
          if (adv && !advOn) {
            const lock = document.createElement('span');
            lock.className = 'hlx-fn-lock';
            lock.textContent = '🔒 máy này chưa có mã Nâng cao';
            n.appendChild(lock);
          }
          it.appendChild(n);
          if (f.desc && f.desc.length) {
            const ul = document.createElement('ul');
            f.desc.forEach((d) => { const li = document.createElement('li'); li.textContent = d; ul.appendChild(li); });
            it.appendChild(ul);
          }
          if (adv) { ca.appendChild(it); cntA++; na++; } else { cb.appendChild(it); cntB++; nb++; }
        });
        [[cb, cntB], [ca, cntA]].forEach(([c, k]) => {
          c.querySelector('.hlx-fn-cnt').textContent = String(k);
          if (!k) { const e = document.createElement('div'); e.className = 'hlx-fn-empty'; e.textContent = '— không có —'; c.appendChild(e); }
        });
        cols.appendChild(cb);
        cols.appendChild(ca);
        list.appendChild(cols);
      });
      q('#hlx-fn-sum').innerHTML = '<div class="hlx-fn-sum"><span>Helixfast <b>v' + HELIXFAST_VERSION + '</b></span>' +
        '<span class="hlx-fn-pill k">Đã kích hoạt: ' + (advOn ? 'Nâng cao' : 'Cơ bản') + '</span>' +
        '<span class="hlx-fn-pill b">Cơ bản: ' + nb + ' mục</span><span class="hlx-fn-pill a">Nâng cao: ' + na + ' mục</span></div>';
    }
    render();
    const reload = async () => {
      msg.textContent = 'Đang tải cấu hình từ cloud…';
      try { await hlxFeatPull(); msg.textContent = 'Đã cập nhật theo cấu hình mới nhất.'; }
      catch (err) { msg.textContent = 'Không tải được từ cloud, đang dùng bản lưu trên máy.'; }
      if (document.getElementById('hlx-fn-box')) render();
    };
    q('#hlx-fn-reload').addEventListener('click', reload);
    reload();
    hlxFnTimer = setInterval(() => { if (document.getElementById('hlx-fn-box')) render(); else hlxFnClose(); }, 3000);
  }
  function hlxOpenSettingsChooser() {
    hlxAdmEnsureCss();
    const ov = document.createElement('div');
    ov.className = 'hlx-icd-cf-ov';
    ov.style.zIndex = '1000002';
    const dlg = document.createElement('div');
    dlg.className = 'hlx-icd-cf';
    dlg.style.cssText = 'z-index:1000003;width:400px;max-width:92vw;padding:22px 24px;box-sizing:border-box;';
    dlg.innerHTML = '<div class="hlx-icd-cf-t" style="font-size:17px;margin-bottom:4px">⚙ Cài đặt</div>' +
      '<div class="hlx-icd-cf-x" style="margin-bottom:14px;color:#64748b">Chọn mục cần mở</div>' +
      '<div style="display:flex;flex-direction:column;gap:10px">' +
      '<button type="button" data-k="sync" style="width:100%;padding:12px 14px;border:0;border-radius:8px;background:#2563eb;color:#fff;font-size:14px;font-weight:700;cursor:pointer;text-align:left">☁ Đồng bộ đám mây</button>' +
      '<button type="button" data-k="adm" style="width:100%;padding:12px 14px;border:0;border-radius:8px;background:#7c3aed;color:#fff;font-size:14px;font-weight:700;cursor:pointer;text-align:left">🛠 Cấu hình của Admin</button>' +
      '<button type="button" data-k="no" style="width:100%;padding:9px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#475569;font-size:13px;font-weight:600;cursor:pointer">Đóng</button></div>';
    document.body.appendChild(ov);
    document.body.appendChild(dlg);
    hlxKeepAdd(ov, hlxAdmEnsureCss);
    hlxKeepAdd(dlg, hlxAdmEnsureCss);
    const onKey = (e) => { if (e.isTrusted && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); } };
    const done = () => { hlxKeepDrop(ov); hlxKeepDrop(dlg); ov.remove(); dlg.remove(); document.removeEventListener('keydown', onKey, true); };
    document.addEventListener('keydown', onKey, true);
    dlg.querySelector('[data-k="sync"]').addEventListener('click', () => { done(); hlxOpenSettingsDialog(); });
    dlg.querySelector('[data-k="adm"]').addEventListener('click', () => { done(); hlxOpenAdminLogin(); });
    dlg.querySelector('[data-k="no"]').addEventListener('click', done);
    ov.addEventListener('mousedown', done);
  }

  function hlxOpenSettingsDialog() {
    hlxStEnsureCss();
    hlxCloseSettingsDialog();
    const overlay = document.createElement('div');
    overlay.id = 'hlx-st-overlay';
    overlay.className = 'hlx-icd-overlay';
    const box = document.createElement('div');
    box.id = 'hlx-st-box';
    box.className = 'hlx-icd-box hlx-st-box';
    box.innerHTML =
      '<div class="hlx-icd-head"><span>⚙ Cài đặt</span><span class="hlx-icd-x" id="hlx-st-x">✕</span></div>' +
      '<div class="hlx-st-body">' +
      '<div class="hlx-st-h">☁ Đồng bộ đám mây</div>' +
      '<div class="hlx-icd-tip" style="padding:0 0 6px">Tự động đồng bộ <b>Liều dùng tự động</b>, <b>Cách dùng</b> và <b>Đổi tên ICD</b> giữa các máy. Chỉ gồm cài đặt của bạn, không có dữ liệu bệnh nhân. Đồng bộ theo tài khoản HIS đang đăng nhập: trên máy mới, đăng nhập cùng tài khoản rồi bật.</div>' +
      '<label class="hlx-icd-on" style="padding:6px 0 4px"><input type="checkbox" id="hlx-st-on"><span class="hlx-icd-sw"></span><span id="hlx-st-onl"></span></label>' +
      '<div class="hlx-st-lb">Mục đồng bộ (chọn mục cần đồng bộ)</div><div class="hlx-st-sel" id="hlx-st-sel"></div>' +
      '<div class="hlx-st-lb">Tài khoản đồng bộ</div><div class="hlx-st-acct" id="hlx-st-acct" style="font-weight:700;color:#1d4ed8"></div>' +
      '<div class="hlx-st-stat" id="hlx-st-stat"></div>' +
      '<div class="hlx-st-btns">' +
      '<button type="button" class="hlx-st-btn g wide" id="hlx-st-now">⟳ Đồng bộ ngay</button></div>' +
      '<div class="hlx-st-cap">💾 Sao lưu bằng file (trên máy này)</div>' +
      '<div class="hlx-st-grid">' +
      '<button type="button" class="hlx-st-btn out" id="hlx-st-backup">⬇ Tải bản sao lưu</button>' +
      '<button type="button" class="hlx-st-btn out" id="hlx-st-restore">📂 Khôi phục từ file</button>' +
      '<input type="file" id="hlx-st-file" accept=".json,application/json" style="display:none"></div>' +
      '<div class="hlx-st-cap">⚠ Ghi đè thủ công (một bên sẽ bị thay thế hoàn toàn)</div>' +
      '<div class="hlx-st-grid">' +
      '<button type="button" class="hlx-st-btn out b" id="hlx-st-pull">⬇ Tải từ cloud → máy này</button>' +
      '<button type="button" class="hlx-st-btn out o" id="hlx-st-push">⬆ Đẩy máy này → cloud</button></div>' +
      '</div>' +
      '<div class="hlx-icd-foot" style="justify-content:flex-end"><button type="button" class="hlx-icd-close" id="hlx-st-close">Đóng</button></div>';
    document.body.appendChild(overlay);
    document.body.appendChild(box);
    hlxKeepAdd(overlay, hlxStEnsureCss);
    hlxKeepAdd(box, hlxStEnsureCss);
    document.addEventListener('keydown', hlxStDialogEsc, true);
    overlay.addEventListener('mousedown', hlxCloseSettingsDialog);
    const q = (id) => box.querySelector(id);
    const onCb = q('#hlx-st-on'), stat = q('#hlx-st-stat');
    const cfg0 = hlxSyncCfg();
    onCb.checked = !!cfg0.on;
    const acctEl = q('#hlx-st-acct');
    const showAcct = () => { const a = hlxSyncAccount(); acctEl.textContent = a ? a.name : 'Chưa đọc được tên tài khoản HIS'; acctEl.style.color = a ? '#1d4ed8' : '#dc2626'; };
    showAcct();
    const selBox = q('#hlx-st-sel');
    const drawSel = () => {
      const cur = hlxSyncSelKeys();
      selBox.textContent = '';
      const mk = (label, checked, onChange, bold) => { const l = document.createElement('label'); l.className = 'hlx-st-chk'; const i = document.createElement('input'); i.type = 'checkbox'; i.checked = checked; i.addEventListener('change', () => onChange(i.checked)); const sp = document.createElement('span'); sp.textContent = label; if (bold) sp.style.fontWeight = '700'; l.append(i, sp); selBox.appendChild(l); };
      mk('Tất cả (' + HLX_SYNC_KEYS.length + ' mục)', cur.length === HLX_SYNC_KEYS.length, (on) => { const c = hlxSyncCfg(); c.sel = on ? HLX_SYNC_KEYS.slice() : []; hlxSyncCfgSave(c); drawSel(); }, true);
      HLX_SYNC_KEYS.forEach((k) => mk(HLX_SYNC_LABELS[k] || k, cur.indexOf(k) >= 0, (on) => { const c = hlxSyncCfg(); const set = new Set(hlxSyncSelKeys()); if (on) set.add(k); else set.delete(k); c.sel = HLX_SYNC_KEYS.filter((x) => set.has(x)); hlxSyncCfgSave(c); drawSel(); }));
    };
    drawSel();
    const fmt = (t) => new Date(t).toLocaleString('vi-VN');
    function paint() {
      const c = hlxSyncCfg();
      q('#hlx-st-onl').textContent = onCb.checked ? 'Đồng bộ tự động: BẬT' : 'Đồng bộ tự động: TẮT';
      const rt = hlxSyncRt;
      let t = rt.msg || (c.last ? 'Lần đồng bộ cuối: ' + fmt(c.last) : 'Chưa đồng bộ lần nào.');
      if (!rt.msgErr && rt.msg && c.last) t = fmt(c.last) + '\n' + t;
      stat.textContent = t;
      stat.classList.toggle('err', !!rt.msgErr);
    }
    const saveFields = () => {
      const c = hlxSyncCfg();
      hlxSyncCfgSave(c);
    };
    paint();
    const tick = setInterval(() => { if (!document.getElementById('hlx-st-box')) clearInterval(tick); else paint(); }, 800);
    function setOn(v) {
      const c = hlxSyncCfg();
      c.on = v;
      hlxSyncCfgSave(c);
      onCb.checked = v;
      paint();
    }
    onCb.addEventListener('change', () => {
      const want = onCb.checked;
      onCb.checked = !want;
      paint();
      if (!want) {
        hlxStAsk('Tắt đồng bộ tự động?', 'Thay đổi trên máy này sẽ không còn được gửi lên đám mây.', [{ label: 'Xác nhận', color: '#16a34a', fn: () => setOn(false) }, { label: 'Hủy' }]);
        return;
      }
      saveFields();
      showAcct();
      hlxStAskOk('Bật đồng bộ tự động', 'Cài đặt sẽ được đồng bộ qua đám mây theo tài khoản HIS của bạn. Gõ OK để xác nhận.', () => {
      hlxSyncRt.msg = 'Đang kiểm tra đám mây…'; hlxSyncRt.msgErr = false; paint();
      hlxSyncRun('probe').then((r) => {
        if (!r.ok) { paint(); return; }
        const doPull = () => hlxSyncRun('pull').then((x) => { if (x.ok) setOn(true); paint(); });
        const doPush = () => hlxSyncRun('push').then((x) => { if (x.ok) setOn(true); paint(); });
        if (r.remoteCount > 0) {
          hlxStAsk('Đám mây đã có dữ liệu', 'Mã đồng bộ này đã có cài đặt trên đám mây. Bạn muốn dùng bên nào?', [
            { label: '⬇ Dùng dữ liệu đám mây', color: '#2563eb', fn: doPull },
            { label: '⬆ Giữ máy này, đẩy lên', color: '#ea580c', fn: doPush },
            { label: 'Hủy' },
          ]);
        } else {
          doPush();
        }
      });
      });
    });
    q('#hlx-st-now').addEventListener('click', () => { saveFields(); hlxSyncRun('now').then(paint); paint(); });
    q('#hlx-st-pull').addEventListener('click', () => {
      saveFields();
      hlxStAsk('Tải từ đám mây?', 'Cài đặt trên máy này sẽ bị ghi đè bằng dữ liệu trên đám mây.', [{ label: 'Tải về', color: '#2563eb', fn: () => { hlxSyncRun('pull').then(paint); paint(); } }, { label: 'Hủy' }]);
    });
    q('#hlx-st-push').addEventListener('click', () => {
      saveFields();
      hlxStAsk('Đẩy lên đám mây?', 'Dữ liệu trên đám mây sẽ bị ghi đè bằng cài đặt của máy này. Cần nhập mật khẩu tải lên.', [{ label: 'Đẩy lên', color: '#ea580c', fn: () => { hlxSyncRun('push').then(paint); paint(); } }, { label: 'Hủy' }]);
    });
    q('#hlx-st-backup').addEventListener('click', () => {
      try {
        const data = {};
        HLX_SYNC_KEYS.forEach((k) => { const v = hlxStoreGet(k); if (v != null) data[k] = v; });
        const d = new Date(), p2 = (n) => String(n).padStart(2, '0');
        const stamp = d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '-' + p2(d.getHours()) + p2(d.getMinutes());
        const out = { app: 'helixfast', type: 'settings-backup', version: HELIXFAST_VERSION, exported: d.toISOString(), data };
        hlxDownloadBlob(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }), 'helixfast-backup-' + stamp + '.json');
      } catch (err) { alert('Không tải được bản sao lưu: ' + err.message); }
    });
    q('#hlx-st-restore').addEventListener('click', () => { const f = q('#hlx-st-file'); f.value = ''; f.click(); });
    q('#hlx-st-file').addEventListener('change', (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      const rd = new FileReader();
      rd.onload = () => {
        let data = null;
        try {
          const o = JSON.parse(String(rd.result));
          if (o && o.app === 'helixfast' && o.type === 'settings-backup' && o.data && typeof o.data === 'object') data = o.data;
        } catch (err) { data = null; }
        const keys = data ? HLX_SYNC_KEYS.filter((k) => typeof data[k] === 'string') : [];
        let bad = false;
        keys.forEach((k) => { try { JSON.parse(data[k]); } catch (err) { if (k !== 'hlx_dose_native_v1' && k !== 'hlx_route_native_v1') bad = true; } });
        if (!data || !keys.length || bad) { alert('File không hợp lệ: không phải bản sao lưu Helixfast.'); return; }
        hlxStAsk('Khôi phục từ file?', 'Cài đặt trên máy này sẽ bị thay bằng nội dung file "' + file.name + '". Nên tải bản sao lưu hiện tại trước khi khôi phục.', [{
          label: 'Khôi phục', color: '#2563eb', fn: () => {
            try {
              keys.forEach((k) => {
                let v = data[k];
                if (k === 'hlx_dose_rules_v1') {
                  const o = JSON.parse(v), now = Date.now();
                  if (Array.isArray(o.drugs)) o.drugs.forEach((d) => { if (hlxDoseHas(d)) d.mt = now; });
                  o.updated = now;
                  v = JSON.stringify(o);
                }
                hlxStoreSet(k, v);
              });
              hlxSyncInvalidate();
              alert('Đã khôi phục ' + keys.length + ' mục cài đặt. Nếu đang bật đồng bộ, dữ liệu sẽ tự gộp lên cloud. Tải lại trang (F5) để áp dụng đầy đủ.');
            } catch (err) { alert('Khôi phục lỗi: ' + err.message); }
          },
        }, { label: 'Hủy' }]);
      };
      rd.onerror = () => alert('Không đọc được file.');
      rd.readAsText(file);
    });
    q('#hlx-st-close').addEventListener('click', hlxCloseSettingsDialog);
    q('#hlx-st-x').addEventListener('click', hlxCloseSettingsDialog);
  }

  function hlxNsaidNorm(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }
  const HLX_NSAID_KEY = 'helixfast_nsaid_isch_v1';
  const HLX_NSAID_DEF_DRUGS = ['diclofenac', 'ibuprofen', 'meloxicam', 'piroxicam', 'tenoxicam', 'naproxen', 'ketoprofen', 'dexketoprofen', 'indomethacin', 'indometacin', 'aceclofenac', 'mefenamic', 'ketorolac', 'lornoxicam', 'nabumetone', 'sulindac', 'etodolac', 'nimesulide', 'celecoxib', 'etoricoxib', 'parecoxib', 'valdecoxib', 'rofecoxib', 'voltaren', 'mobic', 'brufen', 'nurofen', 'apranax', 'celebrex', 'arcoxia', 'feldene', 'toradol', 'airtal', 'coxnis', 'ponstan'];
  const HLX_NSAID_DEF_ICDS = ['I20', 'I25'];
  const HLX_NSAID_TOPICAL = ['gel', 'cream', 'kem', 'ointment', 'patch', 'spray', 'xit', 'lotion', 'emulgel'];
  let hlxNsaidCache = null, hlxNsaidRaw = null;
  function hlxNsaidCfg() {
    const raw = hlxStoreGet(HLX_NSAID_KEY) || '';
    if (hlxNsaidCache && raw === hlxNsaidRaw) return hlxNsaidCache;
    let c = {};
    try { c = JSON.parse(raw || '{}') || {}; } catch (err) { c = {}; }
    const norm = (a, d) => (Array.isArray(a) && a.length ? a : d).map((x) => hlxNsaidNorm(x)).filter(Boolean);
    hlxNsaidCache = {
      on: c.on !== false,
      drugsRaw: Array.isArray(c.drugs) && c.drugs.length ? c.drugs : HLX_NSAID_DEF_DRUGS,
      icdsRaw: Array.isArray(c.icds) && c.icds.length ? c.icds : HLX_NSAID_DEF_ICDS,
      drugs: norm(c.drugs, HLX_NSAID_DEF_DRUGS),
      icds: (Array.isArray(c.icds) && c.icds.length ? c.icds : HLX_NSAID_DEF_ICDS).map((x) => String(x).replace(/[\s.]/g, '').toUpperCase().replace(/X+$/, '')).filter(Boolean)
    };
    hlxNsaidRaw = raw;
    return hlxNsaidCache;
  }
  function hlxNsaidSave(o) {
    try { hlxStoreSet(HLX_NSAID_KEY, JSON.stringify(o)); } catch (err) {}
    hlxNsaidCache = null;
    hlxNsaidSig = '';
  }
  function hlxNsaidIsNsaid(name, cfg) {
    const n = hlxNsaidNorm(name);
    if (!n) return false;
    const toks = n.split(' ');
    if (toks.some((t) => HLX_NSAID_TOPICAL.indexOf(t) !== -1)) return false;
    const hay = ' ' + n;
    return cfg.drugs.some((k) => hay.indexOf(' ' + k) !== -1);
  }
  function hlxNsaidIcds() {
    const out = [];
    document.querySelectorAll('.icd-selector-custom .ng-value').forEach((e) => {
      const t = (e.textContent || '').replace(/\s+/g, ' ').trim();
      const m = t.match(/^[A-Za-z]\d{2}(\.\w+)?/);
      if (m && out.indexOf(m[0].toUpperCase()) === -1) out.push(m[0].toUpperCase());
    });
    return out;
  }
  function hlxNsaidEnsureCss() {
    if (document.getElementById('hlx-nsaid-css')) return;
    const s = document.createElement('style');
    s.id = 'hlx-nsaid-css';
    s.textContent =
      '#hlx-nsaid-bar,#hlx-nsaid-bar *,#hlx-ns-dlg,#hlx-ns-dlg *{font-family:inherit;box-sizing:border-box;opacity:1 !important}' +
      '#hlx-nsaid-bar{position:fixed;top:122px;left:50%;transform:translateX(-50%);z-index:100061;width:620px;max-width:94vw;padding:16px 46px 14px 18px;border-radius:12px;background:#fff1f2 !important;color:#1f2937 !important;box-shadow:0 14px 34px rgba(0,0,0,.35);border:2px solid #dc2626;border-left-width:8px;font-size:14px;line-height:1.55}' +
      '#hlx-nsaid-bar .t{font-size:16px;font-weight:700;color:#b91c1c !important;margin-bottom:4px}' +
      '#hlx-nsaid-bar .m{color:#1f2937 !important;font-weight:400}' +
      '#hlx-nsaid-bar .m b{color:#b91c1c !important;font-weight:700}' +
      '#hlx-nsaid-bar .sub{font-size:13px;color:#4b5563 !important;margin-top:6px;font-weight:400}' +
      '#hlx-nsaid-bar .x{position:absolute;top:8px;right:12px;cursor:pointer;font-size:20px;line-height:1;color:#7f1d1d !important}' +
      '#hlx-nsaid-bar .bt{display:flex;gap:10px;margin-top:12px;flex-wrap:wrap}' +
      '#hlx-nsaid-bar button{border-radius:8px;padding:8px 16px;font-size:14px;font-weight:700;cursor:pointer;border:1px solid transparent}' +
      '#hlx-nsaid-bar button.del{background:#dc2626 !important;color:#fff !important}' +
      '#hlx-nsaid-bar button.del:hover{background:#b91c1c !important}' +
      '#hlx-nsaid-bar button.ok{background:#fff !important;color:#374151 !important;border-color:#9ca3af}' +
      '#hlx-nsaid-bar button.ok:hover{background:#f3f4f6 !important}' +
      'tr.hlx-nsaid-row > td{background:#fee2e2 !important}' +
      '#hlx-ns-ov{position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:1000002}' +
      '#hlx-ns-dlg{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:1000003;width:640px;max-width:95vw;max-height:92vh;display:flex;flex-direction:column;background:#fff;color:#1f2937;border-radius:14px;box-shadow:0 24px 64px rgba(15,23,42,.45);overflow:hidden;font-size:14px}' +
      '#hlx-ns-dlg .hd{display:flex;align-items:center;justify-content:space-between;padding:16px 22px;background:linear-gradient(90deg,#b91c1c,#dc2626);color:#fff;font-size:17px;font-weight:700}' +
      '#hlx-ns-dlg .hd span.x{cursor:pointer;font-size:20px}' +
      '#hlx-ns-dlg .bd{padding:16px 22px;overflow:auto}' +
      '#hlx-ns-dlg .tip{color:#4b5563;margin-bottom:12px;line-height:1.5}' +
      '#hlx-ns-dlg .sw{display:flex;align-items:center;gap:10px;font-weight:700;margin-bottom:14px;cursor:pointer}' +
      '#hlx-ns-dlg .sw input{width:18px;height:18px}' +
      '#hlx-ns-dlg .lb{font-weight:700;margin:14px 0 6px;display:flex;justify-content:space-between;align-items:baseline}' +
      '#hlx-ns-dlg .lb small{font-weight:400;color:#6b7280}' +
      '#hlx-ns-dlg .chips{display:flex;flex-wrap:wrap;gap:6px;padding:8px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;min-height:44px;cursor:text}' +
      '#hlx-ns-dlg .chip{display:inline-flex;align-items:center;gap:6px;background:#fee2e2;color:#991b1b;border:1px solid #fecaca;border-radius:999px;padding:2px 6px 2px 10px;font-size:13px;font-weight:600}' +
      '#hlx-ns-dlg .chip.i{background:#e0e7ff;color:#3730a3;border-color:#c7d2fe}' +
      '#hlx-ns-dlg .chip b{cursor:pointer;font-weight:700;opacity:.7}' +
      '#hlx-ns-dlg .chip b:hover{opacity:1}' +
      '#hlx-ns-dlg .chips input{flex:1;min-width:160px;border:0;outline:0;background:transparent;font-size:13.5px;padding:3px 4px}' +
      '#hlx-ns-dlg .test{display:flex;gap:8px;margin-top:6px}' +
      '#hlx-ns-dlg .test input{flex:1;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:13.5px}' +
      '#hlx-ns-dlg .res{margin-top:6px;min-height:20px;font-weight:600}' +
      '#hlx-ns-dlg .ft{display:flex;gap:8px;justify-content:space-between;padding:12px 22px;border-top:1px solid #e5e7eb;background:#f9fafb}' +
      '#hlx-ns-dlg .ft button{padding:8px 16px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;cursor:pointer;font-weight:600;font-size:13.5px;color:#374151}' +
      '#hlx-ns-dlg .ft button.pri{background:#dc2626;border-color:#dc2626;color:#fff}';
    document.head.appendChild(s);
  }
  let hlxNsaidSig = '', hlxNsaidDismissed = '';
  function hlxNsaidClear() {
    const b = document.getElementById('hlx-nsaid-bar');
    if (b) b.remove();
    document.querySelectorAll('tr.hlx-nsaid-row').forEach((r) => r.classList.remove('hlx-nsaid-row'));
  }
  function hlxNsaidScan(cfg) {
    const hits = [];
    findRxTables().forEach((t) => {
      const tb = t.querySelector('tbody');
      if (!tb) return;
      getRxRows(tb).forEach((row) => {
        const nc = rxNameCell(row);
        const name = nc ? nc.textContent.replace(/\s+/g, ' ').trim() : '';
        if (name && hlxNsaidIsNsaid(name, cfg)) hits.push({ name: name.replace(/\(.*$/, '').trim() || name, row });
      });
    });
    const icds = hlxNsaidIcds().filter((c) => hlxNsaidIcdHit(c, cfg));
    return { hits, icds };
  }
  function hlxNsaidIcdHit(code, cfg) {
    const k = String(code).replace(/[\s.]/g, '').toUpperCase();
    return cfg.icds.some((p) => k.indexOf(p) === 0);
  }
  function hlxNsaidDelete() {
    const cfg = hlxNsaidCfg();
    const rows = hlxNsaidScan(cfg).hits.map((h) => h.row);
    if (!rows.length) return;
    const tbl = rows[0].closest('table');
    rows.forEach((row) => {
      const c0 = row.cells[0];
      if (!c0 || c0.querySelector('.p-checkbox-checked')) return;
      const box = c0.querySelector('.p-checkbox-box') || c0.querySelector('input[type="checkbox"]');
      if (box) box.click();
    });
    let tries = 0;
    const find = () => {
      const root = (tbl && tbl.closest('p-table')) || document;
      return Array.from(root.querySelectorAll('.p-datatable-footer button')).find((b) => b.textContent.replace(/\s+/g, ' ').trim() === 'Xóa');
    };
    const go = () => {
      const b = find();
      if (b && !b.disabled) { b.click(); return; }
      if (++tries < 15) { setTimeout(go, 120); return; }
      try { alert('Đã tích chọn thuốc NSAID nhưng chưa bấm được nút Xóa. Vui lòng bấm nút Xóa ở cuối bảng đơn thuốc.'); } catch (err) {}
    };
    setTimeout(go, 150);
  }
  function hlxNsaidTick() {
    try {
      if (!examIsPage() || !hlxFeatOn('nsaidisch')) { if (hlxNsaidSig !== 'off') { hlxNsaidClear(); hlxNsaidSig = 'off'; } return; }
      const cfg = hlxNsaidCfg();
      if (!cfg.on) { if (hlxNsaidSig !== 'off') { hlxNsaidClear(); hlxNsaidSig = 'off'; } return; }
      const { hits, icds } = hlxNsaidScan(cfg);
      const active = hits.length > 0 && icds.length > 0;
      const sig = active ? hits.map((h) => h.name).join('|') + '#' + icds.join('|') : 'none';
      const rowsMarked = document.querySelectorAll('tr.hlx-nsaid-row').length;
      if (sig === hlxNsaidSig && (!active || rowsMarked === hits.length)) return;
      hlxNsaidSig = sig;
      hlxNsaidClear();
      if (!active) { hlxNsaidDismissed = ''; return; }
      hlxNsaidEnsureCss();
      hits.forEach((h) => h.row.classList.add('hlx-nsaid-row'));
      if (hlxNsaidDismissed === sig) return;
      const names = Array.from(new Set(hits.map((h) => h.name)));
      const bar = document.createElement('div');
      bar.id = 'hlx-nsaid-bar';
      bar.innerHTML = '<div class="t">⚠ Chống chỉ định thuốc NSAID</div>' +
        '<div class="m">Toa có <b class="n"></b> ở bệnh nhân có chẩn đoán thiếu máu cơ tim cục bộ (<b class="c"></b>).</div>' +
        '<div class="sub">NSAID làm tăng nguy cơ biến cố tim mạch (nhồi máu cơ tim, đột quỵ) ở bệnh nhân bệnh mạch vành. Cân nhắc đổi thuốc giảm đau khác (ví dụ paracetamol).</div>' +
        '<div class="bt"><button type="button" class="del"></button><button type="button" class="ok">Xem xét lại</button></div><span class="x" title="Đóng">✕</span>';
      bar.querySelector('.n').textContent = names.join(', ');
      bar.querySelector('.c').textContent = icds.join(', ');
      bar.querySelector('.del').textContent = names.length > 1 ? 'Xóa ' + names.length + ' thuốc NSAID này' : 'Xóa thuốc này';
      const close = () => { hlxNsaidDismissed = sig; bar.remove(); };
      bar.querySelector('.x').addEventListener('click', close);
      bar.querySelector('.ok').addEventListener('click', close);
      bar.querySelector('.del').addEventListener('click', () => { bar.remove(); hlxNsaidDelete(); });
      document.body.appendChild(bar);
    } catch (err) {}
  }
  setInterval(hlxNsaidTick, 800);

  function hlxOpenNsaidDialog() {
    hlxNsaidEnsureCss();
    const old = document.getElementById('hlx-ns-dlg');
    if (old) return;
    const cfg = hlxNsaidCfg();
    let drugs = cfg.drugsRaw.slice(), icds = cfg.icdsRaw.slice();
    const ov = document.createElement('div');
    ov.id = 'hlx-ns-ov';
    const dlg = document.createElement('div');
    dlg.id = 'hlx-ns-dlg';
    dlg.innerHTML =
      '<div class="hd"><span>❤ Cảnh báo NSAID + thiếu máu cơ tim</span><span class="x">✕</span></div>' +
      '<div class="bd">' +
      '<div class="tip">Khi toa có thuốc <b>NSAID</b> mà phần chẩn đoán có mã ICD thuộc danh sách bên dưới, hệ thống hiện cảnh báo, tô đỏ dòng thuốc và cho phép xóa nhanh. Chỉ cảnh báo, không chặn lưu toa. Thuốc dạng gel, kem, xịt, dán được bỏ qua.</div>' +
      '<label class="sw"><input type="checkbox" id="hlx-ns-on"> Bật cảnh báo</label>' +
      '<div class="lb">Mã ICD cần cảnh báo <small>Gõ đầu mã rồi Enter. "I25" bao gồm cả I25.0, I25.1 … I25.9</small></div>' +
      '<div class="chips" id="hlx-ns-icds"></div>' +
      '<div class="lb">Thuốc NSAID <small>Tên hoạt chất hoặc biệt dược, gõ rồi Enter</small></div>' +
      '<div class="chips" id="hlx-ns-drugs"></div>' +
      '<div class="lb">Thử nhanh</div>' +
      '<div class="test"><input id="hlx-ns-td" placeholder="Tên thuốc, ví dụ: Mobic 15mg"><input id="hlx-ns-ti" placeholder="Mã ICD, ví dụ: I25.9"></div>' +
      '<div class="res" id="hlx-ns-res"></div></div>' +
      '<div class="ft"><button type="button" id="hlx-ns-reset">Khôi phục mặc định</button><span style="display:flex;gap:8px"><button type="button" id="hlx-ns-cancel">Đóng</button><button type="button" class="pri" id="hlx-ns-save">Lưu</button></span></div>';
    document.body.appendChild(ov);
    document.body.appendChild(dlg);
    hlxKeepAdd(ov, hlxNsaidEnsureCss);
    hlxKeepAdd(dlg, hlxNsaidEnsureCss);
    const q = (s) => dlg.querySelector(s);
    q('#hlx-ns-on').checked = cfg.on;
    const split = (v) => String(v || '').split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
    const mk = (host, list, cls, ph) => {
      const draw = () => {
        host.innerHTML = '';
        list.forEach((v, i) => {
          const c = document.createElement('span');
          c.className = 'chip ' + cls;
          const t = document.createElement('span');
          t.textContent = v;
          const x = document.createElement('b');
          x.textContent = '×';
          x.addEventListener('click', (e) => { e.stopPropagation(); list.splice(i, 1); draw(); });
          c.appendChild(t); c.appendChild(x);
          host.appendChild(c);
        });
        const inp = document.createElement('input');
        inp.placeholder = ph;
        const add = () => { split(inp.value).forEach((v) => { if (list.map((a) => a.toLowerCase()).indexOf(v.toLowerCase()) === -1) list.push(v); }); draw(); const n = host.querySelector('input'); if (n) n.focus(); };
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); e.stopPropagation(); add(); }
          else if (e.key === 'Backspace' && !inp.value && list.length) { list.pop(); draw(); host.querySelector('input').focus(); }
        });
        inp.addEventListener('blur', () => { if (inp.value.trim()) add(); });
        host.appendChild(inp);
      };
      host.addEventListener('click', () => { const n = host.querySelector('input'); if (n) n.focus(); });
      draw();
      return draw;
    };
    let redraw1 = mk(q('#hlx-ns-icds'), icds, 'i', 'Thêm mã ICD…');
    let redraw2 = mk(q('#hlx-ns-drugs'), drugs, '', 'Thêm thuốc…');
    const live = () => ({ drugs: drugs.map(hlxNsaidNorm).filter(Boolean), icds: icds.map((x) => String(x).replace(/[\s.]/g, '').toUpperCase().replace(/X+$/, '')).filter(Boolean) });
    const test = () => {
      const d = q('#hlx-ns-td').value.trim(), i = q('#hlx-ns-ti').value.trim();
      const parts = [];
      const lv = live();
      if (d) parts.push(hlxNsaidIsNsaid(d, lv) ? '<span style="color:#b91c1c">● "' + d.replace(/</g, '&lt;') + '" được nhận là NSAID</span>' : '<span style="color:#6b7280">○ "' + d.replace(/</g, '&lt;') + '" không phải NSAID theo danh sách</span>');
      if (i) parts.push(hlxNsaidIcdHit(i, lv) ? '<span style="color:#b91c1c">● Mã ' + i.replace(/</g, '&lt;') + ' thuộc nhóm cần cảnh báo</span>' : '<span style="color:#6b7280">○ Mã ' + i.replace(/</g, '&lt;') + ' không thuộc nhóm cảnh báo</span>');
      q('#hlx-ns-res').innerHTML = parts.join('<br>');
    };
    q('#hlx-ns-td').addEventListener('input', test);
    q('#hlx-ns-ti').addEventListener('input', test);
    const onKey = (e) => { if (e.isTrusted && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); } };
    const done = () => { hlxKeepDrop(ov); hlxKeepDrop(dlg); ov.remove(); dlg.remove(); document.removeEventListener('keydown', onKey, true); };
    document.addEventListener('keydown', onKey, true);
    q('.hd .x').addEventListener('click', done);
    q('#hlx-ns-cancel').addEventListener('click', done);
    q('#hlx-ns-reset').addEventListener('click', () => {
      drugs.splice(0, drugs.length, ...HLX_NSAID_DEF_DRUGS);
      icds.splice(0, icds.length, ...HLX_NSAID_DEF_ICDS);
      redraw1(); redraw2(); test();
    });
    q('#hlx-ns-save').addEventListener('click', () => {
      hlxNsaidSave({ on: q('#hlx-ns-on').checked, drugs: drugs.slice(), icds: icds.slice() });
      hlxNsaidDismissed = '';
      done();
    });
    ov.addEventListener('mousedown', done);
  }

  function hlxShowCtxMenu(x, y) {
    hlxRouteEnsureCss();
    const old = document.getElementById('hlx-ctx-menu');
    if (old) { hlxKeepDrop(old); old.remove(); }
    const menu = document.createElement('div');
    menu.id = 'hlx-ctx-menu';
    const killMenu = () => { hlxKeepDrop(menu); menu.remove(); };
    const head = document.createElement('div');
    head.className = 'hlx-cm-head';
    head.innerHTML = '<span>⚡ Helixfast</span><small>v' + HELIXFAST_VERSION + '</small>';
    menu.appendChild(head);
    const items = [
      { ico: '📊', label: 'Thống kê số liệu KCB', c: 'blue', fn: () => { try { if (HLX_STATS) HLX_STATS.open(); } catch (err) {  } } },
      'sep',
      { ico: '📋', label: 'Liều dùng tự động', c: 'blue', fn: () => hlxOpenDoseDialog() },
      { ico: '💊', label: 'Cách dùng', c: 'green', fn: () => hlxOpenRouteDialog() },
      { ico: '🏷', label: 'Đổi tên ICD mặc định', c: 'amber', fn: () => hlxOpenIcdDialog() },
      { ico: '❤', label: 'Cảnh báo NSAID + thiếu máu cơ tim', c: 'rose', fn: () => hlxOpenNsaidDialog() },
      examIsPage() ? { ico: '📝', label: 'DS làm bệnh án ngoại trú', c: 'teal', fn: () => banOpenPanel() } : null,
      'sep',
      { ico: '⟳', label: 'Cập nhật', c: 'violet', fn: () => openUpdateDialog(), badge: hlxUpdState.hasNew ? 'v' + hlxUpdState.remote : '' },
      { ico: '🔑', label: 'Bản quyền', c: 'rose', fn: () => openLicenseDialog() },
      'sep',
      { ico: '⚙', label: 'Cài đặt', c: 'slate', fn: () => hlxOpenSettingsChooser() },
      { ico: '🧩', label: 'Chức năng của công cụ', c: 'teal', fn: () => hlxOpenFeatureList() },
    ];
    const licOk = (() => { try { return !!hlxGetLicenseStatus().valid; } catch (err) { return false; } })();
    items.filter(Boolean).forEach((it) => {
      if (it === 'sep') {
        const sp = document.createElement('div');
        sp.className = 'hlx-cm-sep';
        menu.appendChild(sp);
        return;
      }
      const locked = !licOk && it.label !== 'Bản quyền';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-c', it.c);
      if (locked) {
        btn.disabled = true;
        btn.title = 'Cần kích hoạt bản quyền để dùng chức năng này';
        btn.style.setProperty('opacity', '0.35', 'important');
        btn.style.setProperty('cursor', 'not-allowed', 'important');
        btn.style.setProperty('filter', 'grayscale(1)', 'important');
      }
      const ico = document.createElement('span');
      ico.className = 'hlx-cm-ico';
      ico.textContent = it.ico;
      const lbl = document.createElement('span');
      lbl.className = 'hlx-cm-lbl';
      lbl.textContent = it.label;
      btn.appendChild(ico);
      btn.appendChild(lbl);
      if (it.badge) {
        const bd = document.createElement('span');
        bd.className = 'hlx-cm-badge';
        bd.textContent = 'Mới ' + it.badge;
        btn.appendChild(bd);
      }
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (locked) return;
        killMenu();
        it.fn();
      });
      menu.appendChild(btn);
    });
    menu.style.visibility = 'hidden';
    document.body.appendChild(menu);
    hlxKeepAdd(menu, hlxRouteEnsureCss);
    const r = menu.getBoundingClientRect();
    menu.style.left = Math.max(4, Math.min(x, window.innerWidth - r.width - 4)) + 'px';
    menu.style.top = Math.max(4, Math.min(y, window.innerHeight - r.height - 4)) + 'px';
    menu.style.visibility = 'visible';
    const close = (ev) => {
      if (ev && !ev.isTrusted) return;
      if (ev && ev.type === 'keydown' && ev.key !== 'Escape') return;
      if (ev && ev.type === 'mousedown' && menu.contains(ev.target)) return;
      killMenu();
      document.removeEventListener('mousedown', close, true);
      document.removeEventListener('keydown', close, true);
    };
    setTimeout(() => {
      document.addEventListener('mousedown', close, true);
      document.addEventListener('keydown', close, true);
    }, 0);
  }

  const ROUTE_COMBO_SELECTOR = 'ng-combobox[formcontrolname="ph_route"]';
  let hlxRouteSt = null;

  function hlxRouteClean(t) {
    return String(t || '').replace(/\s+/g, ' ').trim();
  }
  function hlxRouteCurrent(combo) {
    const v = combo && combo.querySelector('.ng-value-label');
    return v ? hlxRouteClean(v.textContent) : '';
  }
  function hlxPharmacySelectedText() {
    const host = document.querySelector('ng-selector[formcontrolname="pharmacy"]');
    if (!host) return '';
    for (const t of host.querySelectorAll('.text')) {
      const s = hlxRouteClean(t.textContent);
      if (s && !t.classList.contains('default') && !/^chọn/i.test(s)) return s;
    }
    return '';
  }
  function rxNapAndRefocus() {
    setTimeout(() => tryClickNapButton(), SUPPLY_QTY_RECALC_DELAY_MS);
    hlxHoldThuocFocus(8000);
  }

  function hlxRouteOnPharmacyEnter(input) {
    if (hlxRouteSt) hlxRouteSt.cancelled = true;
    const st = { done: false, cancelled: false, typed: false, wantNap: false, swallow: false, buf: [] };
    hlxRouteSt = st;

    const dd = input.closest('.ui.dropdown');
    const hi = dd && dd.querySelector('.menu .item.selected');
    const pre = hi && hi.offsetParent !== null ? hlxRouteClean(hi.textContent) : '';
    const before = hlxPharmacySelectedText();

    const onKey = (e) => {
      if (!e.isTrusted || st.cancelled) return;
      if (/^(Shift|Control|Alt|Meta|CapsLock)$/.test(e.key)) return;
      if (st.swallow) {
        if (e.key === 'Enter') st.wantNap = true;
        else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { st.buf.push(e.key); st.typed = true; }
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      } else if (e.key.length === 1 || e.key === 'Backspace') {
        st.typed = true;
      }
    };
    window.addEventListener('keydown', onKey, true);

    const finish = () => {
      window.removeEventListener('keydown', onKey, true);
      document.body.classList.remove('hlx-route-guard');
      if (st.done) return;
      st.done = true;
      if (hlxRouteSt === st) hlxRouteSt = null;
      if (st.wantNap && !st.cancelled) rxNapAndRefocus();
    };

    const t0 = Date.now();
    let enabledSince = 0;
    const tick = () => {
      if (st.cancelled) { finish(); return; }
      if (Date.now() - t0 > 3500) { finish(); return; }
      const cur = hlxPharmacySelectedText();
      const name = pre || (cur && cur !== before ? cur : '');
      const combo = hlxQ(ROUTE_COMBO_SELECTOR);
      const sel = combo && combo.querySelector('ng-select');
      const enabled = !!sel && !sel.classList.contains('ng-select-disabled');
      if (enabled && !enabledSince) enabledSince = Date.now();
      if (name && enabled) {
        try { hlxDoseApply(name); } catch (err) {  }
        setTimeout(() => (hlxRouteNative() ? finish() : hlxRouteApply(name, st, finish)), 200);
        return;
      }
      if (enabled && Date.now() - enabledSince > 800 && !name) { finish(); return; }
      setTimeout(tick, 100);
    };
    setTimeout(tick, 100);
  }

  async function hlxRouteApply(name, st, finish) {
    const res = hlxRouteResolve(name, null, hlxDoseUnitText());
    const target = res.route;

    const combo = hlxQ(ROUTE_COMBO_SELECTOR);
    try {
      if (st.cancelled || !combo) return;
      if (!target) return;
      if (res.inj && /^(tiêm|truyền|pha)/.test(hlxRouteNorm(hlxRouteCurrent(combo)))) return;
      if (hlxRouteNorm(hlxRouteCurrent(combo)) === hlxRouteNorm(target)) return;

      const dayEl0 = hlxQ(SUPPLY_DAY_SELECTOR);
      hlxRouteEnsureCss();
      hlxStopDayHold();
      st.swallow = true;
      document.body.classList.add('hlx-route-guard');

      const container = combo.querySelector('.ng-select-container');
      let ok = false;
      for (let attempt = 0; attempt < 2 && !ok && container; attempt++) {
        container.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        const inp = await baWaitFor(() => combo.querySelector('.ng-input input'), 1500);
        if (!inp) continue;
        setNativeValue(inp, target);
        const opt = await baWaitFor(() => {
          const id = inp.getAttribute('aria-controls');
          const panel = (id && document.getElementById(id)) || document.querySelector('.ng-dropdown-panel');
          if (!panel) return null;
          return Array.from(panel.querySelectorAll('.ng-option')).find(
            (o) => hlxRouteNorm(o.textContent) === hlxRouteNorm(target)
          ) || null;
        }, 2000);
        if (opt) {
          opt.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
          ok = !!(await baWaitFor(() => hlxRouteNorm(hlxRouteCurrent(combo)) === hlxRouteNorm(target), 1200));
        }
        if (!ok) {
          inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true }));
          await baSleep(150);
        }
      }

      document.body.classList.remove('hlx-route-guard');
      st.swallow = false;

      const day = hlxQ(SUPPLY_DAY_SELECTOR);
      if (day && !st.cancelled) {
        day.focus();
        if (st.buf.length) {
          setNativeValue(day, (day.value || '') + st.buf.join(''));
        }
        if (st.typed) {
          try { day.setSelectionRange(day.value.length, day.value.length); } catch (err) {}
        } else {
          if (typeof day.select === 'function') day.select();
          if (!st.wantNap) hlxHoldDayFocus();
        }
      } else if (dayEl0 && !st.cancelled) {
        dayEl0.focus();
      }
    } catch (err) {

      document.body.classList.remove('hlx-route-guard');
      st.swallow = false;
    } finally {
      finish();
    }
  }

  const COMPLETE_EXAM_DIALOG_TITLE = 'Hoàn thành khám';
  const AUTO_SAVE_WAIT_WINDOW_MS = 8000;
  const AUTO_SAVE_CLICK_GAP_MS = 300;

  let awaitingCompleteExamDialog = false;

  let quickPrintOverlayFlow = false;
  function endQuickPrintOverlay(delay) {
    if (!quickPrintOverlayFlow) return;
    quickPrintOverlayFlow = false;
    setTimeout(hidePrintOverlay, delay || 0);
  }
  let awaitingCompleteExamTimeoutId = null;

  function findDialogFooterButtonByLabel(dialog, label) {
    const footer = dialog.querySelector('.p-dialog-footer');
    if (!footer) return null;
    return Array.from(footer.querySelectorAll('button')).find((btn) => {
      const labelEl = btn.querySelector('.p-button-label');
      return labelEl && labelEl.textContent.trim() === label;
    }) || null;
  }

  function autoRunSaveDialog(dialog) {
    const saveBtn = findDialogFooterButtonByLabel(dialog, 'Lưu lại');
    if (!saveBtn) return;
    const printBtn = findDialogFooterButtonByLabel(dialog, 'In');
    const exitBtn = findDialogFooterButtonByLabel(dialog, 'Thoát');

    const steps = [saveBtn];
    if (printBtn) steps.push(printBtn);

    function runStep(i) {
      if (i >= steps.length) {
        if (exitBtn) setTimeout(() => exitBtn.click(), AUTO_SAVE_CLICK_GAP_MS);
        endQuickPrintOverlay(AUTO_SAVE_CLICK_GAP_MS + 600);
        return;
      }
      steps[i].click();
      setTimeout(() => runStep(i + 1), AUTO_SAVE_CLICK_GAP_MS);
    }
    runStep(0);
  }

  hlxDocListen(
    'click',
    (e) => {
      const btn = e.target.closest && e.target.closest('button');
      if (!btn) return;
      const labelEl = btn.querySelector('.p-button-label');
      if (!labelEl || labelEl.textContent.trim() !== 'Đồng ý') return;
      const dialog = btn.closest('.p-dialog');
      if (!dialog) return;
      const titleEl = dialog.querySelector('.p-dialog-title');
      const titleText = titleEl ? titleEl.textContent.replace(/\s+/g, ' ').trim() : '';
      if (titleText !== COMPLETE_EXAM_DIALOG_TITLE) return;
      if (!hlxFeatOn('misc')) return;
      if (!quickPrintOverlayFlow) return;

      awaitingCompleteExamDialog = true;
      clearTimeout(awaitingCompleteExamTimeoutId);
      awaitingCompleteExamTimeoutId = setTimeout(() => {
        awaitingCompleteExamDialog = false;
        endQuickPrintOverlay(0);
      }, AUTO_SAVE_WAIT_WINDOW_MS);
    },
    true
  );

  const autoSaveDialogObserver = new MutationObserver((mutations) => {
    if (!awaitingCompleteExamDialog) return;
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node.nodeType !== 1) continue;
        let dialog = null;
        if (node.matches && node.matches('.p-dialog')) {
          dialog = node;
        } else if (node.querySelector) {
          dialog = node.querySelector('.p-dialog');
        }
        if (!dialog || dialog.dataset.hisAutoSaveHandled) continue;

        const saveBtn = findDialogFooterButtonByLabel(dialog, 'Lưu lại');
        if (!saveBtn) continue;

        dialog.dataset.hisAutoSaveHandled = '1';
        awaitingCompleteExamDialog = false;
        clearTimeout(awaitingCompleteExamTimeoutId);
        autoRunSaveDialog(dialog);
      }
    }
  });
  if (!HLX_OFF) autoSaveDialogObserver.observe(document.body, { childList: true, subtree: true });

  const TRANSFER_FILL = {
    result: 'Không thay đổi',
    condition: 'Bệnh tỉnh, tiếp xúc tốt',
    valid1y: 'Có',
    transport: 'Tự túc'
  };

  function hlxNorm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

  function hlxGroupsByLabel(dialog, prefix) {
    const p = hlxNorm(prefix).toLowerCase();
    return Array.from(dialog.querySelectorAll('.ui-form-group')).filter((g) => {
      const lb = g.querySelector('.inline-label');
      if (!lb) return false;
      const t = hlxNorm(lb.getAttribute('title') || lb.textContent).toLowerCase();
      return t.replace(/\s*\*$/, '').startsWith(p);
    });
  }

  function hlxSetTextarea(ta, text) {
    if (!ta || hlxNorm(ta.value)) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(ta, text);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));
    ta.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  function hlxSelectizePick(group, optionText, done) {
    const sel = group.querySelector('select');
    const cur = sel && sel.options[sel.selectedIndex];
    if (cur && hlxNorm(cur.textContent) === optionText) { done(true); return; }
    const input = group.querySelector('.selectize-input');
    if (!input) { done(false); return; }
    input.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    input.click();
    let tries = 0;
    (function pick() {
      const opt = Array.from(
        group.querySelectorAll('.selectize-dropdown [data-selectable], .selectize-dropdown .option')
      ).find((o) => hlxNorm(o.textContent) === optionText);
      if (opt) {
        opt.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        opt.click();
        done(true);
      } else if (++tries < 15) {
        setTimeout(pick, 100);
      } else {
        done(false);
      }
    })();
  }

  function hlxFillTransferDialog(dialog) {
    const dirGroups = hlxGroupsByLabel(dialog, 'Hướng điều trị');
    const dirSelect = dirGroups.find((g) => g.querySelector('.selectize-input'));
    const dirText = dirGroups.find((g) => g.querySelector('textarea'));
    if (!dirSelect || !dirText) return false;
    const sel = dirSelect.querySelector('select');
    const cur = sel && sel.options[sel.selectedIndex];
    if (!cur || hlxNorm(cur.textContent) !== 'Chuyển viện') return 'skip';

    const toGroup = hlxGroupsByLabel(dialog, 'Chuyển tới')[0];
    const toInput = toGroup && toGroup.querySelector('input[type="text"]');
    let hospital = toInput ? hlxNorm(toInput.value || toInput.placeholder) : '';
    if (/^Chọn/i.test(hospital)) hospital = '';

    const taOf = (label) => {
      const g = hlxGroupsByLabel(dialog, label)[0];
      return g ? g.querySelector('textarea') : null;
    };
    hlxSetTextarea(taOf('Tình trạng người bệnh lúc chuyển'), TRANSFER_FILL.condition);
    if (hospital) hlxSetTextarea(dirText.querySelector('textarea'), 'Chuyển ' + hospital);
    hlxSetTextarea(taOf('Trường hợp chuyển cơ sở khám bệnh, chữa bệnh có giá trị'), TRANSFER_FILL.valid1y);
    hlxSetTextarea(taOf('Phương tiện vận chuyển'), TRANSFER_FILL.transport);

    const resGroup = hlxGroupsByLabel(dialog, 'Kết quả điều trị')[0];
    if (resGroup) hlxSelectizePick(resGroup, TRANSFER_FILL.result, () => {});
    return true;
  }

  function hlxScheduleTransferFill(dialog) {
    let tries = 0;
    (function run() {
      if (!dialog.isConnected) return;
      const r = hlxFillTransferDialog(dialog);
      if (r === true || r === 'skip') return;
      if (++tries < 25) setTimeout(run, 200);
    })();
  }

  const transferFillObserver = new MutationObserver(() => {
    if (quickPrintOverlayFlow || awaitingCompleteExamDialog) return;
    const dialog = findOpenCompleteExamDialog();
    if (!dialog || dialog.dataset.hlxTransferHandled) return;
    dialog.dataset.hlxTransferHandled = '1';
    hlxScheduleTransferFill(dialog);
  });
  if (!HLX_OFF) transferFillObserver.observe(document.body, { childList: true, subtree: true });

  const TOOLBAR_COMPLETE_BTN_SELECTOR = 'button[data-sk="control.Q"]';
  const TOOLBAR_SAVE_BTN_SELECTOR = 'button[data-sk="control.S"]';
  const PRINT_OUTPATIENT_BTN_ID = 'his-print-outpatient-btn';
  const PRINT_OUTPATIENT_WAIT_RETRY_GAP_MS = 150;
  const PRINT_OUTPATIENT_LABEL_DEFAULT = 'In nhanh BK toa về';
  const PRINT_OUTPATIENT_LABEL_REPRINT = 'In bảng kê lại';
  const CANCEL_COMPLETE_LABEL_TEXT = 'Hủy hoàn thành';

  let printOutpatientPending = false;
  let printOutpatientTimeoutId = null;
  let printOutpatientDialogObserver = null;

  function findToolbarButton(selector) {
    const all = document.querySelectorAll(selector);
    for (const el of all) {
      if (el.offsetParent !== null) return el;
    }
    return all[0] || null;
  }

  function findOpenCompleteExamDialog() {
    return (
      Array.from(document.querySelectorAll('.p-dialog')).find((dialog) => {
        const titleEl = dialog.querySelector('.p-dialog-title');
        const titleText = titleEl ? titleEl.textContent.replace(/\s+/g, ' ').trim() : '';
        return titleText === COMPLETE_EXAM_DIALOG_TITLE;
      }) || null
    );
  }

  function stopWaitingForCompleteExamDialog() {
    printOutpatientPending = false;
    clearTimeout(printOutpatientTimeoutId);
    if (printOutpatientDialogObserver) {
      printOutpatientDialogObserver.disconnect();
      printOutpatientDialogObserver = null;
    }
  }

  function tryAutoConfirmCompleteExamDialog() {
    const dialog = findOpenCompleteExamDialog();
    if (!dialog) return false;
    const confirmBtn = findDialogFooterButtonByLabel(dialog, 'Đồng ý');
    if (!confirmBtn || confirmBtn.disabled) return false;
    confirmBtn.click();
    return true;
  }

  function startWaitingForCompleteExamDialogThenConfirm() {
    stopWaitingForCompleteExamDialog();
    printOutpatientPending = true;

    if (tryAutoConfirmCompleteExamDialog()) {
      stopWaitingForCompleteExamDialog();
      return;
    }

    printOutpatientDialogObserver = new MutationObserver(() => {
      if (!printOutpatientPending) return;
      if (tryAutoConfirmCompleteExamDialog()) {
        stopWaitingForCompleteExamDialog();
      }
    });
    printOutpatientDialogObserver.observe(document.body, { childList: true, subtree: true });

    printOutpatientTimeoutId = setTimeout(() => {
      stopWaitingForCompleteExamDialog();
      endQuickPrintOverlay(0);
    }, AUTO_SAVE_WAIT_WINDOW_MS);
  }

  function tryClickCompleteExamToolbarButton(attemptsLeft) {
    if (attemptsLeft === undefined) attemptsLeft = 10;
    const completeBtn = findToolbarButton(TOOLBAR_COMPLETE_BTN_SELECTOR);
    if (completeBtn) {
      if (completeBtn.disabled) { endQuickPrintOverlay(0); return; }
      completeBtn.click();
      startWaitingForCompleteExamDialogThenConfirm();
      return;
    }
    if (attemptsLeft > 1) {
      setTimeout(() => tryClickCompleteExamToolbarButton(attemptsLeft - 1), PRINT_OUTPATIENT_WAIT_RETRY_GAP_MS);
    } else {
      endQuickPrintOverlay(0);
    }
  }

  const PRINT_SEQUENCE_RETRY_GAP_MS = 150;
  const PRINT_SEQUENCE_MAX_ATTEMPTS = 20;
  const PRINT_MENU_TRIGGER_ARIA_LABEL = 'In';
  const PRINT_MENU_ITEM_TEXT = 'Bảng kê bảo hiểm';
  const PRINT_FINAL_BUTTON_LABEL = 'In';

  function findPrintMenuTriggerButton() {
    const triggers = document.querySelectorAll(
      'app-toolbar-action-menu button.examination-toolbar-trigger'
    );
    for (const b of triggers) {
      if (b.offsetParent === null) continue;
      const aria = (b.getAttribute('aria-label') || '').trim();
      const spanText = b.querySelector('span') ? b.querySelector('span').textContent.trim() : '';
      if (aria === PRINT_MENU_TRIGGER_ARIA_LABEL || spanText === PRINT_MENU_TRIGGER_ARIA_LABEL) {
        return b;
      }
    }
    return null;
  }

  function findPrintMenuItemBangKe() {
    const items = document.querySelectorAll(
      '.examination-toolbar-menu__item, button[role="menuitem"]'
    );
    const target = PRINT_MENU_ITEM_TEXT.normalize('NFC');
    for (const it of items) {
      if (it.offsetParent === null) continue;
      const text = it.textContent.replace(/\s+/g, ' ').trim().normalize('NFC');
      if (text.indexOf(target) !== -1) return it;
    }
    return null;
  }

  function findFinalPrintButton() {
    const btns = document.querySelectorAll('button[pbutton]');
    for (const b of btns) {
      if (b.offsetParent === null) continue;
      const labelEl = b.querySelector('.p-button-label');
      const text = (labelEl ? labelEl.textContent : b.textContent).trim();
      if (text === PRINT_FINAL_BUTTON_LABEL) return b;
    }
    return null;
  }

  function waitAndClick(findFn, attemptsLeft, onSuccess, onFail) {
    const el = findFn();
    if (el) {
      el.click();
      if (onSuccess) onSuccess();
      return;
    }
    if (attemptsLeft > 0) {
      setTimeout(() => waitAndClick(findFn, attemptsLeft - 1, onSuccess, onFail), PRINT_SEQUENCE_RETRY_GAP_MS);
    } else if (onFail) {
      onFail();
    }
  }

  const PRINT_DIALOG_CLOSE_DELAY_MS = 500;

  function hidePrintDialogElement(dialog) {
    if (!dialog) return;
    dialog.style.transition = 'none';
    dialog.style.opacity = '0';
    dialog.style.pointerEvents = 'none';
    const maskEl = dialog.closest('.p-dialog-mask') || dialog.parentElement;
    if (maskEl && maskEl !== dialog) {
      maskEl.style.transition = 'none';
      maskEl.style.opacity = '0';
      maskEl.style.pointerEvents = 'none';
    }
  }

  function clickFinalPrintButtonThenClose(attemptsLeft, onDone) {
    const btn = findFinalPrintButton();
    if (btn) {
      const dialog = btn.closest('.p-dialog');
      btn.click();
      hidePrintDialogElement(dialog);
      if (dialog) {
        setTimeout(() => {
          const exitBtn = findDialogFooterButtonByLabel(dialog, 'Thoát');
          if (exitBtn) exitBtn.click();
        }, PRINT_DIALOG_CLOSE_DELAY_MS);
      }
      if (onDone) onDone();
      return;
    }
    if (attemptsLeft > 0) {
      setTimeout(() => clickFinalPrintButtonThenClose(attemptsLeft - 1, onDone), PRINT_SEQUENCE_RETRY_GAP_MS);
    } else if (onDone) {
      onDone();
    }
  }

  const EXAM_SUBTAB_HREF = '#examination';
  const EXAM_SUBTAB_SWITCH_WAIT_MS = 200;

  function findExamSubTabBar() {
    const bars = document.querySelectorAll('ul.nav-tabs');
    for (const ul of bars) {
      if (ul.querySelector('a[data-toggle="tab"][href="' + EXAM_SUBTAB_HREF + '"]')) return ul;
    }
    return null;
  }

  function findExamSubTabLink(href) {
    const bar = findExamSubTabBar();
    if (!bar) return null;
    const a = bar.querySelector('a[data-toggle="tab"][href="' + href + '"]');
    return a && a.offsetParent !== null ? a : null;
  }

  function getActiveExamSubTabHref() {
    const bar = findExamSubTabBar();
    if (!bar) return null;
    const activeLink = bar.querySelector('li.active > a[data-toggle="tab"]');
    return activeLink ? activeLink.getAttribute('href') : null;
  }

  let hlxCtrlDownAt = 0;
  try { document.addEventListener('mousedown', (e) => { try { if (e.isTrusted && e.target && e.target.closest && e.target.closest('input,textarea,select,ng-select,.ng-select,p-calendar,p-autocomplete')) hlxCtrlDownAt = Date.now(); } catch (e2) {} }, true); } catch (e) {}
  const hlxTabBlocked = (href) => {
    if (href === '#examination' && Date.now() - hlxCtrlDownAt < 4000) {  return true; }
    return false;
  };
  function clickExamSubTab(href) {
    if (hlxTabBlocked(href)) return false;
    const link = findExamSubTabLink(href);
    if (!link) return false;
    link.click();
    return true;
  }

  const PRINT_OVERLAY_ID = 'his-print-bangke-overlay';
  const PRINT_OVERLAY_STYLE_ID = 'his-print-bangke-overlay-style';

  function injectPrintOverlayCss() {
    if (document.getElementById(PRINT_OVERLAY_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = PRINT_OVERLAY_STYLE_ID;
    style.textContent = `
      #${PRINT_OVERLAY_ID} {
        position: fixed;
        inset: 0;
        z-index: 2147483647;
        cursor: wait;
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: inherit;
        overflow: hidden;
        background: linear-gradient(120deg, #e0f2fe, #ede9fe, #dcfce7, #e0f2fe);
        background-size: 300% 300%;
        animation: his-po-bg 9s ease infinite;
      }
      /* các vệt sáng mờ trôi nhẹ phía sau */
      #${PRINT_OVERLAY_ID}::before,
      #${PRINT_OVERLAY_ID}::after {
        content: '';
        position: absolute;
        width: 46vmax;
        height: 46vmax;
        border-radius: 50%;
        filter: blur(70px);
        opacity: .55;
      }
      #${PRINT_OVERLAY_ID}::before {
        background: #60a5fa;
        top: -18vmax; left: -14vmax;
        animation: his-po-float1 11s ease-in-out infinite alternate;
      }
      #${PRINT_OVERLAY_ID}::after {
        background: #34d399;
        bottom: -20vmax; right: -14vmax;
        animation: his-po-float2 13s ease-in-out infinite alternate;
      }
      #${PRINT_OVERLAY_ID} .his-po-card {
        position: relative;
        z-index: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 18px;
        padding: 30px 46px 26px;
        border-radius: 22px;
        background: rgba(255, 255, 255, 0.72);
        backdrop-filter: blur(10px);
        box-shadow: 0 18px 50px rgba(30, 64, 175, .22), 0 0 0 1px rgba(255,255,255,.8) inset;
        animation: his-po-pop .35s ease-out both;
      }
      #${PRINT_OVERLAY_ID} .his-po-ring {
        position: relative;
        width: 74px;
        height: 74px;
        border-radius: 50%;
        background: conic-gradient(from 0deg, #2563eb, #7c3aed, #06b6d4, #10b981, #facc15, #2563eb);
        -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 7px), #000 calc(100% - 6px));
                mask: radial-gradient(farthest-side, transparent calc(100% - 7px), #000 calc(100% - 6px));
        animation: his-po-spin 1.1s linear infinite;
        filter: drop-shadow(0 0 8px rgba(37, 99, 235, .55));
      }
      #${PRINT_OVERLAY_ID} .his-po-ring-wrap {
        position: relative;
        width: 74px;
        height: 74px;
      }
      #${PRINT_OVERLAY_ID} .his-po-ring-wrap::after {
        content: '';
        position: absolute;
        inset: 17px;
        border-radius: 50%;
        background: radial-gradient(circle, #3b82f6 0%, #2563eb 55%, rgba(37,99,235,0) 72%);
        animation: his-po-pulse 1.4s ease-in-out infinite;
      }
      #${PRINT_OVERLAY_ID} .his-print-overlay-text {
        font-size: 16px;
        font-weight: 700;
        letter-spacing: .2px;
        background: linear-gradient(90deg, #1e3a8a, #2563eb, #7c3aed, #0891b2, #1e3a8a);
        background-size: 250% 100%;
        -webkit-background-clip: text;
                background-clip: text;
        -webkit-text-fill-color: transparent;
                color: transparent;
        animation: his-po-shimmer 3s linear infinite;
      }
      #${PRINT_OVERLAY_ID} .his-po-dots span {
        display: inline-block;
        width: 7px; height: 7px;
        margin: 0 3px;
        border-radius: 50%;
        background: #2563eb;
        animation: his-po-bounce 1s ease-in-out infinite;
      }
      #${PRINT_OVERLAY_ID} .his-po-dots span:nth-child(2) { background: #7c3aed; animation-delay: .15s; }
      #${PRINT_OVERLAY_ID} .his-po-dots span:nth-child(3) { background: #10b981; animation-delay: .3s; }
      #${PRINT_OVERLAY_ID} .his-po-bar {
        width: 200px;
        height: 4px;
        border-radius: 4px;
        background: rgba(37, 99, 235, .15);
        overflow: hidden;
      }
      #${PRINT_OVERLAY_ID} .his-po-bar::before {
        content: '';
        display: block;
        width: 40%;
        height: 100%;
        border-radius: 4px;
        background: linear-gradient(90deg, #2563eb, #7c3aed, #10b981);
        animation: his-po-slide 1.3s ease-in-out infinite;
      }
      @keyframes his-po-spin { to { transform: rotate(360deg); } }
      @keyframes his-po-bg { 0%,100% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } }
      @keyframes his-po-float1 { to { transform: translate(18vw, 14vh) scale(1.15); } }
      @keyframes his-po-float2 { to { transform: translate(-16vw, -12vh) scale(1.1); } }
      @keyframes his-po-shimmer { to { background-position: -250% 0; } }
      @keyframes his-po-pulse { 0%,100% { transform: scale(.7); opacity: .7; } 50% { transform: scale(1.05); opacity: 1; } }
      @keyframes his-po-bounce { 0%,80%,100% { transform: translateY(0); opacity: .5; } 40% { transform: translateY(-7px); opacity: 1; } }
      @keyframes his-po-slide { 0% { transform: translateX(-110%); } 100% { transform: translateX(260%); } }
      @keyframes his-po-pop { from { opacity: 0; transform: scale(.92) translateY(8px); } to { opacity: 1; transform: none; } }
      @media print { #${PRINT_OVERLAY_ID} { display: none !important; } }
    `;
    document.head.appendChild(style);
  }

  let printOverlayLockHandler = null;
  let printOverlayWatchdog = null;
  const PRINT_OVERLAY_MAX_MS = 25000;
  const PRINT_OVERLAY_LOCK_EVENTS = [
    'keydown', 'keypress', 'keyup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'wheel',
  ];

  function lockPrintOverlayInput() {
    if (printOverlayLockHandler) return;

    printOverlayLockHandler = (e) => {
      if (!e.isTrusted) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    PRINT_OVERLAY_LOCK_EVENTS.forEach((t) =>
      window.addEventListener(t, printOverlayLockHandler, { capture: true, passive: false })
    );
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }

  function unlockPrintOverlayInput() {
    if (!printOverlayLockHandler) return;
    PRINT_OVERLAY_LOCK_EVENTS.forEach((t) =>
      window.removeEventListener(t, printOverlayLockHandler, { capture: true })
    );
    printOverlayLockHandler = null;
  }

  function showPrintOverlay(text) {
    injectPrintOverlayCss();
    lockPrintOverlayInput();
    clearTimeout(printOverlayWatchdog);

    printOverlayWatchdog = setTimeout(hidePrintOverlay, PRINT_OVERLAY_MAX_MS);
    let el = document.getElementById(PRINT_OVERLAY_ID);
    if (!el) {
      el = document.createElement('div');
      el.id = PRINT_OVERLAY_ID;
      el.innerHTML =
        '<div class="his-po-card">' +
          '<div class="his-po-ring-wrap"><div class="his-po-ring"></div></div>' +
          '<div class="his-print-overlay-text"></div>' +
          '<div class="his-po-dots"><span></span><span></span><span></span></div>' +
          '<div class="his-po-bar"></div>' +
        '</div>';
      document.body.appendChild(el);
    }
    el.querySelector('.his-print-overlay-text').textContent = text || 'Đang xử lý...';
  }

  function hidePrintOverlay() {
    clearTimeout(printOverlayWatchdog);
    printOverlayWatchdog = null;
    unlockPrintOverlayInput();
    const el = document.getElementById(PRINT_OVERLAY_ID);
    if (el) el.remove();
  }

  function runPrintBangKeSequence() {

    showPrintOverlay('Đang xử lý, vui lòng chờ...');
    const FINISH_DELAY_MS = PRINT_DIALOG_CLOSE_DELAY_MS + 250;

    const trigger = findPrintMenuTriggerButton();
    if (trigger && !trigger.disabled) {
      trigger.click();
      waitAndClick(
        findPrintMenuItemBangKe,
        PRINT_SEQUENCE_MAX_ATTEMPTS,
        () => {
          clickFinalPrintButtonThenClose(PRINT_SEQUENCE_MAX_ATTEMPTS, () => {
            setTimeout(hidePrintOverlay, FINISH_DELAY_MS);
          });
        },
        hidePrintOverlay
      );
      return;
    }

    const originalHref = getActiveExamSubTabHref();
    if (originalHref === EXAM_SUBTAB_HREF) {
      hidePrintOverlay();
      return;
    }

    function restoreAndHideOverlay(delay) {
      setTimeout(() => {
        if (originalHref) clickExamSubTab(originalHref);
        setTimeout(hidePrintOverlay, EXAM_SUBTAB_SWITCH_WAIT_MS);
      }, delay || 0);
    }

    if (!clickExamSubTab(EXAM_SUBTAB_HREF)) {
      hidePrintOverlay();
      return;
    }

    setTimeout(() => {
      waitAndClick(findPrintMenuTriggerButton, PRINT_SEQUENCE_MAX_ATTEMPTS, () => {
        waitAndClick(findPrintMenuItemBangKe, PRINT_SEQUENCE_MAX_ATTEMPTS, () => {
          clickFinalPrintButtonThenClose(PRINT_SEQUENCE_MAX_ATTEMPTS, () => {
            restoreAndHideOverlay(FINISH_DELAY_MS);
          });
        }, () => {
          restoreAndHideOverlay(0);
        });
      }, () => {
        restoreAndHideOverlay(0);
      });
    }, EXAM_SUBTAB_SWITCH_WAIT_MS);
  }

  function handlePrintOutpatientClick(e) {
    e.preventDefault();
    e.stopPropagation();
    if (isCancelCompleteButtonVisible()) {
      runPrintBangKeSequence();
    } else {

      quickPrintOverlayFlow = true;
      showPrintOverlay('Đang xử lý, vui lòng chờ...');
      tryClickCompleteExamToolbarButton();
    }
  }

  const PRINT_RX_BTN_ID = 'his-print-rx-btn';
  const PRINT_RX_LABEL = 'In toa thuốc';
  const RX_SUBTAB_HREF = '#pharmacy';
  const RX_PICKER_MENU_ID = 'his-print-rx-menu';

  function getRxTabBadgeCount() {
    const bar = findExamSubTabBar();
    if (!bar) return 0;
    const link = bar.querySelector('a[data-toggle="tab"][href="' + RX_SUBTAB_HREF + '"]');
    if (!link) return 0;
    const spans = Array.from(link.querySelectorAll('span'));
    const badgeSpan = spans.find((s) => /^\d+$/.test(s.textContent.trim()));
    if (badgeSpan) return parseInt(badgeSpan.textContent.trim(), 10) || 0;
    const fullText = link.textContent.replace(/\s+/g, ' ').trim();
    const m = fullText.match(/(\d+)\s*$/);
    return m ? parseInt(m[1], 10) || 0 : 0;
  }

  function findPrintIconInRow(row) {
    let btn = row.querySelector('.action-col button[title="In"]');
    if (btn) return btn;
    btn = row.querySelector('button[title="In"]');
    if (btn) return btn;
    const candidates = row.querySelectorAll('button, a');
    for (const el of candidates) {
      const t = (el.getAttribute('title') || el.getAttribute('aria-label') || '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
      if (t === 'in' || t === 'in toa' || t === 'in đơn') return el;
    }
    const iconBtn = row.querySelector('button i.fa-print, a i.fa-print, i.fa-print');
    if (iconBtn) return iconBtn.closest('button, a') || iconBtn;
    return null;
  }

  const RX_ROW_LABEL_PATTERN = /Đơn\s*thuốc\s*số/i;

  function collectRxPrintEntries() {
    const entries = [];
    let rows = Array.from(document.querySelectorAll('p-table tr'));
    let printBtns = rows.map((row) => findPrintIconInRow(row)).filter(Boolean);
    if (printBtns.length === 0) {
      rows = Array.from(document.querySelectorAll('tr'));
    }

    rows.forEach((row) => {
      const rowText = row.textContent.replace(/\s+/g, ' ').trim();
      const labelEl = row.querySelector('a.btn-expand b');
      const labelText = labelEl ? labelEl.textContent.replace(/\s+/g, ' ').trim() : '';
      if (!RX_ROW_LABEL_PATTERN.test(labelText) && !RX_ROW_LABEL_PATTERN.test(rowText)) return;

      const printBtn = findPrintIconInRow(row);
      if (!printBtn) return;
      if (!document.contains(printBtn)) return;

      let label = labelText;
      if (!label) {
        const m = rowText.match(/Đơn thuốc số[^)]*\)/i);
        label = m ? m[0] : 'Đơn thuốc';
      }
      if (entries.some((e) => e.btn === printBtn)) return;
      entries.push({ label, btn: printBtn });
    });
    return entries;
  }

  function removeRxPickerMenu() {
    const el = document.getElementById(RX_PICKER_MENU_ID);
    if (el) el.remove();
  }

  function showRxPickerMenu(anchorBtn, entries, onPick, onCancel) {
    removeRxPickerMenu();
    const menu = document.createElement('div');
    menu.id = RX_PICKER_MENU_ID;
    Object.assign(menu.style, {
      position: 'fixed',
      zIndex: '2147483647',
      background: '#fff',
      border: '1px solid #bbb',
      borderRadius: '6px',
      boxShadow: '0 4px 14px rgba(0,0,0,.22)',
      padding: '6px',
      display: 'flex',
      flexDirection: 'column',
      gap: '4px',
      minWidth: '260px',
      maxWidth: '420px',
    });

    const title = document.createElement('div');
    title.textContent = 'Chọn đơn thuốc cần in:';
    Object.assign(title.style, {
      fontSize: '11px',
      fontWeight: '700',
      color: '#555',
      padding: '2px 4px 4px',
    });
    menu.appendChild(title);

    entries.forEach((entry) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.textContent = entry.label;
      Object.assign(item.style, {
        textAlign: 'left',
        padding: '6px 8px',
        fontSize: '12px',
        border: '1px solid #d7dee6',
        borderRadius: '4px',
        background: '#f7f9fc',
        cursor: 'pointer',
        whiteSpace: 'normal',
      });
      item.addEventListener('mouseenter', () => (item.style.background = '#e8f0fe'));
      item.addEventListener('mouseleave', () => (item.style.background = '#f7f9fc'));
      item.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        removeRxPickerMenu();
        onPick(entry);
      });
      menu.appendChild(item);
    });

    menu.style.visibility = 'hidden';
    document.body.appendChild(menu);
    const anchorRect = anchorBtn.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const margin = 8;

    let left = anchorRect.right - menuRect.width;
    if (left < margin) left = margin;
    if (left + menuRect.width > window.innerWidth - margin) {
      left = Math.max(margin, window.innerWidth - menuRect.width - margin);
    }

    let top = anchorRect.bottom + 4;
    if (top + menuRect.height > window.innerHeight - margin) {
      const aboveTop = anchorRect.top - menuRect.height - 4;
      top = aboveTop >= margin ? aboveTop : margin;
    }

    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    menu.style.visibility = 'visible';

    setTimeout(() => {
      document.addEventListener('click', function closer(ev) {
        if (!menu.contains(ev.target) && ev.target !== anchorBtn) {
          menu.remove();
          document.removeEventListener('click', closer);
          if (onCancel) onCancel();
        }
      }, true);
    }, 0);
  }

  function runPrintRxSequence() {
    const anchorBtn = document.getElementById(PRINT_RX_BTN_ID);

    function proceedWithEntries(entries, cleanup) {
      if (entries.length === 0) {
        if (cleanup) cleanup();
        return;
      }
      if (entries.length === 1) {
        entries[0].btn.click();
        if (cleanup) cleanup();
        return;
      }
      showRxPickerMenu(
        anchorBtn,
        entries,
        (entry) => {
          entry.btn.click();
          if (cleanup) cleanup();
        },
        () => {
          if (cleanup) cleanup();
        }
      );
    }

    const directEntries = collectRxPrintEntries();
    if (directEntries.length > 0) {
      proceedWithEntries(directEntries, null);
      return;
    }

    const originalHref = getActiveExamSubTabHref();
    if (originalHref === RX_SUBTAB_HREF) return;

    showPrintOverlay('Đang tải danh sách đơn thuốc...');

    function restoreAndHideOverlay() {
      if (originalHref) clickExamSubTab(originalHref);
      setTimeout(hidePrintOverlay, EXAM_SUBTAB_SWITCH_WAIT_MS);
    }

    if (!clickExamSubTab(RX_SUBTAB_HREF)) {
      hidePrintOverlay();
      return;
    }

    function waitAndCollect(attemptsLeft) {
      if (attemptsLeft === undefined) attemptsLeft = PRINT_SEQUENCE_MAX_ATTEMPTS;
      const entries = collectRxPrintEntries();
      if (entries.length > 0) {
        proceedWithEntries(entries, restoreAndHideOverlay);
        return;
      }
      if (attemptsLeft > 0) {
        setTimeout(() => waitAndCollect(attemptsLeft - 1), PRINT_SEQUENCE_RETRY_GAP_MS);
      } else {
        restoreAndHideOverlay();
      }
    }

    setTimeout(() => waitAndCollect(), EXAM_SUBTAB_SWITCH_WAIT_MS);
  }

  function handlePrintRxClick(e) {
    e.preventDefault();
    e.stopPropagation();
    runPrintRxSequence();
  }

  function createPrintRxButton() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = PRINT_RX_BTN_ID;
    btn.className = 'btn btn-xs';
    btn.innerHTML = '<i class="fa fa-print"></i> ' + PRINT_RX_LABEL;
    Object.assign(btn.style, {
      background: '#6f42c1',
      borderColor: '#6f42c1',
      color: '#fff',
    });
    btn.addEventListener('click', handlePrintRxClick);
    return btn;
  }

  function updatePrintRxButtonState(btn, hasEntriesArg) {
    if (!btn) return;
    const hasEntries = typeof hasEntriesArg === 'boolean' ? hasEntriesArg : collectRxPrintEntries().length > 0;
    btn.disabled = !hasEntries;
    btn.style.setProperty('opacity', hasEntries ? '1' : '0.45', 'important');
    btn.style.setProperty('cursor', hasEntries ? 'pointer' : 'not-allowed', 'important');
    btn.style.setProperty('background', '#6f42c1', 'important');
    btn.style.setProperty('border-color', '#6f42c1', 'important');
    btn.style.setProperty('color', '#fff', 'important');
    btn.dataset.hasEntries = hasEntries ? '1' : '0';
  }

  let printRxWatchdogTimer = null;
  function startPrintRxWatchdog() {
    if (printRxWatchdogTimer) return;
    printRxWatchdogTimer = setInterval(() => {
      const btn = document.getElementById(PRINT_RX_BTN_ID);
      const outBtn = document.getElementById(PRINT_OUTPATIENT_BTN_ID);
      if (!btn) return;
      const hasEntries = collectRxPrintEntries().length > 0 || getRxTabBadgeCount() > 0;
      if (btn.dataset.hasEntries !== (hasEntries ? '1' : '0')) {
        updatePrintRxButtonState(btn, hasEntries);
      }
      if (outBtn && outBtn.dataset.hasEntries !== (hasEntries ? '1' : '0')) {
        updatePrintOutpatientButtonState(outBtn, hasEntries);
      }
    }, 1500);
  }

  function removePrintRxButton() {
    removeRxPickerMenu();
    const btn = document.getElementById(PRINT_RX_BTN_ID);
    if (btn) btn.remove();
  }

  function createPrintOutpatientButton() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = PRINT_OUTPATIENT_BTN_ID;
    btn.className = 'btn btn-info btn-xs';
    btn.innerHTML = '<i class="fa fa-print"></i> ' + PRINT_OUTPATIENT_LABEL_DEFAULT;
    btn.addEventListener('click', handlePrintOutpatientClick);
    return btn;
  }

  function updatePrintOutpatientButtonLabel(btn) {
    if (!btn) return;
    const isCancelCompleteState = isCancelCompleteButtonVisible();
    const desiredLabel = isCancelCompleteState
      ? PRINT_OUTPATIENT_LABEL_REPRINT
      : PRINT_OUTPATIENT_LABEL_DEFAULT;
    const currentLabel = btn.textContent.replace(/\s+/g, ' ').trim();
    if (currentLabel !== desiredLabel) {
      btn.innerHTML = '<i class="fa fa-print"></i> ' + desiredLabel;
    }
  }

  function updatePrintOutpatientButtonState(btn, hasEntries) {
    if (!btn) return;
    btn.disabled = !hasEntries;
    btn.style.setProperty('opacity', hasEntries ? '1' : '0.45', 'important');
    btn.style.setProperty('cursor', hasEntries ? 'pointer' : 'not-allowed', 'important');
    btn.dataset.hasEntries = hasEntries ? '1' : '0';
  }

  function isCancelCompleteButtonVisible() {
    const targetText = CANCEL_COMPLETE_LABEL_TEXT.normalize('NFC');
    const btns = document.querySelectorAll('button');
    for (const b of btns) {
      if (b.offsetParent === null) continue;
      const t = b.textContent.replace(/\s+/g, ' ').trim().normalize('NFC');
      if (t.indexOf(targetText) !== -1) return true;
    }
    return false;
  }

  function removePrintOutpatientButton() {
    const btn = document.getElementById(PRINT_OUTPATIENT_BTN_ID);
    if (btn) btn.remove();
  }

  function findTaiKhamCheckbox() {
    const boxes = document.querySelectorAll('p-checkbox');
    for (const cb of boxes) {
      const label = cb.querySelector('label.p-checkbox-label');
      if (label && label.textContent.replace(/\s+/g, ' ').trim() === 'Tái khám') return cb;
    }
    return null;
  }

  function isPCheckboxDisabled(cbRoot) {
    const inputBox = cbRoot.querySelector('[data-pc-section="input"]');
    if (inputBox && inputBox.getAttribute('data-p-disabled') === 'true') return true;
    const hiddenInput = cbRoot.querySelector('input[type="checkbox"]');
    return !!(hiddenInput && hiddenInput.disabled);
  }

  function isPCheckboxChecked(cbRoot) {
    const inputBox = cbRoot.querySelector('[data-pc-section="input"]');
    return !!(inputBox && inputBox.getAttribute('data-p-highlight') === 'true');
  }

  function isCurrentPrescriptionEmpty() {
    const tables = findRxTables();
    if (!tables.length) return false;
    return tables.every((t) => {
      const tbody = t.querySelector('tbody');
      const rows = tbody ? getRxRows(tbody) : [];
      return rows.length === 0;
    });
  }

  function tryAutoCheckTaiKhamOnce() {
    const cb = findTaiKhamCheckbox();
    if (!cb) return false;
    if (isPCheckboxChecked(cb)) return true;
    if (isPCheckboxDisabled(cb)) return false;
    if (isCurrentPrescriptionEmpty()) return false;
    const clickTarget = cb.querySelector('[data-pc-section="input"]') || cb;
    clickTarget.click();
    return isPCheckboxChecked(cb);
  }

  let lastActiveExamSubTabHref = null;
  function autoCheckTaiKhamRetry(attemptsLeft, onDone) {
    if (attemptsLeft === undefined) attemptsLeft = 10;
    if (tryAutoCheckTaiKhamOnce()) {
      if (onDone) onDone();
      return;
    }
    if (attemptsLeft > 0) {
      setTimeout(() => autoCheckTaiKhamRetry(attemptsLeft - 1, onDone), 300);
    } else if (onDone) {
      onDone();
    }
  }
  function watchExamSubTabForRxAutoCheck() {
    const href = getActiveExamSubTabHref();
    if (href === RX_SUBTAB_HREF && lastActiveExamSubTabHref !== RX_SUBTAB_HREF) {
      autoCheckTaiKhamRetry();
    }
    lastActiveExamSubTabHref = href;
  }

  function uncheckTaiKhamCheckbox(cb) {
    if (!isPCheckboxChecked(cb) || isPCheckboxDisabled(cb)) return false;
    const clickTarget = cb.querySelector('[data-pc-section="input"]') || cb;
    clickTarget.click();
    return !isPCheckboxChecked(cb);
  }

  function clearTaiKhamDaysInputIfAny() {
    const input = findTaiKhamDaysInput();
    if (!input || input.disabled || !input.value) return;
    setNativeValue(input, '');
    setTimeout(() => {
      input.dispatchEvent(new Event('blur', { bubbles: true }));
      document.body.click();
    }, 50);
  }

  function autoUncheckTaiKhamIfPrescriptionEmptied() {
    const cb = findTaiKhamCheckbox();
    if (!cb || !isPCheckboxChecked(cb)) return;
    if (!isCurrentPrescriptionEmpty()) return;
    if (uncheckTaiKhamCheckbox(cb)) {
      clearTaiKhamDaysInputIfAny();
      rxDaysMax = 0;
    }
  }

  let rxDaysMax = 0;
  let rxDaysPatientKey = null;

  function getCurrentPatientKeyForRxDays() {
    const updateBtn = document.querySelector('button[title="Cập nhật TTHC"]');
    const group = updateBtn ? updateBtn.closest('.ui-inputgroup') : null;
    const input = group ? group.querySelector('input[pinputtext]') : null;
    const val = input ? input.value.trim() : '';
    if (val) return val;
    const pane =
      document.querySelector('.tab-content > .tab-pane.active') ||
      document.querySelector('.tab-pane.active') ||
      document.body;
    const m = (pane.textContent || '').match(/\b\d{6,10}\b/);
    return m ? m[0] : null;
  }

  function resetRxDaysTrackingIfPatientChanged() {
    const key = getCurrentPatientKeyForRxDays();
    if (key && key !== rxDaysPatientKey) {
      rxDaysPatientKey = key;
      rxDaysMax = 0;
    }
  }

  function findTaiKhamRowContainer() {
    const cb = findTaiKhamCheckbox();
    if (!cb) return null;
    let node = cb.parentElement;
    for (let i = 0; i < 6 && node; i++) {
      if (node.querySelector('input[plthousandformater]') && node.querySelector('p-calendar')) {
        return node;
      }
      node = node.parentElement;
    }
    return null;
  }

  function findTaiKhamDaysInput() {
    const row = findTaiKhamRowContainer();
    if (row) {
      const el = row.querySelector('input[plthousandformater]');
      if (el) return el;
    }
    return document.querySelector('input[plthousandformater]');
  }

  function applyRxDaysMaxToTaiKham(target) {
    const input = findTaiKhamDaysInput();
    if (!input || input.disabled) return false;
    if (input.value === String(target)) return true;
    if (document.activeElement === input) return false;
    setNativeValue(input, String(target));
    setTimeout(() => {
      input.dispatchEvent(new Event('blur', { bubbles: true }));
      document.body.click();
    }, 50);
    return true;
  }

  function hlxRxDaysMaxFromTable() {
    let mx = 0;
    document.querySelectorAll('table.his-rx-table tbody td.hlx-days').forEach((td) => {
      const n = hlxDaysNum(td.textContent);
      if (n > mx) mx = n;
    });
    return mx > 0 ? Math.ceil(mx - 1e-9) : 0;
  }

  let rxTaiKhamPending = false;
  function hlxSyncTaiKhamFromTable() {
    resetRxDaysTrackingIfPatientChanged();
    const mx = hlxRxDaysMaxFromTable();
    if (mx <= 0) return;
    if (mx === rxDaysMax || rxTaiKhamPending) return;
    rxTaiKhamPending = true;
    autoCheckTaiKhamRetry(undefined, () => {
      rxTaiKhamPending = false;
      const cur = hlxRxDaysMaxFromTable();
      if (cur > 0 && applyRxDaysMaxToTaiKham(cur)) rxDaysMax = cur;
    });
  }

  function ensureCustomPrintButtonsPlacement() {
    const saveBtn = findToolbarButton(TOOLBAR_SAVE_BTN_SELECTOR);
    if (!saveBtn) return;

    let rxBtn = document.getElementById(PRINT_RX_BTN_ID);
    if (!rxBtn) rxBtn = createPrintRxButton();

    let outBtn = document.getElementById(PRINT_OUTPATIENT_BTN_ID);
    if (!outBtn) outBtn = createPrintOutpatientButton();

    if (saveBtn.previousElementSibling !== rxBtn) {
      saveBtn.insertAdjacentElement('beforebegin', rxBtn);
    }
    if (rxBtn.previousElementSibling !== outBtn) {
      rxBtn.insertAdjacentElement('beforebegin', outBtn);
    }

    updatePrintOutpatientButtonLabel(outBtn);
    const hasEntries = collectRxPrintEntries().length > 0 || getRxTabBadgeCount() > 0;
    updatePrintRxButtonState(rxBtn, hasEntries);
    updatePrintOutpatientButtonState(outBtn, hasEntries);
    startPrintRxWatchdog();
    watchExamSubTabForRxAutoCheck();
    autoUncheckTaiKhamIfPrescriptionEmptied();
  }

  const HELIXFAST_STORAGE_KEY = 'helixfast_enabled';
  const HELIXFAST_TOGGLE_LI_ID = 'helixfast-toggle-li';
  const HELIXFAST_SETTINGS_LINK_SELECTOR = 'a[title="Thiết lập"]';
  const BSDHA_RX_LI_ID = 'helixfast-rx-li';
  const BSDHA_RX_ORIGIN = 'https://bsdha.github.io';
  const BSDHA_RX_URL = BSDHA_RX_ORIGIN + '/donthuoc?mode=kt';

  function hlxBaseEnabled() {
    if (!hlxGetLicenseStatus().valid) return false;
    try {
      const v = localStorage.getItem(HELIXFAST_STORAGE_KEY);
      return v === null ? true : v === '1';
    } catch (err) {
      return true;
    }
  }

    function hlxAdvancedOn() {
    const l = hlxGetLicenseStatus();
    return !!(l.valid && l.tier === 'adv');
  }

  function isHelixfastEnabled() {
    return hlxFeatOn('misc');
  }

  function hlxPageGroup() {
    const p = location.pathname;
    for (const g of HLX_PAGE_GROUPS) if (g.path && p.indexOf(g.path) !== -1) return g.id;
    return 'other';
  }
  function hlxFeatCfgGet() {
    if (hlxFeatCfg) return hlxFeatCfg;
    let c = null;
    try { const raw = hlxStoreGet(HLX_FEAT_CACHE_KEY); if (raw) c = JSON.parse(raw); } catch (err) {}
    hlxFeatCfg = c && typeof c === 'object' ? c : { tiers: {}, pw: '', ts: 0 };
    if (!hlxFeatCfg.tiers) hlxFeatCfg.tiers = {};
    return hlxFeatCfg;
  }
  function hlxFeatTier(feat, group) {
    return hlxFeatCfgGet().tiers[feat + '@' + group] === 'adv' ? 'adv' : 'basic';
  }
  function hlxFeatOn(feat) {
    if (!hlxBaseEnabled()) return false;
    return hlxFeatTier(feat, hlxPageGroup()) === 'basic' || hlxAdvancedOn();
  }

  function setHelixfastEnabled(enabled) {
    try {
      localStorage.setItem(HELIXFAST_STORAGE_KEY, enabled ? '1' : '0');
    } catch (err) {
    }
  }

  function injectHelixfastToggleCss() {
    if (document.getElementById('helixfast-toggle-style')) return;
    const style = document.createElement('style');
    style.id = 'helixfast-toggle-style';
    style.textContent = `
      #${BSDHA_RX_LI_ID} {
        position: relative !important;
        z-index: 2147483647 !important;
        isolation: isolate;
        display: inline-flex !important;
        align-items: center;
        width: auto !important;
        min-width: 0 !important;
        max-width: none !important;
        overflow: visible !important;
      }
      #${BSDHA_RX_LI_ID} > a {
        display: inline-flex !important;
        align-items: center;
        gap: 5px;
        white-space: nowrap;
        cursor: pointer;
        width: auto !important;
        min-width: 0 !important;
        max-width: none !important;
        padding-left: 10px !important;
        padding-right: 10px !important;
        outline: none !important;
        box-shadow: none !important;
      }
      #${BSDHA_RX_LI_ID} > a:hover { color: #0f9d78; }
      #${BSDHA_RX_LI_ID} > a { position: relative; z-index: 2147483647; }
      .new-button .new-message,
      .new-button .pre-new-message { pointer-events: none !important; }
      body.hlx-rx-hover .new-button .new-message,
      body.hlx-rx-hover .new-button .pre-new-message,
      body.hlx-rx-hover .new-button .new-icon { display: none !important; }
      body.hlx-rx-hover .new-button { pointer-events: none !important; }
      #${HELIXFAST_TOGGLE_LI_ID} {
        display: inline-flex !important;
        align-items: center;
        width: auto !important;
        min-width: 0 !important;
        max-width: none !important;
        overflow: visible !important;
      }
      #${HELIXFAST_TOGGLE_LI_ID} > a {
        display: inline-flex !important;
        align-items: center;
        gap: 5px;
        white-space: nowrap;
        cursor: pointer;
        width: auto !important;
        min-width: 0 !important;
        max-width: none !important;
        padding-left: 10px !important;
        padding-right: 10px !important;
      }
      #${HELIXFAST_TOGGLE_LI_ID} > a,
      #${HELIXFAST_TOGGLE_LI_ID} > a:focus,
      #${HELIXFAST_TOGGLE_LI_ID} > a:active,
      #${HELIXFAST_TOGGLE_LI_ID} > a:focus-visible {
        outline: none !important;
        box-shadow: none !important;
      }
      .helixfast-logo {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 16px;
        height: 16px;
        font-size: 14px;
        line-height: 1;
        flex-shrink: 0;
      }
      .helixfast-label {
        font-size: 12px;
        font-weight: 600;
        color: inherit;
        white-space: nowrap;
      }
      .helixfast-switch {
        position: relative;
        display: inline-block;
        width: 26px;
        height: 14px;
        border-radius: 9px;
        background: #ccc;
        transition: background .15s ease;
        flex-shrink: 0;
        vertical-align: middle;
      }
      .helixfast-switch.on {
        background: #0f9d78;
      }
      .helixfast-switch-knob {
        position: absolute;
        top: 2px;
        left: 2px;
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: #fff;
        transition: left .15s ease;
        box-shadow: 0 1px 2px rgba(0,0,0,.3);
      }
      .helixfast-switch.on .helixfast-switch-knob {
        left: 14px;
      }
      .helixfast-label.hlx-has-new { display: inline-grid; }
      .helixfast-label .hlx-lbl { grid-area: 1 / 1; text-align: center; white-space: nowrap; transition: opacity .35s ease; }
      .helixfast-label .hlx-lbl-new { opacity: 0; }
      .helixfast-label.hlx-show-new .hlx-lbl-cur { opacity: 0; }
      .helixfast-label.hlx-show-new .hlx-lbl-new { opacity: 1; }
    `;
    document.head.appendChild(style);
  }

  function applyHelixfastToggleVisual(li) {
    const sw = li.querySelector('.helixfast-switch');
    const link = li.querySelector('a');
    const labelEl = li.querySelector('.helixfast-label');
    if (!sw || !link) return;
    const enabled = hlxBaseEnabled();
    sw.classList.toggle('on', enabled);
    const lic = hlxGetLicenseStatus();
    const nearExpiry = lic.valid && lic.daysLeft <= 14;
    const isExpired = !lic.valid && lic.expired;
    if (labelEl) {
      let label = 'Helixfast v' + HELIXFAST_VERSION;
      if (isExpired) label += ' — Đã hết hạn';
      else if (!lic.valid) label += ' (Chưa kích hoạt)';
      else if (nearExpiry) label += ' — Sắp hết hạn';
      if (hlxUpdState.hasNew && hlxUpdState.remote) {
        const alt = '⬆ Bản mới v' + hlxUpdState.remote;
        const key = label + '|' + alt;
        if (labelEl.dataset.hlxKey !== key) {
          labelEl.dataset.hlxKey = key;
          labelEl.textContent = '';
          const sa = document.createElement('span'); sa.className = 'hlx-lbl hlx-lbl-cur'; sa.textContent = label;
          const sb = document.createElement('span'); sb.className = 'hlx-lbl hlx-lbl-new'; sb.textContent = alt;
          labelEl.append(sa, sb);
        }
        labelEl.classList.add('hlx-has-new');
        labelEl.classList.toggle('hlx-show-new', hlxUpdFlip);
      } else {
        delete labelEl.dataset.hlxKey;
        labelEl.classList.remove('hlx-has-new', 'hlx-show-new');
        labelEl.textContent = label;
      }
    }
    if (isExpired) {
      link.title = 'Bản quyền đã hết hạn — chuột phải → Bản quyền để kích hoạt lại';
    } else if (!lic.valid) {
      link.title = 'Chưa kích hoạt bản quyền — chuột phải → Bản quyền để kích hoạt';
    } else if (nearExpiry) {
      link.title = 'Còn ' + lic.daysLeft + ' ngày — sắp hết hạn, chuột phải → Bản quyền để gia hạn';
    } else {
      link.title = enabled ? 'Helixfast đang BẬT — bấm công tắc để tắt' : 'Helixfast đang TẮT — bấm công tắc để bật';
    }
    if (isExpired) {
      link.style.background = '#fdecea';
      link.style.color = '#c0392b';
    } else if (nearExpiry) {
      link.style.background = '#fff4e5';
      link.style.color = '#b45309';
    } else {
      link.style.background = '';
      link.style.color = '';
    }
  }

  function hlxFormatDate(epochSeconds) {
    const d = new Date(epochSeconds * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  let mainObserverDebounceTimer = null;

  function hlxVerCmp(a, b) {
    const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] || 0) - (y[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }

  let hlxUpdFlip = false, hlxUpdFlipTimer = null;
  function hlxUpdFlipStart() {
    if (hlxUpdFlipTimer) return;
    hlxUpdFlipTimer = setInterval(() => {
      hlxUpdFlip = !hlxUpdFlip;
      const li = document.getElementById(HELIXFAST_TOGGLE_LI_ID);
      if (li) applyHelixfastToggleVisual(li);
    }, 2500);
  }
  function hlxUpdFlipStop() {
    if (hlxUpdFlipTimer) { clearInterval(hlxUpdFlipTimer); hlxUpdFlipTimer = null; }
    hlxUpdFlip = false;
  }

  async function hlxCheckUpdate() {
    try {
      const res = await fetch(HLX_UPDATE_META_URL + '?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const m = (await res.text()).match(/@version\s+([0-9][0-9.]*)/);
      if (!m) throw new Error('no version');
      hlxUpdState.remote = m[1];
      hlxUpdState.hasNew = hlxVerCmp(m[1], HELIXFAST_VERSION) > 0;
      hlxUpdState.error = false;
    } catch (err) {
      hlxUpdState.error = true;
    }
    hlxUpdState.checked = true;
    if (hlxUpdState.hasNew) hlxUpdFlipStart(); else hlxUpdFlipStop();
    const li = document.getElementById(HELIXFAST_TOGGLE_LI_ID);
    if (li) applyHelixfastToggleVisual(li);
    return hlxUpdState;
  }

  function closeUpdateDialog() {
    ['helixfast-update-dialog', 'helixfast-update-overlay'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });
    document.removeEventListener('keydown', hlxUpdateDialogEsc, true);
  }
  function hlxUpdateDialogEsc(e) {
    if (e.isTrusted && e.key === 'Escape') closeUpdateDialog();
  }

  let hlxUpdatePending = false;
  function hlxMarkUpdatePending() { hlxUpdatePending = true; }
  function hlxShowReloadToast() {
    if (document.getElementById('helixfast-reload-toast')) return;
    const t = document.createElement('div');
    t.id = 'helixfast-reload-toast';
    t.style.cssText = 'position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#0f172a;color:#fff;padding:12px 16px;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.35);font:600 13px system-ui,sans-serif;display:flex;gap:10px;align-items:center;';
    t.innerHTML = '<span>Đã cài xong Helixfast bản mới? Tải lại trang để áp dụng.</span>' +
      '<button type="button" id="hlx-rl-yes" style="background:#2563eb;color:#fff;border:0;border-radius:8px;padding:6px 12px;font-weight:700;cursor:pointer">Tải lại ngay</button>' +
      '<button type="button" id="hlx-rl-no" style="background:transparent;color:#cbd5e1;border:0;cursor:pointer;font-size:16px" title="Để sau">✕</button>';
    document.body.appendChild(t);
    t.querySelector('#hlx-rl-yes').addEventListener('click', () => window.location.reload());
    t.querySelector('#hlx-rl-no').addEventListener('click', () => t.remove());
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && hlxUpdatePending) {
      hlxUpdatePending = false;
      hlxShowReloadToast();
    }
  });

  function openUpdateDialog() {
    closeUpdateDialog();
    closeLicenseDialog();
    injectLicenseDialogCss();
    const overlay = document.createElement('div');
    overlay.id = 'helixfast-update-overlay';
    overlay.className = 'hlx-lic-overlay';
    overlay.addEventListener('click', closeUpdateDialog);
    const box = document.createElement('div');
    box.id = 'helixfast-update-dialog';
    box.className = 'hlx-lic-box';
    box.addEventListener('click', (e) => e.stopPropagation());
    box.innerHTML =
      '<div class="hlx-lic-head"><div class="hlx-lic-head-row">' +
      '<div class="hlx-lic-title"><span class="ico">⟳</span>Cập nhật Helixfast</div>' +
      '<span class="hlx-lic-pill ok" id="hlx-up-pill" style="display:none"></span></div>' +
      '<div class="hlx-lic-sub">Phiên bản đang dùng: v' + HELIXFAST_VERSION + '</div></div>' +
      '<div class="hlx-lic-body"><div id="hlx-up-msg" style="font-size:13px;font-weight:600;min-height:40px;line-height:1.5;color:#475569;">Đang kiểm tra bản mới...</div></div>' +
      '<div class="hlx-lic-foot">' +
      '<button id="hlx-up-close" type="button" class="hlx-lic-btn secondary">Đóng</button>' +
      '<button id="hlx-up-act" type="button" class="hlx-lic-btn primary" disabled>Đang kiểm tra...</button></div>';
    document.body.appendChild(overlay);
    document.body.appendChild(box);
    document.addEventListener('keydown', hlxUpdateDialogEsc, true);
    const msg = box.querySelector('#hlx-up-msg');
    const act = box.querySelector('#hlx-up-act');
    const pill = box.querySelector('#hlx-up-pill');
    box.querySelector('#hlx-up-close').addEventListener('click', closeUpdateDialog);
    let mode = 'check';
    const show = () => {
      act.disabled = false;
      if (hlxUpdState.error) {
        mode = 'manual';
        msg.style.color = '#b45309';
        msg.textContent = 'Không kiểm tra được phiên bản (có thể do mạng). Bạn có thể mở trang cập nhật thủ công hoặc kiểm tra lại.';
        act.textContent = '⬇ Mở trang cập nhật';
      } else if (hlxUpdState.hasNew) {
        mode = 'install';
        pill.style.display = '';
        pill.className = 'hlx-lic-pill warn';
        pill.textContent = '● Có bản mới';
        msg.style.color = '#15803d';
        msg.textContent = 'Đã có bản mới v' + hlxUpdState.remote + ' (bạn đang dùng v' + HELIXFAST_VERSION + '). Bấm "Cài bản mới", rồi bấm Cài đặt/Update ở tab vừa mở và tải lại trang HIS.';
        act.textContent = '⬇ Cài bản v' + hlxUpdState.remote;
      } else {
        mode = 'check';
        pill.style.display = '';
        pill.className = 'hlx-lic-pill ok';
        pill.textContent = '● Mới nhất';
        msg.style.color = '#15803d';
        msg.textContent = '✅ Bạn đang dùng bản mới nhất (v' + HELIXFAST_VERSION + ').';
        act.textContent = '⟳ Kiểm tra lại';
      }
    };
    const run = async () => {
      act.disabled = true;
      act.textContent = 'Đang kiểm tra...';
      msg.style.color = '#475569';
      msg.textContent = 'Đang kiểm tra bản mới...';
      await hlxCheckUpdate();
      if (!document.getElementById('helixfast-update-dialog')) return;
      show();
    };
    act.addEventListener('click', () => {
      if (mode === 'install') { hlxMarkUpdatePending(); window.open(HLX_UPDATE_USER_URL + '?t=' + Date.now(), '_blank'); closeUpdateDialog(); return; }
      if (mode === 'manual' && hlxUpdState.error && act.textContent.indexOf('Mở trang') !== -1) {
        hlxMarkUpdatePending();
        window.open(HLX_UPDATE_USER_URL + '?t=' + Date.now(), '_blank');
        return;
      }
      run();
    });
    run();
  }

  function hlxConfirmToggle() {
    const old = document.getElementById('helixfast-toggle-confirm');
    if (old) return;
    injectLicenseDialogCss();
    const turningOff = hlxBaseEnabled();
    const overlay = document.createElement('div');
    overlay.id = 'helixfast-toggle-confirm-overlay';
    overlay.className = 'hlx-lic-overlay';
    const box = document.createElement('div');
    box.id = 'helixfast-toggle-confirm';
    box.className = 'hlx-lic-box';
    box.style.width = '340px';
    box.innerHTML =
      '<div class="hlx-lic-head' + (turningOff ? ' warn' : '') + '"><div class="hlx-lic-title"><span class="ico">🧬</span>Helixfast đang ' + (turningOff ? 'BẬT' : 'TẮT') + '</div></div>' +
      '<div class="hlx-lic-body" style="padding-bottom:16px;font-size:13.5px;font-weight:600;line-height:1.5;">' +
      (turningOff ? 'Bạn muốn <b>TẮT</b> Helixfast? Trang sẽ tải lại.' : 'Bạn muốn <b>BẬT</b> Helixfast? Trang sẽ tải lại.') + '</div>' +
      '<div class="hlx-lic-foot"><button type="button" id="hlx-tg-no" class="hlx-lic-btn secondary">Giữ nguyên</button>' +
      '<button type="button" id="hlx-tg-yes" class="hlx-lic-btn primary">' + (turningOff ? 'Tắt Helixfast' : 'Bật Helixfast') + '</button></div>';
    document.body.appendChild(overlay);
    document.body.appendChild(box);
    const close = () => {
      overlay.remove(); box.remove();
      document.removeEventListener('keydown', onKey, true);
    };
    const onKey = (e) => { if (e.isTrusted && e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey, true);
    overlay.addEventListener('click', close);
    box.addEventListener('click', (e) => e.stopPropagation());
    box.querySelector('#hlx-tg-no').addEventListener('click', close);
    box.querySelector('#hlx-tg-yes').addEventListener('click', () => {
      setHelixfastEnabled(!turningOff);
      const li = document.getElementById(HELIXFAST_TOGGLE_LI_ID);
      if (li) applyHelixfastToggleVisual(li);
      close();
      setTimeout(() => window.location.reload(), 150);
    });
    box.querySelector('#hlx-tg-no').focus();
  }

  function closeLicenseDialog() {
    const existing = document.getElementById('helixfast-license-dialog');
    if (existing) existing.remove();
    const overlay = document.getElementById('helixfast-license-overlay');
    if (overlay) overlay.remove();
  }

  async function hlxTryPaste(targetEl, btn) {
    if (!targetEl) return;
    targetEl.focus();
    if (targetEl.select) targetEl.select();
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text) {
          targetEl.value = text.trim();
          if (btn) {
            const old = btn.textContent;
            btn.textContent = 'Đã dán';
            setTimeout(() => (btn.textContent = old), 1200);
          }
          return;
        }
      }
    } catch (err) {
    }
  }

  function injectLicenseDialogCss() {
    if (document.getElementById('helixfast-license-css')) return;
    const style = document.createElement('style');
    style.id = 'helixfast-license-css';
    style.textContent = `
      .hlx-lic-overlay{position:fixed;inset:0;background:rgba(15,23,42,.55);backdrop-filter:blur(2px);z-index:999998;animation:hlxFadeIn .15s ease-out;}
      .hlx-lic-box{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:360px;max-width:92vw;
        background:#fff;border-radius:14px;overflow:hidden;z-index:999999;zoom:1.2;
        box-shadow:0 24px 64px rgba(15,23,42,.35),0 2px 8px rgba(15,23,42,.12);
        font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1e293b;font-size:12.5px;
        animation:hlxPopIn .18s cubic-bezier(.2,.9,.3,1.2);}
      @keyframes hlxFadeIn{from{opacity:0}to{opacity:1}}
      @keyframes hlxPopIn{from{opacity:0;transform:translate(-50%,-46%) scale(.96)}to{opacity:1;transform:translate(-50%,-50%) scale(1)}}
      .hlx-lic-head{position:relative;overflow:hidden;padding:20px 22px 18px;color:#fff;
        background:linear-gradient(135deg,#1e3a8a 0%,#1d4ed8 45%,#3b82f6 100%);}
      .hlx-lic-head::before{content:"";position:absolute;top:-40px;right:-30px;width:160px;height:160px;
        border-radius:50%;background:rgba(255,255,255,.10);}
      .hlx-lic-head::after{content:"";position:absolute;bottom:-50px;right:40px;width:110px;height:110px;
        border-radius:50%;background:rgba(255,255,255,.07);}
      .hlx-lic-head-row{position:relative;display:flex;align-items:center;justify-content:space-between;}
      .hlx-lic-title{font-weight:700;font-size:15px;display:flex;align-items:center;gap:8px;letter-spacing:.2px;}
      .hlx-lic-title .ico{font-size:17px;filter:drop-shadow(0 1px 1px rgba(0,0,0,.25));}
      .hlx-lic-pill{position:relative;display:inline-flex;align-items:center;gap:5px;font-weight:600;font-size:11px;
        padding:4px 10px;border-radius:20px;backdrop-filter:blur(4px);white-space:nowrap;}
      .hlx-lic-pill{font-size:12px !important;padding:5px 12px !important;font-weight:700 !important;}
      .hlx-lic-pill.ok{flex-direction:column;gap:1px !important;background:rgba(16,185,129,.20);color:#d1fae5;border:1px solid #6ee7b7;
        box-shadow:0 0 6px rgba(110,231,183,.8),0 0 16px rgba(52,211,153,.5),inset 0 0 8px rgba(110,231,183,.25);text-shadow:0 0 6px rgba(110,231,183,.9);}
      .hlx-lic-pill .tier{font-size:10.5px;font-weight:600;opacity:.95;letter-spacing:.4px;text-shadow:none;}
      .hlx-lic-head-row{gap:16px;}
      .hlx-lic-pill.warn{background:linear-gradient(135deg,#fbbf24,#d97706);color:#fff;border:1px solid #fde68a;
        box-shadow:0 2px 10px rgba(217,119,6,.5);text-shadow:0 1px 1px rgba(0,0,0,.25);}
      .hlx-lic-pill.bad{background:#fff;color:#b91c1c;border:1px solid #fecaca;
        box-shadow:0 2px 10px rgba(127,29,29,.45);}
      .hlx-lic-head.bad{background:linear-gradient(135deg,#7f1d1d 0%,#dc2626 50%,#ef4444 100%);}
      .hlx-lic-head.warn{background:linear-gradient(135deg,#92400e 0%,#d97706 55%,#f59e0b 100%);}
      .hlx-lic-btn.update{background:#f0fdf4;color:#15803d;border:1.5px solid #bbf7d0;margin-right:auto;}
      .hlx-lic-btn.update:hover{background:#dcfce7;}
      .hlx-lic-btn.update.has-new{background:linear-gradient(135deg,#22c55e,#15803d);color:#fff;border-color:#16a34a;}
      .hlx-lic-btn:disabled{opacity:.6;cursor:default;}
      .hlx-lic-upmsg{padding:0 22px 12px;font-size:12px;font-weight:600;min-height:0;}
      .hlx-lic-sub{position:relative;font-size:11px;color:rgba(255,255,255,.75);margin-top:5px;}
      .hlx-lic-body{padding:18px 22px 6px;}
      .hlx-lic-label{display:block;font-weight:600;font-size:11px;color:#64748b;text-transform:uppercase;
        letter-spacing:.4px;margin-bottom:6px;}
      .hlx-lic-field{margin-bottom:15px;}
      .hlx-lic-inputrow{display:flex;gap:7px;}
      .hlx-lic-input, .hlx-lic-textarea{width:100%;padding:8px 10px;border:1.5px solid #e2e8f0;border-radius:8px;
        font-size:12.5px;font-family:ui-monospace,Menlo,Consolas,monospace;color:#1e293b;
        background:#f8fafc;transition:border-color .15s,box-shadow .15s;}
      .hlx-lic-input:focus, .hlx-lic-textarea:focus{outline:none;border-color:#2563eb;
        box-shadow:0 0 0 3px rgba(37,99,235,.15);background:#fff;}
      .hlx-lic-textarea{resize:vertical;min-height:64px;}
      .hlx-lic-copybtn{padding:8px 12px;border:1.5px solid #e2e8f0;border-radius:8px;background:#fff;
        cursor:pointer;font-size:12px;font-weight:600;color:#334155;transition:.15s;white-space:nowrap;}
      .hlx-lic-copybtn:hover{background:#f1f5f9;border-color:#cbd5e1;}
      .hlx-lic-msg{margin-top:2px;font-size:12px;min-height:16px;font-weight:600;}
      .hlx-lic-contact{margin:2px 0 14px;padding:9px 11px;background:#f8fafc;border:1px solid #eef1f5;
        border-radius:8px;font-size:11.5px;color:#64748b;}
      .hlx-lic-contact b{color:#334155;}
      .hlx-lic-contact-zalo{display:flex;align-items:center;gap:6px;margin-top:5px;}
      .hlx-lic-contact-zalo svg{flex:none;}
      .hlx-lic-foot{padding:14px 22px;border-top:1px solid #eef1f5;display:flex;justify-content:flex-end;gap:8px;
        background:#fafbfc;}
      .hlx-lic-btn{padding:8px 16px;border-radius:8px;font-size:12.5px;font-weight:700;cursor:pointer;
        border:none;transition:.15s;}
      .hlx-lic-btn.secondary{background:#fff;color:#475569;border:1.5px solid #e2e8f0;}
      .hlx-lic-btn.secondary:hover{background:#f1f5f9;}
      .hlx-lic-btn.primary{background:linear-gradient(135deg,#1d4ed8,#2563eb);color:#fff;
        box-shadow:0 2px 8px rgba(37,99,235,.35);}
      .hlx-lic-btn.primary:hover{box-shadow:0 4px 14px rgba(37,99,235,.45);transform:translateY(-1px);}
    `;
    document.head.appendChild(style);
  }

  function openLicenseDialog() {
    closeLicenseDialog();
    injectLicenseDialogCss();

    const overlay = document.createElement('div');
    overlay.id = 'helixfast-license-overlay';
    overlay.className = 'hlx-lic-overlay';
    overlay.addEventListener('click', closeLicenseDialog);

    const box = document.createElement('div');
    box.id = 'helixfast-license-dialog';
    box.className = 'hlx-lic-box';
    box.addEventListener('click', (e) => e.stopPropagation());

    const machineCode = hlxGetMachineCode();
    const lic = hlxGetLicenseStatus();
    const nearExpiryDlg = lic.valid && lic.daysLeft <= 14;
    let pill;
    let subText;
    let headCls = '';
    if (lic.valid && !nearExpiryDlg) {
      pill = '<span class="hlx-lic-pill ok"><span>● Đã kích hoạt</span><span class="tier">' + (lic.tier === 'adv' ? 'Nâng cao' : 'Cơ bản') + '</span></span>';
      subText = 'Còn ' + lic.daysLeft + ' ngày · Hết hạn: ' + hlxFormatDate(lic.exp);
    } else if (lic.valid && nearExpiryDlg) {
      pill = '<span class="hlx-lic-pill warn">● Sắp hết hạn</span>';
      headCls = ' warn';
      subText = 'Còn ' + lic.daysLeft + ' ngày · Hết hạn: ' + hlxFormatDate(lic.exp);
    } else if (lic.expired) {
      pill = '<span class="hlx-lic-pill bad">● Đã hết hạn</span>';
      headCls = ' bad';
      subText = 'Đã hết hạn ngày ' + hlxFormatDate(lic.exp) + ' — vui lòng kích hoạt lại';
    } else {
      pill = '<span class="hlx-lic-pill bad">● Chưa kích hoạt</span>';
      headCls = ' bad';
      subText = 'Kích hoạt theo máy';
    }

    box.innerHTML =
      '<div class="hlx-lic-head' + headCls + '">' +
      '<div class="hlx-lic-head-row">' +
      '<div class="hlx-lic-title"><span class="ico">🔑</span>Bản quyền Helixfast <span style="opacity:.7;font-weight:500;font-size:11px;margin-left:8px;">v' + HELIXFAST_VERSION + '</span></div>' +
      pill +
      '</div>' +
      '<div class="hlx-lic-sub">' + subText + '</div>' +
      '</div>' +
      '<div class="hlx-lic-body">' +
      '<div class="hlx-lic-field">' +
      '<label class="hlx-lic-label">Mã máy</label>' +
      '<div class="hlx-lic-inputrow">' +
      '<input id="helixfast-machine-code-input" class="hlx-lic-input" type="text" readonly value="' + machineCode + '">' +
      '<button id="helixfast-copy-machine-btn" type="button" class="hlx-lic-copybtn">Copy</button>' +
      '</div></div>' +
      '<div class="hlx-lic-field">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;">' +
      '<label class="hlx-lic-label" style="margin-bottom:0;">Mã kích hoạt</label>' +
      '<button id="helixfast-paste-license-btn" type="button" class="hlx-lic-copybtn" style="padding:4px 10px;font-size:11px;">Paste</button>' +
      '</div>' +
      '<textarea id="helixfast-license-input" class="hlx-lic-textarea" rows="3" placeholder="Dán mã kích hoạt..." style="margin-top:6px;"></textarea>' +
      '<div id="helixfast-license-msg" class="hlx-lic-msg"></div>' +
      '</div>' +
      '<div class="hlx-lic-contact">💬&nbsp;Liên hệ kích hoạt: <b>Hoàng Anh Jupiter</b>' +
      '<div class="hlx-lic-contact-zalo"><img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAPDklEQVR4nN2beZRU1ZnAf999r7q6obGR7mZRRAMosrhA4qgzGRUlxpAjJpr2EAwyiaPgFp14MsdlcjqcGZeTODFOzATFwWiIMWIiYyZGoxFBIEQ5Ii6IgIRFoEF2aLqW9+43f9z3+lVVVzfdiAT4Tr9T9W7d5dvut93bwgGCqnoiEha+A0OAM4DTgJOBE4B6oAaoAioAD5D2pgUskAdagN3AVmADsAp4D1gKvC8i+wrW9gErIvZA6ek8NKhnTOvClao6VlV/pqrvqGpGP30IVHWVqs5U1fGq2quAEZ6qtsfcTwiNamhU40evzTmdEiFSCmGEZBB9t9HTVYjHlc5XCk2q+qCqnlrIiINLfIOb0Ae4VC+7/xX9Syu1oYaqmi8g9lBAIVNi2KeqD6lqv5gJelC0oVF9gD636We4Sp+d8EQrBu1J5FCDVSeAGDap6tUx+qpqDpz4SPIVN2kD/6xbz/yBai7QIAw1tIdK1p2HUkbMUNXKA2dCRLyZond6N6tW3qC6fJNbIDgc5N4+FDLiNVWt6zoTIrVnst7r3abKRA3ue9Gpe/7wJr4QctHnW9olJiTE32G+oyrf0tyQRrXZwEn+8NP8DiFmwkJ1LruNYSzmSIN6TJWA6/QrpLlHMgQa4P/7OKTCc1HKp+RkPy1I4YKqc4GHo8CtyEUmDGhUw9NYbtb++MwwITZswYw4Gbn8TLAK/iewp39DiJlwtapOFJFAC+KEhKRlCCJKjv8mxbGiKCHm2xeAZxwDjmDwcCH2j1W1N6Aa2QPHgAb1mCUhk3UsaS6VLEGYx6uth4ZR0QxHmO6XgMExoBfQGOUMEv8Aw9DI7f0HinoGIQuXng49u0FoQY5sBkCiBdeo6iDAqqoxNKrPVLHUcQlpRpLHKngY+NooZ/iOEhAcA9LALSKigDEsi2hUbgJUgDAPtbXw+UFulDnypR+Dh5PpBFWtEZHAMEtCrtMBCBeSR4zBkIO/OwlqqpzxOwrUP4ZYC2qBSyC2AcKXSFOBJRAQLHx+sBtxhFv/cqDRMw4SBoyJoxyrgA9nnUj001EHBkfW36tqlc/NmibHKAIQMNZCRXc4pY/r3Z76h10sPhk58K1kFTTSRO+TB2PxDCcAQ30CBiL0x7k6owH0q4V+Na5Xe0gfBEQ6DUY42KpocQbxTB8YgkcFASoeQgjH94QKz3G9kAFxLrAvB6+vcW1Cx65SBAhhWH+or+5aPhH3fXsDbN8NlZXOOB8ErxSjPMLHMhgfEKyAh02kb7U4AowZsnYbjL5/P9PHjwfshWe+C1eMdFunszlFvN6tT8OcRdD7RFh7N1SmyjPyAJK1wT7CiUWjLNT3SCYsB1aBXEeYA1XgeSAW/F6JUY2lF1rXLX636pAXARsFqrH2VabApKF7RZmlFEJ18xTODR1u05ji432UPqWU9qxqZ1Q07Lie8F+TyvcJFbql4MdzYMUGCDJw/yQY0MshZqLEqhS5QrU2JTVdVTem1CXbiHBfkn4iydxxDFNGK+KmOh+hV6Surf2qynC6cNSx3eDm0eX7APz+XVi7GcIWmDQGbrkwIl4SKc9dAbMWw/LNDtHBtfD1cxxzf/cmSAquPiexG6VgrSO0OQcz5sPz78BHuyBlYHhfuOpcuGR4xBja3Ro9fJTq0tb97VGlrRsMrTOcf1kDX3kIgn3wuaHw8IQkmVIgF8CUmfDz13DbKDpbmiMw/c/QtwaaNjqMx5zqGFAqecUR/85GGD8Nlq3F2fUIpyUrYOZCmHQePDIxoafAoMffqnyEdCmL7X58vJQwySp4PmzdC+OnQ5CFunqYdR2k/WQ+I/CNx+CZuUAlHFPnrLpnYPFa2LYNmnaBX+OoLCeImBkf7YCLH4CmrUAKBvWDkQOgOQvzV8GeZnj8ZQiAmf+U2JgSSPkofmlrS75jBhSCkgQp46fD2o1gKuDJa+Gk2gKDJPDUYnhmPlAFFw6F6RNhYL37fcNOuPlX8OwbYD3HtHKqrxEht8+Gps1AJdz+Jfjel6FbtHVXboGJ/wOvr4ZfvgoTPgdjRzhcSmyPF4eFRbA703kGhKGb5dZZ8MpSN9sProQvnApBtGCseg+/BkZhQB08e4MjPrTuOb4nPD0Zhg4Amy3v6xXnET7eA7OXghgYNxLu/aojPrDuObk3/PYGOLaH80LT57ePf1slE6fKnYHAgu/B9AXwkxdc2zfOh9vGRL8ZJzEjsCcDH2wGG8IVn4VjKiEXMc8z7rtvYOK5QK48A2Lv8d4maN4LauCaf3Dt+Wi8b9z342rg4uGgIbzflAijVKuKGKBRy6Zd0Y8dRBVxQLNgNdw40w0eeTJMv8q5wtISWiZwBhCB3j0Sr9CKiLi23tUFuJRC1JjJO8niJS67cC6Jkrra7m5MLmw/dylmQBS5bdiZIFjWBUWS2LgLrpwG+RaoqYFfXwsVkdGzGql39FlTBb26u/3259VJoTUs6OsZWLiadn1WvJUG9AJJAzlYtMbhmS+Yh0jrXl/jtkmfHs4YaxlD2FYDPEfYlj3FXC9iEhCEcOUjsHELVFfD8992e88IpLxEtf3os8KDC4c4tX1+Kcx+y7V5xo1J+/DaKnhyIZiq8hIz4qQ/pA8MPc69P/BHWPUxVPru3TNuW/70VXjjQ7fe2BFufFhGmkUeQNVFYfua3aT9atrmAxb3PuUpWPCus/hjTnNSf3FZtO8LpYbb96efAN/9Ajy+ADJZ+PqjcOtFcOkZbr6X3ocfvgB5dUgXTlKYkAXWGcLvfxkaHnRu84L74V+/COcOcm7w6cXwyDwghL594frzHG3lKtt+qYyNgM3Bm+vgHwcX/xir6R+XwfSXoKIHBArPLYXZr1NedQ2wBx69yRmsJ66Bq6ZBZi/cNxvui4wnGZJSRbp4TwdhEuvHhvVro+DOK+Ce38CGLXDLE0BlJKGsG1dzDMyaDHXVSdhcAmoQgjbNAgs+bP2a9I4+F61xCOeyYDPObZUlPsqVpTsMrneIN4yCV2+HC4a7wgs593iVcP5p0Hg5EETzRgvWdnfvzVECJpHBvHsczLwRThsQ2YSsG9utB4w7Cxbe5Qq77RAPEAqTdREpziaPRTBGwObh+HpYORWqClLP+HP9DvhwM4iX2IRyIOLcUE01jOwfrVgQjCzb6IIWqzCoHk6P+ry5Dna3wFmfcRngtmZ4Zz1UpovrATFhocKStbB2u7MlQ/u5+Qr7tAMtwhR9GZ+LYgZAtA2yMO8Otw3KRFCfCApT30JQkiSns9AebrH2tEN8LMttBmW7wybZ7kaAPDz7VtK7aLQmEVxnntJkJq4Pxm4rsAlTCt1jufVKIQ5u4nni9QrrAx3AboPQVLp/rQJp+M0S53ZKI6g45+7s0x4irW6rpE/cXm69chAzzt/PegUQk/OxQVnXJhtU8Cpg3Qb4w3tuga5WgQ9ziClebzCswkVPZfOCB+e4r0fR8VghrDDAB4TkMMUbIbQuIpv7LsxbmcTqRwnEtL5j8FmN8hEu+ioiUQSwcNdzhxzBTxsMLgJ5y/ATySK8GZfGC3uFFrxuMP9tePINZ2COAi2IKVgFrHT7Xnm5vRMOVVeS/pdfuwQpruoewRDli8xzx+MAyh/IksO0zQ2sugrtlo/h+l8dFYelccYx2700qMcjsg7lFVKt9/WLILRgusNvF8OyTVGkeGRqQXw3aC3wqqqKYVgkVOEhOhCwCEgAa7a5945ygMMYYgY8KiJZwDNMlYBGNWzlBbIsIYWhtVpfMFJBPZdaHqGgOPXfAUyLboyGzgYsQ5glIfBvCIK2rREQQN9aGH5c1FYmLD2clSIMbYhjwA9FZCtgRCS6PDxLQhrU42F5niz/RyU+mtQJjAFtgQlnufQ0sMleiRMVa5OQ+XBiROS2Q88zPvAB8EB0SdJCYU1wGIqqYLiBPDvxMCjWiDvgrKlNyt2qrkoTH3l5JtEIzzhGBGWywEMFsVDUFW8tIC+9m92x/K/Zy0QkAxBdkytgwFSxXInhZ7KegGvwMSJYFO2Wgqeuc7V237iipx8VNPdmlBffzjL+pzs5446tPDavhUxeWzM8q4eGGYUpcywUEXTO8rz94o8y5uLbtn1r6MDKDxqeVq/wv8vaWn13cTLgOr3Tq+bucDv5sZ8N/P+83EouNGQDpWmnZfmmgDdW51n0YY71TWFy6SRQTjkxxTfPq+LKs6sY2Lv4rDuIzwmJQm3pemyhmhzJqTrtK0zWdjQrv3uzRWfMywRzP6xOsWXLneb3J9z7vTnqTx0tRSXA8mvHTJis91LF7bSEIft2CpI1WONKt6E6CirAVIgLJKOmMKuQU7rVGEYPTXPZqDSjh6UZ3Kf8P3PFl6A6dK2S5P3lYPMuy8KVOZ5bkuWFpRnbtMUq3Xp54u28z8zoe0d4vvrMlTb1z3aYr0IDJrpAfQdp7iEA9m0LRLO+MR4i2op0uYqPMRAEQMZ1qOhhGNHf55xBFZw1MMWI/j4n1nnUVZsu3x7b3aJ8tD1k+caAxWvyLFqVZ8m6PDu3W7A2oCrte1VVeMHeu3Iz+t7Tehm8DHS8dDxwil6BxzR86ti9NSTICmb/lTshMY5hCOTU1dEFSAs9qw19e3r0qzH0rTHUVhuOqRIqKwTfCFaVbB72ZJTtzZYtuy2bdoZs2mn5eI9FWzQ5uEip9VKiUtHTC4PMNs1lr+cX/WZ1RPz+GQCF2+EkPH6Ex1fJ7IPMdovxouBi/zKMi6Ct93jUVYwJNLrcEG/sDrA04uyMB3iCZ1BBraqK9auNYiDMzSa/5zvMPOmvnD/HZ+7otmX/LjEAKOLijToOuJN89mxsHoJmUOuOPVUEiUqsnYD4/k7rPZ6ORjn+qCrRH6pifPxq92OYex219/Dz+v9tg3NHOHQGUcD9Sw04d4nA5Nxl5HZdC3oRqR6VqIUw4w4VbKC0uhqBon9U2t+SRWdi2vquajC+YFLuFEUM5PdkQP6E6vRWwhvVwPdh6tROVS66nt2WcvabTQMhNQa1F4GOQu0JeOk0rf9lHJt4m7x3BiWJd1Z8ChJAmM0iZj3IEuBPSOolHuu5ul3cOgEHmN5HXmIY6jQigklaidk2EKunIHYw6ACgL6rHRpexKhH1O1hXUQmADMJeRHaAaQJdh5pVGFmBrV3N45LcYWlUE+UycaGjS/D/sBiPLBdm2h4AAAAASUVORK5CYII=" width="15" height="15" alt="Zalo" style="flex:none;border-radius:3px;">0868.91.97.90</div>' +
      '</div>' +
      '</div>' +
      '<div class="hlx-lic-foot">' +
      '<button id="helixfast-license-close-btn" type="button" class="hlx-lic-btn secondary">Đóng</button>' +
      '<button id="helixfast-license-activate-btn" type="button" class="hlx-lic-btn primary">Kích hoạt</button>' +
      '</div>';

    document.body.appendChild(overlay);
    document.body.appendChild(box);

    const copyBtn = box.querySelector('#helixfast-copy-machine-btn');
    copyBtn.addEventListener('click', () => {
      const input = box.querySelector('#helixfast-machine-code-input');
      input.select();
      try {
        navigator.clipboard.writeText(machineCode);
      } catch (err) {
        document.execCommand('copy');
      }
      copyBtn.textContent = 'Đã copy';
      setTimeout(() => (copyBtn.textContent = 'Copy'), 1200);
    });

    const pasteMachineBtn = box.querySelector('#helixfast-paste-machine-btn');
    if (pasteMachineBtn) {
      pasteMachineBtn.addEventListener('click', () => {
        hlxTryPaste(box.querySelector('#helixfast-machine-code-input'), pasteMachineBtn);
      });
    }

    const pasteLicenseBtn = box.querySelector('#helixfast-paste-license-btn');
    pasteLicenseBtn.addEventListener('click', () => {
      hlxTryPaste(box.querySelector('#helixfast-license-input'), pasteLicenseBtn);
    });

    box.querySelector('#helixfast-license-close-btn').addEventListener('click', closeLicenseDialog);

    box.querySelector('#helixfast-license-activate-btn').addEventListener('click', () => {
      const input = box.querySelector('#helixfast-license-input');
      const msgEl = box.querySelector('#helixfast-license-msg');
      const res = hlxActivateLicense(input.value);
      if (res.ok) {
        msgEl.style.color = '#0f9d78';
        msgEl.textContent = '✅ Kích hoạt thành công — hiệu lực đến ' + hlxFormatDate(res.exp) + '.';
        const li = document.getElementById(HELIXFAST_TOGGLE_LI_ID);
        if (li) applyHelixfastToggleVisual(li);
        setTimeout(() => window.location.reload(), 1000);
      } else {
        msgEl.style.color = '#e53935';
        msgEl.textContent = '⛔ ' + res.reason;
      }
    });
  }

  function retryEnsureCustomPrintButtonsPlacement(attemptsLeft) {
    if (attemptsLeft === undefined) attemptsLeft = 20;
    ensureCustomPrintButtonsPlacement();
    if (document.getElementById(PRINT_OUTPATIENT_BTN_ID) && document.getElementById(PRINT_RX_BTN_ID)) return;
    if (attemptsLeft > 0) {
      setTimeout(() => retryEnsureCustomPrintButtonsPlacement(attemptsLeft - 1), 150);
    }
  }

  function handleHelixfastToggleClick(e) {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget && typeof e.currentTarget.blur === 'function') {
      e.currentTarget.blur();
    }
    if (!(e.target && e.target.closest && e.target.closest('.helixfast-switch'))) return;
    hlxConfirmToggle();
  }

  function createHelixfastToggleLi(settingsLi) {
    const li = settingsLi.cloneNode(true);
    li.removeAttribute('id');
    li.id = HELIXFAST_TOGGLE_LI_ID;
    li.classList.remove('open');
    li.style.position = 'relative';

    const link = li.querySelector('a') || li;
    link.removeAttribute('title');
    link.removeAttribute('data-toggle');
    link.innerHTML =
      '<span class="helixfast-logo">🧬</span>' +
      '<span class="helixfast-label">Helixfast v' + HELIXFAST_VERSION + '</span>' +
      '<span class="helixfast-switch"><span class="helixfast-switch-knob"></span></span>';
    link.addEventListener('click', handleHelixfastToggleClick);
    link.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      hlxShowCtxMenu(e.clientX, e.clientY);
    });

    applyHelixfastToggleVisual(li);
    return li;
  }

  function bsdhaClean(t) {
    return String(t == null ? '' : t).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function bsdhaVisible(el) {
    return !!(el && (el.offsetParent !== null || (el.getClientRects && el.getClientRects().length)));
  }

  function bsdhaOwnText(el) {
    let t = '';
    el.childNodes.forEach((n) => { if (n.nodeType === 3) t += n.textContent; });
    return bsdhaClean(t).replace(/:$/, '');
  }

  function bsdhaFindLabels(text, root) {
    const want = text.toLowerCase();
    const out = [];
    (root || document).querySelectorAll('td, label, div, span, b').forEach((el) => {
      if (el.children.length > 3) return;
      if (bsdhaOwnText(el).toLowerCase() === want && bsdhaVisible(el)) out.push(el);
    });
    return out;
  }

  function bsdhaValueOf(el) {
    if (!el) return '';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return bsdhaClean(el.value);
    const inp = el.querySelector && el.querySelector('input, textarea');
    if (inp) return bsdhaClean(inp.value);
    return bsdhaClean(el.textContent);
  }

  function bsdhaNormDob(raw) {
    const s = bsdhaClean(raw);
    let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
    let y, mo, d;
    if (m) { d = +m[1]; mo = +m[2]; y = +m[3]; }
    else {
      m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (!m) return '';
      y = +m[1]; mo = +m[2]; d = +m[3];
    }
    if (y < 1880 || y > new Date().getFullYear() || mo < 1 || mo > 12 || d < 1 || d > 31) return '';
    return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }

  function bsdhaNormSex(raw) {
    const s = bsdhaClean(raw).toLowerCase();
    if (/^nữ$|^nu$|^female$/.test(s)) return 'Nữ';
    if (/^nam$|^male$/.test(s)) return 'Nam';
    return '';
  }

  function bsdhaFormatDiagnosis(raw) {
    const items = String(raw || '').split('\\').map(bsdhaClean).filter(Boolean);
    const out = [];
    items.forEach((it) => {
      if (/\.\.\.$|…$/.test(it)) return;
      const m = it.match(/^\(([A-Za-z][0-9A-Za-z.]*)\)\s*-?\s*(.+)$/);
      out.push(m ? m[2].trim() + ' (' + m[1].toUpperCase() + ')' : it);
    });
    return out.join('; ');
  }

  function bsdhaReadVital(label, re) {
    const labels = bsdhaFindLabels(label).filter((el) => el.tagName !== 'TH');
    for (let i = 0; i < labels.length; i++) {
      const L = labels[i];
      const cands = [L.nextElementSibling, L.parentElement && L.parentElement.nextElementSibling];
      for (let k = 0; k < cands.length; k++) {
        const m = bsdhaValueOf(cands[k]).replace(',', '.').match(re);
        if (m) return m;
      }
    }
    return null;
  }

  function bsdhaScrapeVitals() {
    const v = {};
    const bp = bsdhaReadVital('Huyết áp', /(\d{2,3})\s*\/\s*(\d{2,3})/);
    if (bp) { v.bpSys = bp[1]; v.bpDia = bp[2]; }
    const pulse = bsdhaReadVital('Mạch', /(\d{2,3})/);
    if (pulse) v.pulse = pulse[1];
    const temp = bsdhaReadVital('Nhiệt độ', /(\d{2}(?:\.\d)?)/);
    if (temp) v.temp = temp[1];
    const resp = bsdhaReadVital('Nhịp thở', /(\d{1,2})/);
    if (resp) v.resp = resp[1];
    const w = bsdhaReadVital('Cân nặng', /(\d{1,3}(?:\.\d{1,2})?)/);
    if (w) v.weight = w[1];
    return v;
  }

  function bsdhaScrapeIcd() {
    let sels = [];
    document.querySelectorAll('[title="Chẩn đoán ICD"]').forEach((lb) => {
      if (!bsdhaVisible(lb)) return;
      const row = lb.closest('.ui-form-group');
      const sel = row && row.querySelector('app-icd-selector');
      if (sel) sels.push(sel);
    });
    if (!sels.length) sels = Array.from(document.querySelectorAll('app-icd-selector')).filter(bsdhaVisible).slice(0, 1);
    const out = [];
    const seen = new Set();
    sels.forEach((sel) => {
      sel.querySelectorAll('tbody tr').forEach((tr) => {
        const v = tr.querySelector('.ng-value');
        const code = bsdhaClean(v ? v.textContent : '').replace(/\s+/g, '').toUpperCase();
        if (!code || seen.has(code)) return;
        seen.add(code);
        const ni = tr.querySelector('input.icd-name-input');
        const name = bsdhaClean(ni ? (ni.value || ni.getAttribute('title') || '') : '');
        out.push(name ? name + ' (' + code + ')' : code);
      });
    });
    return out.join('; ');
  }

  function bsdhaScrapeExamPage() {
    const boxes = Array.from(document.querySelectorAll('[data-bootstro-title="TT bệnh nhân"]'));
    const box = boxes.find(bsdhaVisible);
    if (!box) return null;
    const head = box.querySelector('.width-per60') || box;
    let pname = '';
    for (const k of Array.from(head.children)) {
      if (k.tagName !== 'SPAN' || k.querySelector('i, svg, a, button')) continue;
      const t = bsdhaClean(k.textContent);
      if (!t || /^(Nam|Nữ)$/i.test(t) || /tuổi|NS:|Số BA|\d{4}/i.test(t)) continue;
      pname = t;
      break;
    }
    if (!pname) {
      const nameEl = head.cloneNode(true);
      nameEl.querySelectorAll('a, span, i, button, svg').forEach((n) => n.remove());
      pname = bsdhaClean(nameEl.textContent);
    }
    const p = { name: pname };

    if (head.querySelector('.fa-female')) p.sex = 'Nữ';
    else if (head.querySelector('.fa-male')) p.sex = 'Nam';
    else {
      const sm = bsdhaClean(head.textContent).match(/(^|\s)(Nam|Nữ)(\s|$)/);
      if (sm) p.sex = sm[2];
    }

    const dm = bsdhaClean(head.textContent).match(/NS:\s*(\d{1,2}\/\d{1,2}\/\d{4})/);
    if (dm) p.dob = bsdhaNormDob(dm[1]);

    const addrL = bsdhaFindLabels('Địa chỉ', box)[0];
    if (addrL) p.address = bsdhaValueOf(addrL.nextElementSibling);

    const histL = bsdhaFindLabels('Bệnh sử', box)[0];
    if (histL && histL.nextElementSibling) {
      const cell = histL.nextElementSibling;
      const sp = cell.querySelector('span[title]');
      p.diagnosis = bsdhaFormatDiagnosis(sp ? sp.getAttribute('title') : cell.textContent);
    }
    try { const icd = bsdhaScrapeIcd(); if (icd) p.diagnosis = icd; } catch (err) {}
    return p;
  }

  function bsdhaScrapeEmergencyPage() {
    const nameL = bsdhaFindLabels('Họ tên')[0];
    if (!nameL) return null;
    const get = (label) => {
      const L = bsdhaFindLabels(label)[0];
      return L ? bsdhaValueOf(L.nextElementSibling) : '';
    };
    const p = { name: get('Họ tên') };
    const dob = bsdhaNormDob(get('Ngày sinh'));
    if (dob) p.dob = dob;
    const sex = bsdhaNormSex(get('Giới tính'));
    if (sex) p.sex = sex;
    p.address = get('Xã/Tỉnh') || get('Địa chỉ');
    return p;
  }

  function bsdhaScrapePatient() {
    const p = bsdhaScrapeExamPage() || bsdhaScrapeEmergencyPage();
    if (!p || !p.name) return null;
    Object.assign(p, bsdhaScrapeVitals());

    return p;
  }

  function bsdhaSendPatientWhenReady(win, patient) {
    const onMsg = (ev) => {
      if (ev.origin !== BSDHA_RX_ORIGIN || ev.source !== win) return;
      if (!ev.data || ev.data.type !== 'bsdha-rx-ready') return;
      try {
        win.postMessage({ type: 'bsdha-rx-patient', v: 1, patient: patient || null }, BSDHA_RX_ORIGIN);
      } catch (err) {

      }
    };
    window.addEventListener('message', onMsg);
    setTimeout(() => window.removeEventListener('message', onMsg), 60000);
  }

  function bsdhaToast(msg) {
    const old = document.getElementById('bsdha-rx-toast');
    if (old) old.remove();
    const t = document.createElement('div');
    t.id = 'bsdha-rx-toast';
    t.textContent = msg;
    Object.assign(t.style, {
      position: 'fixed', left: '50%', top: '70px', transform: 'translateX(-50%)',
      background: '#c0392b', color: '#fff', padding: '12px 22px', borderRadius: '8px',
      fontSize: '15px', fontWeight: '700', zIndex: 2147483647,
      boxShadow: '0 4px 16px rgba(0,0,0,.35)', pointerEvents: 'none',
    });
    document.body.appendChild(t);
    setTimeout(() => { if (t.parentNode) t.remove(); }, 3500);
  }

  let bsdhaRxHoverBound = false;
  function bsdhaBindRxHoverOnce() {
    if (bsdhaRxHoverBound) return;
    bsdhaRxHoverBound = true;
    const inRx = (e) => e.target && e.target.closest && e.target.closest('#' + BSDHA_RX_LI_ID);
    ['mouseover', 'mouseenter', 'pointerover', 'pointerenter', 'mousemove'].forEach((type) => {
      document.addEventListener(type, (e) => {
        if (inRx(e)) { document.body.classList.add('hlx-rx-hover'); e.stopPropagation(); }
        else document.body.classList.remove('hlx-rx-hover');
      }, true);
    });
  }

  function createBsdhaRxLi(settingsLi) {
    const li = settingsLi.cloneNode(true);
    li.removeAttribute('id');
    li.id = BSDHA_RX_LI_ID;
    li.classList.remove('open');
    li.style.position = 'relative';

    const link = li.querySelector('a') || li;
    link.removeAttribute('data-toggle');
    link.removeAttribute('href');
    link.title = 'Mở tab mới: Kê toa thuốc dịch vụ của BSDHA (chỉ phần kê toa)';
    link.innerHTML =
      '<span class="helixfast-logo">💊</span>' +
      '<span class="helixfast-label">Kê toa DV của BSDHA</span>';
    link.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (typeof link.blur === 'function') link.blur();
      let patient = null;
      try {
        patient = bsdhaScrapePatient();
      } catch (err) {

      }
      if (!patient) {
        bsdhaToast('Chỉ khả dụng khi đang khám 1 bệnh nhân cụ thể');
        return;
      }

      const w = window.open(BSDHA_RX_URL, '_blank');
      if (!w) return;

      bsdhaSendPatientWhenReady(w, patient);
    });
    bsdhaBindRxHoverOnce();
    return li;
  }

  const EXAM_LABEL_TOAN_THAN = 'Toàn thân';
  const EXAM_LABEL_CAC_BO_PHAN = 'Các bộ phận';
  const EXAM_LABEL_YC_XN = 'Yêu cầu xét nghiệm CLS';
  const EXAM_LABEL_CHI_DINH = 'Chỉ định CLS';
  const EXAM_DEFAULT_BO_PHAN = 'Tim đều\nPhổi không rale\nBụng mềm';
  const EXAM_DEFAULT_CLS = 'Tổng phân tích tế bào máu ngoại vi\nĐHMM tại giường';
  const EXAM_TOAN_THAN_BASE = 'Bệnh tỉnh\nTiếp xúc tốt, niêm hồng, hạch ngoại vi không sờ chạm';
  const EXAM_SYMPTOM_MAX_LEN = 160;

  function examFindDocxTextarea(label) {
    const spans = document.querySelectorAll('docx-label span[title]');
    for (const sp of spans) {
      if ((sp.getAttribute('title') || '').trim() !== label) continue;
      const row = sp.closest('.ui-form-group');
      if (!row || row.offsetParent === null) continue;
      const ta = row.querySelector('docx-control textarea');
      if (ta) return ta;
    }
    return null;
  }

  function examFindSymptomSource() {
    const spans = document.querySelectorAll('docx-label span[title]');
    for (const sp of spans) {
      if ((sp.getAttribute('title') || '').trim() !== EXAM_LABEL_TOAN_THAN) continue;
      const row = sp.closest('.ui-form-group');
      if (!row || row.offsetParent === null) continue;
      let prev = row.previousElementSibling;
      for (let i = 0; i < 3 && prev; i++, prev = prev.previousElementSibling) {
        const ta = prev.querySelector('docx-control textarea');
        if (ta) return ta;
      }
    }
    return null;
  }

  function examExtractSymptoms(raw) {
    let parts = String(raw || '').replace(/\r/g, '').split(/[.;\n]+/).map((x) => x.trim()).filter(Boolean);
    if (!parts.length) return '';
    let t = parts[0];
    if (t.length < 25 && parts[1]) t += ', ' + parts[1].charAt(0).toLowerCase() + parts[1].slice(1);
    t = t
      .replace(/^(bệnh nhân|người bệnh|bn)\s*(vào viện|nhập viện|đến khám|đến)?\s*(vì|do)?\s*(lý do)?\s*[:\-]?\s*/i, '')
      .replace(/^(diễn tiến|diễn biến|triệu chứng|bệnh sử|lý do vào viện)\s*[:\-]?\s*/i, '')
      .replace(/[\s,.;:]+$/, '')
      .trim();
    if (!t) return '';
    if (t.length > EXAM_SYMPTOM_MAX_LEN) {
      const cut = t.slice(0, EXAM_SYMPTOM_MAX_LEN);
      const k = Math.max(cut.lastIndexOf(','), cut.lastIndexOf(' '));
      t = (k > 40 ? cut.slice(0, k) : cut).replace(/[\s,.;:]+$/, '');
    }
    return t.charAt(0).toLowerCase() + t.slice(1);
  }

  function examFillIfEmpty(el, value) {
    if (!el || !value || el.disabled || el.readOnly) return;
    if (el.value.trim() !== '') return;
    setNativeValue(el, value);
  }

  function examApplyOnEnter(progEl) {
    const text = (progEl.value || '').trim();
    if (!text) return;
    examFillIfEmpty(examFindSymptomSource(), text);
    const xyz = examExtractSymptoms(text);
    examFillIfEmpty(
      examFindDocxTextarea(EXAM_LABEL_TOAN_THAN),
      EXAM_TOAN_THAN_BASE + (xyz ? ', ' + xyz : '')
    );
    examFillIfEmpty(examFindDocxTextarea(EXAM_LABEL_CAC_BO_PHAN), EXAM_DEFAULT_BO_PHAN);
    const yc = examFindDocxTextarea(EXAM_LABEL_YC_XN);
    const cd = examFindDocxTextarea(EXAM_LABEL_CHI_DINH);

    if (yc && cd && yc.value.trim() === '' && cd.value.trim() === '') {
      examFillIfEmpty(yc, EXAM_DEFAULT_CLS);
      examFillIfEmpty(cd, EXAM_DEFAULT_CLS);
    }
  }

  hlxDocListen(
    'keydown',
    (e) => {
      if (e.key !== 'Enter' || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
      if (!hlxFeatOn('exam_auto')) return;
      const t = e.target;
      if (!t || t.tagName !== 'TEXTAREA' || !t.matches(PROGRESSION_SELECTOR)) return;

      setTimeout(() => examApplyOnEnter(t), 0);
    },
    true
  );

  const IPD_LABEL_DIEN_BIEN_VV = 'Diễn biến vào viện';
  const IPD_LABEL_CD_XAC_DINH = 'Chẩn đoán xác định';
  const IPD_LABEL_HUONG_DIEU_TRI = 'Hướng điều trị';
  const ICD_FREE_TEXT_SELECTOR = 'input[formcontrolname="icd_free_text"]';
  const IPD_HUONG_DIEU_TRI_OPTIONS = [
    'Điều trị nội khoa',
    'Điều trị bảo tồn',
    'Điều trị triệu chứng',
    'Điều trị theo phác đồ',
    'Kiểm soát huyết áp',
    'Kiểm soát đường huyết',
    'Kiểm soát nhiễm trùng',
    'Kiểm soát triệu chứng hô hấp',
    'Giảm đau',
    'Cải thiện chức năng vận động',
    'Bù nước và điện giải',
    'Phòng ngừa biến chứng',
    'Theo dõi diễn tiến',
  ];
  const ipdFilledKeys = new Set();

  function ipdIsPage() {
    return location.pathname.indexOf('/his/ipd') !== -1 || emergIsPage();
  }
  function emergIsPage() {
    return location.pathname.indexOf('/his/emergency') !== -1;
  }
  function examIsPage() {
    return location.pathname.indexOf('/his/medical-examination') !== -1;
  }
  function hlxQuickPage() {
    return ipdIsPage() || examIsPage();
  }

  function ipdFindDocxField(label) {
    const spans = document.querySelectorAll('docx-label span[title]');
    for (const sp of spans) {
      if ((sp.getAttribute('title') || '').trim() !== label) continue;
      const row = sp.closest('.ui-form-group');
      if (!row || row.offsetParent === null) continue;
      const el = row.querySelector('docx-control textarea') || row.querySelector('docx-control input[type="text"]');
      if (el) return el;
    }
    return null;
  }

  function ipdVisitKey() {
    if (examIsPage()) {
      const box = Array.from(document.querySelectorAll('[data-bootstro-title="TT bệnh nhân"]')).find(hlxIsVisible);
      if (!box) return '';
      const inp = box.querySelector('input');
      const head = box.querySelector('.width-per60') || box;
      return (inp ? inp.value.trim() : '') + '|' + bsdhaClean(head.textContent).slice(0, 60);
    }
    if (emergIsPage()) {
      const maL = bsdhaFindLabels('Mã tiếp nhận')[0];
      const maBox = maL && maL.nextElementSibling;
      const maInp = maBox && maBox.querySelector('input');
      const ma = maInp ? (maInp.value || '').trim() : '';
      if (ma) return ma;
      const nameL = bsdhaFindLabels('Họ tên')[0];
      const nm = nameL ? bsdhaValueOf(nameL.nextElementSibling) : '';
      const dobL = bsdhaFindLabels('Ngày sinh')[0];
      const dob = dobL ? bsdhaValueOf(dobL.nextElementSibling) : '';
      const rc = document.querySelector('p-calendar[formcontrolname="receive_date_time"] input');
      return [nm, dob, rc ? rc.value : ''].join('|');
    }
    const root = document.getElementById('ipd_detail');
    if (!root) return '';
    const lbl = findExactTextElement(root, 'Mã tiếp nhận');
    const box = lbl && lbl.nextElementSibling;
    const inp = box && box.querySelector('input');
    return inp ? (inp.value || '').trim() : '';
  }

  function ipdApplyOnSymptom() {
    const toanThan = ipdFindDocxField(EXAM_LABEL_TOAN_THAN);
    if (!toanThan) return;
    const key = ipdVisitKey();
    if (key) {
      if (ipdFilledKeys.has(key)) return;
      ipdFilledKeys.add(key);
    }
    examFillIfEmpty(toanThan, EXAM_TOAN_THAN_BASE);
    examFillIfEmpty(ipdFindDocxField(EXAM_LABEL_CAC_BO_PHAN), EXAM_DEFAULT_BO_PHAN);
    const yc = ipdFindDocxField(EXAM_LABEL_YC_XN);
    const cd = ipdFindDocxField(EXAM_LABEL_CHI_DINH);
    if (yc && cd && yc.value.trim() === '' && cd.value.trim() === '') {
      examFillIfEmpty(yc, EXAM_DEFAULT_CLS);
      examFillIfEmpty(cd, EXAM_DEFAULT_CLS);
    }
  }

  function ipdVisible(selector) {
    return Array.from(document.querySelectorAll(selector)).find((el) => el.offsetParent !== null) || null;
  }

  const ipdSync = { key: null, settle: 0, pv: { a: null, b: null }, cls: { a: null, b: null }, icd: null };

  function ipdSyncPair(st, a, b) {
    const x = a.value || '';
    const y = b.value || '';
    if (st.a === null) {
      if (x.trim() && !y.trim()) setNativeValue(b, x);
      else if (!x.trim() && y.trim()) setNativeValue(a, y);
    } else if (x !== st.a) {
      if (y !== x) setNativeValue(b, x);
    } else if (y !== st.b) {
      if (x !== y) setNativeValue(a, y);
    }
    st.a = a.value || '';
    st.b = b.value || '';
  }

  function ipdSyncTick() {
    const key = ipdVisitKey();
    if (key !== ipdSync.key) {
      ipdSync.key = key;
      ipdSync.pv.a = null;
      ipdSync.cls.a = null;
      ipdSync.icd = null;
      ipdSync.settle = Date.now() + 600;
    }
    if (Date.now() < ipdSync.settle) return;

    const prog = ipdVisible(PROGRESSION_SELECTOR);
    const vv = ipdFindDocxField(IPD_LABEL_DIEN_BIEN_VV);
    if (prog && vv) ipdSyncPair(ipdSync.pv, prog, vv);

    const yc = ipdFindDocxField(EXAM_LABEL_YC_XN);
    const cd = ipdFindDocxField(EXAM_LABEL_CHI_DINH);
    if (yc && cd) ipdSyncPair(ipdSync.cls, yc, cd);

    const icd = ipdVisible(ICD_FREE_TEXT_SELECTOR);
    const cx = ipdFindDocxField(IPD_LABEL_CD_XAC_DINH);
    if (icd && cx) {
      const i = icd.value || '';
      const c = cx.value || '';
      if (ipdSync.icd === null) {
        if (i.trim() && !c.trim()) setNativeValue(cx, i);
      } else if (i !== ipdSync.icd && (c === '' || c === ipdSync.icd)) {
        setNativeValue(cx, i);
      }
      ipdSync.icd = i;
    }
  }

  const IPD_CLS_OPTIONS = [
    'Tổng phân tích tế bào máu ngoại vi',
    'NS1Ag Test nhanh',
    'ĐHMM tại giường',
    'Điện giải đồ',
    'Siêu âm ổ bụng',
    'Điện tim cấp cứu tại giường',
  ];

  function ipdNormPart(x) {
    return String(x || '').trim().replace(/[.\s]+$/, '').toLowerCase();
  }

  function ipdParseParts(v) {
    return String(v || '')
      .split(/\s*,\s*/)
      .map((x) => x.trim().replace(/\.+$/, '').trim())
      .filter(Boolean);
  }

  function ipdParseLines(v) {
    return String(v || '')
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
  }

  function ipdBuildParts(parts) {
    const opt = new Map(IPD_HUONG_DIEU_TRI_OPTIONS.map((o) => [ipdNormPart(o), o]));
    const out = parts.map((p, i) => {
      const o = opt.get(ipdNormPart(p));
      if (!o) return p;
      return (i === 0 ? o.charAt(0).toUpperCase() : o.charAt(0).toLowerCase()) + o.slice(1);
    });
    return out.length ? out.join(', ') + '.' : '';
  }

  function ipdEnsureOptCss() {
    if (document.getElementById('hlx-opt-css')) return;
    const st = document.createElement('style');
    st.id = 'hlx-opt-css';
    st.textContent =
      '.hlx-opt-box{display:flex !important;flex-wrap:wrap !important;gap:4px 14px;float:none !important;clear:both !important;width:100% !important;box-sizing:border-box !important;margin:5px 0 0 0;font-size:12px;}' +
      '.hlx-opt-box,.hlx-opt-box *{cursor:pointer !important;-webkit-user-select:none;user-select:none;}' +
      '.hlx-opt-box label{display:inline-flex !important;align-items:center;gap:4px;margin:0 !important;padding:0 !important;font-weight:normal !important;white-space:nowrap;width:auto !important;float:none !important;}' +
      '.hlx-opt-box input[type=\"checkbox\"]{display:inline-block !important;position:static !important;opacity:1 !important;visibility:visible !important;-webkit-appearance:checkbox !important;appearance:auto !important;width:14px !important;height:14px !important;margin:0 !important;flex:none;}';
    (document.head || document.documentElement).appendChild(st);
  }

  const ipdWriteTok = {};
  function ipdWriteVerified(key, items) {
    const tok = (ipdWriteTok[key] = (ipdWriteTok[key] || 0) + 1);
    let tries = 0;
    const step = () => {
      if (ipdWriteTok[key] !== tok) return;
      let pending = false;
      items.forEach((it) => {
        const el = it.get();
        if (!el) { pending = true; return; }
        if (el.value !== it.text) { setNativeValue(el, it.text); pending = true; }
      });
      if (pending && tries++ < 6) setTimeout(step, 150);
    };
    step();
  }

  function ipdBuildOptionBox(extraClass, options, onToggle) {
    ipdEnsureOptCss();
    const box = document.createElement('div');
    box.className = 'hlx-opt-box ' + extraClass;
    options.forEach((o) => {
      const lb = document.createElement('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = o;
      cb.addEventListener('change', () => {
        if (box._hlxPtr) return;
        box._hlxHold = Date.now() + 700;
        onToggle(o, cb.checked);
      });
      lb.appendChild(cb);
      lb.appendChild(document.createTextNode(o));
      box.appendChild(lb);
    });
    box.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const lb = e.target && e.target.closest ? e.target.closest('label') : null;
      if (!lb || !box.contains(lb)) return;
      const cb = lb.querySelector('input[type="checkbox"]');
      if (!cb) return;
      e.preventDefault();
      box._hlxPtr = Date.now() + 500;
      cb.checked = !cb.checked;
      box._hlxHold = Date.now() + 700;
      onToggle(cb.value, cb.checked);
    }, true);
    box.addEventListener('click', (e) => {
      if (box._hlxPtr && Date.now() < box._hlxPtr && e.detail > 0) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
    return box;
  }

  function ipdRefreshBox(box, haveNorm) {
    if (box._hlxHold && Date.now() < box._hlxHold) return;
    box.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      const want = haveNorm.indexOf(ipdNormPart(cb.value)) !== -1;
      if (cb.checked !== want) cb.checked = want;
    });
  }

  function ipdEnsureHuongBox() {
    const inp = ipdFindDocxField(IPD_LABEL_HUONG_DIEU_TRI);
    if (!inp || inp.tagName !== 'INPUT') return;
    let box = inp.parentElement.querySelector('.hlx-ht-box');
    if (!box) {
      box = ipdBuildOptionBox('hlx-ht-box', IPD_HUONG_DIEU_TRI_OPTIONS, (o, checked) => {
        const field = ipdFindDocxField(IPD_LABEL_HUONG_DIEU_TRI);
        if (!field) return;
        const norm = ipdNormPart(o);
        const parts = ipdParseParts(field.value).filter((p) => ipdNormPart(p) !== norm);
        if (checked) parts.push(o);
        ipdWriteVerified('ht', [{ get: () => ipdFindDocxField(IPD_LABEL_HUONG_DIEU_TRI), text: ipdBuildParts(parts) }]);
      });
      inp.insertAdjacentElement('afterend', box);
    }
    ipdRefreshBox(box, ipdParseParts(inp.value).map(ipdNormPart));
  }

  function ipdEnsureClsBox() {
    const cd = ipdFindDocxField(EXAM_LABEL_CHI_DINH);
    if (!cd || cd.tagName !== 'TEXTAREA') return;
    const wrap = cd.parentElement;
    let box = wrap.querySelector('.hlx-cls-box');
    if (!box) {
      document.querySelectorAll('.hlx-cls-box').forEach((b) => { if (b.parentElement !== wrap) b.remove(); });
    }
    if (!box) {
      box = ipdBuildOptionBox('hlx-cls-box', IPD_CLS_OPTIONS, (o, checked) => {
        const c = ipdFindDocxField(EXAM_LABEL_CHI_DINH);
        const y = ipdFindDocxField(EXAM_LABEL_YC_XN);
        if (!c) return;
        const norm = ipdNormPart(o);
        const lines = ipdParseLines(c.value).filter((l) => ipdNormPart(l) !== norm);
        if (checked) lines.push(o);
        const text = lines.join('\n');
        ipdWriteVerified('cls', [
          { get: () => ipdFindDocxField(EXAM_LABEL_CHI_DINH), text },
          { get: () => ipdFindDocxField(EXAM_LABEL_YC_XN), text },
        ]);
      });
      cd.insertAdjacentElement('afterend', box);
    }
    ipdRefreshBox(box, ipdParseLines(cd.value).map(ipdNormPart));
  }

  const IPD_EX_PREF_KEY = 'hlx_ipd_ex_v1';
  const EX_CHILD_ONLY_YT = ['tỉnh, linh hoạt', 'quấy khóc', 'lừ đừ'];

  const EX_TT_CORE = [
    { k: 'yt', label: 'Ý thức', def: 'tỉnh', opts: ['tỉnh', 'tỉnh, linh hoạt', 'quấy khóc', 'lơ mơ', 'ngủ gà', 'lừ đừ', 'li bì', 'kích thích, vật vã', 'hôn mê'] },
    { k: 'gcs', label: 'GCS (điểm)', opts: ['15', '14', '13', '12', '11', '10', '9', '8', '7', '6', '5', '4', '3'] },
    { k: 'tx', label: 'Tiếp xúc', def: 'tốt', opts: ['tốt', 'được', 'kém', 'khó', 'không tiếp xúc'] },
    { k: 'dn', label: 'Da, niêm', def: 'hồng', opts: ['hồng', 'hồng nhạt', 'nhạt', 'tái', 'vàng'] },
    { k: 'tt', label: 'Thể trạng', opts: ['trung bình', 'tốt', 'gầy', 'suy kiệt', 'thừa cân', 'béo phì'] },
    { k: 'pxas', label: 'PXAS', opts: ['(+)', '(-)', 'chậm'] },
    { k: 'dtSide', label: 'Đồng tử: bên', opts: ['2 bên', 'mắt phải', 'mắt trái'] },
    { k: 'dtSize', label: 'Đồng tử: kích thước', opts: ['2mm', '2,5mm', '3mm', '4mm', '5mm', 'co nhỏ (<2mm)', 'giãn (>5mm)'] },
    { k: 'hach', label: 'Hạch ngoại vi', def: 'không sờ chạm', opts: ['không sờ chạm', 'sờ chạm vùng cổ', 'sờ chạm vùng nách', 'sờ chạm vùng bẹn', 'sờ chạm nhiều vùng'] },
    { k: 'mq', label: 'Mạch quay', opts: ['rõ', 'yếu', 'khó bắt', 'không bắt được'] },
    { k: 'chi', label: 'Chi', opts: ['ấm', 'mát', 'lạnh', 'lạnh ẩm'] },
    { k: 'mn', label: 'Dấu mất nước', opts: ['không dấu mất nước', 'mất nước nhẹ', 'mất nước vừa', 'mất nước nặng'] },
  ];

  const exJ = (a) => a.filter((x) => x && String(x).trim()).join(', ');
  const exKem = (arr) => (arr && arr.length ? 'kèm ' + hsJoinList(arr) : '');

  const EX_SYM = [
    { k: 'met', label: 'Than mệt', fields: [
      { k: 'muc', label: 'Mức độ', opts: ['nhẹ', 'vừa', 'nhiều'] },
      { k: 'kem', label: 'Kèm theo', multi: true, opts: ['chán ăn', 'ăn uống kém', 'sụt cân', 'mất ngủ', 'vã mồ hôi'] },
    ], build: (v) => exJ(['than mệt' + (v.muc ? ' ' + v.muc : ''), exKem(v.kem)]) },

    { k: 'dauco', label: 'Đau mỏi cơ', fields: [
      { k: 'vung', label: 'Vùng', multi: true, opts: ['toàn thân', 'vai gáy', 'hai tay', 'hai chân', 'đùi', 'bắp chân', 'thắt lưng', 'ngực', 'bụng'] },
      { k: 'tc', label: 'Tính chất', opts: ['âm ỉ', 'nhức mỏi', 'đau nhói', 'kèm chuột rút'] },
    ], build: (v) => exJ([
      'đau mỏi cơ' + (v.vung && v.vung.length ? (v.vung.indexOf('toàn thân') !== -1 ? ' toàn thân' : ' vùng ' + hsJoinList(v.vung)) : ''),
      v.tc,
    ]) },

    { k: 'sot', label: 'Sốt', fields: [
      { k: 'muc', label: 'Mức sốt', opts: ['37,5-38°C', '38-39°C', 'trên 39°C'] },
      { k: 'kieu', label: 'Kiểu sốt', opts: ['liên tục', 'từng cơn', 'về chiều'] },
      { k: 'kem', label: 'Kèm theo', multi: true, opts: ['ớn lạnh', 'rét run', 'vã mồ hôi', 'đau đầu', 'đau cơ', 'phát ban'] },
    ], build: (v) => exJ(['sốt' + (v.muc ? ' ' + v.muc : ''), v.kieu, exKem(v.kem)]) },

    { k: 'daudau', label: 'Đau đầu', fields: [
      { k: 'vt', label: 'Vị trí', opts: ['hai bên', 'nửa đầu phải', 'nửa đầu trái', 'vùng trán', 'vùng chẩm', 'vùng thái dương', 'toàn bộ đầu'] },
      { k: 'tc', label: 'Tính chất', opts: ['âm ỉ', 'giật theo nhịp mạch', 'căng tức', 'dữ dội'] },
      { k: 'kem', label: 'Kèm theo', multi: true, opts: ['chóng mặt', 'buồn nôn', 'nôn', 'sợ ánh sáng', 'sợ tiếng động', 'nhìn mờ', 'cứng gáy', 'sốt'] },
    ], build: (v) => exJ(['đau đầu' + (v.vt ? ' ' + v.vt : ''), v.tc, exKem(v.kem)]) },

    { k: 'chongmat', label: 'Chóng mặt', fields: [
      { k: 'kieu', label: 'Kiểu', opts: ['xoay tròn', 'choáng váng', 'mất thăng bằng', 'cảm giác sắp ngất'] },
      { k: 'yt', label: 'Hoàn cảnh', opts: ['khi thay đổi tư thế', 'liên tục', 'khi gắng sức', 'khi đứng dậy'] },
      { k: 'kem', label: 'Kèm theo', multi: true, opts: ['ù tai', 'buồn nôn', 'nôn', 'nhìn mờ', 'đau đầu', 'yếu tay chân', 'vã mồ hôi'] },
    ], build: (v) => exJ(['chóng mặt' + (v.kieu ? ' ' + v.kieu : ''), v.yt, exKem(v.kem)]) },

    { k: 'non', label: 'Buồn nôn / Nôn', fields: [
      { k: 'loai', label: 'Loại', opts: ['buồn nôn', 'nôn', 'buồn nôn và nôn'] },
      { k: 'lan', label: 'Số lần', opts: ['1-2 lần', '3-5 lần', 'trên 5 lần'] },
      { k: 'dich', label: 'Chất nôn', opts: ['thức ăn', 'dịch trong', 'dịch mật', 'dịch vị', 'lẫn máu'] },
      { k: 'kieu', label: 'Đặc điểm', opts: ['nôn vọt', 'sau ăn', 'không liên quan bữa ăn'] },
      { k: 'kem', label: 'Kèm theo', multi: true, opts: ['đau bụng', 'tiêu chảy', 'sốt', 'đau đầu', 'chóng mặt', 'chướng bụng'] },
    ], build: (v) => exJ([
      (v.loai || 'nôn') + (v.lan ? ' ' + v.lan : ''),
      v.dich ? 'chất nôn ' + v.dich : '',
      v.kieu,
      exKem(v.kem),
    ]) },

    { k: 'tieuchay', label: 'Tiêu chảy', fields: [
      { k: 'lan', label: 'Số lần', opts: ['2-3 lần', '4-6 lần', 'trên 6 lần'] },
      { k: 'phan', label: 'Tính chất phân', opts: ['phân lỏng sệt', 'phân lỏng toàn nước', 'phân nhầy', 'phân nhầy máu', 'phân đen', 'phân vàng nhạt'] },
      { k: 'kem', label: 'Kèm theo', multi: true, opts: ['đau bụng quặn', 'mót rặn', 'sốt', 'nôn', 'mất nước'] },
    ], build: (v) => exJ(['tiêu chảy' + (v.lan ? ' ' + v.lan : ''), v.phan, exKem(v.kem)]) },

    { k: 'daubung', label: 'Đau bụng', fields: [
      { k: 'vt', label: 'Vị trí', opts: ['thượng vị', 'quanh rốn', 'hạ vị', 'hố chậu phải', 'hố chậu trái', 'hạ sườn phải', 'hạ sườn trái', 'khắp bụng'] },
      { k: 'tc', label: 'Tính chất', opts: ['âm ỉ', 'quặn từng cơn', 'dữ dội', 'bỏng rát'] },
      { k: 'lan', label: 'Lan', opts: ['không lan', 'lan ra sau lưng', 'lan xuống hạ vị', 'lan lên vai phải', 'lan xuống bẹn'] },
      { k: 'kem', label: 'Kèm theo', multi: true, opts: ['buồn nôn', 'nôn', 'tiêu chảy', 'táo bón', 'chướng bụng', 'sốt', 'chán ăn'] },
    ], build: (v) => exJ(['đau bụng' + (v.vt ? ' vùng ' + v.vt : ''), v.tc, v.lan, exKem(v.kem)]) },

    { k: 'daunguc', label: 'Đau ngực', fields: [
      { k: 'vt', label: 'Vị trí', opts: ['sau xương ức', 'ngực trái', 'ngực phải', 'vùng trước tim', 'toàn ngực'] },
      { k: 'tc', label: 'Tính chất', opts: ['đè nặng', 'thắt nghẹt', 'nhói', 'bỏng rát', 'âm ỉ'] },
      { k: 'lan', label: 'Lan', opts: ['không lan', 'lan lên vai trái', 'lan ra tay trái', 'lan lên hàm', 'lan ra sau lưng', 'lan xuống thượng vị'] },
      { k: 'yt', label: 'Yếu tố liên quan', opts: ['liên quan gắng sức', 'không liên quan gắng sức', 'đau tăng khi hít sâu', 'đau tăng khi ho', 'giảm khi nghỉ'] },
      { k: 'kem', label: 'Kèm theo', multi: true, opts: ['khó thở', 'vã mồ hôi', 'hồi hộp đánh trống ngực', 'buồn nôn', 'choáng'] },
    ], build: (v) => exJ(['đau ngực' + (v.vt ? ' ' + v.vt : ''), v.tc, v.lan, v.yt, exKem(v.kem)]) },

    { k: 'khotho', label: 'Khó thở', fields: [
      { k: 'kieu', label: 'Hoàn cảnh', opts: ['khi gắng sức', 'cả khi nghỉ', 'khi nằm phải kê cao gối', 'từng cơn về đêm', 'thở rít'] },
      { k: 'muc', label: 'Mức độ', opts: ['nhẹ', 'vừa', 'nặng'] },
      { k: 'kem', label: 'Kèm theo', multi: true, opts: ['ho', 'đau ngực', 'phù chân', 'tím môi', 'khò khè', 'sốt'] },
    ], build: (v) => exJ(['khó thở' + (v.kieu ? ' ' + v.kieu : ''), v.muc ? 'mức độ ' + v.muc : '', exKem(v.kem)]) },

    { k: 'ho', label: 'Ho', fields: [
      { k: 'loai', label: 'Loại', opts: ['khan', 'có đờm trắng', 'có đờm vàng/xanh', 'ra máu', 'từng cơn'] },
      { k: 'kem', label: 'Kèm theo', multi: true, opts: ['sốt', 'đau họng', 'khó thở', 'đau ngực khi ho', 'khò khè', 'chảy mũi'] },
    ], build: (v) => exJ(['ho' + (v.loai ? ' ' + v.loai : ''), exKem(v.kem)]) },

    { k: 'phu', label: 'Phù', fields: [
      { k: 'vt', label: 'Vị trí', opts: ['hai chân', 'mặt', 'toàn thân', 'quanh mắt cá'] },
      { k: 'tc', label: 'Tính chất', opts: ['phù mềm ấn lõm', 'phù cứng', 'phù trắng mềm'] },
      { k: 'kem', label: 'Kèm theo', multi: true, opts: ['tiểu ít', 'khó thở', 'tăng cân nhanh'] },
    ], build: (v) => exJ(['phù' + (v.vt ? ' ' + v.vt : ''), v.tc, exKem(v.kem)]) },
  ];

  const EX_BP = [
    { k: 'tim', label: 'Tim', fields: [
      { k: 'nhip', label: 'Nhịp tim', def: 'đều', opts: ['đều', 'không đều', 'nhanh', 'chậm', 'nhanh, không đều', 'loạn nhịp hoàn toàn'] },
      { k: 't12', label: 'T1, T2', opts: ['T1 T2 rõ', 'T1 T2 mờ', 'T1 mờ', 'T2 mạnh', 'T2 tách đôi'] },
      { k: 'tho', label: 'Âm thổi', opts: ['không âm thổi', 'âm thổi tâm thu', 'âm thổi tâm trương', 'âm thổi tâm thu và tâm trương'] },
      { k: 'vt', label: 'Vị trí âm thổi', opts: ['mỏm tim', 'ổ van động mạch chủ', 'ổ van động mạch phổi', 'ổ van 2 lá', 'ổ van 3 lá'] },
    ], build: (v) => {
      const p = [];
      if (v.nhip) p.push(v.nhip);
      if (v.t12) p.push(v.t12);
      if (v.tho) p.push(v.tho + (v.vt && v.tho !== 'không âm thổi' ? ' ' + v.vt : ''));
      return p.length ? 'tim ' + p.join(', ') : '';
    } },

    { k: 'phoi', label: 'Phổi', fields: [
      { k: 'am', label: 'Âm phế bào', opts: ['êm', 'thô', 'giảm rì rào phế nang', 'mất rì rào phế nang'] },
      { k: 'rale', label: 'Rale', def: 'không rale', opts: ['không rale', 'rale ẩm', 'rale nổ', 'rale ngáy', 'rale rít', 'rale ẩm, rale nổ', 'rale rít, rale ngáy'] },
      { k: 'vt', label: 'Vị trí rale', opts: ['2 bên phế trường', 'phế trường phải', 'phế trường trái', '2 đáy phổi', 'đáy phổi phải', 'đáy phổi trái'] },
      { k: 'ln', label: 'Lồng ngực / co kéo', opts: ['không co kéo cơ hô hấp phụ', 'co kéo cơ hô hấp phụ', 'rút lõm ngực', 'lồng ngực di động kém'] },
    ], build: (v) => {
      const p = [];
      if (v.am) p.push(v.am);
      if (v.rale) p.push(v.rale + (v.rale !== 'không rale' && v.vt ? ' ' + v.vt : ''));
      if (v.ln) p.push(v.ln);
      return p.length ? 'phổi ' + p.join(', ') : '';
    } },

    { k: 'bung', label: 'Bụng', fields: [
      { k: 'tt', label: 'Tình trạng bụng', def: 'mềm', opts: ['mềm', 'chướng hơi', 'chướng căng', 'co cứng', 'gồng cứng'] },
      { k: 'go', label: 'Gõ', opts: ['gõ vang', 'gõ đục', 'gõ đục vùng thấp', 'gõ trống'] },
      { k: 'dau', label: 'Ấn bụng', opts: ['ấn không đau', 'ấn đau'] },
      { k: 'pu', label: 'Phản ứng thành bụng', opts: ['không phản ứng thành bụng', 'phản ứng thành bụng (+)', 'phản ứng dội (+)'] },
      { k: 'dh', label: 'Dấu hiệu', opts: ['Murphy (-)', 'Murphy (+)', 'McBurney (-)', 'McBurney (+)'] },
      { k: 'gl', label: 'Gan, lách', opts: ['gan lách không sờ chạm', 'gan sờ chạm', 'lách sờ chạm', 'gan lách to'] },
      { k: 'nd', label: 'Nhu động ruột', opts: ['nhu động ruột bình thường', 'nhu động ruột tăng', 'nhu động ruột giảm', 'nhu động ruột mất'] },
      { k: 'vt', label: 'Vị trí ấn đau (khi chọn "ấn đau")', multi: true, opts: ['thượng vị', 'quanh rốn', 'hạ vị', 'hố chậu phải', 'hố chậu trái', 'hạ sườn phải', 'hạ sườn trái', 'khắp bụng'] },
    ], build: (v) => {
      const p = [];
      if (v.tt) p.push(v.tt);
      if (v.go) p.push(v.go);
      if (v.dau === 'ấn đau') p.push('ấn đau' + (v.vt && v.vt.length ? ' ' + hsJoinList(v.vt) : ''));
      else if (v.dau) p.push(v.dau);
      if (v.pu) p.push(v.pu);
      if (v.dh) p.push(v.dh);
      if (v.gl) p.push(v.gl);
      if (v.nd) p.push(v.nd);
      return p.length ? 'bụng ' + p.join(', ') : '';
    } },

    { k: 'hong', label: 'Họng', fields: [
      { k: 'x', label: 'Họng', opts: ['họng sạch', 'họng đỏ', 'amidan sưng to', 'amidan sưng to có mủ'] },
    ], build: (v) => v.x || '' },

    { k: 'tk', label: 'Thần kinh', fields: [
      { k: 'x', label: 'Thần kinh', opts: ['cổ mềm, không dấu thần kinh khu trú', 'cổ cứng', 'dấu thần kinh khu trú (+)', 'liệt nửa người phải', 'liệt nửa người trái'] },
    ], build: (v) => v.x || '' },

    { k: 'tn', label: 'Thận, tiết niệu', fields: [
      { k: 'x', label: 'Thận, tiết niệu', opts: ['chạm thận (-), rung thận (-)', 'rung thận (+) bên phải', 'rung thận (+) bên trái', 'cầu bàng quang (+)', 'ấn đau điểm niệu quản'] },
    ], build: (v) => v.x || '' },

    { k: 'cxk', label: 'Cơ xương khớp', fields: [
      { k: 'x', label: 'Cơ xương khớp', opts: ['cột sống không biến dạng, không điểm đau', 'ấn đau cột sống thắt lưng', 'ấn đau cơ cạnh sống thắt lưng', 'hạn chế vận động khớp', 'sưng nóng đỏ đau khớp'] },
    ], build: (v) => v.x || '' },
  ];

  function exPrefs() {
    try { return JSON.parse(localStorage.getItem(IPD_EX_PREF_KEY) || '{}') || {}; } catch (err) { return {}; }
  }
  function exPrefSet(k, v) {
    const p = exPrefs();
    p[k] = v;
    try { localStorage.setItem(IPD_EX_PREF_KEY, JSON.stringify(p)); } catch (err) {}
  }

  function exNewState() {
    const tt = {};
    EX_TT_CORE.forEach((f) => { tt[f.k] = f.def || ''; });
    const bp = {};
    EX_BP.forEach((sys) => sys.fields.forEach((f) => { bp[sys.k + '.' + f.k] = f.multi ? [] : (f.def || ''); }));
    return { tt, ttSym: {}, ttFree: '', bp, bpFree: '', touched: { tt: false, bp: false }, last: { tt: null, bp: null }, pre: null };
  }
  const ipdExStore = {};
  function exState() {
    const key = ipdVisitKey() || '_';
    if (!ipdExStore[key]) ipdExStore[key] = exNewState();
    return ipdExStore[key];
  }

  function exParseAge(raw) {
    const s = bsdhaClean(raw).toLowerCase();
    if (!s) return null;
    let m = s.match(/(\d{1,3})\s*(tuổi|tuoi|năm|nam|t)\b/);
    if (m) return parseInt(m[1], 10);
    if (/tháng|thang|ngày|ngay|tuần|tuan|month|day/.test(s)) return 0;
    m = s.match(/(\d{1,3})/);
    return m ? parseInt(m[1], 10) : null;
  }
  function exAgeFromIso(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const now = new Date();
    let a = now.getFullYear() - parseInt(m[1], 10);
    const md = now.getMonth() + 1 - parseInt(m[2], 10);
    if (md < 0 || (md === 0 && now.getDate() < parseInt(m[3], 10))) a--;
    return a < 0 ? null : a;
  }
  function exGetAge() {
    const root = document.getElementById('ipd_detail') || document;
    const labelsAge = ['Tuổi', 'Tuổi (năm)', 'Tuổi/tháng'];
    for (const lbText of labelsAge) {
      for (const lab of bsdhaFindLabels(lbText, root)) {
        const cands = [lab.nextElementSibling, lab.parentElement && lab.parentElement.nextElementSibling];
        for (const c of cands) {
          const a = exParseAge(bsdhaValueOf(c));
          if (a !== null) return a;
        }
      }
    }
    for (const lbText of ['Ngày sinh', 'Năm sinh']) {
      for (const lab of bsdhaFindLabels(lbText, root)) {
        const cands = [lab.nextElementSibling, lab.parentElement && lab.parentElement.nextElementSibling];
        for (const c of cands) {
          const raw = bsdhaValueOf(c);
          const a = /^\d{4}$/.test(bsdhaClean(raw)) ? new Date().getFullYear() - parseInt(raw, 10) : exAgeFromIso(bsdhaNormDob(raw));
          if (a !== null && a >= 0) return a;
        }
      }
    }
    if (examIsPage()) {
      try {
        const pp = bsdhaScrapeExamPage();
        if (pp && pp.dob) {
          const a = exAgeFromIso(pp.dob);
          if (a !== null && a >= 0) return a;
        }
        const box = Array.from(document.querySelectorAll('[data-bootstro-title="TT bệnh nhân"]')).find(hlxIsVisible);
        const m = box && bsdhaClean(box.textContent).match(/(\d+)\s*Tuổi/i);
        if (m) return parseInt(m[1], 10);
      } catch (e) {}
    }
    return null;
  }
  function exPrefix(st) {
    if (st.pre) return st.pre;
    const a = exGetAge();
    return a !== null && a < 16 ? 'Bé' : 'Bệnh';
  }

  function exCap(s) {
    s = String(s || '').trim();
    return s ? s.charAt(0).toLocaleUpperCase('vi-VN') + s.slice(1) : '';
  }
  function exFinish(lines) {
    const ls = lines.map(exCap).filter(Boolean);
    if (exPrefs().perLine !== false) return ls.join('\n');
    return ls.map((l) => l.replace(/[.\s]+$/, '') + '.').join(' ');
  }

  function exBuildToanThan(st, pre) {
    const c = st.tt;
    const lines = [];
    lines.push(exJ([c.yt ? pre + ' ' + c.yt : '', c.gcs ? 'GCS ' + c.gcs + ' điểm' : '']));
    lines.push(exJ([
      c.tx ? (c.tx === 'không tiếp xúc' ? 'không tiếp xúc được' : 'tiếp xúc ' + c.tx) : '',
      c.dn ? 'da niêm ' + c.dn : '',
      c.tt ? 'thể trạng ' + c.tt : '',
    ]));
    lines.push(exJ([
      c.pxas ? 'PXAS ' + c.pxas : '',
      c.dtSize ? 'đồng tử ' + (c.dtSide || '2 bên') + ' ' + c.dtSize : '',
    ]));
    lines.push(exJ([
      c.hach ? 'hạch ngoại vi ' + c.hach : '',
      c.mq ? 'mạch quay ' + c.mq : '',
      c.chi ? 'chi ' + c.chi : '',
      c.mn || '',
    ]));
    EX_SYM.forEach((g) => {
      const s = st.ttSym[g.k];
      if (s && s.on) lines.push(g.build(s.v || {}));
    });
    if (st.ttFree && st.ttFree.trim()) lines.push(st.ttFree.trim());
    return exFinish(lines);
  }
  function exBuildBoPhan(st) {
    const lines = [];
    EX_BP.forEach((sys) => {
      const v = {};
      sys.fields.forEach((f) => { v[f.k] = st.bp[sys.k + '.' + f.k]; });
      lines.push(sys.build(v));
    });
    if (st.bpFree && st.bpFree.trim()) lines.push(st.bpFree.trim());
    return exFinish(lines);
  }

  function exWrite(field, text, st, kind, baseText) {
    const cur = (field.value || '').trim();
    const known = [st.last[kind], baseText]
      .filter((x) => x !== null && x !== undefined)
      .map((x) => String(x).trim());
    if (kind === 'tt' && cur.indexOf(EXAM_TOAN_THAN_BASE) === 0) known.push(cur);
    if (cur && known.indexOf(cur) === -1) {
      if (!window.confirm('Ô này đang có nội dung bạn tự nhập/sửa.\nGhi đè bằng nội dung chọn nhanh?')) return false;
    }
    setNativeValue(field, text);
    st.last[kind] = text;
    return true;
  }
  function exApply(kind) {
    const st = exState();
    const field = ipdFindDocxField(kind === 'tt' ? EXAM_LABEL_TOAN_THAN : EXAM_LABEL_CAC_BO_PHAN);
    if (!field) return;
    const text = kind === 'tt' ? exBuildToanThan(st, exPrefix(st)) : exBuildBoPhan(st);
    exWrite(field, text, st, kind, kind === 'tt' ? EXAM_TOAN_THAN_BASE : EXAM_DEFAULT_BO_PHAN);
  }
  function exOnChange(kind) {
    exState().touched[kind] = true;
    exApply(kind);
  }

  function exEnsureCss() {
    if (document.getElementById('hlx-ex-css')) return;
    const st = document.createElement('style');
    st.id = 'hlx-ex-css';
    st.textContent =
      'body.hlx-ex-resizing,body.hlx-ex-resizing *{user-select:none !important;cursor:ns-resize !important;}' +
      '.hlx-ex-panel{width:100%;box-sizing:border-box;margin:12px 0 4px;border:1px solid #c8d3e0;border-radius:6px;background:#f7f9fc;font-size:12px;clear:both;float:none !important;}' +
      '.hlx-ex-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:5px 8px;}' +
      '.hlx-ex-tgl{border:1px solid #0f9d78;background:#fff;color:#0f9d78;border-radius:4px;padding:3px 10px;font-size:12px;font-weight:600;cursor:pointer;}' +
      '.hlx-ex-tgl:hover{background:#0f9d78;color:#fff;}' +
      '.hlx-ex-mini{border:1px solid #c7cdd6;background:#fff;color:#333;border-radius:4px;padding:2px 8px;font-size:11.5px;cursor:pointer;}' +
      '.hlx-ex-mini.on{background:#1a56db;border-color:#1a56db;color:#fff;font-weight:700;}' +
      '.hlx-ex-info{font-size:11.5px;color:#666;}' +
      '.hlx-ex-line{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;color:#333;cursor:pointer;margin:0;font-weight:normal;}' +
      '.hlx-ex-body{padding:4px 10px 10px;border-top:1px solid #dfe6ee;}' +
      '.hlx-ex-sec{font-weight:700;color:#0f9d78;font-size:11.5px;margin:9px 0 4px;text-transform:uppercase;letter-spacing:.3px;}' +
      '.hlx-ex-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:6px 10px;}' +
      '.hlx-ex-f{display:flex;flex-direction:column;gap:2px;min-width:0;}' +
      '.hlx-ex-f>span{font-size:11px;color:#556;}' +
      '.hlx-ex-f select,.hlx-ex-f input[type="text"]{width:100%;height:26px;box-sizing:border-box;font-size:12px;border:1px solid #c7cdd6;border-radius:4px;background:#fff;padding:0 4px;}' +
      '.hlx-ex-chips{display:flex;flex-wrap:wrap;gap:5px;}' +
      '.hlx-ex-chip{border:1px solid #0f9d78;background:#fff;color:#0f9d78;border-radius:14px;padding:2px 11px;font-size:12px;cursor:pointer;}' +
      '.hlx-ex-chip.on{background:#0f9d78;color:#fff;font-weight:700;}' +
      '.hlx-ex-sym{border:1px dashed #b8c4d2;border-radius:5px;padding:6px 8px 8px;margin-top:6px;background:#fff;}' +
      '.hlx-ex-sym-h{font-weight:700;color:#1a56db;font-size:12px;margin-bottom:4px;}' +
      '.hlx-ex-multi{display:flex;flex-wrap:wrap;gap:3px 12px;}' +
      '.hlx-ex-multi label{display:inline-flex !important;align-items:center;gap:4px;margin:0 !important;padding:0 !important;font-weight:normal !important;white-space:nowrap;width:auto !important;float:none !important;cursor:pointer;}' +
      '.hlx-ex-multi input[type="checkbox"],.hlx-ex-line input[type="checkbox"]{display:inline-block !important;position:static !important;opacity:1 !important;visibility:visible !important;-webkit-appearance:checkbox !important;appearance:auto !important;width:14px !important;height:14px !important;margin:0 !important;flex:none;}';
    (document.head || document.documentElement).appendChild(st);
  }

  function exDiv(cls) {
    const d = document.createElement('div');
    if (cls) d.className = cls;
    return d;
  }
  function exBtn(cls, text, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = text;
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onClick(b); });
    return b;
  }
  function exSelect(opts, value, onChange) {
    const s = document.createElement('select');
    const b = document.createElement('option');
    b.value = '';
    b.textContent = '—';
    s.appendChild(b);
    opts.forEach((o) => {
      const op = document.createElement('option');
      op.value = o;
      op.textContent = o;
      s.appendChild(op);
    });
    s.value = value || '';
    s.addEventListener('change', () => onChange(s.value));
    return s;
  }
  function exMulti(opts, vals, onChange) {
    const box = exDiv('hlx-ex-multi');
    opts.forEach((o) => {
      const lb = document.createElement('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = o;
      cb.checked = (vals || []).indexOf(o) !== -1;
      cb.addEventListener('change', () => {
        onChange(Array.from(box.querySelectorAll('input:checked')).map((x) => x.value));
      });
      lb.appendChild(cb);
      lb.appendChild(document.createTextNode(o));
      box.appendChild(lb);
    });
    return box;
  }
  function exField(label, ctrl, wide) {
    const f = exDiv('hlx-ex-f');
    const sp = document.createElement('span');
    sp.textContent = label;
    f.appendChild(sp);
    f.appendChild(ctrl);
    if (wide) f.style.gridColumn = '1 / -1';
    return f;
  }
  function exSec(text) {
    const d = exDiv('hlx-ex-sec');
    d.textContent = text;
    return d;
  }
  function exFreeInput(kind, st) {
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.placeholder = 'Khác: gõ thêm nội dung (thành 1 dòng riêng)';
    inp.value = kind === 'tt' ? st.ttFree : st.bpFree;
    inp.addEventListener('input', () => {
      if (kind === 'tt') st.ttFree = inp.value; else st.bpFree = inp.value;
      exOnChange(kind);
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); }
    });
    return exField('Ghi chú thêm', inp, true);
  }

  function exRebuild(kind) {
    document.querySelectorAll('.hlx-ex-panel[data-ex="' + kind + '"]').forEach((n) => n.remove());
    exEnsurePanel(kind);
  }

  function exBuildPanel(kind, key) {
    exEnsureCss();
    const st = exState();
    const isTt = kind === 'tt';
    const box = exDiv('hlx-ex-panel');
    box.dataset.ex = kind;
    box.dataset.exVisit = key;

    const openKey = isTt ? 'openTt' : 'openBp';
    const head = exDiv('hlx-ex-head');
    const body = exDiv('hlx-ex-body');
    const title = isTt ? '🩺 Chọn nhanh Toàn thân' : '🫀 Chọn nhanh Các bộ phận';
    const open = !!exPrefs()[openKey];
    body.style.display = open ? '' : 'none';
    head.appendChild(exBtn('hlx-ex-tgl', (open ? '▾ ' : '▸ ') + title, (b) => {
      const show = body.style.display === 'none';
      body.style.display = show ? '' : 'none';
      b.textContent = (show ? '▾ ' : '▸ ') + title;
      exPrefSet(openKey, show);
    }));

    if (isTt) {
      const age = exGetAge();
      const pre = exPrefix(st);
      const lab = document.createElement('span');
      lab.className = 'hlx-ex-info';
      lab.textContent = 'Xưng:';
      head.appendChild(lab);
      ['Bệnh', 'Bé'].forEach((p) => {
        head.appendChild(exBtn('hlx-ex-mini' + (pre === p ? ' on' : ''), p, () => {
          st.pre = p;
          st.touched.tt = true;
          exApply('tt');
          exRebuild('tt');
        }));
      });
      const info = document.createElement('span');
      info.className = 'hlx-ex-info';
      info.textContent = age === null ? '(không đọc được tuổi — hãy chọn Bệnh/Bé)' : '(tuổi ' + age + (st.pre ? ', đang chọn tay' : ', tự nhận') + ')';
      head.appendChild(info);
    }

    const lineLb = document.createElement('label');
    lineLb.className = 'hlx-ex-line';
    const lineCb = document.createElement('input');
    lineCb.type = 'checkbox';
    lineCb.checked = exPrefs().perLine !== false;
    lineCb.addEventListener('change', () => {
      exPrefSet('perLine', lineCb.checked);
      ['tt', 'bp'].forEach((k) => { if (exState().touched[k]) exApply(k); });
    });
    lineLb.appendChild(lineCb);
    lineLb.appendChild(document.createTextNode('Mỗi mục 1 dòng'));
    head.appendChild(lineLb);

    head.appendChild(exBtn('hlx-ex-mini', '↺ Đặt lại mặc định', () => {
      const fresh = exNewState();
      if (isTt) { st.tt = fresh.tt; st.ttSym = fresh.ttSym; st.ttFree = ''; }
      else { st.bp = fresh.bp; st.bpFree = ''; }
      st.touched[kind] = true;
      exApply(kind);
      exRebuild(kind);
    }));
    box.appendChild(head);

    if (isTt) {
      const pre = exPrefix(st);
      body.appendChild(exSec('Toàn thân'));
      const grid = exDiv('hlx-ex-grid');
      EX_TT_CORE.forEach((f) => {
        let opts = f.opts;
        if (f.k === 'yt' && pre !== 'Bé') {
          opts = opts.filter((o) => EX_CHILD_ONLY_YT.indexOf(o) === -1);
          if (st.tt.yt && opts.indexOf(st.tt.yt) === -1) st.tt.yt = '';
        }
        grid.appendChild(exField(f.label, exSelect(opts, st.tt[f.k], (v) => { st.tt[f.k] = v; exOnChange('tt'); })));
      });
      body.appendChild(grid);

      body.appendChild(exSec('Triệu chứng kèm theo (bấm nhóm rồi chọn chi tiết)'));
      const chips = exDiv('hlx-ex-chips');
      const symWrap = exDiv('');
      body.appendChild(chips);
      body.appendChild(symWrap);
      const renderSym = () => {
        chips.innerHTML = '';
        symWrap.innerHTML = '';
        EX_SYM.forEach((g) => {
          const s0 = st.ttSym[g.k];
          const on = !!(s0 && s0.on);
          chips.appendChild(exBtn('hlx-ex-chip' + (on ? ' on' : ''), g.label, () => {
            const s = st.ttSym[g.k] || (st.ttSym[g.k] = { on: false, v: {} });
            s.on = !s.on;
            exOnChange('tt');
            renderSym();
          }));
          if (!on) return;
          const blk = exDiv('hlx-ex-sym');
          const h = exDiv('hlx-ex-sym-h');
          h.textContent = g.label;
          blk.appendChild(h);
          const gr = exDiv('hlx-ex-grid');
          g.fields.forEach((f) => {
            const onCh = (v) => { s0.v[f.k] = v; exOnChange('tt'); };
            const ctrl = f.multi ? exMulti(f.opts, s0.v[f.k] || [], onCh) : exSelect(f.opts, s0.v[f.k], onCh);
            gr.appendChild(exField(f.label, ctrl, !!f.multi));
          });
          blk.appendChild(gr);
          symWrap.appendChild(blk);
        });
      };
      renderSym();
      body.appendChild(exSec('Khác'));
      const g2 = exDiv('hlx-ex-grid');
      g2.appendChild(exFreeInput('tt', st));
      body.appendChild(g2);
    } else {
      EX_BP.forEach((sys) => {
        body.appendChild(exSec(sys.label));
        const grid = exDiv('hlx-ex-grid');
        sys.fields.forEach((f) => {
          const k = sys.k + '.' + f.k;
          const onCh = (v) => { st.bp[k] = v; exOnChange('bp'); };
          const ctrl = f.multi ? exMulti(f.opts, st.bp[k] || [], onCh) : exSelect(f.opts, st.bp[k], onCh);
          grid.appendChild(exField(sys.fields.length === 1 ? 'Chọn' : f.label, ctrl, !!f.multi));
        });
        body.appendChild(grid);
      });
      body.appendChild(exSec('Khác'));
      const g2 = exDiv('hlx-ex-grid');
      g2.appendChild(exFreeInput('bp', st));
      body.appendChild(g2);
    }
    box.appendChild(body);
    return box;
  }

  function exEnsureGrip(ta, kind) {
    const wrap = ta.parentElement;
    if (!wrap) return;
    if (!ta.dataset.hlxH) {
      ta.dataset.hlxH = '1';
      const h = exPrefs()['h_' + kind];
      if (h) ta.style.setProperty('height', h + 'px', 'important');
    }
    ta.style.setProperty('resize', 'vertical', 'important');
    ta.style.setProperty('max-height', 'none', 'important');
    if (!ta.dataset.hlxCap) {
      ta.dataset.hlxCap = '1';
      ta.addEventListener('input', (e) => {
        if (e.isComposing || !hlxFeatOn('quick')) return;
        const v = ta.value;
        const nv = v.replace(/(^|\n)([ \t]*)(\S)/g, (m, a, b, c) => a + b + c.toLocaleUpperCase('vi-VN'));
        if (nv === v) return;
        const s = ta.selectionStart;
        const en = ta.selectionEnd;
        setNativeValue(ta, nv);
        try { ta.setSelectionRange(s, en); } catch (err) {}
      });
    }
    if (window.getComputedStyle(wrap).position === 'static') wrap.style.position = 'relative';
    let g = wrap.querySelector('.hlx-ex-grip[data-ex="' + kind + '"]');
    if (g && g._ta !== ta) { g.remove(); g = null; }
    const place = () => {
      g.style.left = (ta.offsetLeft + ta.offsetWidth - 18) + 'px';
      g.style.top = (ta.offsetTop + ta.offsetHeight - 18) + 'px';
    };
    if (!g) {
      g = document.createElement('div');
      g.className = 'hlx-ex-grip';
      g.dataset.ex = kind;
      g._ta = ta;
      g.title = 'Kéo lên/xuống để đổi chiều cao ô';
      Object.assign(g.style, {
        position: 'absolute', width: '18px', height: '18px', cursor: 'ns-resize', zIndex: '5',
        background: 'transparent',
      });
      g.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        const startY = e.clientY;
        const startH = ta.offsetHeight;
        document.body.classList.add('hlx-ex-resizing');
        const mv = (ev) => {
          const h = Math.max(40, startH + ev.clientY - startY);
          ta.style.setProperty('height', h + 'px', 'important');
          place();
        };
        const up = () => {
          document.removeEventListener('mousemove', mv, true);
          document.removeEventListener('mouseup', up, true);
          document.body.classList.remove('hlx-ex-resizing');
          exPrefSet('h_' + kind, ta.offsetHeight);
        };
        document.addEventListener('mousemove', mv, true);
        document.addEventListener('mouseup', up, true);
      });
      wrap.appendChild(g);
    }
    place();
  }

  const TS_DEFAULT = 'Chưa phát hiện bệnh bất thường';
  const TS_OPTIONS = [
    'Tăng huyết áp', 'Đái tháo đường', 'Rối loạn lipid máu', 'Bệnh tim thiếu máu cục bộ', 'Gout', 'COPD', 'Hen phế quản',
    'Viêm dạ dày và tá tràng', 'GERD', 'Phì đại tuyến tiền liệt', 'Giãn tĩnh mạch chi dưới',
    'Suy tim', 'Rung nhĩ', 'Đột quỵ não', 'Bệnh thận mạn', 'Bệnh tuyến giáp', 'Thoái hóa khớp', 'Thoái hóa cột sống',
    'Loãng xương', 'Viêm gan B mạn', 'Mất ngủ', 'Viêm mũi dị ứng',
  ];
  const TS_ALIASES = {
    'Tăng huyết áp': ['tang huyet ap', 'huyet ap cao', 'cao huyet ap', 'tha'],
    'Đái tháo đường': ['dai thao duong', 'tieu duong', 'dtd'],
    'Rối loạn lipid máu': ['roi loan lipid', 'roi loan mo mau', 'lipid mau', 'mo mau cao', 'tang mo mau', 'tang cholesterol'],
    'Bệnh tim thiếu máu cục bộ': ['tim thieu mau cuc bo', 'thieu mau co tim', 'benh mach vanh', 'mach vanh', 'nhoi mau co tim', 'dau that nguc'],
    'Gout': ['gout', 'goute', 'thong phong'],
    'COPD': ['copd', 'phoi tac nghen'],
    'Hen phế quản': ['hen phe quan', 'hen suyen', 'suyen'],
    'Viêm dạ dày và tá tràng': ['viem da day', 'viem ta trang', 'da day ta trang', 'loet da day', 'loet ta trang'],
    'GERD': ['gerd', 'trao nguoc'],
    'Phì đại tuyến tiền liệt': ['phi dai tuyen tien liet', 'phi dai lanh tinh tuyen tien liet', 'u xo tuyen tien liet', 'tuyen tien liet', 'bph'],
    'Giãn tĩnh mạch chi dưới': ['gian tinh mach', 'suy tinh mach'],
    'Suy tim': ['suy tim'],
    'Rung nhĩ': ['rung nhi'],
    'Đột quỵ não': ['dot quy', 'tai bien mach mau nao', 'tbmmn', 'nhoi mau nao', 'xuat huyet nao'],
    'Bệnh thận mạn': ['benh than man', 'suy than man', 'than man', 'ckd'],
    'Bệnh tuyến giáp': ['tuyen giap', 'basedow', 'cuong giap', 'suy giap'],
    'Thoái hóa khớp': ['thoai hoa khop'],
    'Thoái hóa cột sống': ['thoai hoa cot song', 'thoai hoa dot song'],
    'Loãng xương': ['loang xuong'],
    'Viêm gan B mạn': ['viem gan b', 'viem gan sieu vi b', 'hbv'],
    'Mất ngủ': ['mat ngu', 'roi loan giac ngu', 'that mien'],
    'Viêm mũi dị ứng': ['viem mui di ung'],
  };
  const TS_ICD = [
    ['Tăng huyết áp', /^I1[0-5]/], ['Đái tháo đường', /^E1[0-4]/], ['Rối loạn lipid máu', /^E78/], ['Bệnh tim thiếu máu cục bộ', /^I2[0-5]/],
    ['Gout', /^M10/], ['COPD', /^J44/], ['Hen phế quản', /^J4[56]/], ['Viêm dạ dày và tá tràng', /^K29/], ['GERD', /^K21/],
    ['Phì đại tuyến tiền liệt', /^N40/], ['Giãn tĩnh mạch chi dưới', /^I83/], ['Suy tim', /^I50/], ['Rung nhĩ', /^I48/],
    ['Đột quỵ não', /^I6[0-4]|^I69/], ['Bệnh thận mạn', /^N18/], ['Bệnh tuyến giáp', /^E0[0-7]/], ['Thoái hóa khớp', /^M1[5-9]/],
    ['Thoái hóa cột sống', /^M47|^M42/], ['Loãng xương', /^M8[01]/], ['Viêm gan B mạn', /^B18\.?[01]/], ['Mất ngủ', /^G47\.0|^F51\.0/],
    ['Viêm mũi dị ứng', /^J30/],
  ];
  const TS_CUSTOM_KEY = 'hlx_ts_custom_v1';
  const TS_MODE_KEY = 'hlx_ts_mode_v1';
  const tsNorm = (x) => String(x || '').trim().replace(/[.\s]+$/, '').toLowerCase();
  const tsKey = (x) => ' ' + String(x || '').toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const tsIsDefault = (v) => { const n = tsNorm(v); return !n || n === tsNorm(TS_DEFAULT); };
  function tsCustom() { try { const a = JSON.parse(localStorage.getItem(TS_CUSTOM_KEY) || '[]'); return Array.isArray(a) ? a.filter((x) => typeof x === 'string' && x.trim()) : []; } catch (e) { return []; } }
  function tsSaveCustom(a) { try { localStorage.setItem(TS_CUSTOM_KEY, JSON.stringify(a)); } catch (e) {} }
  function tsMode() { try { return localStorage.getItem(TS_MODE_KEY) === 'manual' ? 'manual' : 'auto'; } catch (e) { return 'auto'; } }
  function tsSetMode(m) { try { localStorage.setItem(TS_MODE_KEY, m); } catch (e) {} }
  function tsSplit(v) {
    const out = [];
    let cur = '', depth = 0;
    String(v || '').split('').forEach((ch) => {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if (depth === 0 && (ch === ',' || ch === ';' || ch === '\n')) { out.push(cur); cur = ''; } else cur += ch;
    });
    out.push(cur);
    return out.map((x) => x.trim().replace(/\.+$/, '').trim()).filter(Boolean);
  }
  function tsCond(part) {
    const k = tsKey(part);
    const has = (al) => (al.length <= 4 ? k.indexOf(' ' + al + ' ') !== -1 : k.indexOf(al) !== -1);
    for (const name of TS_OPTIONS) { if ((TS_ALIASES[name] || [tsKey(name).trim()]).some(has)) return name; }
    for (const c of tsCustom()) { const ck = tsKey(c).trim(); if (ck && k.indexOf(ck) !== -1) return c; }
    return '';
  }
  function tsDedupe(parts) {
    const seen = new Set(), out = [];
    parts.forEach((p) => {
      const c = tsCond(p);
      const key = c ? 'C:' + c : 'T:' + tsNorm(p);
      if (seen.has(key)) return;
      seen.add(key); out.push(p);
    });
    return out;
  }
  const tsCap = (o) => o.charAt(0).toUpperCase() + o.slice(1);
  function tsBuild(parts) {
    if (!parts.length) return TS_DEFAULT;
    const t = parts.join(', ');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function tsWrite(ta, text) {
    const prev = ta.value;
    if (prev === text) return;
    setNativeValue(ta, text);
    setTimeout(() => { if (ta.isConnected && ta.value === prev && prev !== text) setNativeValue(ta, text); }, 250);
  }
  function tsToggle(ta, name, on) {
    const parts = tsSplit(ta.value).filter((x) => tsNorm(x) !== tsNorm(TS_DEFAULT));
    let out;
    if (on) out = parts.some((p) => tsCond(p) === name) ? parts : parts.concat([tsCap(name)]);
    else out = parts.filter((p) => tsCond(p) !== name);
    tsWrite(ta, tsBuild(tsDedupe(out)));
  }
  function tsMatchIcd(it) {
    const code = String(it.code || '').toUpperCase();
    for (const [name, re] of TS_ICD) { if (re.test(code)) return name; }
    return tsCond(it.name);
  }
  function tsReadIcds() {
    const out = [], seen = new Set();
    document.querySelectorAll('app-icd-selector').forEach((sel) => {
      if (!hlxIsVisible(sel)) return;
      sel.querySelectorAll('tbody tr').forEach((tr) => {
        const v = tr.querySelector('.ng-value');
        const code = String(v ? v.textContent : '').replace(/×\s*$/, '').replace(/\s+/g, '').toUpperCase();
        if (!/^[A-Z]\d/.test(code) || seen.has(code)) return;
        const ni = tr.querySelector('input.icd-name-input');
        const name = String(ni ? (ni.value || ni.getAttribute('title') || '') : '').replace(/\s+/g, ' ').trim();
        if (!name) return;
        seen.add(code);
        out.push({ code: code, name: name });
      });
    });
    return out;
  }
  function tsAutoFill(ta) {
    const matched = [];
    tsReadIcds().forEach((it) => { const c = tsMatchIcd(it); if (c && matched.indexOf(c) === -1) matched.push(c); });
    matched.sort((x, y) => TS_OPTIONS.indexOf(x) - TS_OPTIONS.indexOf(y));
    const cur = String(ta.value || '').trim();
    const mine = ta._hlxAuto != null && cur === String(ta._hlxAuto).trim();
    if (!(tsIsDefault(cur) || mine)) return;
    if (!matched.length) {
      if (mine && cur !== TS_DEFAULT) { tsWrite(ta, TS_DEFAULT); ta._hlxAuto = TS_DEFAULT; }
      return;
    }
    const text = tsBuild(matched.map(tsCap));
    if (text === cur) { ta._hlxAuto = text; return; }
    tsWrite(ta, text);
    ta._hlxAuto = text;
  }
  function tsEnsureCss() {
    if (document.getElementById('hlx-ts-css')) return;
    const st = document.createElement('style');
    st.id = 'hlx-ts-css';
    st.textContent =
      '.hlx-ts-box{display:flex;flex-wrap:wrap;gap:5px 6px;margin:6px 0 2px 0;clear:both;width:100%;box-sizing:border-box;align-items:center}' +
      '.hlx-ts-head{flex-basis:100%;display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12px;color:#475569}' +
      '.hlx-ts-box button{border:1px solid #0e8fa5;background:#fff;color:#0b6b7d;border-radius:14px;padding:1px 10px;font-size:12px;line-height:20px;cursor:pointer;white-space:nowrap}' +
      '.hlx-ts-box button:hover{background:#e6f6f9}' +
      '.hlx-ts-box button.on{background:#15803d;border-color:#15803d;color:#fff;font-weight:700}' +
      '.hlx-ts-opt{display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:12px;color:#334155;padding:2px 9px;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;user-select:none}' +
      '.hlx-ts-opt:hover{background:#f1f5f9}' +
      '.hlx-ts-sq{width:14px;height:14px;box-sizing:border-box;border:2px solid #7c3aed;border-radius:3px;background:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:11px;line-height:1;color:#fff;font-weight:900}' +
      '.hlx-ts-opt.on{border-color:#7c3aed;background:#f5f3ff;color:#4c1d95;font-weight:700}' +
      '.hlx-ts-opt.on .hlx-ts-sq{background:#7c3aed}' +
      '.hlx-ts-opt.on .hlx-ts-sq::after{content:"\\2713"}' +
      '.hlx-ts-box button.hlx-ts-reset{border-color:#94a3b8;color:#475569}' +
      '.hlx-ts-box button.hlx-ts-add{border-style:dashed;color:#2563eb;border-color:#2563eb}';
    (document.head || document.documentElement).appendChild(st);
  }
  function tsRefresh(box, ta) {
    if (box._hlxHold && Date.now() < box._hlxHold) return;
    const have = new Set(tsSplit(ta.value).map(tsCond).filter(Boolean));
    box.querySelectorAll('button[data-ts]').forEach((b) => {
      const want = have.has(b.getAttribute('data-ts'));
      if (b.classList.contains('on') !== want) b.classList.toggle('on', want);
    });
    const m = tsMode();
    box.querySelectorAll('[data-mode]').forEach((b) => {
      const want = b.getAttribute('data-mode') === m;
      if (b.classList.contains('on') !== want) b.classList.toggle('on', want);
    });
  }
  function tsBuildBox(ta) {
    tsEnsureCss();
    const box = document.createElement('div');
    box.className = 'hlx-ts-box';
    const noFocus = (b) => b.addEventListener('mousedown', (e) => e.preventDefault());
    const head = document.createElement('div');
    head.className = 'hlx-ts-head';
    head.appendChild(document.createTextNode('Tiền sử:'));
    [['auto', 'Tự động điền theo dữ liệu ICD'], ['manual', 'Điền thủ công nhanh']].forEach(([m, label]) => {
      const b = document.createElement('span');
      b.className = 'hlx-ts-opt';
      b.setAttribute('data-mode', m);
      b.setAttribute('role', 'radio');
      const sq = document.createElement('span');
      sq.className = 'hlx-ts-sq';
      b.appendChild(sq);
      b.appendChild(document.createTextNode(label));
      b.title = m === 'auto' ? 'ICD (có tên) trùng bệnh lý nền thì tự điền vào Tiền sử khi ô trống hoặc đang là "Chưa phát hiện bệnh bất thường"' : 'Chỉ dùng các nút bên dưới hoặc gõ tay, không tự điền theo ICD';
      noFocus(b);
      b.addEventListener('click', (e) => {
        e.preventDefault();
        tsSetMode(m);
        ta._hlxAutoAt = 0;
        box._hlxHold = 0;
        tsRefresh(box, ta);
        if (m === 'auto') { tsAutoFill(ta); tsRefresh(box, ta); }
      });
      head.appendChild(b);
    });
    box.appendChild(head);
    const mk = (name, extra) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = name;
      b.setAttribute('data-ts', name);
      if (extra) b.title = extra;
      noFocus(b);
      b.addEventListener('click', (e) => {
        e.preventDefault();
        box._hlxHold = Date.now() + 700;
        const on = !b.classList.contains('on');
        b.classList.toggle('on', on);
        tsToggle(ta, name, on);
      });
      return b;
    };
    TS_OPTIONS.forEach((o) => box.appendChild(mk(o)));
    tsCustom().forEach((o) => {
      const b = mk(o, 'Bệnh lý do bạn thêm (chuột phải để xóa khỏi danh sách)');
      b.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (!window.confirm('Xóa "' + o + '" khỏi danh sách nút chọn nhanh?')) return;
        tsSaveCustom(tsCustom().filter((x) => x !== o));
        box.remove();
      });
      box.appendChild(b);
    });
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'hlx-ts-add';
    add.textContent = '＋ Thêm';
    add.title = 'Thêm bệnh lý nền của riêng bạn vào danh sách nút';
    noFocus(add);
    add.addEventListener('click', (e) => {
      e.preventDefault();
      const v = (window.prompt('Nhập tên bệnh lý nền cần thêm nút chọn nhanh:') || '').trim();
      if (!v) return;
      const all = TS_OPTIONS.concat(tsCustom()).map(tsNorm);
      if (all.indexOf(tsNorm(v)) === -1) tsSaveCustom(tsCustom().concat([v]));
      box.remove();
    });
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'hlx-ts-reset';
    reset.textContent = 'Chưa phát hiện bệnh bất thường';
    noFocus(reset);
    reset.addEventListener('click', (e) => {
      e.preventDefault();
      box._hlxHold = Date.now() + 700;
      box.querySelectorAll('button[data-ts].on').forEach((b) => b.classList.remove('on'));
      tsWrite(ta, TS_DEFAULT);
      ta._hlxAuto = TS_DEFAULT;
    });
    box.appendChild(add);
    box.appendChild(reset);
    return box;
  }
  function exEnsureTienSuBox() {
    document.querySelectorAll('textarea[formcontrolname="self_anamnesis"]').forEach((ta) => {
      if (!hlxIsVisible(ta)) return;
      let box = ta.nextElementSibling && ta.nextElementSibling.classList.contains('hlx-ts-box') ? ta.nextElementSibling : null;
      if (!box) ta.insertAdjacentElement('afterend', (box = tsBuildBox(ta)));
      const now = Date.now();
      if (tsMode() === 'auto' && now - (ta._hlxAutoAt || 0) > 700 && document.activeElement !== ta) {
        ta._hlxAutoAt = now;
        tsAutoFill(ta);
      }
      tsRefresh(box, ta);
    });
  }

  function exEnsurePanel(kind) {
    const ta = ipdFindDocxField(kind === 'tt' ? EXAM_LABEL_TOAN_THAN : EXAM_LABEL_CAC_BO_PHAN);
    if (!ta || ta.tagName !== 'TEXTAREA') return;
    exEnsureCss();
    exEnsureGrip(ta, kind);
    const wrap = ta.parentElement;
    const key = ipdVisitKey() || '_';
    let box = wrap.querySelector('.hlx-ex-panel[data-ex="' + kind + '"]');
    if (box && box.dataset.exVisit !== key) { box.remove(); box = null; }
    if (!box) ta.insertAdjacentElement('afterend', exBuildPanel(kind, key));
  }

  function ipdReadVitals() {
    const tables = Array.from(document.querySelectorAll('table.vital-sign'));
    const t = tables.find(hlxIsVisible) || tables[0];
    const out = {};
    if (!t) return out;
    t.querySelectorAll('tr').forEach((tr) => {
      const tds = Array.from(tr.children).filter((c) => c.tagName === 'TD');
      for (let i = 0; i + 1 < tds.length; i += 2) {
        const lab = bsdhaClean(tds[i].textContent).replace(/:$/, '').normalize('NFC');
        const cell = tds[i + 1];
        const inp = cell.querySelector('input');
        out[lab] = bsdhaClean(inp ? inp.value : cell.textContent);
      }
    });
    return out;
  }

  function ipdTreatmentProgTick() {
    const ta = Array.from(document.querySelectorAll('.p-dialog textarea[formcontrolname="progression"]')).find(hlxIsVisible);
    if (!ta || ta.dataset.hlxProgDone) return;
    const now = Date.now();
    if (!ta.dataset.hlxProgT0) ta.dataset.hlxProgT0 = String(now);
    if (now - Number(ta.dataset.hlxProgT0) > 8000) { ta.dataset.hlxProgDone = '1'; return; }
    if ((ta.value || '').trim()) { ta.dataset.hlxProgDone = '1'; return; }

    const dialog = ta.closest('.p-dialog');
    const titleEl = dialog && dialog.querySelector('.p-dialog-title');
    const titleText = titleEl ? titleEl.textContent.replace(/\s+/g, ' ') : '';
    const key = ipdVisitKey();
    if (key && /^[A-Za-z]{1,4}\d{5,}$/.test(key) && titleText.indexOf(key) === -1) return;

    const findField = (label) => {
      let f = ipdFindDocxField(label);
      if (f) return f;
      const sps = document.querySelectorAll('docx-label span[title]');
      for (const sp of sps) {
        if ((sp.getAttribute('title') || '').trim() !== label) continue;
        const row = sp.closest('.ui-form-group');
        const el = row && row.querySelector('docx-control textarea');
        if (el) return el;
      }
      return null;
    };
    const tt = findField(EXAM_LABEL_TOAN_THAN);
    const bpEl = findField(EXAM_LABEL_CAC_BO_PHAN);
    const bpText = bpEl ? (bpEl.value || '').trim() : '';
    const base = tt ? (tt.value || '').trim() : '';
    if (!base && now - Number(ta.dataset.hlxProgT0) < 3000) return;
    const vit = ipdReadVitals();
    const rows = [];
    [['Mạch', 'Mạch'], ['Nhiệt độ', 'Nhiệt độ'], ['Huyết áp', 'Huyết áp'], ['Nhịp thở', 'Nhịp thở']].forEach((p) => {
      let v = vit[p[0]];
      if (!v || !/\d/.test(v)) return;
      if (p[0] === 'Huyết áp') v = v.replace(/\s*\/\s*/g, '/');
      rows.push(p[1] + ': ' + v);
    });
    if (!base && !rows.length) return;
    const HEAD_RE = /^(bệnh|bé|tiếp xúc|không tiếp xúc|da niêm|hạch ngoại vi|gcs)(\s|$)/i;
    const multiLine = /\n/.test(base);
    const headLines = [];
    const restLines = [];
    base.split(/\r?\n/).forEach((line) => {
      line.split(/\.\s+|\.$/).forEach((sent) => {
        const s = sent.trim();
        if (!s) return;
        const headParts = [];
        const restParts = [];
        s.split(/\s*,\s*/).forEach((c) => {
          const cl = c.trim();
          if (!cl) return;
          (HEAD_RE.test(cl) ? headParts : restParts).push(cl);
        });
        const fix = (parts) => {
          const t = parts.join(', ').replace(/[.\s]+$/, '');
          return t ? t.charAt(0).toLocaleUpperCase('vi-VN') + t.slice(1) : '';
        };
        const h = fix(headParts);
        const r = fix(restParts);
        if (h) headLines.push(h);
        if (r) restLines.push(r);
      });
    });
    const sep = multiLine ? '\n' : '. ';
    const headText = headLines.join('\n');
    const restText = restLines.length ? restLines.join(sep) + (multiLine ? '' : '.') : '';
    setNativeValue(ta, [headText, rows.join('\n'), restText, bpText].filter(Boolean).join('\n'));
    ta.dataset.hlxProgDone = '1';
  }

  const BA_CONSTANTS = [
    ['6.2.1', 'Tim đều'],
    ['6.2.2', 'Phổi không rale'],
    ['6.2.3', 'Bụng mềm, gan lách không sờ chạm'],
    ['6.2.4', 'Chạm thận (-)'],
    ['6.2.5', 'Không dấu thần kinh định vị'],
    ['6.2.6', 'Cử động trong giới hạn bình thường'],
    ['6.2.7', 'Chưa ghi nhận bất thường'],
    ['6.2.8', 'Chưa ghi nhận bất thường'],
    ['6.2.9', 'Chưa ghi nhận bất thường'],
    ['6.2.10', 'Chưa ghi nhận bất thường'],
  ];
  const baDone = {};

  const BA_LABEL = {
    '1.1': 'Trực tiếp vào', '1.2': 'Nơi giới thiệu', '4.0': 'Lý do vào viện', '4.1': 'Vào ngày thứ',
    '5.1': 'Quá trình bệnh lý', '5.2.1': 'Bản thân', '5.2.3': 'Gia đình',
    '6.1': 'Toàn thân', '6.2.1': 'Tuần hoàn', '6.2.2': 'Hô hấp', '6.2.3': 'Tiêu hoá', '6.2.4': 'Thận - Tiết niệu - Sinh dục',
    '6.2.5': 'Thần kinh', '6.2.6': 'Cơ - Xương - Khớp', '6.2.7': 'Tai - Mũi - Họng', '6.2.8': 'Răng - Hàm - Mặt', '6.2.9': 'Mắt',
    '6.2.10': 'Nội tiết, dinh dưỡng và các bệnh lý khác', '6.3': 'Các xét nghiệm cận lâm sàng cần làm', '6.4': 'Tóm tắt bệnh án',
    '8': 'Tiên lượng', '9': 'Hướng dẫn điều trị',
    '10.1': 'Quá trình bệnh lý và diễn biến lâm sàng', '10.2': 'Tóm tắt kết quả xét nghiệm cận lâm sàng có giá trị chẩn đoán',
    '10.3': 'Phương pháp điều trị', '10.4': 'Tình trạng người bệnh ra viện', '10.5': 'Hướng điều trị và các chế độ tiếp theo',
    '10.6': 'Số tờ X-quang', '10.7': 'Số tờ CT Scanner', '10.8': 'Số tờ Siêu âm', '10.9': 'Số tờ Xét nghiệm',
    '10.10': 'Hồ sơ, phim, ảnh Khác', '10.11': 'Số tờ khác', '10.12': 'Số tờ Toàn bộ hồ sơ',
  };
  function blRoot() {
    return Array.from(document.querySelectorAll('app-single-record-form')).find(hlxIsVisible) || null;
  }
  function baFindRow(num) {
    const root = blRoot();
    if (root) {
      const want = BA_LABEL[num];
      if (!want) return null;
      for (const f of root.querySelectorAll('.lc-layout-field')) {
        const lb = f.querySelector('label');
        if (lb && baNorm(lb.textContent) === want) return hlxIsVisible(f) ? f : null;
      }
      return null;
    }
    const re = new RegExp('^' + num.replace(/\./g, '\\.') + '\\.\\s');
    const spans = document.querySelectorAll('docx-label span[title]');
    let any = null;
    for (const sp of spans) {
      const txt = (sp.textContent || '').replace(/\s+/g, ' ').trim();
      if (!re.test(txt)) continue;
      const row = sp.closest('.clearfix');
      if (!row) continue;
      if (hlxIsVisible(row)) return row;
      any = any || row;
    }
    return any && hlxIsVisible(any) ? any : null;
  }

  function baFindTextarea(num) {
    const row = baFindRow(num);
    return row ? (row.querySelector('docx-control textarea') || row.querySelector('textarea')) : null;
  }

  function baSourceByTitle(label) {
    const spans = document.querySelectorAll('docx-label span[title]');
    let hidden = null;
    for (const sp of spans) {
      if ((sp.getAttribute('title') || '').trim() !== label) continue;
      const row = sp.closest('.ui-form-group');
      const el = row && row.querySelector('docx-control textarea');
      if (!el) continue;
      if (hlxIsVisible(el)) return el;
      hidden = hidden || el;
    }
    return hidden;
  }

  function baSourceByControl(name) {
    const els = Array.from(document.querySelectorAll('textarea[formcontrolname="' + name + '"]'));
    return els.find(hlxIsVisible) || els[0] || null;
  }

  function baPickRadio(num, wantText, overrideTexts) {
    const row = baFindRow(num);
    if (!row) return false;
    const radios = Array.from(row.querySelectorAll('p-radiobutton'));
    if (!radios.length) return false;
    const txt = (r) => (r.querySelector('label') ? r.querySelector('label').textContent : '').replace(/\s+/g, ' ').trim();
    const want = radios.find((r) => txt(r) === wantText);
    if (!want) return false;
    const checked = radios.find((r) => r.querySelector('.p-radiobutton-checked'));
    if (checked === want) return true;
    if (checked && !(overrideTexts || []).includes(txt(checked))) return true;
    const box = want.querySelector('.p-radiobutton-box') || want.querySelector('.p-radiobutton') || want;
    box.click();
    return true;
  }

  function baParseOnsetDays(text) {
    const t = String(text || '').toLowerCase().normalize('NFC');
    if (!t.trim()) return 0;
    const words = { 'một': 1, 'hai': 2, 'ba': 3, 'bốn': 4, 'tư': 4, 'năm': 5, 'sáu': 6, 'bảy': 7, 'tám': 8, 'chín': 9, 'mười': 10 };
    const re = /(\d+|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)\s*(ngày|tuần|tháng|giờ|tiếng|phút)\b/g;
    let m;
    while ((m = re.exec(t))) {
      const prev = t.slice(Math.max(0, m.index - 6), m.index);
      if (/thứ\s*$/.test(prev)) continue;
      const num = /^\d+$/.test(m[1]) ? parseInt(m[1], 10) : words[m[1]];
      if (!num) continue;
      if (m[2] === 'ngày') return num;
      if (m[2] === 'tuần') return num * 7;
      if (m[2] === 'tháng') return num * 30;
      return 1;
    }
    if (/(cùng ngày|trong ngày|nửa ngày|sáng nay|chiều nay|tối nay|hôm nay|vài giờ|vài tiếng)/.test(t)) return 1;
    return 0;
  }

  function ipdBenhAnTick() {
    const key = ipdVisitKey() || '_';
    const done = baDone[key] || (baDone[key] = new Set());
    if (!baFindRow('1.1')) { delete baDone[key]; delete baSyncSt[key]; return; }

    if (!done.has('r1.1') && baPickRadio('1.1', '1.Cấp cứu', ['3.Khoa điều trị'])) done.add('r1.1');
    if (!done.has('r1.2') && baPickRadio('1.2', '2.Tự đến', [])) done.add('r1.2');

    const fillFrom = (id, getSrc) => {
      if (done.has(id)) return;
      const ta = baFindTextarea(id);
      if (!ta) return;
      if (ta.value.trim()) { done.add(id); return; }
      const src = getSrc();
      const text = src ? (src.value || '').trim() : '';
      if (!text) return;
      setNativeValue(ta, text);
      done.add(id);
    };

    const srcDienBien = () => {
      const has = (e) => e && (e.value || '').trim();
      const a = baSourceByTitle('Diễn biến vào viện');
      if (has(a)) return a;
      const b = baSourceByControl('progression');
      if (has(b)) return b;
      return a;
    };
    fillFrom('5.1', srcDienBien);
    fillFrom('4.0', () => {
      const els = Array.from(document.querySelectorAll('textarea[formcontrolname="symptom"]'));
      return els.find((e) => (e.value || '').trim()) || null;
    });
    if (!done.has('4.1')) {
      const f41 = baFindField('4.1');
      if (f41) {
        if (f41.value.trim()) done.add('4.1');
        else {
          const srcEl = baSourceByTitle('Diễn biến vào viện');
          const srcTxt = srcEl ? String(srcEl.value || '').trim() : '';
          const n = srcTxt ? (baParseOnsetDays(srcTxt) || 1) : 0;
          if (n) { setNativeValue(f41, String(n)); done.add('4.1'); }
        }
      }
    }
    fillFrom('5.2.1', () => baSourceByControl('self_anamnesis'));
    fillFrom('5.2.3', () => baSourceByControl('family_anamnesis'));
    fillFrom('6.1', () => baSourceByTitle('Toàn thân'));
    fillFrom('6.3', () => {
      const a = baSourceByTitle('Yêu cầu xét nghiệm CLS');
      if (a && (a.value || '').trim()) return a;
      return baSourceByTitle('Chỉ định CLS');
    });

    BA_CONSTANTS.forEach((p) => {
      const id = p[0];
      if (done.has(id)) return;
      const ta = baFindTextarea(id);
      if (!ta) return;
      if (!ta.value.trim()) setNativeValue(ta, p[1]);
      done.add(id);
    });
    baExtraTick(key, done);
  }

  const baSyncSt = {};
  let baBusy = false;
  let baLastSummary = '';
  let baLast102 = '';
  const BA_102_ITEMS = [
    ['ctm', 'Công thức máu'], ['dgd', 'Điện giải đồ'], ['dhmm', 'ĐHMM'],
    ['ns1', 'NS1Ag'], ['hs', 'Sinh hoá khác'], ['sa', 'Siêu âm'], ['xq', 'X-quang'], ['ecg', 'Điện tim'],
  ];

  const baSleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const baNorm = (s) => String(s || '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim().normalize('NFC');

  function baWaitFor(fn, timeout, step) {
    timeout = timeout || 4000; step = step || 100;
    return new Promise((res) => {
      const t0 = Date.now();
      (function tick() {
        let v = null;
        try { v = fn(); } catch (err) {}
        if (v || Date.now() - t0 > timeout) return res(v || null);
        setTimeout(tick, step);
      })();
    });
  }

  function baFindField(num) {
    const row = baFindRow(num);
    if (!row) return null;
    return row.querySelector('docx-control textarea') ||
      row.querySelector('docx-control input[type="text"], docx-control input:not([type])') ||
      row.querySelector('textarea, input.p-inputnumber-input, input.p-inputtext[type="text"]');
  }

  function baEnsureCss() {
    if (document.getElementById('hlx-ba-css')) return;
    const st = document.createElement('style');
    st.id = 'hlx-ba-css';
    st.textContent =
      '.hlx-ba-opts,.hlx-ba-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0;clear:both;width:100%;box-sizing:border-box;}' +
      '.hlx-ba-opt{border:1px solid #0f9d78;background:#fff;color:#0f9d78;border-radius:14px;padding:2px 12px;font-size:12px;cursor:pointer;}' +
      '.hlx-ba-opt.on{background:#0f9d78;color:#fff;font-weight:700;}' +
      '.hlx-ba-go{border:1px solid #1a56db;background:#1a56db;color:#fff;border-radius:4px;padding:3px 12px;font-size:12px;font-weight:600;cursor:pointer;}' +
      '.hlx-ba-go:disabled{opacity:.5;cursor:default;}' +
      '.hlx-ba-st{font-size:11.5px;color:#555;font-style:italic;}' +
      '.hlx-ba-chk{display:inline-flex !important;align-items:center;gap:4px;margin:0 !important;font-weight:normal !important;font-size:12px;cursor:pointer;width:auto !important;float:none !important;}' +
      '.hlx-ba-chk input{display:inline-block !important;position:static !important;opacity:1 !important;visibility:visible !important;-webkit-appearance:checkbox !important;appearance:auto !important;width:14px !important;height:14px !important;margin:0 !important;}';
    (document.head || document.documentElement).appendChild(st);
  }

  function baEnsureLineOptions(num, cls, options) {
    const f = baFindField(num);
    if (!f || f.tagName !== 'TEXTAREA') return;
    baEnsureCss();
    const lines = () => String(f.value || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    let box = f.parentElement.querySelector('.' + cls);
    if (!box) {
      box = document.createElement('div');
      box.className = 'hlx-ba-opts ' + cls;
      options.forEach((o) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'hlx-ba-opt';
        b.textContent = o;
        b.addEventListener('click', (e) => {
          e.preventDefault(); e.stopPropagation();
          const ff = baFindField(num);
          if (!ff) return;
          const cur = String(ff.value || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
          const has = cur.some((x) => x.toLowerCase() === o.toLowerCase());
          const next = has ? cur.filter((x) => x.toLowerCase() !== o.toLowerCase()) : cur.concat(o);
          setNativeValue(ff, next.join('\n'));
        });
        box.appendChild(b);
      });
      f.insertAdjacentElement('afterend', box);
    }
    const cur = lines().map((x) => x.toLowerCase());
    box.querySelectorAll('.hlx-ba-opt').forEach((b) => b.classList.toggle('on', cur.indexOf(b.textContent.toLowerCase()) !== -1));
  }

  function baEnsureOptions(num, cls, options, def, done) {
    const f = baFindField(num);
    if (!f) return;
    baEnsureCss();
    if (def && !done.has('def' + num)) {
      if (!f.value.trim()) setNativeValue(f, def);
      done.add('def' + num);
    }
    let box = f.parentElement.querySelector('.' + cls);
    if (!box) {
      box = document.createElement('div');
      box.className = 'hlx-ba-opts ' + cls;
      options.forEach((o) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'hlx-ba-opt';
        b.textContent = o;
        b.addEventListener('click', (e) => {
          e.preventDefault(); e.stopPropagation();
          const ff = baFindField(num);
          if (ff) setNativeValue(ff, o);
        });
        box.appendChild(b);
      });
      f.insertAdjacentElement('afterend', box);
    }
    const cur = baNorm(f.value).toLowerCase();
    box.querySelectorAll('.hlx-ba-opt').forEach((b) => {
      b.classList.toggle('on', b.textContent.toLowerCase() === cur);
    });
  }

  function baReadGender() {
    const chips = Array.from(document.querySelectorAll('li.mx-bc-patient'));
    const chip = chips.find(hlxIsVisible) || chips[0];
    if (chip) {
      const metas = Array.from(chip.querySelectorAll('.mx-bc-meta'));
      for (const m of metas) {
        const t = baNorm(m.textContent);
        if (/^nữ$/i.test(t)) return 'Nữ';
        if (/^nam$/i.test(t)) return 'Nam';
      }
      if (chip.querySelector('.fa-female')) return 'Nữ';
      if (chip.querySelector('.fa-male')) return 'Nam';
    }
    const spans = Array.from(document.querySelectorAll('td[pltablecolumncell="gender"] span[title]'));
    if (!spans.length) return '';
    const sel = spans.find((s) => {
      const tr = s.closest('tr');
      return tr && (tr.getAttribute('data-p-highlight') === 'true' || tr.classList.contains('p-highlight'));
    });
    const pick = sel || (spans.length === 1 ? spans[0] : spans.find(hlxIsVisible));
    const t = pick ? baNorm(pick.getAttribute('title')) : '';
    return /^nữ$/i.test(t) ? 'Nữ' : /^nam$/i.test(t) ? 'Nam' : '';
  }

  function baReadAge() {
    let a = exGetAge();
    if (a !== null) return a;
    const root = document.getElementById('ipd_detail') || document;
    for (const lab of bsdhaFindLabels('Tuổi', root)) {
      let n = lab;
      for (let i = 0; n && i < 3; i++, n = n.parentElement) {
        const inp = n.querySelector && n.querySelector('input');
        if (inp && /\d/.test(inp.value || '')) {
          a = exParseAge(inp.value);
          if (a !== null) return a;
        }
      }
    }
    return null;
  }

  const BA_NORMAL_RE = /^(bệnh nhân |bn |bé )?(tỉnh|tiếp xúc|da niêm|niêm hồng|tim đều|phổi rõ|phổi trong|bụng mềm|không dấu thần kinh|sinh hiệu ổn)/i;
  const BA_THUCTHE_RE = /(rale|ran ẩm|ran nổ|ran rít|ran ngáy|ronchi|co kéo|rút lõm|ấn đau|đau khi ấn|phản ứng thành bụng|cảm ứng phúc mạc|murphy|mcburney|gan|lách|phù|vàng da|vàng mắt|xuất huyết|chấm xuất huyết|nổi ban|phát ban|hạch|cứng gáy|cổ mềm|dấu thần kinh|yếu liệt|liệt|mạch nhanh|tim nhanh|nhịp nhanh|loạn nhịp|thở nhanh|tím|spo2|huyết áp|nhiệt độ|thở rít|khò khè|chướng|đề kháng|dấu mất nước|mất nước|sốc|lơ mơ|li bì|vã mồ hôi|da lạnh|chi lạnh|đồng tử|rung thận|chạm thận|sưng|nóng đỏ)/i;
  const BA_CONANG_RE = /(sốt|ớn lạnh|rét run|ho|đờm|khó thở|đau|nhức|mỏi|buồn nôn|nôn|ói|tiêu chảy|tiêu lỏng|táo bón|chóng mặt|hoa mắt|mệt|chán ăn|ăn kém|sụt cân|mất ngủ|tiểu|ngứa|hồi hộp|đánh trống ngực|tức ngực|nặng ngực|nghẹt mũi|sổ mũi|chảy mũi|khó nuốt|ợ |nóng rát|máu|tê |run |co giật|ngất|đầy bụng|đại tiện|phân )/i;

  function baExtractSymptoms(text) {
    const conang = [];
    const thucthe = [];
    const seen = new Set();
    String(text || '').split(/[.;\n]+/).forEach((sent) => {
      sent.split(/\s*,\s*/).forEach((raw) => {
        let c = baNorm(raw).replace(/^(bệnh nhân|bn|bé)\s+/i, '').replace(/[\s:,.-]+$/, '');
        if (!c || c.length < 3) return;
        const low = c.toLowerCase();
        if (seen.has(low)) return;
        const isThucThe = BA_THUCTHE_RE.test(low);
        const isCoNang = BA_CONANG_RE.test(low);
        if (BA_NORMAL_RE.test(low) && !isThucThe && !isCoNang) return;
        if (!isThucThe && !isCoNang) return;
        seen.add(low);
        (isThucThe && !/^(đau|sốt|ho|nôn|buồn nôn|khó thở)/.test(low) ? thucthe : conang).push(low);
      });
    });
    return { conang, thucthe };
  }

  function baFindTabLink(text) {
    const want = text.normalize('NFC');
    const match = (a) => hlxIsVisible(a) && baNorm(a.textContent) === want;
    let c = Array.from(document.querySelectorAll('ul.nav-tabs a')).filter(match);
    if (!c.length) {
      c = Array.from(document.querySelectorAll('a[data-toggle="tab"], a[role="tab"], [role="tab"], .p-tabview-nav a, .p-tabmenu-nav a')).filter(match);
    }
    return c[0] || null;
  }

  function baFindTreatTable() {
    return Array.from(document.querySelectorAll('p-table table')).find((t) =>
      hlxIsVisible(t) && Array.from(t.querySelectorAll('thead th')).some((th) => /Mã tờ điều trị/.test(th.textContent))
    ) || null;
  }

  function baRowTime(tr) {
    const s = (tr.getAttribute('title') || '') + ' ' + tr.textContent;
    const m = s.match(/(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/);
    return m ? new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]).getTime() : Infinity;
  }

  function baFindDienBienTextarea() {
    for (const lab of bsdhaFindLabels('Diễn biến bệnh')) {
      let n = lab;
      for (let i = 0; n && i < 4; i++, n = n.parentElement) {
        const ta = n.querySelector && n.querySelector('textarea');
        if (ta) return ta;
      }
    }
    return Array.from(document.querySelectorAll('textarea[readonly][pinputtextarea]')).find(hlxIsVisible) || null;
  }

  async function baGetFirstProgression() {
    const treatLink = baFindTabLink('Tờ điều trị');
    let backLink = null;
    if (treatLink) {
      const ul = treatLink.closest('ul');
      const act = ul && ul.querySelector('li.active > a');
      if (act && act !== treatLink) backLink = act;
    }
    if (!baFindTreatTable()) {
      if (!treatLink) return '';
      treatLink.click();
    }
    const table = await baWaitFor(baFindTreatTable, 4000);
    if (!table) { if (backLink) backLink.click(); return ''; }
    await baSleep(300);
    const rows = Array.from(table.querySelectorAll('tbody > tr.p-selectable-row'));
    if (!rows.length) { if (backLink) backLink.click(); return ''; }
    const orig = rows.find((r) => r.getAttribute('data-p-highlight') === 'true' || r.classList.contains('view-detail')) || null;
    const first = rows.slice().sort((a, b) => baRowTime(a) - baRowTime(b))[0];
    const ta0 = baFindDienBienTextarea();
    const prev = ta0 ? ta0.value : '';
    const cell = first.querySelector('td:nth-child(3)') || first.querySelector('td:last-child');
    if (first !== orig) cell.click();
    await baWaitFor(() => {
      const t = baFindDienBienTextarea();
      return t && t.value.trim() && (first === orig || t.value !== prev);
    }, 3500);
    await baSleep(200);
    const ta = baFindDienBienTextarea();
    const text = ta ? ta.value : '';
    if (orig && first !== orig) {
      const oc = orig.querySelector('td:nth-child(3)') || orig.querySelector('td:last-child');
      if (oc) oc.click();
      await baSleep(300);
    }
    if (backLink) backLink.click();
    await baWaitFor(() => baFindRow('6.4'), 3000);
    return text;
  }

  function baAskGender() {
    return new Promise((resolve) => {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;font-family:inherit';
      wrap.innerHTML =
        '<div style="background:#fff;border-radius:16px;padding:26px 30px;min-width:300px;box-shadow:0 20px 60px rgba(0,0,0,.3);text-align:center">' +
        '<div style="font-size:17px;font-weight:700;color:#0f172a;margin-bottom:4px">Chọn giới tính bệnh nhân</div>' +
        '<div style="font-size:13px;color:#64748b;margin-bottom:18px">Không đọc được giới tính từ thông tin bệnh nhân</div>' +
        '<div style="display:flex;gap:28px;justify-content:center;margin-bottom:22px">' +
        ['Nam', 'Nữ'].map((g, i) =>
          '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:16px;color:#0f172a">' +
          '<input type="radio" name="hlx-gender" value="' + g + '"' + (i === 0 ? ' checked' : '') + ' style="width:20px;height:20px;accent-color:#0d9488;cursor:pointer">' + g + '</label>').join('') +
        '</div>' +
        '<div style="display:flex;gap:10px;justify-content:center">' +
        '<button type="button" data-a="cancel" style="padding:8px 20px;border-radius:999px;border:1px solid #cbd5e1;background:#fff;color:#475569;cursor:pointer">Hủy</button>' +
        '<button type="button" data-a="ok" style="padding:8px 24px;border-radius:999px;border:0;background:#0d9488;color:#fff;font-weight:600;cursor:pointer">Xác nhận</button>' +
        '</div></div>';
      const done = (v) => { document.removeEventListener('keydown', onKey, true); wrap.remove(); resolve(v); };
      const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } else if (e.key === 'Enter') { e.stopPropagation(); e.preventDefault(); done((wrap.querySelector('input:checked') || {}).value || null); } };
      wrap.addEventListener('click', (e) => {
        const a = e.target && e.target.getAttribute && e.target.getAttribute('data-a');
        if (a === 'ok') done((wrap.querySelector('input:checked') || {}).value || null);
        else if (a === 'cancel' || e.target === wrap) done(null);
      });
      document.addEventListener('keydown', onKey, true);
      document.body.appendChild(wrap);
    });
  }

  async function baGenerateSummary(btn, stEl) {
    if (baBusy) return;
    baBusy = true;
    btn.disabled = true;
    const setSt = (t) => { stEl.textContent = t; };
    showPrintOverlay('Đang tạo tóm tắt bệnh án, vui lòng chờ...');
    try {
      let sex = baReadGender();
      let age = baReadAge();
      if (!sex) {
        hidePrintOverlay();
        sex = await baAskGender();
        if (!sex) { setSt('Đã hủy'); return; }
        showPrintOverlay('Đang tạo tóm tắt bệnh án, vui lòng chờ...');
      }
      if (age === null) { const a = window.prompt('Không đọc được tuổi. Nhập tuổi:', ''); age = exParseAge(a || ''); }
      const src = baSourceByControl('symptom');
      let reason = src ? baNorm(src.value).replace(/[.\s]+$/, '') : '';
      reason = reason ? reason.charAt(0).toLocaleLowerCase('vi-VN') + reason.slice(1) : '...';
      const prog = await baGetFirstProgression();
      const sym = baExtractSymptoms(prog);
      const lines = [
        'Bệnh nhân ' + sex + ', ' + (age === null ? '...' : age) + ' tuổi, vào viện vì ' + reason + ', qua thăm khám ghi nhận:',
        '- Cơ năng: ' + (sym.conang.length ? sym.conang.join(', ') : '(chưa trích xuất được, vui lòng bổ sung)'),
        '- Thực thể: ' + (sym.thucthe.length ? sym.thucthe.join(', ') : '(chưa ghi nhận dấu hiệu nổi bật)'),
      ];
      const ta = baFindTextarea('6.4');
      if (!ta) { setSt('Không thấy ô 6.4'); return; }
      const cur = ta.value.trim();
      if (cur && cur !== baLastSummary && !window.confirm('Ô 6.4 đang có nội dung. Ghi đè?')) { setSt('Đã hủy'); return; }
      const text = lines.join('\n');
      setNativeValue(ta, text);
      baLastSummary = text;
      setSt(prog ? 'Đã tạo xong.' : 'Không đọc được diễn biến lần khám đầu, hãy bổ sung tay.');
    } catch (err) {
      setSt('Lỗi: ' + (err && err.message));
    } finally {
      hidePrintOverlay();
      btn.disabled = false;
      baBusy = false;
    }
  }

  function baEnsureSummaryBar() {
    const ta = baFindTextarea('6.4');
    if (!ta || ta.parentElement.querySelector('.hlx-ba-sum')) return;
    baEnsureCss();
    const bar = document.createElement('div');
    bar.className = 'hlx-ba-bar hlx-ba-sum';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hlx-ba-go';
    b.textContent = '✨ Tạo tóm tắt bệnh án';
    const st = document.createElement('span');
    st.className = 'hlx-ba-st';
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); baGenerateSummary(b, st); });
    bar.appendChild(b);
    bar.appendChild(st);
    ta.insertAdjacentElement('afterend', bar);
  }

  function baResultRoot() {
    const d = Array.from(document.querySelectorAll('app-subclinical-result-detail')).find(hlxIsVisible);
    return d || null;
  }

  function baParseResults() {
    const root = baResultRoot();
    const out = [];
    if (!root) return out;
    const ths = Array.from(root.querySelectorAll('thead th')).map((th) => baNorm(th.textContent));
    const find = (re, def) => { const i = ths.findIndex((t) => re.test(t)); return i === -1 ? def : i; };
    const iName = find(/^Tên chỉ số/i, 2), iUnit = find(/^Đơn vị/i, 4), iRes = find(/^Kết quả$/i, 5);
    let group = '';
    root.querySelectorAll('tbody > tr').forEach((tr) => {
      const tds = tr.querySelectorAll(':scope > td');
      if (tds.length === 2 && tds[1].getAttribute('colspan')) { group = baNorm(tds[1].textContent); return; }
      if (tds.length <= Math.max(iName, iUnit, iRes)) return;
      out.push({ group, name: baNorm(tds[iName].textContent).replace(/^\d+\s*[.)]\s*/, ''), unit: baNorm(tds[iUnit].textContent), res: baNorm(tds[iRes].textContent) });
    });
    return out;
  }

  const baCleanName = (n) => n.replace(/\[[^\]]*\]/g, '').replace(/\(\*+\)/g, '').replace(/^(đo hoạt độ|định lượng|xét nghiệm)\s+/i, '').replace(/\s+/g, ' ').trim();
  const baFmt = (it) => baCleanName(it.name) + ': ' + it.res + (it.unit ? (/^10\^/.test(it.unit) ? ' x ' : ' ') + it.unit : '');

  const BA_LABCAT = {
    ctm: (g, n) => /^(wbc|rbc|hgb|hb|hct|plt)\b/.test(n),
    dgd: (g, n) => /^(na|k|cl)\s*[+-]?$/.test(n),
    dhmm: (g, n) => /đường (máu )?mao mạch|đhmm/.test(g + ' ' + n),
    ns1: (g, n) => /ns1/.test(g + ' ' + n),
    hs: (g, n) => /^(ure|urea|creatinin|creatinine|ast|alt|got|gpt|calci|ca\+\+|bilirubin|albumin|protein|cholesterol|triglycerid|hdl|ldl|hba1c|crp|glucose|đường huyết|egfr)/.test(n) || (!/mao mạch/.test(n) && /\b(ure|urea|creatinin|creatinine|egfr|ast|alt|got|gpt|bilirubin|albumin|cholesterol|triglycerid|hdl-?c?|ldl-?c?|hba1c|crp|glucose|amylase|lipase|ggt|ldh|ck-?mb?|troponin)\b|calci|acid uric/.test(n)),
  };
  function baPickItems(items, key, found) {
    const test = BA_LABCAT[key];
    if (!test) return;
    items.forEach((it) => {
      if (!it.res) return;
      const g = it.group.toLowerCase();
      const n = it.name.toLowerCase();
      if (!test(g, n) || found[key].has(n)) return;
      found[key].set(n, key === 'dhmm' ? 'ĐHMM: ' + it.res + (it.unit ? ' ' + it.unit : '') : key === 'ns1' ? 'NS1Ag: ' + it.res : baFmt(it));
    });
  }

  function baParseConclusion() {
    const root = baResultRoot();
    const el = root && root.querySelector('.diagnose_result_view');
    if (!el) return '';
    const html = el.innerHTML.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n');
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    return tmp.textContent.split(/\n+/)
      .map((l) => baNorm(l).replace(/^[-•]\s*/, '').replace(/[;.\s]+$/, ''))
      .filter(Boolean).join('; ');
  }

  function baParseEcgFallback() {
    const root = baResultRoot();
    if (!root) return '';
    const vals = Array.from(root.querySelectorAll('textarea, input[type="text"]')).map((e) => baNorm(e.value)).filter(Boolean);
    if (vals.length) return vals.join('; ');
    const m = baNorm(root.textContent).match(/kết luận\s*:?\s*(.+)$/i);
    return m ? m[1].replace(/[;.\s]+$/, '').slice(0, 300) : '';
  }

  function baShortService(name) {
    return baNorm(name).replace(/\(PACS\)/i, '').replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '')
      .replace(/^chụp\s+xquang/i, 'X-quang').replace(/\s+/g, ' ').trim();
  }

  const baListTime = (tr) => {
    const m = baNorm(tr.children[1] ? tr.children[1].textContent : '').match(/(\d{1,2}):(\d{2})\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    return m ? new Date(+m[5], +m[4] - 1, +m[3], +m[1], +m[2]).getTime() : 0;
  };

  function baFindKqLink() {
    const isLink = (el) => baNorm(Array.from(el.childNodes).filter((x) => x.nodeType === 3).map((x) => x.textContent).join('')) === 'KQ chỉ định';
    let link = null;
    ['10.2', '6.4'].forEach((num) => {
      if (link) return;
      const row = baFindRow(num);
      link = row && Array.from(row.querySelectorAll('a, span, b')).find(isLink);
    });
    if (!link) link = Array.from(document.querySelectorAll('a.bolder.pull-left')).find((a) => hlxIsVisible(a) && isLink(a));
    return link || null;
  }

  async function baExtractLabs(wanted, setSt) {
    const found = {};
    wanted.forEach((k) => { found[k] = new Map(); });
    let opened = false;
    if (!baResultRoot()) {
      const link = baFindKqLink();
      if (!link) throw new Error('Không thấy nút "KQ chỉ định" trong vỏ bệnh án');
      link.click();
      opened = true;
      if (!(await baWaitFor(() => baResultRoot() && baResultRoot().closest('#subclinical_result') && baResultRoot().closest('#subclinical_result').querySelector('p-table tbody tr.hover'), 6000))) {
        throw new Error('Không mở được bảng KQ chỉ định');
      }
      await baSleep(300);
    }
    const pane = baResultRoot().closest('#subclinical_result') || document;
    const tb = pane.querySelector('p-table tbody');
    const all = tb ? Array.from(tb.querySelectorAll('tr.hover')) : [];
    const rows = all.map((r, i) => ({ r, i, t: baListTime(r) })).sort((a, b) => (a.t - b.t) || (b.i - a.i)).map((x) => x.r);
    const sig = () => { const r = baResultRoot(); return r ? r.textContent.replace(/\s+/g, ' ').slice(0, 600) : ''; };
    const labKeys = ['ctm', 'dgd', 'dhmm', 'ns1', 'hs'];
    const wantLab = labKeys.some((k) => wanted.indexOf(k) !== -1);
    let done = 0;
    for (const r of rows) {
      done++;
      if (r.classList.contains('not-completed')) continue;
      const name = r.children[2] ? baNorm(r.children[2].textContent).replace(/\(PACS\)/i, '').trim() : '';
      const isSA = /siêu âm/i.test(name);
      const isXQ = /x-?quang/i.test(name);
      const isECG = /điện tim|điện tâm đồ|\becg\b|\bekg\b/i.test(name);
      const isLab = !isSA && !isXQ && !isECG && /xét nghiệm|test|định lượng|đường|điện giải|tổng phân tích|hba1c|calci/i.test(name);
      if (!((isSA && wanted.indexOf('sa') !== -1) || (isXQ && wanted.indexOf('xq') !== -1) || (isECG && wanted.indexOf('ecg') !== -1) || (isLab && wantLab))) continue;
      const short = baShortService(name) || name;
      const cdhaKey = isSA ? 'sa' : isXQ ? 'xq' : isECG ? 'ecg' : '';
      if (cdhaKey && found[cdhaKey].has(short)) continue;
      setSt('Đang đọc phiếu ' + done + '/' + rows.length + ': ' + short + '...');
      const before = sig();
      const selected = r.classList.contains('view-detail');
      (r.children[1] || r).click();
      if (!selected) await baWaitFor(() => sig() !== before, 2500);
      await baSleep(350);
      if (cdhaKey) {
        let concl = baParseConclusion();
        if (!concl && cdhaKey === 'ecg') {
          concl = baParseResults().filter((it) => it.res).map((it) => it.name + ': ' + it.res).join('; ');
        }
        if (!concl && cdhaKey === 'ecg') concl = baParseEcgFallback();
        if (concl) found[cdhaKey].set(short, short + ': ' + concl);
      } else {
        const items = baParseResults();
        wanted.forEach((k) => { if (labKeys.indexOf(k) !== -1) baPickItems(items, k, found); });
      }
    }
    if (opened) {
      const dlg = baResultRoot() && baResultRoot().closest('.p-dialog');
      const x = dlg && dlg.querySelector('.p-dialog-header-close');
      if (x) x.click();
    }
    return found;
  }

  function baEnsureExtractBar() {
    const ta = baFindField('10.2');
    if (!ta || ta.parentElement.querySelector('.hlx-ba-ext')) return;
    baEnsureCss();
    const bar = document.createElement('div');
    bar.className = 'hlx-ba-bar hlx-ba-ext';
    const saved = exPrefs().ba102v3 || BA_102_ITEMS.map((x) => x[0]);
    BA_102_ITEMS.forEach((it) => {
      const lb = document.createElement('label');
      lb.className = 'hlx-ba-chk';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = it[0];
      cb.checked = saved.indexOf(it[0]) !== -1;
      cb.addEventListener('change', () => {
        exPrefSet('ba102v3', Array.from(bar.querySelectorAll('input:checked')).map((x) => x.value));
      });
      lb.appendChild(cb);
      lb.appendChild(document.createTextNode(it[1]));
      bar.appendChild(lb);
    });
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hlx-ba-go';
    b.textContent = '⤓ Trích xuất';
    const st = document.createElement('span');
    st.className = 'hlx-ba-st';
    b.addEventListener('click', async (e) => {
      e.preventDefault(); e.stopPropagation();
      if (baBusy) return;
      const wanted = Array.from(bar.querySelectorAll('input:checked')).map((x) => x.value);
      if (wanted.indexOf('ecg') === -1) wanted.push('ecg');
      if (!wanted.length) { st.textContent = 'Hãy tích chọn mục cần lấy.'; return; }
      baBusy = true;
      b.disabled = true;
      showPrintOverlay('Đang trích xuất kết quả, vui lòng chờ...');
      try {
        const found = await baExtractLabs(wanted, (t) => { st.textContent = t; });
        const labs = [];
        const extra = [];
        wanted.forEach((k) => {
          const vals = Array.from(found[k].values());
          if (k === 'sa' || k === 'xq' || k === 'ecg') extra.push(...vals); else labs.push(...vals);
        });
        const text = [labs.join(', ')].concat(extra).filter(Boolean).join('\n');
        const f = baFindField('10.2');
        if (!text) { st.textContent = 'Không tìm thấy kết quả phù hợp.'; }
        else if (f) {
          const cur = f.value.trim();
          if (!cur || cur === baLast102 || window.confirm('Ô 10.2 đang có nội dung. Ghi đè?')) {
            setNativeValue(f, text);
            baLast102 = text;
            st.textContent = 'Đã trích xuất.';
          } else st.textContent = 'Đã hủy.';
        }
      } catch (err) {
        st.textContent = 'Lỗi: ' + (err && err.message);
      } finally {
        hidePrintOverlay();
        b.disabled = false;
        baBusy = false;
      }
    });
    bar.appendChild(b);
    bar.appendChild(st);
    ta.insertAdjacentElement('afterend', bar);
  }

  function baExtraTick(key, done) {
    baEnsureOptions('8', 'hlx-ba-tl', ['Tốt', 'Khá', 'Trung bình', 'Nặng'], 'Trung bình', done);
    const t9 = baFindField('9');
    if (t9 && !done.has('9')) {
      if (t9.value.trim()) done.add('9');
      else {
        let src = null;
        for (const lbl of ['Hướng dẫn điều trị', 'Hướng điều trị']) {
          const spans = document.querySelectorAll('docx-label span[title]');
          for (const sp of spans) {
            if ((sp.getAttribute('title') || '').trim() !== lbl) continue;
            const row = sp.closest('.ui-form-group');
            const el = row && (row.querySelector('docx-control textarea') || row.querySelector('docx-control input[type="text"]'));
            if (el && el !== t9 && (el.value || '').trim()) { src = el; break; }
          }
          if (src) break;
        }
        if (src) { setNativeValue(t9, src.value.trim()); done.add('9'); }
      }
    }
    baEnsureLineOptions('9', 'hlx-ba-hd', ['Theo dõi sinh hiệu', 'Dùng thuốc đúng liều, đúng giờ', 'Chế độ ăn phù hợp bệnh lý', 'Hạn chế muối, đường', 'Nghỉ ngơi, tránh gắng sức', 'Uống đủ nước', 'Tái khám đúng hẹn', 'Tái khám ngay khi có dấu hiệu bất thường']);
    const a = baFindTextarea('5.1');
    const b = baFindField('10.1');
    if (a && b) {
      const st = baSyncSt[key] || (baSyncSt[key] = { a: null, b: null });
      const av = (a.value || '').trim();
      const bv = (b.value || '').trim();
      if (av && bv && av !== bv && /^[^\n]{2,80}? - (Nam|Nữ) - \d+ tuổi\./i.test(bv)) {
        setNativeValue(b, a.value);
      }
      ipdSyncPair(st, a, b);
    }
    baEnsureSummaryBar();
    baEnsureExtractBar();
    baEnsureOptions('10.3', 'hlx-ba-pp', ['Nội khoa', 'Ngoại khoa', 'Sản khoa'], 'Nội khoa', done);
    baEnsureOptions('10.4', 'hlx-ba-tt', ['Khỏe', 'Tạm ổn'], 'Tạm ổn', done);
    const f105 = baFindField('10.5');
    if (f105 && !done.has('10.5')) {
      if (!f105.value.trim()) setNativeValue(f105, 'Xuất viện, toa về');
      done.add('10.5');
    }
    const total = baFindField('10.12');
    if (total) {
      total.readOnly = true;
      total.tabIndex = -1;
      total.style.backgroundColor = '#eceff3';
      total.style.cursor = 'not-allowed';
      let s = 0;
      let any = false;
      ['10.6', '10.7', '10.8', '10.9', '10.10', '10.11'].forEach((id) => {
        const f = baFindField(id);
        if (!f) return;
        const n = parseInt(String(f.value || '').replace(/\D/g, ''), 10);
        if (!isNaN(n)) { s += n; any = true; }
      });
      const want = any ? String(s) : '';
      if ((any || total.dataset.hlxSum) && total.value !== want) {
        setNativeValue(total, want);
        if (total.classList.contains('p-inputnumber-input')) total.dispatchEvent(new Event('blur', { bubbles: true }));
      }
      if (any) total.dataset.hlxSum = '1'; else delete total.dataset.hlxSum;
    }
  }

  function hlxDaysNum(t) {
    let x = String(t || '').replace(/\s+/g, '');
    if (!x) return 0;
    if (/^\d+,\d{1,2}$/.test(x)) x = x.replace(',', '.'); else x = x.replace(/,/g, '');
    const n = parseFloat(x);
    return isFinite(n) ? n : 0;
  }
  function hlxDaysFmt(n) {
    if (Math.abs(n - Math.round(n)) < 0.05) return String(Math.round(n));
    return String(Math.round(n * 10) / 10);
  }
  function hlxDaysRemove() {
    document.querySelectorAll('.hlx-days').forEach((e) => e.remove());
    document.querySelectorAll('td[data-hlx-colspan]').forEach((td) => {
      td.setAttribute('colspan', td.getAttribute('data-hlx-colspan'));
      td.removeAttribute('data-hlx-colspan');
    });
  }
  function hlxDaysTick() {
    if (!hlxFeatOn('rx')) { hlxDaysRemove(); return; }
    document.querySelectorAll('table.his-rx-table').forEach((tb) => {
      const hr = tb.querySelector('thead tr');
      if (!hr) return;
      const ths = Array.from(hr.children).filter((c) => !c.classList.contains('hlx-days'));
      const idx = (name) => ths.findIndex((th) => (th.textContent || '').replace(/\s+/g, ' ').trim() === name);
      const iTot = idx('Tổng S.Lg');
      const iName = idx('Tên thuốc');
      const iDose = ['Sáng', 'Trưa', 'Chiều', 'Tối'].map(idx);
      if (iTot < 0 || iDose.some((i) => i < 0)) return;
      if (!hr.querySelector('.hlx-days')) {
        const th = document.createElement('th');
        th.className = 'hlx-days';
        th.style.cssText = 'width:5%;text-align:right;';
        th.textContent = 'Số ngày';
        hr.insertBefore(th, ths[iTot]);
        tb.querySelectorAll('tfoot td[colspan]').forEach((td) => {
          if (td.hasAttribute('data-hlx-colspan')) return;
          const c = parseInt(td.getAttribute('colspan'), 10);
          if (c > 1) { td.setAttribute('data-hlx-colspan', String(c)); td.setAttribute('colspan', String(c + 1)); }
        });
      }
      tb.querySelectorAll('tbody tr').forEach((tr) => {
        const tds = Array.from(tr.children).filter((c) => !c.classList.contains('hlx-days'));
        if (tds.length <= Math.max(iTot, ...iDose)) return;
        let cell = tr.querySelector('.hlx-days');
        if (!cell) {
          cell = document.createElement('td');
          cell.className = 'hlx-days';
          cell.style.cssText = 'width:5%;text-align:right;';
          tr.insertBefore(cell, tds[iTot]);
        }
        const tot = hlxDaysNum(tds[iTot].textContent);
        let daily = iDose.reduce((a2, i) => a2 + hlxDaysNum(tds[i].textContent), 0);
        try {
          const dd = iName >= 0 ? hlxDoseLookup(tds[iName].textContent, true) : null;
          if (dd && dd.disc && daily > 0) daily = Math.ceil(daily - 1e-9);
        } catch (e) {}
        const v = tot > 0 && daily > 0 ? hlxDaysFmt(tot / daily) : '';
        if (cell.textContent !== v) cell.textContent = v;
      });
    });
    try { hlxSyncTaiKhamFromTable(); } catch (e) {}
  }
  if (!HLX_OFF) setInterval(() => { try { hlxDaysTick(); } catch (e) {} }, 500);

  function hlxPointerCss() {
    const on = hlxFeatOn('misc');
    let st = document.getElementById('hlx-pointer-css');
    if (!on) { if (st) st.remove(); return; }
    if (st) return;
    st = document.createElement('style');
    st.id = 'hlx-pointer-css';
    st.textContent =
      'input[type="checkbox"],input[type="radio"],label:has(>input[type="checkbox"]),label:has(>input[type="radio"]),label:has(>input[type="checkbox"]) *,label:has(>input[type="radio"]) *,' +
      'label[for],.ui-chkbox,.ui-chkbox *,.ui-radiobutton,.ui-radiobutton *,.checkbox label,.checkbox label *,.p-checkbox,.p-checkbox *,mat-checkbox,mat-checkbox *' +
      '{cursor:pointer !important;}';
    (document.head || document.documentElement).appendChild(st);
  }
  function hlxIcdAutoFill() {
    const src = Array.from(document.querySelectorAll('input[formcontrolname="icd_free_text"]')).find(hlxIsVisible);
    if (!src) return;
    const v = (src.value || '').trim();
    if (!v) return;
    const targets = [];
    Array.from(document.querySelectorAll('input[formcontrolname="icd_checkout_text"]')).filter(hlxIsVisible).forEach((x) => targets.push(x));
    const nm = Array.from(document.querySelectorAll('input.icd-name-input')).filter(hlxIsVisible)[0];
    if (nm) targets.push(nm);
    targets.forEach((t) => {
      if (document.activeElement === t) return;
      const cur = (t.value || '').trim();
      const last = t.dataset.hlxIcdAuto;
      if ((last === undefined && !cur) || (last !== undefined && cur === last)) {
        if (cur !== v) setNativeValue(t, v);
        t.dataset.hlxIcdAuto = v;
      }
    });
  }
  const BAN_FILL_ICD = true;
  const BAN_DEF_PP = 'Nội khoa';
  const BAN_DEF_TT = 'Tạm ổn';
  const BAN_DEF_HD = 'Toa về, tái khám theo hẹn';
  const banDone = {};
  const banRxLast = {};
  let banRxBusy = false;
  const banSeen = {};
  const banTry = {};
  let banBusy = false;

  function banRoot() {
    const forms = Array.from(document.querySelectorAll('app-single-record-form')).filter(hlxIsVisible);
    for (const f of forms) {
      const mc = f.closest('.modal-content');
      const ti = mc && mc.querySelector('.modal-title');
      if (ti && /Bệnh án ngoại trú/i.test(ti.textContent || '')) return f;
    }
    return null;
  }
  function banFieldBox(root, label) {
    const want = baNorm(label);
    for (const f of root.querySelectorAll('.lc-layout-field')) {
      const lb = f.querySelector('label');
      if (lb && baNorm(lb.textContent) === want) return f;
    }
    return null;
  }
  function banCtl(box) {
    return box && (box.querySelector('textarea') ||
      box.querySelector('p-calendar input') ||
      box.querySelector('input.p-inputtext[type="text"], input[type="text"]:not([role="combobox"])'));
  }
  const banOneLine = (s) => String(s || '').replace(/\s*\r?\n\s*/g, '; ').replace(/(;\s*){2,}/g, '; ').replace(/[;\s]+$/, '').trim();

  function banExamDate() {
    const sels = ['examination_date', 'created_date_time'];
    for (const n of sels) {
      const inp = document.querySelector('p-calendar[formcontrolname="' + n + '"] input');
      const m = inp && /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(inp.value || '');
      if (m) return m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + m[3];
    }
    return '';
  }

  function banSourceIcds(root) {
    const out = [];
    document.querySelectorAll('app-examination app-icd-selector .ng-select .ng-value').forEach((v) => {
      if (root && root.contains(v)) return;
      const c = baNorm(v.textContent).split(/\s|-/)[0];
      if (c && /^[A-Za-z]\d/.test(c) && out.indexOf(c) === -1) out.push(c);
    });
    return out;
  }
  function banIcdRows(box) {
    return box ? Array.from(box.querySelectorAll('.icd-search-container ng-select')) : [];
  }
  function banIcdEmpty(box) {
    const rows = banIcdRows(box);
    return rows.length > 0 && rows.every((r) => !r.querySelector('.ng-value'));
  }
  async function banPickIcd(selectEl, code) {
    const inp = selectEl.querySelector('input[role="combobox"]');
    if (!inp) return false;
    inp.focus();
    inp.click();
    await baSleep(120);
    setNativeValue(inp, code);
    const re = new RegExp('^\\s*' + code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9.])', 'i');
    const opt = await baWaitFor(() => Array.from(document.querySelectorAll('.ng-dropdown-panel .ng-option'))
      .find((o) => re.test(baNorm(o.textContent))), 3500, 100);
    if (!opt) { try { inp.blur(); } catch (e) {} return false; }
    opt.click();
    await baSleep(250);
    return !!selectEl.querySelector('.ng-value');
  }
  const BA_ICD_SYNC = [
    { to: 'Bệnh chính', from: ['Khi vào khoa điều trị', 'KKB, Cấp cứu', 'Bệnh chính (tổn thương)'] },
    { to: 'Bệnh kèm theo (nếu có)', from: ['Bệnh kèm theo'] },
  ];
  const baSyncState = new WeakMap();
  const baSyncTries = new WeakMap();
  let baSyncBusy = false, baSyncLast = 0;
  function baIcdField(root, label) {
    for (const f of root.querySelectorAll('.lc-layout-field')) {
      const lb = f.querySelector('label');
      if (lb && baNorm(lb.textContent) === label && f.querySelector('.icd-search-container ng-select')) return f;
    }
    return null;
  }
  function baIcdValue(field) {
    const v = field ? field.querySelector('.icd-search-container ng-select .ng-value') : null;
    if (!v) return '';
    const c = baNorm(v.textContent).replace(/[×]/g, '').trim().split(/\s|-/)[0];
    return /^[A-Za-z]\d/.test(c) ? c : '';
  }
  async function baIcdSyncTick() {
    if (baSyncBusy || !hlxFeatOn('benhan')) return;
    const now = Date.now();
    if (now - baSyncLast < 900) return;
    baSyncLast = now;
    const root = blRoot();
    if (!root) return;
    if (document.querySelector('.ng-dropdown-panel')) return;
    const ae = document.activeElement;
    if (ae && ae !== document.body && /^(TEXTAREA|INPUT)$/.test(ae.tagName) && !(ae.getAttribute('role') === 'combobox')) return;
    for (const m of BA_ICD_SYNC) {
      const to = baIcdField(root, m.to);
      if (!to) continue;
      let src = '';
      for (const lb of m.from) { const c = baIcdValue(baIcdField(root, lb)); if (c) { src = c; break; } }
      if (!src) continue;
      const cur = baIcdValue(to);
      const last = baSyncState.get(to) || '';
      if (cur === src) { baSyncState.set(to, src); continue; }
      if (cur && cur !== last) continue;
      if (!cur && last === src) continue;
      if (last !== src) baSyncTries.set(to, 0);
      const tries = baSyncTries.get(to) || 0;
      if (tries >= 2) continue;
      const sel = to.querySelector('.icd-search-container ng-select');
      if (!sel) continue;
      baSyncBusy = true;
      const prev = document.activeElement;
      try {
        baSyncTries.set(to, tries + 1);
        const ok = await banPickIcd(sel, src);
        if (ok) { baSyncState.set(to, src); baSyncTries.set(to, 0); }
      } catch (err) {
      } finally {
        baSyncBusy = false;
        try { if (prev && prev !== document.body && prev.focus && prev.isConnected) prev.focus(); } catch (err) {}
      }
      return;
    }
  }
  async function banFillIcd(root, done) {
    const codes = banSourceIcds(root);
    if (!codes.length) return;
    banBusy = true;
    try {
      const plan = [
        ['icd_out', 'Chẩn đoán khi ra viện', codes],
        ['icd_main', 'Bệnh chính', codes.slice(0, 1)],
        ['icd_sub', 'Bệnh kèm theo (nếu có)', codes.slice(1)],
      ];
      for (const [id, label, list] of plan) {
        if (done.has(id)) continue;
        if (!list.length) { done.add(id); continue; }
        const box = banFieldBox(root, label);
        if (!box) continue;
        if (!banIcdEmpty(box)) { done.add(id); continue; }
        const rows = banIcdRows(box);
        for (let i = 0; i < list.length && i < rows.length; i++) {
          if (!banRoot()) return;
          await banPickIcd(rows[i], list[i]);
          await baSleep(150);
        }
        done.add(id);
      }
    } finally { banBusy = false; }
  }

  function banDrugName(s) {
    let out = '', d = 0;
    for (const ch of baNorm(s)) {
      if (ch === '(') { d++; continue; }
      if (ch === ')') { if (d > 0) d--; continue; }
      if (d === 0) out += ch;
    }
    return out.replace(/\s+/g, ' ').trim();
  }
  function banDedupeWords(s) {
    const w = baNorm(s).split(' ');
    return w.filter((x, i) => !(i > 0 && x.toLowerCase() === w[i - 1].toLowerCase())).join(' ');
  }
  async function banReadRx() {
    const host = document.querySelector('#pharmacy app-pharmacy-placer-order') || document.querySelector('app-pharmacy-placer-order');
    if (!host) return '';
    const heads = Array.from(host.querySelectorAll('a.btn-expand'));
    if (!heads.length) return '';
    const opened = heads.filter((a) => !a.classList.contains('expanded'));
    opened.forEach((a) => a.click());
    if (opened.length) await baSleep(600);
    const lines = [];
    try {
      host.querySelectorAll('tbody tr').forEach((tr) => {
        const tds = tr.querySelectorAll(':scope > td');
        if (tds.length < 5 || tds[0].hasAttribute('colspan')) return;
        const table = tr.closest('table');
        const ths = Array.from((table || host).querySelectorAll('thead th')).map((th) => baNorm(th.textContent));
        const iNote = ths.indexOf('Ghi chú');
        const iQty = ths.indexOf('S.Lg');
        const name = banDrugName(tds[0].textContent);
        if (!name) return;
        const note = iNote >= 0 && tds[iNote] ? banDedupeWords(tds[iNote].textContent) : '';
        const qty = iQty >= 0 && tds[iQty] ? baNorm(tds[iQty].textContent) : '';
        let line = '- ' + name + (note ? ': ' + note : '') + (qty ? ' (SL: ' + qty + ')' : '');
        if (lines.indexOf(line) === -1) lines.push(line);
      });
    } finally {
      opened.forEach((a) => { if (a.classList.contains('expanded')) a.click(); });
    }
    return lines.join('\n');
  }
  const banRxSvcErr = {};
  async function banFillRx(el, done, late) {
    banRxBusy = true;
    try {
      let text = await banReadRx();
      if (text || late) {
        const vid = banLast.visitId;
        let svc = [];
        if (vid && (banRxSvcErr[vid] || 0) < 3) {
          try { svc = Array.from(new Set(banSvcMatch(await banSvcNames(vid), banSvcKws()))); } catch (e) { banRxSvcErr[vid] = (banRxSvcErr[vid] || 0) + 1; }
        }
        if (svc.length) text = (text ? text + '\n' : '') + svc.map((n) => '- ' + n).join('\n');
      }
      if (text && banRoot() && !(el.value || '').trim()) { setNativeValue(el, text); done.add('xl'); }
    } finally { banRxBusy = false; }
  }

  const BAN_ICD_KEY = 'hlx_ban_icd_v1';
  const BAN_DONE_KEY = 'hlx_ban_done_v1';
  const BAN_ICD_DEF = ['I10', 'I20.x', 'I25.x', 'E11.x', 'E78.x', 'J44.x', 'J45.x', 'N40', 'B16.x', 'I83.x'];
  const BAN_SVC_KEY = 'hlx_ban_svc_v1';
  const BAN_SVC_DEF = ['Thay', 'Rửa', 'Cắt', 'Khâu', 'Bó bột'];
  const BAN_ZERO = /^0{8}-0{4}-0{4}-0{4}-0{12}$/;
  const banHdr = {};
  const banHdrByUrl = {};
  const banLast = { visitId: '' };
  const banLists = { cur: null };
  const banQueueMap = {}, banPidByVid = {};
  const banListReq = { data: null, str: false };
  const banSearchRes = { at: 0, n: -1 };
  const banCache = {};
  const banEmpty = {};
  const banItemBy = {};
  const banMed = {};
  const banMedReq = {};

  const banPage = () => (typeof unsafeWindow !== 'undefined' ? unsafeWindow : window);
  function banJson(s) { try { return typeof s === 'string' ? JSON.parse(s) : s; } catch (e) { return null; } }

  function banSniff(meta, body, text) {
    const rq = banJson(body);
    let d = rq && rq.Data;
    const dWasStr = typeof d === 'string';
    if (dWasStr) d = banJson(d);
    const vid = d && d.patient_visit_id;
    if (typeof vid === 'string' && !BAN_ZERO.test(vid)) { banLast.visitId = vid; if (d && typeof d.patient_id === 'string' && !BAN_ZERO.test(d.patient_id)) banPidByVid[vid] = d.patient_id; }

    const m = rq && typeof rq.Url === 'string' && /\/get-medical-data\/([0-9a-f-]{36})/i.exec(rq.Url);
    if (m) banLast.visitId = m[1];
    if (rq && rq.Url === '/api/processing-queue/search' && d && typeof d === 'object' && d.fr_created_date_time) { try { banListReq.data = JSON.parse(JSON.stringify(d)); banListReq.str = dWasStr; } catch (e) {} }
    const rs = banJson(text);
    if (!rs) return;
    const list = banJson(rs.Data !== undefined ? rs.Data : rs.data);
    if (rq && rq.Url === '/api/processing-queue/search') { banSearchRes.at = Date.now(); banSearchRes.n = Array.isArray(list) ? list.length : 0; }
    if (rq && rq.Url === '/api/processing-queue/search' && Array.isArray(list)) list.forEach((it) => { if (it && it.processing_queue_id) banQueueMap[it.processing_queue_id] = it; });
    if (Array.isArray(list) && list.length && list[0] && typeof list[0] === 'object' &&
        list[0].patient_visit_id && list[0].visit_code && !BAN_ZERO.test(String(list[0].patient_visit_id))) {
      banLists.cur = { url: (rq && rq.Url) || meta.u, items: list, at: Date.now() };
    }
  }
  function banHookNet() {
    try {
      const U = banPage();
      const XP = U.XMLHttpRequest && U.XMLHttpRequest.prototype;
      if (!XP || XP.__hlxBanHook) return;
      const oOpen = XP.open, oSet = XP.setRequestHeader, oSend = XP.send;
      XP.open = function (m, u) { try { this.__hb = { u: String(u || ''), h: {} }; } catch (e) {} return oOpen.apply(this, arguments); };
      XP.setRequestHeader = function (k, v) { try { if (this.__hb) this.__hb.h[k] = v; } catch (e) {} return oSet.apply(this, arguments); };
      XP.send = function (body) {
        try {
          const meta = this.__hb;
          if (meta && !this.__hlxOwn && /\/api\/adapter\/execute/.test(meta.u)) {
            Object.keys(meta.h).forEach((k) => { const v = meta.h[k]; if (v !== '' && v != null) banHdr[k] = v; else if (!(k in banHdr)) banHdr[k] = ''; if (/^privatekey$/i.test(k)) banHdr.__pkSeen = (banHdr.__pkSeen || 0) + (v ? 1 : 0); });
            try { const rq0 = JSON.parse(body); if (rq0 && rq0.Url) banHdrByUrl[rq0.Url] = Object.assign({}, meta.h); } catch (e) {}
            this.addEventListener('load', () => { try { banSniff(meta, body, this.responseText); } catch (e) {} });
          }
        } catch (e) {}
        return oSend.apply(this, arguments);
      };
      XP.__hlxBanHook = 1;
    } catch (e) {}
  }
  const banDiag = []; let banStrMode = false;
  async function banApi(url, method, data, module, hdrs) {
    const emp = (x) => !x || x.Data == null || (Array.isArray(x.Data) && !x.Data.length);
    const isObj = data && typeof data === 'object';
    const asStr = banStrMode && isObj;
    let r = await banApi0(url, method, asStr ? JSON.stringify(data) : data, module, hdrs);
    if (isObj && (!r || r.Data == null)) {
      try { const r2 = await banApi0(url, method, asStr ? data : JSON.stringify(data), module, hdrs); if (r2 && r2.Data != null) { banStrMode = !asStr; banDiag.push('đổi cách gửi Data -> ' + (banStrMode ? 'chuỗi JSON' : 'đối tượng')); return r2; } } catch (e) {}
    }
    if (!hdrs && emp(r) && banHdrByUrl[url] && /search|look-up/.test(url)) {
      try { const r2 = await banApi0(url, method, data, module, Object.assign({}, banHdr, banHdrByUrl[url])); if (!emp(r2)) { banDiag.push(url.split('/').slice(-2).join('/') + ': header riêng có dữ liệu'); return r2; } } catch (e) {}
    }
    try { banDiag.push(url.split('/').slice(-2).join('/') + '=' + (r && r.TotalItems) + '/' + (Array.isArray(r && r.Data) ? r.Data.length : typeof (r && r.Data)) + (r && r.MessageCode ? ' ' + JSON.stringify(r.MessageCode).slice(0, 80) : '') + (emp(r) ? ' RAW=' + JSON.stringify(r).slice(0, 140) + ' REQ=' + JSON.stringify(data || '').slice(0, 160) : '')); if (banDiag.length > 40) banDiag.shift(); } catch (e) {}
    return r;
  }
  function banApi0(url, method, data, module, hdrs) {
    return new Promise((resolve, reject) => {
      if (!banHdr.Authorization && !banHdr.authorization) { reject(new Error('Chưa lấy được phiên đăng nhập: hãy thao tác 1 lần trên HIS (đổi ngày, mở bệnh nhân) rồi thử lại')); return; }
      const x = new (banPage().XMLHttpRequest)();
      x.__hlxOwn = true;
      x.open('POST', '/api/adapter/execute', true);
      const HH = hdrs || banHdr;
      Object.keys(HH).forEach((k) => { if (!/^content-length$/i.test(k) && k !== '__pkSeen') { try { x.setRequestHeader(k, HH[k]); } catch (e) {} } });
      x.timeout = 30000;
      x.onload = () => { const r = banJson(x.responseText); if (x.status === 200 && r) resolve(r); else reject(new Error('HTTP ' + x.status)); };
      x.onerror = x.ontimeout = () => reject(new Error('Lỗi mạng'));
      const body = { Method: { Method: method }, AcceptType: 'application/json', Url: url, Module: module || 'HC', TimeOut: 0, ContentType: 'application/json' };
      if (data) body.Data = data;
      x.send(JSON.stringify(body));
    });
  }
  const banSvcCache = {};
  const banSvcKws = () => { const ex = banConf([], BAN_SVC_KEY); return BAN_SVC_DEF.concat(Array.isArray(ex) ? ex : []); };
  function banSvcMatch(names, kws) {
    const out = [];
    const norm = (x) => String(x || '').normalize('NFC').toLowerCase();
    const res = (kws || []).map((k) => norm(k).trim()).filter(Boolean).map((k) => new RegExp('(^|[^\\p{L}\\p{N}])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+') + '(?![\\p{L}\\p{N}])', 'u'));
    (names || []).forEach((n) => { const t = norm(n); if (res.some((re) => re.test(t))) out.push(n); });
    return out;
  }
  async function banSvcNames(vid) {
    if (banSvcCache[vid]) return banSvcCache[vid];
    const it0 = banItemBy[vid] || {};
    const pid = it0.patient_id || banPidByVid[vid] || '';
    let pay = null;
    try {
      const lk = await banApi('/api/patient-registration/look-up-visit-info', 'POST', { patient_id: pid }, 'HC');
      const v = (lk.Data || []).find((x) => String(x.patient_visit_id) === vid);
      if (v) pay = v.closure_date_time || null;
    } catch (e) {}
    const grp = await banSearchPay('/api/cpoe-placer-order-group/search', { page: 1, pageSize: 0, patient_visit_id: vid, patient_id: pid, pharmacy_flag: false }, pay);
    const names = [];
    for (const g of (Array.isArray(grp.Data) ? grp.Data : [])) {
      const o = await banSearchPay('/api/cpoe-placer-order/search', { cpoe_placer_order_group_id: g.cpoe_placer_order_group_id, patient_visit_id: vid, to_date: null, page: 1, pageSize: 0 }, pay);
      (Array.isArray(o.Data) ? o.Data : []).forEach((x) => { const n = x.item_name || x.service_name || ''; if (n) names.push(String(n)); });
    }
    return (banSvcCache[vid] = names);
  }
  const banConf = (def, key) => { try { const v = JSON.parse(hlxStoreGet(key) || 'null'); return v == null ? def : v; } catch (e) { return def; } };
  const banDoneMap = () => banConf({}, BAN_DONE_KEY);
  function banMarkDone(vid) { const m = banDoneMap(); m[vid] = Date.now(); hlxStoreSet(BAN_DONE_KEY, JSON.stringify(m)); }

  document.addEventListener('click', (ev) => {
    try {
      const b = ev.target && ev.target.closest && ev.target.closest('.modal-footer button');
      if (!b || !/Lưu/.test(b.textContent || '')) return;
      const ti = b.closest('.modal-content') && b.closest('.modal-content').querySelector('.modal-title');
      if (!ti || !/Bệnh án ngoại trú/i.test(ti.textContent || '')) return;
      const vid = banLast.visitId;
      if (vid) setTimeout(() => banMarkDone(vid), 1500);
    } catch (e) {}
  }, true);

  function banIcdMatch(code, pats) {
    const c = String(code || '').trim().toUpperCase();
    return pats.some((p0) => {
      const p = String(p0 || '').trim().toUpperCase();
      if (!p) return false;
      const m = /^(.+?)\.?X$/.exec(p);
      if (m) return new RegExp('^' + m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\.\\d+$').test(c);
      return c === p;
    });
  }
  async function banAnalyze(vid) {
    if (banCache[vid] && !banCache[vid].err) return banCache[vid];
    const md = await banApi('/api/medical-record/get-medical-data/' + vid, 'GET', null, 'HC');
    const med = banJson(md.Data) || {};
    let icds = String(med.icd_codes || '').split(/[;,\s]+/).map((x) => x.trim()).filter(Boolean);
    if (!icds.length) {
      try {
        const it0 = banItemBy[vid] || {};
        let pay0 = null, exam0 = it0.actual_visit_date_time || null;
        try {
          const lk0 = await banApi('/api/patient-registration/look-up-visit-info', 'POST', { patient_id: it0.patient_id || '' }, 'HC');
          const v0 = (lk0.Data || []).find((x) => String(x.patient_visit_id) === vid);
          if (v0) { pay0 = v0.closure_date_time || null; exam0 = v0.actual_visit_date_time || exam0; }
        } catch (e) {}
        const pj = await banApi('/api/medical-examination/get-patient-problem', 'POST', { patient_id: it0.patient_id || '', patient_visit_id: vid, examination_date: exam0, payment_date_time: pay0, get_previous_visit_flag: false }, 'HC');
        const pr = banJson(pj.Data) || {};
        const txt = String(pr.icd_checkout || pr.icd_free_text || '');
        const m = txt.match(/\(([A-Za-z]\d{2}(?:\.\d+)?)\)/g) || [];
        icds = m.map((x) => x.replace(/[()]/g, ''));
        if (!icds.length && Array.isArray(pr.list_json_icd)) icds = pr.list_json_icd.map((x) => x.icd_code).filter(Boolean);
      } catch (e) {}
    }
    if (!icds.length) return { icds, empty: true, dbg: 'chẩn đoán: ' + (typeof pr0 !== 'undefined' ? '' : '') + 'hồ sơ: ' + (md.MessageCode || '-') + '/' + String(md.Data == null ? 'null' : md.Data).slice(0, 50) };
    return (banCache[vid] = { icds });
  }
  function banDateCandidates(dsel, sample) {
    const [y, m, d] = dsel.split('-').map(Number);
    const p2 = (n) => String(n).padStart(2, '0');
    const mk = (end) => ({ h: end ? 23 : 0, mi: end ? 59 : 0, s: end ? 59 : 0, ms: end ? 999 : 0 });
    const local = (end, withMs) => { const t = mk(end); return y + '-' + p2(m) + '-' + p2(d) + 'T' + p2(t.h) + ':' + p2(t.mi) + ':' + p2(t.s) + (withMs ? '.' + String(t.ms).padStart(3, '0') : ''); };
    const utc = (end) => { const t = mk(end); return new Date(y, m - 1, d, t.h, t.mi, t.s, t.ms).toISOString(); };
    const off = (end) => { const o = -new Date(y, m - 1, d).getTimezoneOffset(); const sg = o >= 0 ? '+' : '-'; return local(end, false) + sg + p2(Math.floor(Math.abs(o) / 60)) + ':' + p2(Math.abs(o) % 60); };
    const vn = (end) => { const t = mk(end); return p2(d) + '/' + p2(m) + '/' + y + ' ' + p2(t.h) + ':' + p2(t.mi) + ':' + p2(t.s); };
    const fromSample = (end) => {
      const sm = String(sample || '');
      if (/Z$/.test(sm)) return utc(end);
      if (/[+-]\d\d:\d\d$/.test(sm)) return off(end);
      if (/^\d{2}\/\d{2}\/\d{4}/.test(sm)) return vn(end);
      if (/^\d{4}-\d\d-\d\dT/.test(sm)) return local(end, /\./.test(sm));
      if (/^\d{4}-\d\d-\d\d$/.test(sm)) return y + '-' + p2(m) + '-' + p2(d);
      return '';
    };
    const out = [], seen = {};
    [fromSample, (e) => local(e, false), utc, off, vn].forEach((f) => {
      const fr = f(false), to = f(true);
      if (!fr || !to || seen[fr + '|' + to]) return;
      seen[fr + '|' + to] = 1;
      out.push({ fr, to });
    });
    return out;
  }
  async function banFetchList(dsel) {
    const t = banListReq.data;
    if (!t || !dsel) return { items: [], tried: 0 };
    const cands = banDateCandidates(dsel, t.fr_created_date_time);
    let lastErr = null, okOnce = false;
    for (const c of cands) {
      try {
        const base = JSON.parse(JSON.stringify(t));
        base.fr_created_date_time = c.fr;
        base.to_created_date_time = c.to;
        base.pageSize = 100;
        let all = [], page = 1, pc = 1;
        do {
          base.page = page;
          const r = await banApi('/api/processing-queue/search', 'POST', banListReq.str ? JSON.stringify(base) : base, 'HC');
          const arr = banJson(r.Data !== undefined ? r.Data : r.data);
          if (Array.isArray(arr)) all = all.concat(arr);
          pc = Number(r.PageCount) || 1;
          page++;
        } while (page <= pc && page < 20);
        okOnce = true;
        if (all.length) return { items: all, tried: cands.length };
      } catch (e) { lastErr = e; }
    }
    if (!okOnce && lastErr) throw lastErr;
    return { items: [], tried: cands.length };
  }
  async function banPool(ids, n, fn, onStep) {
    let i = 0, done = 0;
    await Promise.all(Array.from({ length: n }, async () => {
      while (i < ids.length) { const k = ids[i++]; try { await fn(k); } catch (e) { banCache[k] = { err: e.message }; } onStep(++done); }
    }));
  }
  const banFirst = (o, keys) => { for (const k of keys) { if (o[k] != null && o[k] !== '') return String(o[k]); } return ''; };

  function banOpenPatient(row) {
    const panel = document.getElementById('hlx-ban-panel');
    const rows = Array.from(document.querySelectorAll('tr')).filter((tr) => !(panel && panel.contains(tr)) && hlxIsVisible(tr) && tr.querySelectorAll('td').length >= 3);
    let tr = null;
    for (const w of [row.code, row.pcode, row.name]) {
      if (!w) continue;
      tr = rows.find((r) => baNorm(r.textContent).indexOf(w) >= 0);
      if (tr) break;
    }
    if (!tr) return false;
    const td = tr.querySelector('td:nth-child(2)') || tr.querySelector('td');
    try { tr.scrollIntoView({ block: 'center' }); } catch (e) {}
    const fire = (t, type, extra) => t.dispatchEvent(new MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, view: window }, extra || {})));
    [tr, td].forEach((t) => {
      ['mousedown', 'mouseup', 'click'].forEach((ty) => fire(t, ty, { detail: 1 }));
      fire(t, 'dblclick', { detail: 2 });
    });
    return true;
  }

  function banPageDateInputs() {
    const f = document.querySelector('p-calendar[formcontrolname="fr_created_date_time"] input');
    const t = document.querySelector('p-calendar[formcontrolname="to_created_date_time"] input');
    return f && t ? { f, t } : null;
  }
  function banSetInput(el, val) {
    try { el.focus(); el.select(); document.execCommand('insertText', false, val); } catch (e) {}
    if (el.value !== val) {
      try { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, val); } catch (e) { el.value = val; }
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
    try { el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, which: 27, bubbles: true })); } catch (e) {}
    try { el.blur(); } catch (e) {}
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }
  const banSyncWhy = { s: '', empty: false };
  const banDKeys = ['examination_date', 'actual_visit_date_time', 'visit_date_time', 'created_date_time', 'report_date_time'];
  function banCurListDate() {
    const c = banLists.cur;
    return c && c.items && c.items.length ? banFirst(c.items[0], banDKeys).slice(0, 10) : '';
  }
  async function banSyncPageDate(dsel) {
    banSyncWhy.s = '';
    banSyncWhy.empty = false;
    if (!dsel) return false;
    const inp = banPageDateInputs();
    if (!inp) { banSyncWhy.s = 'không thấy ô "Ngày tạo từ/đến" trên trang'; return false; }
    const [y, m, d] = dsel.split('-');
    const fr = d + '/' + m + '/' + y + ' 00:00';
    const to = d + '/' + m + '/' + y + ' 23:59';
    if (inp.f.value === fr && inp.t.value === to && banCurListDate() === dsel) return true;
    const t0 = Date.now();
    const prevFr = /(\d{2})\/(\d{2})\/(\d{4})/.exec(inp.f.value || '');
    const later = prevFr ? (prevFr[3] + prevFr[2] + prevFr[1]) < (y + m + d) : false;
    if (later) { banSetInput(inp.t, to); await new Promise((r) => setTimeout(r, 150)); banSetInput(inp.f, fr); }
    else { banSetInput(inp.f, fr); await new Promise((r) => setTimeout(r, 150)); banSetInput(inp.t, to); }
    await new Promise((r) => setTimeout(r, 450));
    const cur = banPageDateInputs() || inp;
    if (cur.f.value !== fr || cur.t.value !== to) { banSyncWhy.s = 'trang không nhận ngày (ô đang là ' + cur.f.value + ' → ' + cur.t.value + ')'; return false; }
    const btn = findExamSearchButton();
    if (!btn) { banSyncWhy.s = 'không thấy nút Tìm kiếm'; return false; }
    btn.click();
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 250));
      if (banLists.cur && banLists.cur.at >= t0 && banCurListDate() === dsel) return true;
      if (banSearchRes.at >= t0 && banSearchRes.n === 0) { banSyncWhy.empty = true; banSyncWhy.s = 'không có bệnh nhân'; return false; }
    }
    banSyncWhy.s = 'đã chọn ngày và bấm Tìm kiếm nhưng chưa thấy danh sách về (có thể ngày này không có bệnh nhân)';
    return false;
  }

  function banMd5(str) {
    const b = unescape(encodeURIComponent(str));
    const rl = (x, c) => (x << c) | (x >>> (32 - c));
    const K = [], S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
    for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
    const n = b.length, w = [];
    for (let i = 0; i < n; i++) w[i >> 2] = (w[i >> 2] || 0) | (b.charCodeAt(i) << ((i % 4) * 8));
    w[n >> 2] = (w[n >> 2] || 0) | (0x80 << ((n % 4) * 8));
    const len = (((n + 8) >> 6) + 1) * 16;
    for (let i = 0; i < len; i++) if (w[i] === undefined) w[i] = 0;
    w[len - 2] = (n * 8) >>> 0; w[len - 1] = Math.floor((n * 8) / 4294967296);
    let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
    for (let o = 0; o < len; o += 16) {
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16) { F = (B & C) | (~B & D); g = i; }
        else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
        else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
        else { F = C ^ (B | ~D); g = (7 * i) % 16; }
        const t = D; D = C; C = B;
        B = (B + rl((A + F + K[i] + w[o + g]) | 0, S[(i >> 4) * 4 + (i % 4)])) | 0;
        A = t;
      }
      a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
    }
    return [a0, b0, c0, d0].map((x) => { let s = ''; for (let i = 0; i < 4; i++) s += ('0' + ((x >>> (i * 8)) & 255).toString(16)).slice(-2); return s; }).join('');
  }
  function banXhr(method, url, body, bin) {
    return new Promise((resolve, reject) => {
      if (!banHdr.Authorization && !banHdr.authorization) { reject(new Error('Chưa lấy được phiên đăng nhập: hãy thao tác 1 lần trên HIS rồi thử lại')); return; }
      const x = new (banPage().XMLHttpRequest)();
      x.__hlxOwn = true;
      x.open(method, url, true);
      Object.keys(banHdr).forEach((k) => { if (!/^content-length$/i.test(k) && k !== '__pkSeen' && !(bin && /^content-type$/i.test(k))) { try { x.setRequestHeader(k, banHdr[k]); } catch (e) {} } });
      if (!bin && !Object.keys(banHdr).some((k) => /^content-type$/i.test(k))) x.setRequestHeader('Content-Type', 'application/json');
      if (bin) x.responseType = 'arraybuffer';
      x.timeout = 120000;
      x.onload = () => { if (x.status !== 200) { reject(new Error('HTTP ' + x.status)); return; } if (bin) resolve(x.response); else { const r = banJson(x.responseText); r ? resolve(r) : reject(new Error('Phản hồi không hợp lệ')); } };
      x.onerror = x.ontimeout = () => reject(new Error('Lỗi mạng'));
      x.send(body == null ? null : JSON.stringify(body));
    });
  }
  const banPrintApi = (url, body) => banXhr('POST', url, body, false);
  async function banPdfBytes(path) {
    const p = String(path || '').replace(/\\/g, '/').replace(/^\/+/, '');
    const bases = [];
    const seenNames = banPdfSeen.slice();
    try { performance.getEntriesByType('resource').forEach((e) => { if (/\.pdf|\/upload\//i.test(e.name) && seenNames.indexOf(e.name) < 0) seenNames.push(e.name); }); } catch (e) {}
    seenNames.forEach((n) => { const m = /^(.*?)upload\/(?:docx|specifies|laboratory|opd|ipd)\//i.exec(n); if (m && bases.indexOf(m[1]) < 0) bases.unshift(m[1]); });
    ['/', '/api/', '/file/', '/files/', '/api/file/', '/api/files/', '/api/download/'].forEach((b) => { if (bases.indexOf(b) < 0) bases.push(b); });
    let err; const tried = [];
    for (const b of bases) {
      const u = b + p; tried.push(u);
      try {
        const res = await fetch(u, { credentials: 'include', cache: 'no-store' });
        if (res.ok) { const buf = await res.arrayBuffer(); if (buf.byteLength > 100) return buf; }
        err = new Error('HTTP ' + res.status);
      } catch (e) { err = e; }
      try { const buf = await banXhr('GET', u, null, true); if (buf && buf.byteLength > 100) { return buf; } } catch (e) { err = e; }
    }
    throw new Error('Không tải được PDF (' + (err ? err.message : '?') + '). Hãy in tay 1 tờ bất kỳ (xem bản in trên web) rồi bấm lại để script học đường dẫn file. Địa chỉ PDF trang đã mở: ' + (seenNames.slice(-3).join(' | ') || 'chưa thấy') + '. Đã thử ' + tried.length + ' đường dẫn.');
  }
  const banIsoLocal = (dt) => dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0') + 'T' + String(dt.getHours()).padStart(2, '0') + ':' + String(dt.getMinutes()).padStart(2, '0') + ':' + String(dt.getSeconds()).padStart(2, '0');
  const BAN_PAPER_KEY = 'hlx_ban_paper_v1';
  const banPdfSeen = [];
  try {
    performance.setResourceTimingBufferSize(1000);
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (/\.pdf|\/upload\//i.test(e.name) && banPdfSeen.indexOf(e.name) < 0) { banPdfSeen.push(e.name); if (banPdfSeen.length > 30) banPdfSeen.shift(); } })).observe({ type: 'resource', buffered: true });
  } catch (e) {}
  const banSignerCache = { s: null };

  async function banApiS(url, method, data, module) {
    let r = await banApi(url, method, data, module);
    if (r && (r.Data === null || r.Data === undefined) && !r.MessageCode && data && typeof data === 'object') r = await banApi(url, method, JSON.stringify(data), module);
    return r;
  }
  const BAN_REC_SKELETON = [{"content":null,"content_detail":null,"type":"lb","control_id":"","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"icd-selector-multi","control_id":"icd_1","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"radio","control_id":"rd_22","count_options":2,"col_name":"","options":["1.Y tế","2.Tự đến"],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"lb","control_id":"","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"textarea","control_id":"ta_5","count_options":0,"col_name":"","options":[],"rows":3,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"textbox","control_id":"tb_6","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"textarea","control_id":"ta_9","count_options":0,"col_name":"","options":[],"rows":3,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"icd-selector-multi","control_id":"icd_2","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"lb","control_id":"","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"textbox","control_id":"start_dt","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":true,"not_time":true,"extra_data":""},{"content":null,"content_detail":null,"type":"textbox","control_id":"end_dt","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":true,"not_time":true,"extra_data":""},{"content":null,"content_detail":null,"type":"lb","control_id":"","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"textarea","control_id":"ta_10_2","count_options":0,"col_name":"","options":[],"rows":5,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"textarea","control_id":"ta_10_3","count_options":0,"col_name":"","options":[],"rows":3,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"lb","control_id":"","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"icd-selector-multi","control_id":"icd_3","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"icd-selector-multi","control_id":"icd_9","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"textarea","control_id":"ta_10_5","count_options":0,"col_name":"","options":[],"rows":4,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"textarea","control_id":"ta_10_6","count_options":0,"col_name":"","options":[],"rows":3,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"textarea","control_id":"ta_10_7","count_options":0,"col_name":"","options":[],"rows":3,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"textbox","control_id":"slxq","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"textbox","control_id":"slct","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"textbox","control_id":"slsa","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"textbox","control_id":"slxn","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"textbox","control_id":"tb106","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"textbox","control_id":"slk","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""},{"content":null,"content_detail":null,"type":"textbox","control_id":"tb108","count_options":0,"col_name":"","options":[],"rows":-1,"is_datetime":false,"not_time":false,"extra_data":""}];
  const banGuid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
  async function banLabSummary(sub, pay) {
    const labs = sub.filter((x) => x.item_type === 'LAB' && x.id);
    if (!labs.length) return '';
    const rs = await banApi('/api/lab-service-request/lab-work-order-join-2', 'POST', { lab_work_order_ids: labs.map((x) => x.id).join(','), completed_flag: true, payment_date_time: pay ? pay.slice(0, 19) : null, verify_flag: true }, 'HC');
    const arr = banJson(rs.Data) || [];
    const seen = {}; const out = [];
    (Array.isArray(arr) ? arr : []).forEach((x) => {
      const nm = String(x.item_name || '').replace(/\s*\[[^\]]*\]\s*/g, ' ').replace(/^\d+\.\s*/, '').trim();
      const val = x.value != null && x.value !== '' ? x.value : x.result_value;
      if (!nm || val == null || val === '' || seen[nm]) return; seen[nm] = 1;
      const flag = x.high_flag ? ' (tăng)' : (x.low_flag ? ' (giảm)' : '');
      out.push(nm + ': ' + val + (x.uom_ref_name ? ' ' + x.uom_ref_name : '') + flag);
    });
    return out.join('; ');
  }
  function banDomProg() {
    try { const t = Array.from(document.querySelectorAll('textarea[formcontrolname=progression]')).map((e) => (e.value || '').trim()).find(Boolean); return t || ''; } catch (e) { return ''; }
  }
  async function banSaveRecord(ctx, labText) {
    const { vid, prob, med, drugs } = ctx;
    let codes, names;
    if (med && med.icd_codes) { codes = String(med.icd_codes).split(';').map((x) => x.trim()).filter(Boolean); names = String(med.icd_names || '').split(';').map((x) => x.trim()); }
    else if (prob && Array.isArray(prob.list_json_icd) && prob.list_json_icd.length) { codes = prob.list_json_icd.map((x) => x.icd_code).filter(Boolean); names = prob.list_json_icd.map((x) => x.icd_name || ''); }
    else throw new Error('không đọc được mã bệnh (ICD) của lượt khám để lập bệnh án');
    if (!codes.length) throw new Error('lượt khám chưa có mã bệnh (ICD)');
    const cg = (prob.list_json_icd && prob.list_json_icd[0] && prob.list_json_icd[0].caregiver_id) || ctx.signer.person_id || '';
    const cs = (prob.list_json_icd && prob.list_json_icd[0] && prob.list_json_icd[0].clinical_specialty_rid) || '';
    const mk = (i) => ({ class_name: 'icd_' + banGuid(), icd_code: codes[i], icd_name: names[i] || '', origin_icd_name: names[i] || '', caregiver_id: cg, clinical_specialty_rid: cs, icd_name_l: names[i] || '', icd_gender: null, icd_from_age: null, icd_to_age: null });
    const blank = () => ({ class_name: 'icd_' + banGuid(), icd_code: null, icd_name: '', origin_icd_name: '', caregiver_id: cg, clinical_specialty_rid: cs });
    const pad = (list) => { const o = list.slice(); while (o.length < 5) o.push(blank()); return o; };
    const all = codes.map((c, i) => mk(i));
    const val = {
      rd_22: parseInt((med || {}).visit_source, 10) || 1,
      start_dt: ctx.visitDate || null, end_dt: ctx.visitDate || null,
      ta_5: (med || {}).all_body || 'Bệnh tỉnh, tiếp xúc tốt, da niêm hồng\nHạch ngoại vi không sờ chạm',
      tb_6: 'Tim đều; Phổi không rale; Bụng mềm',
      ta_9: drugs.map(banShortDrug).concat(ctx.svc || []).join('; ') || null,
      ta_10_2: (banLast.visitId === ctx.vid ? banDomProg() : '') || prob.progression || prob.symptom || (med || {}).pathological_process || (med || {}).symptom || banDomProg() || null,
      ta_10_3: labText || null,
      ta_10_5: (med || {}).treatments || 'Nội khoa',
      ta_10_6: (med || {}).treatment_result_name || 'Đỡ giảm',
      ta_10_7: (med || {}).recommendation || 'Toa về, tái khám theo hẹn',
      icd_2: pad(all), icd_3: pad(all.slice(0, 1)), icd_9: pad(all.slice(1))
    };
    const ctl = BAN_REC_SKELETON.map((c) => { const o = Object.assign({}, c); if (c.control_id && Object.prototype.hasOwnProperty.call(val, c.control_id)) o.content = val[c.control_id]; return o; });
    const r = await banApiS('/api/medical-record/update', 'POST', { patient_visit_id: vid, cpoe_placer_order_id: null, objectjson_medical_record: ctl }, 'HC');
    ctx.recText = val.ta_10_2 || '';
    try { ctx.recSig = banMd5(JSON.stringify([val.rd_22, val.start_dt, val.ta_5, val.tb_6, val.ta_9, val.ta_10_2, val.ta_10_3, val.ta_10_5, val.ta_10_6, val.ta_10_7, codes, names])); } catch (e) { ctx.recSig = ''; }
    if (!r || r.Data !== true) throw new Error('HIS không lưu được bệnh án (' + JSON.stringify(r).slice(0, 160) + ')');
  }

  async function banSaveTreatment(ctx, say) {
    const { vid, pid, pay, v, prob, signer, orders, drugs } = ctx;
    const med = ctx.med || {};
    const mc = String(med.icd_codes || '').split(';').map((x) => x.trim()).filter(Boolean), mn = String(med.icd_names || '').split(';').map((x) => x.trim());
    const medDx = mc.map((c, i) => '(' + c + ')' + (mn[i] ? ' ' + mn[i] : '')).join('; ');
    const dx = String(prob.icd_checkout || medDx || prob.icd_free_text || v.icd_free_text || '').trim();
    const prog = String((banLast.visitId === ctx.vid ? banDomProg() : '') || prob.progression || (med || {}).pathological_process || prob.symptom || (med || {}).symptom || v.symptom || banDomProg() || '').trim();
    const lines = [];
    const ords = orders.length ? orders : String(med.lab || '').split(';').map((x) => x.trim()).filter(Boolean);
    if (ords.length) lines.push('Cận lâm sàng: ' + ords.join('; '));
    drugs.forEach((d) => lines.push('- ' + d));
    const tx = lines.join('\n').trim();
    const miss = [];
    if (!dx) miss.push('chẩn đoán'); if (!prog) miss.push('diễn biến'); if (!tx) miss.push('y lệnh (chỉ định CLS/thuốc)');
    if (miss.length) throw new Error('Thiếu ' + miss.join(', ') + ' nên không lưu tờ điều trị [chẩn đoán/diễn biến: ' + (Object.keys(prob).length ? 'có dữ liệu khám' : 'không đọc được dữ liệu khám') + ', hồ sơ: ' + (Object.keys(med).length ? 'có' : 'rỗng') + ', mã BN: ' + String(pid || '').slice(0, 8) + ', giờ đóng hồ sơ: ' + (pay || 'chưa có') + ', lượt khám: ' + (v.visit_code ? 'thấy' : 'không thấy') + ', CLS: ' + orders.length + ', thuốc: ' + drugs.length + ']');
    const t0 = ctx.nowIso;
    const base = {
      treatment_date_time: t0, xml_treatment_date_time: t0,
      created_by: signer.employee_name || prob.print_name_l || '', creator_id: signer.person_id || '',
      signature_path: signer.signature_file_path || '',
      icd_free_text: dx, progression: prog, treatment: '|' + tx,
      objectjson_clinic_and_specify_phcn: [], patient_visit_id: vid, patient_id: pid
    };
    say('Đang lưu tờ điều trị...');
    const sr = await banApi('/api/patient-treatment/search', 'POST', { patient_visit_id: vid, patient_id: pid, fr_treatment_date_time: '', to_treatment_date_time: '', chronic_flag: true, payment_date_time: pay || null, page: 1, pageSize: 0 }, 'HC');
    const exs = (sr.Data || []).filter((x) => x.patient_treatment_id).sort((p, q) => String(p.treatment_date_time).localeCompare(String(q.treatment_date_time)));
    const guid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
    const saveOne = async (bs, ex) => {
      let tid;
      if (ex) {
        tid = ex.patient_treatment_id;
        await banApiS('/api/patient-treatment/update', 'POST', Object.assign({ patient_treatment_id: tid, copy_yhct_sur_report_flag: false }, bs, { treatment_date_time: ex.treatment_date_time || bs.treatment_date_time, xml_treatment_date_time: ex.treatment_date_time || bs.treatment_date_time }), 'HC');
      } else {
        const cr = await banApiS('/api/patient-treatment/create', 'POST', Object.assign({ patient_treatment_id: '00000000-0000-0000-0000-000000000000' }, bs, { emr_storage_sign_id: guid() }), 'HC');
        tid = cr.Data && cr.Data.patient_treatment_id;
        if (!tid) { const s2 = await banApi('/api/patient-treatment/search', 'POST', { patient_visit_id: vid, patient_id: pid, fr_treatment_date_time: '', to_treatment_date_time: '', chronic_flag: true, payment_date_time: pay || null, page: 1, pageSize: 0 }, 'HC'); const l2 = (s2.Data || []).filter((x) => x.patient_treatment_id && !exs.some((e) => e.patient_treatment_id === x.patient_treatment_id)); tid = (l2[0] || {}).patient_treatment_id; }
        if (!tid) throw new Error('Không tạo được tờ điều trị (HIS trả: ' + JSON.stringify(cr).slice(0, 220) + '; người lập: ' + (bs.creator_id ? 'có' : 'THIẾU') + ', chữ ký: ' + (bs.signature_path ? 'có' : 'THIẾU') + ')');
        await banApiS('/api/patient-treatment/update', 'POST', Object.assign({ patient_treatment_id: tid, copy_yhct_sur_report_flag: false }, bs), 'HC');
      }
      return tid;
    };
    const tid1 = await saveOne(base, exs[0]);
    const t1 = new Date(Date.now() + 60000);
    const t2 = banIsoLocal(t1);
    const base2 = Object.assign({}, base, { treatment_date_time: t2, xml_treatment_date_time: t2, progression: 'Bệnh tỉnh, sinh hiệu ổn', treatment: '|Toa về' });
    let tid2 = null;
    try { tid2 = await saveOne(base2, exs[1]); } catch (e) { ctx.fail2 = e.message; }
    const outs = [];
    for (const t of [tid1, tid2]) {
      if (!t) continue;
      const pr = await banPrintApi('/api/report-print/treatment-ipd-print', { patient_visit_id: vid, only_print_first_consumable: false, patient_treatment_ids: t, merge_flag: false, payment_date_time: pay || null, dose_4_times_a_day_flag: true });
      if (pr.Data) outs.push(pr.Data);
    }
    return outs;
  }

  function banDrawBant(PL, fnt, pg) {
    const t = 'BANT', sz = 13, w = fnt.widthOfTextAtSize(t, sz);
    pg.drawRectangle({ x: 24, y: 18, width: w + 12, height: sz + 8, borderColor: PL.rgb(0, 0, 0), borderWidth: 1 });
    pg.drawText(t, { x: 30, y: 23, size: sz, font: fnt, color: PL.rgb(0, 0, 0) });
  }
  const banStampMap = {}, banStampDone = {};
  const banDomIcds = () => { const out = []; try { document.querySelectorAll('.icd-selector-custom .ng-value').forEach((e) => { const t = (e.textContent || '').replace(/\s+/g, ' ').trim(); if (/^[A-Za-z]\d{2}(\.\w+)?$/.test(t)) out.push(t); }); } catch (e) {} return out; };
  async function banEligNow(vid) {
    try {
      if (String(banLast.visitId || '') === String(vid)) {
        const dc = banDomIcds();
        if (dc.length) { const ex = banConf([], BAN_ICD_KEY); const pats = BAN_ICD_DEF.concat(Array.isArray(ex) ? ex : []); if (dc.some((c) => banIcdMatch(c, pats))) return true; }
      }
    } catch (e) {}
    return await banVisitEligible(vid);
  }
  function banToast(msg) {
    return;
    try {
      let t = document.getElementById('hlx-bant-toast');
      if (!t) { t = document.createElement('div'); t.id = 'hlx-bant-toast'; t.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483647;background:#111;color:#fff;font:12px sans-serif;padding:6px 10px;border-radius:6px;max-width:420px;opacity:.92'; (document.body || document.documentElement).appendChild(t); }
      t.textContent = msg; clearTimeout(t.__t); t.__t = setTimeout(() => { try { t.remove(); } catch (e) {} }, 9000);
    } catch (e) {}
  }
  try {
    new PerformanceObserver((l) => l.getEntries().forEach((e) => {
      const k = String(e.name || '').split('#')[0].split('?')[0].split('/').pop();
      if (banStampMap[k] && !banStampDone[k]) setTimeout(() => { if (!banStampDone[k]) banToast('BANT: trang tải PDF bằng "' + e.initiatorType + '" ' + String(e.name).slice(-60) + ' – chưa dán được (' + (banStampDone[k + '#why'] || 'chưa chặn') + ')'); }, 1500);
    })).observe({ type: 'resource', buffered: false });
  } catch (e) {}
  async function banStampBytes(buf) {
    if (!/^\/his\/medical-examination\/?$/.test(location.pathname)) return buf;
    const PL = typeof PDFLib !== 'undefined' ? PDFLib : null;
    if (!PL) throw new Error('no pdf-lib');
    const doc = await PL.PDFDocument.load(buf, { ignoreEncryption: true });
    const fnt = await doc.embedFont(PL.StandardFonts.TimesRomanBold);
    doc.getPages().forEach((pg) => banDrawBant(PL, fnt, pg));
    return await doc.save();
  }
  async function banVisitEligible(vid) {
    let extra = banConf([], BAN_ICD_KEY);
    const pats = BAN_ICD_DEF.concat(Array.isArray(extra) ? extra : []);
    let a = banCache[vid];
    if (!a || !a.icds) { try { a = await banAnalyze(vid); } catch (e) { a = null; } }
    if (a && (a.icds || []).some((c) => banIcdMatch(c, pats))) return true;
    try { return banSvcMatch(await banSvcNames(vid), banSvcKws()).length > 0; } catch (e) { return false; }
  }
  (function () {
    try {
      const P = banPage();
      const XP = P.XMLHttpRequest.prototype;
      const oOpen = XP.open, oSend = XP.send;
      const keyOf = (u) => { let k = String(u || '').split('#')[0].split('?')[0].split(/[\\/]/).pop(); try { k = decodeURIComponent(k); } catch (e) {} return k; };
      XP.open = function (m, u) { try { this.__su = { m: String(m || '').toUpperCase(), u: String(u || '') }; } catch (e) {} return oOpen.apply(this, arguments); };
      XP.send = function (body) {
        const self = this, args = arguments;
        try {
          const su = this.__su;
          if (su && !this.__hlxOwn) {
            if (/report-print\/expense-account-print/.test(su.u)) {
              let vid = ''; try { vid = String(JSON.parse(body).patient_visit_id || ''); } catch (e) {}
              this.addEventListener('load', () => { try { const r = JSON.parse(this.responseText); if (r && typeof r.Data === 'string' && /\.pdf/i.test(r.Data) && vid && /^\/his\/medical-examination\/?$/.test(location.pathname)) { banStampMap[keyOf(r.Data)] = vid; banToast('BANT: đã thấy lệnh in bảng kê, chờ trang tải PDF...'); } } catch (e) {} });
            } else if (su.m === 'GET' && banStampMap[keyOf(su.u)]) {
              const vid = banStampMap[keyOf(su.u)];
              (async () => {
                try {
                  if (!(await banEligNow(vid))) { banStampDone[keyOf(su.u) + '#why'] = 'không khớp mã ICD'; throw new Error('skip'); }
                  const rs = await fetch(su.u, { credentials: 'include' });
                  if (!rs.ok) throw new Error('http');
                  const out = await banStampBytes(await rs.arrayBuffer());
                  const rt = self.responseType;
                  const val = rt === 'arraybuffer' ? out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) : rt === 'blob' ? new Blob([out], { type: 'application/pdf' }) : null;
                  if (val === null) throw new Error('type');
                  const def = (k, v) => Object.defineProperty(self, k, { configurable: true, get: () => v });
                  def('readyState', 4); def('status', 200); def('statusText', 'OK'); def('response', val); def('responseURL', su.u);
                  banStampDone[keyOf(su.u)] = 1; banToast('BANT: đã dán vào bảng kê');
                  self.dispatchEvent(new Event('readystatechange')); self.dispatchEvent(new Event('load')); self.dispatchEvent(new Event('loadend'));
                } catch (e) { banStampDone[keyOf(su.u) + '#why'] = String(e && e.message || e); try { oSend.apply(self, args); } catch (e2) {} }
              })();
              return;
            }
          }
        } catch (e) {}
        return oSend.apply(this, arguments);
      };
      const stampUrl = async (u) => {
        const k = keyOf(u), vid = banStampMap[k];
        if (!vid) return null;
        try {
          if (!(await banEligNow(vid))) { banStampDone[k + '#why'] = 'không khớp mã ICD'; return null; }
          const rs = await fetch(u, { credentials: 'include' });
          if (!rs.ok) { return null; }
          const nb = await banStampBytes(await rs.arrayBuffer()); banStampDone[k] = 1; banToast('BANT: đã dán vào bảng kê');
          return URL.createObjectURL(new Blob([nb], { type: 'application/pdf' }));
        } catch (e) { return null; }
      };
      [['HTMLIFrameElement', 'src'], ['HTMLEmbedElement', 'src'], ['HTMLObjectElement', 'data']].forEach(([cn, prop]) => {
        try {
          const proto = P[cn].prototype, d = Object.getOwnPropertyDescriptor(proto, prop);
          if (!d || !d.set) return;
          Object.defineProperty(proto, prop, { configurable: true, get: d.get, set: function (v) {
            const el = this;
            if (typeof v === 'string' && banStampMap[keyOf(v)]) { stampUrl(v).then((nu) => { if (!nu) el.__hlxSkip = v; d.set.call(el, nu || v); }).catch(() => { el.__hlxSkip = v; d.set.call(el, v); }); return; }
            d.set.call(el, v);
          } });
          const oSet = proto.setAttribute;
        } catch (e) {}
      });
      try {
        const EP = P.Element.prototype, oSA = EP.setAttribute;
        EP.setAttribute = function (k, v) {
          const el = this;
          if (/^(src|data)$/i.test(k) && /^(IFRAME|EMBED|OBJECT)$/.test(el.tagName) && typeof v === 'string' && banStampMap[keyOf(v)]) {
            stampUrl(v).then((nu) => { if (!nu) el.__hlxSkip = v; oSA.call(el, k, nu || v); }).catch(() => { el.__hlxSkip = v; oSA.call(el, k, v); }); return;
          }
          return oSA.apply(this, arguments);
        };
        const oWO = P.open;
        P.open = function (u) { const a = arguments; try { if (typeof u === 'string' && banStampMap[keyOf(u)]) { const w = oWO.call(P, 'about:blank', a[1], a[2]); stampUrl(u).then((nu) => { w.location.href = nu || u; }).catch(() => { w.location.href = u; }); return w; } } catch (e) {} return oWO.apply(P, a); };
      } catch (e) {}
      try {
        const pend = new WeakSet();
        P.document.addEventListener('load', (ev) => { if (pend.has(ev.target)) { ev.stopImmediatePropagation(); } }, true);
        const prep = (n) => {
          try {
            if (!n || n.tagName !== 'IFRAME') return;
            const src = n.getAttribute('src');
            if (!src || !banStampMap[keyOf(src)] || n.__hlxSkip === src) return;
            pend.add(n); n.removeAttribute('src');
            stampUrl(src).then((nu) => { pend.delete(n); if (!nu) n.__hlxSkip = src; n.setAttribute('src', nu || src); }).catch(() => { pend.delete(n); n.__hlxSkip = src; n.setAttribute('src', src); });
          } catch (e) {}
        };
        const watch = (n) => {
          try {
            if (!n || n.nodeType !== 1) return;
            const list = n.tagName === 'IFRAME' ? [n] : Array.from(n.querySelectorAll ? n.querySelectorAll('iframe') : []);
            list.forEach((f) => {
              const src = f.getAttribute('src');
              if (!src || pend.has(f) || !banStampMap[keyOf(src)] || f.__hlxSkip === src) return;
              pend.add(f); f.setAttribute('src', 'about:blank');
              stampUrl(src).then((nu) => { pend.delete(f); if (!nu) f.__hlxSkip = src; f.setAttribute('src', nu || src); }).catch(() => { pend.delete(f); f.__hlxSkip = src; f.setAttribute('src', src); });
            });
          } catch (e) {}
        };
        const startMO = () => {
          const root = P.document.documentElement;
          if (!root) { setTimeout(startMO, 20); return; }
          new P.MutationObserver((ms) => ms.forEach((m) => { if (m.type === 'attributes') watch(m.target); else m.addedNodes.forEach(watch); })).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
        };
        startMO();
        const NP = P.Node.prototype, oAC = NP.appendChild, oIB = NP.insertBefore;
        NP.appendChild = function (n) { prep(n); return oAC.apply(this, arguments); };
        NP.insertBefore = function (n) { prep(n); return oIB.apply(this, arguments); };
        const EPp = P.Element.prototype, oAp = EPp.append;
        EPp.append = function () { Array.prototype.forEach.call(arguments, prep); return oAp.apply(this, arguments); };
      } catch (e) {}
      const oFetch = P.fetch && P.fetch.bind(P);
      if (oFetch) P.fetch = async function (input, init) {
        try {
          const u = typeof input === 'string' ? input : (input && input.url) || '';
          const vid = banStampMap[keyOf(u)];
          if (vid && (!init || !init.method || /GET/i.test(init.method)) && await banEligNow(vid)) {
            const rs = await oFetch(input, init);
            if (rs.ok) { const out = await banStampBytes(await rs.arrayBuffer()); banStampDone[keyOf(u)] = 1; banToast('BANT: đã dán vào bảng kê'); return new Response(out, { status: 200, headers: { 'Content-Type': 'application/pdf' } }); }
            return rs;
          }
        } catch (e) {}
        return oFetch(input, init);
      };
    } catch (e) {}
  })();

  const BAN_STEPS = [['open', 'Mở bệnh nhân và lưu thông tin khám'], ['read', 'Đọc dữ liệu (chỉ định, thuốc, đơn, kết quả)'], ['rec', 'Cập nhật bệnh án ngoại trú (thuốc, tóm tắt CLS)'], ['pkvv', 'Phiếu khám bệnh vào viện'], ['pkbn', 'Phiếu khám bệnh ngoại trú'], ['ba', 'In bệnh án ngoại trú'], ['tdt', 'Tờ điều trị (diễn biến + toa về)'], ['cd', 'Phiếu chỉ định'], ['kq', 'Kết quả xét nghiệm'], ['bk', 'Bảng kê'], ['dt', 'Đơn thuốc'], ['merge', 'Ghép các tờ thành 1 file PDF'], ['print', 'Mở hộp thoại in']];
  function banProgress(title) {
    const old = document.getElementById('hlx-prog'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'hlx-prog';
    box.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);min-width:420px;max-width:92vw;z-index:2147483000;background:#fff;color:#0f172a;border:1px solid #9fb6cd;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.25);font:13px/1.45 sans-serif;width:380px;padding:10px 12px';
    box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b>In bệnh án: ' + String(title || '').replace(/</g, '&lt;') + '</b><button type="button" id="hlx-prog-x" style="border:0;background:none;font-size:16px;cursor:pointer">✕</button></div><div id="hlx-prog-l"></div><div id="hlx-prog-n" style="margin-top:6px;font-size:12px;color:#475569"></div>';
    document.body.appendChild(box);
    box.querySelector('#hlx-prog-x').onclick = () => box.remove();
    const st = {}; let cur = null;
    const ICON = { wait: '○', run: '▶', ok: '✔', err: '⚠', skip: '—' }, COL = { wait: '#94a3b8', run: '#2563eb', ok: '#166534', err: '#b45309', skip: '#94a3b8' };
    const draw = () => {
      const l = box.querySelector('#hlx-prog-l'); if (!l) return;
      l.innerHTML = BAN_STEPS.map(([id, nm], n) => { const x = st[id] || { s: 'wait', t: '' }; return '<div style="display:flex;gap:6px;color:' + COL[x.s] + (x.s === 'run' ? ';font-weight:700' : '') + '"><span style="width:18px">' + (n + 1) + '.</span><span style="width:16px">' + ICON[x.s] + '</span><span style="flex:1">' + nm + (x.t ? ' <i style="font-weight:400">– ' + String(x.t).replace(/</g, '&lt;') + '</i>' : '') + '</span></div>'; }).join('');
    };
    const set = (id, s, t) => { st[id] = { s, t: t || '' }; draw(); };
    const go = (id, t) => { if (cur && cur !== id && st[cur] && st[cur].s === 'run') st[cur].s = 'ok'; cur = id; set(id, 'run', t); };
    const fromSay = (m) => {
      const t = String(m || '');
      const map = [[/lưu thông tin khám|mở bệnh nhân/i, 'open'], [/đọc thông tin|đọc chỉ định/i, 'read'], [/cập nhật bệnh án/i, 'rec'], [/phiếu khám bệnh vào viện/i, 'pkvv'], [/phiếu khám bệnh ngoại trú/i, 'pkbn'], [/in bệnh án/i, 'ba'], [/tờ điều trị/i, 'tdt'], [/phiếu chỉ định/i, 'cd'], [/kết quả xét nghiệm/i, 'kq'], [/bảng kê/i, 'bk'], [/đơn thuốc/i, 'dt'], [/tải pdf|ghép/i, 'merge']];
      const f = map.find((x) => x[0].test(t)); if (f) go(f[1], t.length > 60 ? '' : '');
      const n = box.querySelector('#hlx-prog-n'); if (n) n.textContent = t;
    };
    draw();
    return { set, go, fromSay, note: (t) => { const n = box.querySelector('#hlx-prog-n'); if (n) n.textContent = t; }, st, box };
  }
  let banRowBusy = false;
  function banRowButtons() {
    try {
      document.querySelectorAll('table tbody tr.cur-pointer').forEach((tr) => {
        if (tr.__hlxBtn) return;
        const ix = tr.querySelector('div[class*="index_"]');
        const m = ix && /index_([0-9a-f-]{36})/i.exec(ix.className);
        if (!m) return;
        const td = tr.querySelector('td[pltablecolumncell="full_name"]');
        if (!td) return;
        const bh = (tr.querySelector('td[pltablecolumncell="MODULE.HIS.health_insurance_id"]') || {}).textContent || '';
        if (!/[A-Za-z]{2}\d{6,}/.test(bh.replace(/\s+/g, ''))) return;
        const dg = (tr.querySelector('td[pltablecolumncell="MODULE.HIS.diagnose"]') || {}).textContent || '';
        const codesIn = (dg.match(/\(([A-Za-z]\d{2}(?:\.\d+)?)\)/g) || []).map((x) => x.slice(1, -1));
        let ex = banConf([], BAN_ICD_KEY); const pats = BAN_ICD_DEF.concat(Array.isArray(ex) ? ex : []);
        if (!codesIn.some((c) => banIcdMatch(c, pats))) {
          const q0 = banQueueMap[m[1]]; const v0 = q0 && String(q0.patient_visit_id || '');
          if (!(v0 && banSvcCache[v0] && banSvcMatch(banSvcCache[v0], banSvcKws()).length)) return;
        }
        tr.__hlxBtn = 1;
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = '🖨'; b.title = 'In bệnh án ngoại trú (bộ giấy tờ) cho bệnh nhân này';
        b.style.cssText = 'float:right;margin-left:6px;border:1px solid #9fb6cd;border-radius:6px;background:#eef4fa;padding:0 5px;font-size:12px;cursor:pointer;color:#0f172a';
        const goRow = async (mode) => {
          if (banRowBusy) return;
          const it = banQueueMap[m[1]];
          if (!it || !it.patient_visit_id) { b.textContent = '⚠'; setTimeout(() => { b.textContent = '🖨'; }, 2500); return; }
          banRowBusy = true; b.disabled = true;
          const P = mode === 'ba' ? { go() {}, set() {}, fromSay() {}, note() {}, st: {}, box: null } : banProgress(it.full_name || it.visit_code || '');
          const say = (t) => { b.textContent = '⏳'; b.title = String(t); P.fromSay(t); };
          try {
            const vid = String(it.patient_visit_id);
            P.go('open', 'đang mở...'); say('mở bệnh nhân');
            const wasOpen = banLast.visitId === vid;
            if (!wasOpen) {
              tr.click();
              for (let i = 0; i < 100 && banLast.visitId !== vid; i++) await new Promise((r) => setTimeout(r, 100));
              const formReady = () => { try { return !!(banDomProg() || Array.from(document.querySelectorAll('textarea[formcontrolname="symptom"]')).some((e) => (e.value || '').trim())); } catch (e) { return false; } };
              for (let i = 0; i < 15 && !formReady(); i++) await new Promise((r) => setTimeout(r, 100));
            }
            const rowDone = /Hoàn thành/.test(tr.textContent || '');
            if (!(mode === 'ba' && rowDone)) {
              say('lưu thông tin khám bệnh');
              const sv = Array.from(document.querySelectorAll('button')).find((x) => /^\s*Lưu lại\s*$/.test(x.textContent || '') && !x.disabled && !x.closest('.modal,.p-dialog,.modal-dialog'));
              if (sv) { try { sv.click(); } catch (e) {} await new Promise((r) => setTimeout(r, 3000)); }
            }
            let po = {}; try { po = JSON.parse(localStorage.getItem(BAN_PAPER_KEY) || '{}'); } catch (e) {}
            const opt = { group: true, twoUp: false, fillRec: mode === 'ba' ? true : po.fill !== false, kinds: mode === 'ba' ? ['Bệnh án ngoại trú'] : null };
            const res = await banPrintBundle({ vid, pid: banPidByVid[vid] || it.patient_id || '', name: it.full_name, code: it.visit_code }, say, opt);
            const cnt = (re) => res.pdfs.filter((x) => re.test(x.name)).length;
            const failOf = (re) => res.fails.find((x) => re.test(x));
            [['rec', /^Cập nhật bệnh án/, null], ['pkvv', /^Phiếu khám bệnh vào viện/, /^Phiếu khám bệnh vào viện/], ['pkbn', /^Phiếu khám bệnh ngoại trú/, /^Phiếu khám bệnh ngoại trú/], ['ba', /^Bệnh án ngoại trú/, /^Bệnh án ngoại trú/], ['tdt', /^Tờ điều trị/, /^Tờ điều trị/], ['cd', /^Phiếu chỉ định/, /^Phiếu chỉ định/], ['kq', /^Kết quả/, /^Kết quả/], ['bk', /^Bảng kê/, /^Bảng kê/], ['dt', /^Đơn thuốc/, /^Đơn thuốc/]].forEach(([id, re, fr]) => {
              const f = failOf(id === 'rec' ? /^Cập nhật bệnh án/ : fr), n = id === 'rec' ? (f ? 0 : 1) : cnt(re);
              if (f) P.set(id, 'err', f.slice(0, 80)); else if (n) P.set(id, 'ok', id === 'rec' ? '' : n + ' tờ'); else P.set(id, 'skip', 'không có');
            });
            try { const PK = 'hlx_ban_printed_v1', pm = JSON.parse(localStorage.getItem(PK) || '{}'), nw = new Date().toLocaleString('vi-VN'); res.pdfs.forEach((x) => { (pm[vid] = pm[vid] || {})[x.name] = nw; }); localStorage.setItem(PK, JSON.stringify(pm)); } catch (e) {}
            P.go('merge', '');
            const mg = await banMergePdfs(res.pdfs, (t) => { say(t); }, opt);
            P.set('merge', 'ok', mg.pages + ' trang (A4 ' + mg.nA4 + ', A5 ' + mg.nA5 + ')');
            (mg.warn || []).forEach((w) => res.fails.push(w));
            P.go('print', '');
            await banPrintBlob(mg.blob);
            P.set('print', 'ok', 'đã mở hộp thoại in');
            P.note((res.fails.concat(res.notes || [])).filter((x) => !/^\[đọc được/.test(x)).join(' • '));
            if (mode === 'ba' && res.fails.length) setTimeout(() => { try { alert('In BANT - có vấn đề:\n\n' + res.fails.join('\n')); } catch (e) {} }, 1500);
            b.textContent = res.fails.length ? '⚠' : '✔';
            b.title = (res.fails.concat(res.notes || [])).join('\n') || b.title;
          } catch (e) { b.textContent = '⚠'; b.title = String(e.message || e); P.note('Lỗi: ' + String(e.message || e)); const rr = Object.keys(P.st).find((k) => P.st[k].s === 'run'); if (rr) P.set(rr, 'err', 'lỗi'); }
          banRowBusy = false; b.disabled = false;
          setTimeout(() => { if (!banRowBusy) b.textContent = '🖨'; }, 30000);
        };
        b.addEventListener('click', (ev) => {
          ev.stopPropagation(); ev.preventDefault();
          if (banRowBusy) return;
          const old = document.getElementById('hlx-ban-menu'); if (old) { old.remove(); return; }
          const mn = document.createElement('div'); mn.id = 'hlx-ban-menu';
          const rc = b.getBoundingClientRect();
          mn.style.cssText = 'position:fixed;z-index:2147483646;left:' + Math.max(4, rc.right - 190) + 'px;top:' + (rc.bottom + 3) + 'px;background:#fff;border:1px solid #94a3b8;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.3);padding:4px;font:13px Arial;width:190px';
          [['all', '🖨 In cả bộ'], ['ba', '📄 Chỉ in BANT']].forEach(([md, lb]) => {
            const x = document.createElement('div'); x.textContent = lb;
            x.style.cssText = 'padding:6px 8px;cursor:pointer;border-radius:6px';
            x.onmouseenter = () => { x.style.background = '#eef2ff'; }; x.onmouseleave = () => { x.style.background = ''; };
            x.onclick = (e2) => { e2.stopPropagation(); mn.remove(); goRow(md); };
            mn.appendChild(x);
          });
          document.body.appendChild(mn);
          const cl = (e3) => { if (!mn.contains(e3.target)) { mn.remove(); document.removeEventListener('mousedown', cl, true); } };
          setTimeout(() => document.addEventListener('mousedown', cl, true), 0);
        });
        td.appendChild(b);
      });
    } catch (e) {}
  }
  setInterval(banRowButtons, 1200);

  (function () {
    const ID = 'hlx-bant-btn'; let busy = false, elig = { vid: '', ok: false, pend: false };
    try {
      const st = document.createElement('style');
      st.textContent = '@keyframes hlxBantBlink{0%,49%{background:#fff;color:#1d4ed8;border-color:#38bdf8;box-shadow:0 0 6px #38bdf8,0 0 14px #0ea5e9}50%,100%{background:#1d4ed8;color:#fff;border-color:#7dd3fc;box-shadow:0 0 8px #7dd3fc,0 0 18px #38bdf8,0 0 30px #0284c7}}#' + ID + '{background:linear-gradient(#2563eb,#1d4ed8);color:#fff;border:1px solid #1e3a8a;border-radius:4px;font-weight:700;font-size:13px;line-height:1.2;padding:5px 12px;margin-right:6px;opacity:1;cursor:pointer;box-shadow:0 2px 6px rgba(29,78,216,.55);text-shadow:none}#' + ID + ':hover{background:linear-gradient(#3b82f6,#2563eb);border-color:#7dd3fc;box-shadow:0 0 4px #fff,0 0 10px #38bdf8,0 0 20px #0ea5e9,0 0 32px #0284c7;transition:box-shadow .15s}#' + ID + '.hlx-blink{animation:hlxBantBlink 1s steps(1,end) infinite}';
      (document.head || document.documentElement).appendChild(st);
    } catch (e) {}
    const printedBant = (vid) => { try { const m = JSON.parse(localStorage.getItem('hlx_ban_printed_v1') || '{}'); return !!(m[vid] && m[vid]['Bệnh án ngoại trú']); } catch (e) { return false; } };
    async function run(b, withTdt) {
      if (busy) return;
      const vid = String(banLast.visitId || '');
      if (!vid) return;
      busy = true; b.disabled = true; b.classList.remove('hlx-blink');
      const old = b.innerHTML; b.textContent = '⏳ Đang in BANT...';
      const say = (t) => { b.title = String(t); };
      try {
        const it = (banLists.cur && banLists.cur.items.find((x) => String(x.patient_visit_id) === vid)) || Object.values(banQueueMap || {}).find((x) => x && String(x.patient_visit_id) === vid) || {};
        const r = { vid, pid: banPidByVid[vid] || it.patient_id || '', name: it.full_name || '', code: it.visit_code || '' };
        let po = {}; try { po = JSON.parse(localStorage.getItem(BAN_PAPER_KEY) || '{}'); } catch (e) {}
        const res = await banPrintBundle(r, say, { fillRec: true, kinds: withTdt ? ['Bệnh án ngoại trú', 'Tờ điều trị'] : ['Bệnh án ngoại trú'] });
        if (!res.pdfs.length) throw new Error(res.fails.join(' | ') || 'không có bệnh án');
        const mg = await banMergePdfs(res.pdfs, say, { group: true, twoUp: false });
        const pjr = banPrintBlob(mg.blob);
        const bad = res.fails.concat((res.notes || []).filter((x) => !/^\[đọc được/.test(x)), mg.warn || []);
        if (bad.length) setTimeout(() => { try { alert('In BANT - có vấn đề (vui lòng chụp màn hình gửi lại):\n\n' + bad.join('\n')); } catch (e) {} }, 1500);
        await pjr;
        try { const PK = 'hlx_ban_printed_v1', pm = JSON.parse(localStorage.getItem(PK) || '{}'); (pm[vid] = pm[vid] || {})['Bệnh án ngoại trú'] = new Date().toLocaleString('vi-VN'); localStorage.setItem(PK, JSON.stringify(pm)); } catch (e) {}
        b.innerHTML = old;
      } catch (e) { b.textContent = '⚠ BANT lỗi'; b.title = String(e.message || e); setTimeout(() => { b.innerHTML = old; }, 4000); }
      busy = false; b.disabled = false;
    }
    const domIcds = () => {
      const out = [];
      document.querySelectorAll('.icd-selector-custom .ng-value').forEach((e) => { const t = (e.textContent || '').replace(/\s+/g, ' ').trim(); if (/^[A-Za-z]\d{2}(\.\w+)?$/.test(t)) out.push(t); });
      return out;
    };
    const asked = {}, icdMem = {}, blinkT = {}; let armed = 0;
    try {
      document.addEventListener('click', (e) => {
        const bt = e.target && e.target.closest && e.target.closest('button,a'); if (!bt) return;
        const tx = (bt.textContent || '').replace(/\s+/g, ' ');
        if (/In nhanh BK toa về|Hoàn thành khám/.test(tx)) { armed = Date.now() + 180000; const v = String(banLast.visitId || ''); if (v) { asked[v] = 0; blinkT[v] = Date.now() + 20000; } }
      }, true);
    } catch (e) {}
    function promptBant(b, vid) {
      if (!vid || asked[vid] || (printedBant(vid) && Date.now() > armed) || document.getElementById('hlx-bant-pop')) return;
      asked[vid] = 1;
      const it = (banLists.cur && banLists.cur.items.find((x) => String(x.patient_visit_id) === vid)) || Object.values(banQueueMap || {}).find((x) => x && String(x.patient_visit_id) === vid) || {};
      let name = it.full_name || '', dob = it.date_of_birth ? String(it.date_of_birth).slice(0, 10).split('-').reverse().join('/') : '';
      if (!dob) { const m = /NS:\s*(\d{2}\/\d{2}\/\d{4})/.exec(document.body.innerText || ''); if (m) dob = m[1]; }
      if (!name) { const h = Array.from(document.querySelectorAll('div,span,b,strong,h1,h2,h3')).find((e) => e.children.length < 3 && /NS:\s*\d{2}\/\d{2}\/\d{4}/.test(e.textContent || '') && (e.textContent || '').length < 120); if (h) name = (h.textContent.replace(/\s+/g, ' ').match(/([A-ZÀ-Ỹ][A-ZÀ-Ỹ ]{4,})/) || [])[1] || ''; }
      const icds = (domIcds().length ? domIcds() : (icdMem[vid] || (banCache[vid] || {}).icds || [])).join(', ');
      const ov = document.createElement('div'); ov.id = 'hlx-bant-pop';
      ov.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;font:14px Arial';
      const bx = document.createElement('div');
      bx.style.cssText = 'background:#fff;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.4);padding:18px 22px;max-width:520px;width:90vw;color:#0f172a';
      const esc2 = (x) => String(x == null ? '' : x).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
      bx.innerHTML = '<div style="font-size:16px;font-weight:700;color:#1d4ed8;margin-bottom:8px">📄 Bệnh nhân thuộc đối tượng làm BANT</div>' +
        '<div style="line-height:1.7">Bệnh nhân: <b>' + esc2(name) + '</b>, năm sinh: <b>' + esc2(dob) + '</b><br>với chẩn đoán: <b>' + esc2(icds) + '</b>,<br>thuộc đối tượng cần làm bệnh án ngoại trú (BANT). Vui lòng bấm OK để tạo bảng in BANT nhanh.</div>' +
        '<div style="margin-top:8px;padding:6px 10px;background:#fef3c7;border-radius:6px;color:#92400e"><b>Chú ý:</b> sử dụng giấy A4 trước khi in.</div>' +
        '<div style="margin-top:14px;text-align:right"><button type="button" id="hlx-bant-no" style="border:1px solid #94a3b8;border-radius:6px;background:#f1f5f9;padding:6px 18px;cursor:pointer;margin-right:8px">THOÁT</button><button type="button" id="hlx-bant-ok" style="border:0;border-radius:6px;background:#1d4ed8;color:#fff;padding:6px 22px;cursor:pointer;font-weight:700">OK</button></div>';
      ov.appendChild(bx); document.body.appendChild(ov);
      bx.querySelector('#hlx-bant-no').onclick = () => ov.remove();
      bx.querySelector('#hlx-bant-ok').onclick = () => { ov.remove(); run(b, false); };
    }
    setInterval(() => {
      try {
        let out = null;
        for (const x of document.querySelectorAll('button,a')) {
          if (x.id === ID || x.offsetParent === null || x.closest('.modal,.p-dialog,#hlx-ban-panel')) continue;
          if (/^\s*(In bảng kê lại|In nhanh BK toa về)\s*$/.test(x.textContent.replace(/\s+/g, ' '))) { out = x; break; }
        }
        try { document.documentElement.dataset.hlxBant = JSON.stringify({ anchor: !!out, vid: banLast.visitId || '', elig: elig.ok, pend: elig.pend, err: elig.err || '' }); } catch (e) {}
        let b = document.getElementById(ID);
        const show = (() => {
          if (!out || !out.isConnected) return false;
          let hasRx = false; try { hasRx = out.dataset.hasEntries === '1' || getRxTabBadgeCount() > 0 || collectRxPrintEntries().length > 0; } catch (e) {}
          if (!hasRx) return false;
          const vid = String(banLast.visitId || ''); if (!vid) return false;
          if (elig.vid !== vid || (!elig.ok && !elig.pend && Date.now() - (elig.t || 0) > 4000)) { elig = { vid, ok: false, pend: true, t: Date.now() }; banVisitEligible(vid).then((ok) => { if (elig.vid === vid) { elig.ok = !!ok; elig.pend = false; elig.t = Date.now(); } }).catch((e) => { elig.pend = false; elig.err = String(e && e.message || e); elig.t = Date.now(); }); }
          const dc0 = domIcds(); if (dc0.length) icdMem[vid] = dc0;
          const dc = dc0.length ? dc0 : (icdMem[vid] || []);
          if (dc.length) { let ex = banConf([], BAN_ICD_KEY); const pats = BAN_ICD_DEF.concat(Array.isArray(ex) ? ex : []); if (dc.some((c) => banIcdMatch(c, pats))) return true; }
          if (false) {
            try { let ex = banConf([], BAN_ICD_KEY); const pats = BAN_ICD_DEF.concat(Array.isArray(ex) ? ex : []); const tx = (document.body.innerText || '').slice(0, 20000); const cs = (tx.match(/\(([A-Za-z]\d{2}(?:\.\d+)?)\)/g) || []).map((x) => x.slice(1, -1)); if (cs.some((c) => banIcdMatch(c, pats))) return true; } catch (e) {}
          }
          return elig.ok;
        })();
        if (!show) { if (b && !busy) b.remove(); return; }
        if (!b) {
          b = document.createElement('button'); b.type = 'button'; b.id = ID; b.className = '';
          b.innerHTML = '<i class="fa fa-print"></i> In BANT';
          b.addEventListener('click', (ev) => { ev.stopPropagation(); ev.preventDefault(); run(b, false); });
          out.parentNode.insertBefore(b, out);
        } else if (b.nextElementSibling !== out && out.parentNode) out.parentNode.insertBefore(b, out);
        if (!busy) {
          const vv = String(banLast.visitId || '');
          if (vv && !blinkT[vv] && !printedBant(vv)) blinkT[vv] = Date.now() + 20000;
          const left = vv && !printedBant(vv) ? Math.ceil(((blinkT[vv] || 0) - Date.now()) / 1000) : 0;
          b.classList.toggle('hlx-blink', left > 0);
          const lb = '<i class="fa fa-print"></i> In BANT' + (left > 0 ? ' · ' + left + 's' : '');
          if (b.dataset.lb !== lb) { b.dataset.lb = lb; b.innerHTML = lb; }
        }
      } catch (e) {}
    }, 1000);
  })();

  async function banScrapeRxTab() {
    let d = banScrapeRx();
    if (d.length) return d;
    const ph = document.querySelector('a[href="#pharmacy"]');
    if (ph) {
      try { ph.click(); } catch (e) {}
      for (let i = 0; i < 24 && !(d = banScrapeRx()).length; i++) await new Promise((r) => setTimeout(r, 250));
      try { const ex = document.querySelector('a[href="#examination"]'); if (ex && !hlxTabBlocked('#examination')) ex.click(); } catch (e) {}
      return d;
    }
    const cand = Array.from(document.querySelectorAll('[role=tab],.nav-tabs a,.nav-tabs li,.p-tabview-nav li,.p-tabview-nav a,li>a,a,button,span'));
    const isTab = (e) => /^\s*Đơn thuốc\s*$/i.test(e.textContent || '') && !e.closest('#hlx-ban-panel,.hlx-ban');
    const tab = cand.find(isTab);
    if (!tab) return [];
    const act = document.querySelector('.nav-tabs li.active a,.nav-tabs .active,[role=tab][aria-selected=true],.p-tabview-selected a');
    try { tab.click(); } catch (e) {}
    for (let i = 0; i < 20 && !(d = banScrapeRx()).length; i++) await new Promise((r) => setTimeout(r, 250));
    try { if (act && act !== tab) act.click(); } catch (e) {}
    return d;
  }
  function banFmtRxLine(name, note, totQty, totUnit) {
    const n = String(name || '').replace(/\s+/g, ' ').trim();
    const t = String(note || '').replace(/\s+/g, ' ').trim();
    const m = /^(.*?)\s*((?:Sáng|Trưa|Chiều|Tối)\s*:.*?)\s*-\s*Dùng trong\s*(\d+)\s*ngày\s*(.*)$/i.exec(t);
    if (m) {
      const route = [m[1], m[4]].map((x) => String(x || '').trim().replace(/^-+\s*|\s*-+$/g, '').trim()).filter(Boolean).join(' - ');
      let tot = String(totQty == null ? '' : totQty).replace(/\s+/g, '').replace(',', '.');
      let unit = String(totUnit || '').trim().toLowerCase();
      if (!(parseFloat(tot) > 0)) {
        tot = '';
        let sum = 0, u = '';
        const re = /(?:Sáng|Trưa|Chiều|Tối)\s*:\s*([\d.,/]+)\s*([^\s,\-:;]+)?/gi;
        let k;
        while ((k = re.exec(m[2]))) {
          const raw = k[1].replace(',', '.');
          const fr = raw.split('/');
          const v = fr.length === 2 ? parseFloat(fr[0]) / parseFloat(fr[1]) : parseFloat(raw);
          if (isFinite(v)) sum += v;
          if (!u && k[2]) u = k[2];
        }
        if (sum > 0 && u) { tot = String(Math.round(sum * parseInt(m[3], 10) * 100) / 100); unit = unit || u.toLowerCase(); }
      }
      if (tot) tot = String(Math.round(parseFloat(tot) * 100) / 100);
      return n + ': ' + m[2].trim() + ' - Dùng trong ' + m[3] + ' ngày' + (tot ? ' - Tổng ' + tot + (unit ? ' ' + unit : '') : '') + (route ? ' - ' + route : '');
    }
    return n + (t ? ': ' + t : '');
  }
  function banScrapeRxGrid() {
    let found = false;
    const out = [];
    try {
      document.querySelectorAll('table.his-rx-table').forEach((tb) => {
        if (tb.closest('#hlx-ban-panel,.hlx-ban')) return;
        const hr = tb.querySelector('thead tr');
        if (!hr) return;
        const ths = Array.from(hr.children).filter((c) => !c.classList.contains('hlx-days'));
        const idx = (nm) => ths.findIndex((th) => (th.textContent || '').replace(/\s+/g, ' ').trim() === nm);
        const iName = idx('Tên thuốc'), iNote = idx('Ghi chú'), iTot = idx('Tổng S.Lg'), iUnit = idx('Đơn vị');
        if (iName < 0 || iNote < 0) return;
        found = true;
        const val = (td) => { const i = td.querySelector('input,textarea'); return ((i ? i.value : td.textContent) || '').replace(/\s+/g, ' ').trim(); };
        tb.querySelectorAll('tbody tr').forEach((tr) => {
          const tds = Array.from(tr.children).filter((c) => !c.classList.contains('hlx-days'));
          if (tds.length <= Math.max(iName, iNote)) return;
          const name = val(tds[iName]);
          if (!name) return;
          out.push(banFmtRxLine(name, val(tds[iNote]), iTot >= 0 && tds[iTot] ? val(tds[iTot]) : '', iUnit >= 0 && tds[iUnit] ? val(tds[iUnit]) : ''));
        });
      });
    } catch (e) {}
    return found ? out : null;
  }
  async function banScrapeRxGridTab() {
    let g = banScrapeRxGrid();
    if (g && g.length) return g;
    const ph = document.querySelector('a[href="#pharmacy"]');
    if (!ph) return null;
    try { ph.click(); } catch (e) {}
    for (let i = 0; i < 12 && !((g = banScrapeRxGrid()) && g.length); i++) await new Promise((r) => setTimeout(r, 250));
    try { const ex = document.querySelector('a[href="#examination"]'); if (ex && !hlxTabBlocked('#examination')) ex.click(); } catch (e) {}
    return g;
  }
  function banShortDrug(t) {
    let x = String(t || '');
    for (let i = 0; i < 6 && /\([^()]*\)/.test(x); i++) x = x.replace(/\s*\([^()]*\)/g, '');
    return x.replace(/Dùng trong (\d+) ngày/g, '$1 ngày').replace(/\s+-\s+/g, ', ').replace(/\s+/g, ' ').trim();
  }
  function banScrapeRx() {
    const out = [];
    try {
      document.querySelectorAll('p-table table tbody tr').forEach((tr) => {
        const td = tr.children;
        if (td.length < 8 || !/padding-left:\s*25px/.test(td[0].getAttribute('style') || '')) return;
        const name = (td[0].textContent || '').replace(/\s+/g, ' ').trim();
        const note = (td[6].textContent || '').replace(/\s+/g, ' ').trim();
        if (name) out.push(name + (note ? ': ' + note : ''));
      });
    } catch (e) {}
    return out;
  }
  async function banSearchPay(url, body, pay) {
    let r = await banApi(url, 'POST', pay ? Object.assign({}, body, { payment_date_time: pay }) : body, 'HC');
    const empty = (x) => !x || x.Data == null || (Array.isArray(x.Data) && !x.Data.length);
    if (empty(r) && pay) r = await banApi(url, 'POST', body, 'HC');
    return r;
  }
  async function banPrintBundle(r, say, opt) {
    const vid = r.vid;
    const A = (u, d, m) => banApi(u, m || 'POST', d, 'HC');
    const fails = [];
    const pdfs = [];
    const ctx = { vid, pid: r.pid || '', nowIso: banIsoLocal(new Date()), orders: [], drugs: [] };
    say('Đang đọc thông tin lượt khám...');
    if (banPidByVid[vid]) ctx.pid = banPidByVid[vid];
    if (!ctx.pid) { const it = banLists.cur && banLists.cur.items.find((x) => String(x.patient_visit_id) === vid); ctx.pid = (it && it.patient_id) || ''; }
    if (!ctx.pid) throw new Error('Không xác định được bệnh nhân');
    const lk = await A('/api/patient-registration/look-up-visit-info', { patient_id: ctx.pid });
    const v = (lk.Data || []).find((x) => String(x.patient_visit_id) === vid) || {};
    const li = (banLists.cur && banLists.cur.items.find((x) => String(x.patient_visit_id) === vid)) || {};
    const pay = v.closure_date_time || li.report_date_time || li.closure_date_time || '';
    ctx.v = v; ctx.pay = pay;
    try { const md = await A('/api/medical-record/get-medical-data/' + vid, null, 'GET'); ctx.med = banJson(md.Data) || {}; } catch (e) { ctx.med = {}; }
    const payShort = pay ? pay.slice(0, 19) : null;
    let exDate = v.actual_visit_date_time || li.examination_date || li.actual_visit_date_time || null;
    if (!exDate) { const kk = Object.keys(li).find((k) => /(examination|actual_visit|visit_date|created_date|report_date)/i.test(k) && /^\d{4}-\d\d-\d\d/.test(String(li[k] || ''))); if (kk) exDate = li[kk]; }
    const pj = await A('/api/medical-examination/get-patient-problem', { patient_id: ctx.pid, patient_visit_id: vid, examination_date: exDate, payment_date_time: pay || null, get_previous_visit_flag: false });
    ctx.prob = banJson(pj.Data) || {};
    const sg = await banPrintApi('/api/report-print/emr-signature-template', { template_name: 'expense_health_insurance_v2', emr_job_type_rcds: 'BN,NLBK,KTVP', exclude_type_selected: 'KTVP', patient_visit_id: vid }).catch(() => ({}));
    const signers = Array.isArray(sg.Data) ? sg.Data : [];
    ctx.signer = signers.find((x) => x.emr_job_type_rcd === 'NLBK') || {};
    if (ctx.signer.person_id && ctx.signer.signature_file_path) banSignerCache.s = ctx.signer;
    else if (banSignerCache.s) ctx.signer = Object.assign({}, banSignerCache.s);
    else {
      for (const o of banLists.cur ? banLists.cur.items.slice(0, 40) : []) {
        const ov = String(o.patient_visit_id || '');
        if (!ov || ov === vid) continue;
        const g = await banPrintApi('/api/report-print/emr-signature-template', { template_name: 'expense_health_insurance_v2', emr_job_type_rcds: 'BN,NLBK,KTVP', exclude_type_selected: 'KTVP', patient_visit_id: ov }).catch(() => ({}));
        const sg2 = (Array.isArray(g.Data) ? g.Data : []).find((x) => x.emr_job_type_rcd === 'NLBK');
        if (sg2 && sg2.person_id && sg2.signature_file_path) { banSignerCache.s = sg2; ctx.signer = Object.assign({}, sg2); break; }
      }
    }
    if (!ctx.signer.person_id) ctx.signer.person_id = li.caregiver_id || '';
    if (!ctx.signer.employee_name) ctx.signer.employee_name = v.caregiver_name || li.caregiver_name || '';
    const doctor = v.caregiver_name || ctx.prob.print_name_l || ctx.signer.employee_name || '';

    say('Đang đọc chỉ định và đơn thuốc...');
    let sub = [];
    try {
      const n = new Date();
      const sr = await banSearchPay('/api/subclinical-result/search', { patient_id: ctx.pid, patient_visit_id: vid, frm_date: banIsoLocal(n), to_date: banIsoLocal(n), cpoe_placer_group_ids: '', cpoe_placer_group_codes: '', page: 1, pageSize: 0 }, pay);
      sub = Array.isArray(sr.Data) ? sr.Data : [];
    } catch (e) {}
    const cliIds = new Set(sub.filter((x) => x.item_type === 'CLI').map((x) => x.cpoe_placer_order_id));
    const grp = await banSearchPay('/api/cpoe-placer-order-group/search', { page: 1, pageSize: 0, patient_visit_id: vid, patient_id: ctx.pid, pharmacy_flag: false }, pay);
    const specGroups = [];
    const allSvcNames = [];
    const grpOrders = await Promise.all((grp.Data || []).map((g) => banSearchPay('/api/cpoe-placer-order/search', { cpoe_placer_order_group_id: g.cpoe_placer_order_group_id, patient_visit_id: vid, to_date: null, page: 1, pageSize: 0 }, pay)));
    for (let gi = 0; gi < (grp.Data || []).length; gi++) {
      const g = grp.Data[gi], o = grpOrders[gi];
      (o.Data || []).forEach((x) => { const n = x.item_name || x.service_name; if (n) allSvcNames.push(String(n)); });
      const cls = (o.Data || []).filter((x) => !cliIds.has(x.cpoe_placer_order_id));
      if (cls.length) { specGroups.push(g); cls.forEach((x) => { if (x.item_name && ctx.orders.indexOf(x.item_name) < 0) ctx.orders.push(x.item_name); }); }
    }
    banSvcCache[vid] = allSvcNames.slice();
    ctx.svc = Array.from(new Set(banSvcMatch(allSvcNames, banSvcKws())));
    const po = await A('/api/ph-prescription-order/search', { page: 1, pageSize: 0, creation_visit_id: vid });
    (po.Data || []).forEach((d) => { if (!d.item_name) return; const how = [d.additional_information_for_patient, d.ph_admin_route_name].filter(Boolean).join(' - '); const du = String(d.drug_usage || '').replace(/\s+/g, ' ').trim(); ctx.drugs.push(/(Sáng|Trưa|Chiều|Tối)\s*:/.test(du) ? banFmtRxLine(d.item_name, du) : banFmtRxLine(d.item_name, how)); });
    if (!ctx.drugs.length) { const dd = await banScrapeRxTab(); if (dd.length) { dd.forEach((x) => ctx.drugs.push(x)); ctx.rxDom = dd.length; } }
    if (banLast.visitId === vid) { try { const gd = await banScrapeRxGridTab(); if (gd && gd.length) { ctx.drugs.length = 0; gd.forEach((x) => ctx.drugs.push(x)); ctx.rxGrid = gd.length; } } catch (e) {} }
    { const cand = [v.actual_visit_date_time, li.examination_date, li.actual_visit_date_time, (banItemBy[vid] || {}).actual_visit_date_time, (banItemBy[vid] || {}).created_date_time, (ctx.prob || {}).created_date_time, (ctx.prob || {}).treatment_date_time, (banQueueMap && Object.values(banQueueMap).find((x) => x && String(x.patient_visit_id) === vid) || {}).actual_visit_date_time, ctx.nowIso]; ctx.visitDate = null; for (const c of cand) { const vd = String(c || '').slice(0, 10).split('-'); if (vd.length === 3 && /^\d{4}$/.test(vd[0])) { ctx.visitDate = vd[0] + '-' + vd[1] + '-' + vd[2] + 'T00:00:00'; break; } } }
    const needRx = !opt || !opt.kinds || opt.kinds.indexOf('Đơn thuốc') >= 0;
    const rxs = needRx ? await banSearchPay('/api/ph-prescription/search', { patient_visit_id: vid, patient_treatment_id: null, page: 1, pageSize: 0 }, pay) : { Data: [] };

    const want = (k) => !opt || !opt.kinds || opt.kinds.indexOf(k) >= 0;
    if (want('Phiếu khám bệnh vào viện')) try {
      say('Đang in phiếu khám bệnh vào viện...');
      const pk0 = banMd5(vid + '-PKVV');
      const p0 = { patient_visit_id: vid, chronic_flag: false, emr_print_preview_flag: true, api_print: '/api/report-print/medical-examination-ipd-print', private_key: pk0, document_key: 'PKVV', opd_flag: false, payment_date_time: null };
      const r0 = await banPrintApi('/api/report-print/medical-examination-ipd-print', { patient_visit_id: vid, opd_flag: false, private_key: pk0, document_key: 'PKVV', chronic_flag: false, payment_date_time: null, print_params_obj: JSON.stringify(p0), emr_document_created_flag: true });
      if (r0.Data) pdfs.push({ name: 'Phiếu khám bệnh vào viện', path: r0.Data }); else fails.push('Phiếu khám bệnh vào viện: HIS không trả file');
    } catch (e) { fails.push('Phiếu khám bệnh vào viện: ' + e.message); }
    if (want('Phiếu khám bệnh ngoại trú')) try {
      say('Đang in phiếu khám bệnh ngoại trú...');
      const r1 = await banPrintApi('/api/report-print/health-check-print', { patient_visit_id: vid, conclution_service_code: 'KL', cpoe_placer_order_id: null, clinical_specialty_rid: null, include_prescription_flag: true, tmp_report_path: 'medical_examination_opd', suffix: '' });
      if (r1.Data) pdfs.push({ name: 'Phiếu khám bệnh ngoại trú', path: r1.Data }); else fails.push('Phiếu khám bệnh ngoại trú: HIS không trả file');
    } catch (e) { fails.push('Phiếu khám bệnh ngoại trú: ' + e.message); }

    if (want('Bệnh án ngoại trú')) try {
      say('Đang cập nhật bệnh án ngoại trú (thuốc, tóm tắt CLS)...');
      if (opt.fillRec !== false) {
        try {
          const prob0 = ctx.prob; await banSaveRecord(ctx, await banLabSummary(sub, pay).catch(() => '')); ctx.recSaved = true;
          if (!ctx.recText) fails.push('Quá trình bệnh lý: không lấy được nội dung Bệnh sử (API và form đều trống)');
          try { const rb = await A('/api/medical-record/get-medical-data/' + vid, null, 'GET'); const m2 = banJson(rb.Data) || {}; if (ctx.recText && !m2.pathological_process) fails.push('Quá trình bệnh lý (mục III.1 của bệnh án): HIS không lấy từ ô Tổng kết; bệnh sử đã lưu: ' + (prob0 && prob0.progression ? 'có' : 'không') + ', hp_anamnesis: ' + (prob0 && prob0.hp_anamnesis ? 'có' : 'rỗng')); } catch (e) {}
        } catch (e) { fails.push('Cập nhật bệnh án: ' + e.message); }
      }
      say('Đang in bệnh án ngoại trú...');
      const pk0 = banMd5(vid + '-BANT-MT');
      let body = null;
      const st = await A('/api/emr-storage-sign/search', { private_key: pk0, patient_visit_id: vid }).catch(() => ({}));
      const pk = ((st.Data || [])[0] && ctx.recSig) ? banMd5(vid + '-BANT-MT-' + ctx.recSig) : pk0;
      const sp = banJson(((st.Data || [])[0] || {}).print_params_obj);
      let spc = 'NOI_OPD';
      try { const mi = await A('/api/medical-examination/get-medical-examination-info', { patient_visit_id: vid, patient_id: ctx.pid, payment_date_time: pay || null }); const sv = ((mi.Data || {}).list_objectjson_service || [])[0]; if (sv && sv.service_code) spc = sv.service_code + '_OPD'; } catch (e) {}
      const nm = ctx.prob.print_name_e || String(doctor).replace(/^BS\.\s*/i, '');
      const params = { clinical_specialty_code: (sp && sp.clinical_specialty_code) || spc, patient_visit_id: vid, cpoe_placer_order_id: null, created_by_user_name: nm, document_key: 'BANT-MT', private_key: pk, list_person_sign: '[]', status_date_time: ctx.nowIso, api_print: '/api/report-print/medical-record-print', emr_print_preview_flag: true };
      body = Object.assign({}, params, { emr_document_created_flag: true, print_params_obj: JSON.stringify(params) });
      delete body.api_print; delete body.emr_print_preview_flag;
      let pr = await banPrintApi('/api/report-print/medical-record-print', body);
      for (let k = 0; k < 3 && !(pr && pr.Data); k++) {
        say('HIS chưa trả file, thử lại lần ' + (k + 1) + '...');
        await new Promise((r) => setTimeout(r, 2000 + k * 1500));
        try { await banSaveRecord(ctx, await banLabSummary(sub, pay).catch(() => '')); } catch (e) {}
        body.status_date_time = banIsoLocal(new Date()); body.print_params_obj = JSON.stringify(Object.assign(JSON.parse(body.print_params_obj), { status_date_time: body.status_date_time }));
        pr = await banPrintApi('/api/report-print/medical-record-print', body);
      }
      if (pr && pr.Data) pdfs.push({ name: 'Bệnh án ngoại trú', path: pr.Data, prog: ctx.recText || String((banLast.visitId === vid ? banDomProg() : '') || (ctx.prob || {}).progression || (ctx.med || {}).pathological_process || (() => { try { return JSON.parse((ctx.prob || {}).diagnose_result || '{}').dbvv; } catch (e) { return ''; } })() || (ctx.prob || {}).symptom || (ctx.med || {}).symptom || (ctx.v || {}).symptom || '').trim() }); else fails.push('Bệnh án ngoại trú: HIS không trả file. Phản hồi: ' + JSON.stringify(pr || {}).slice(0, 300));
    } catch (e) { fails.push('Bệnh án ngoại trú: ' + e.message); }

    if (want('Tờ điều trị')) try { const ps = await banSaveTreatment(ctx, say); (ps || []).forEach((p, n) => pdfs.push({ name: 'Tờ điều trị', path: p })); if (ctx.fail2) fails.push('Tờ điều trị 2: ' + ctx.fail2); } catch (e) { fails.push('Tờ điều trị: ' + e.message); }

    for (const g of (want('Phiếu chỉ định') ? specGroups : [])) {
      try {
        say('Đang in phiếu chỉ định...');
        const pr = await banPrintApi('/api/report-print/specify-print', { patient_visit_id: vid, cpoe_placer_order_group_id: g.cpoe_placer_order_group_id, working_location: v.area_name || '', created_by_user_name: doctor, split_print_paper: true, split_print_paper_sub: true, suffix: '', no_price_print_flag: false, payment_date_time: pay || null, cpoe_placer_order_ids: '', area_config_id: g.originating_area_id });
        if (pr.Data) pdfs.push({ name: 'Phiếu chỉ định', path: pr.Data });
      } catch (e) { fails.push('Phiếu chỉ định: ' + e.message); }
    }

    const labs = sub.filter((x) => x.item_type === 'LAB' && x.id);
    if (labs.length && want('Kết quả xét nghiệm')) {
      try {
        say('Đang in kết quả xét nghiệm...');
        const pr = await banPrintApi('/api/report-print/laboratory-report-print', { legal_title: '', patient_visit_id: vid, lab_work_order_ids: labs.map((x) => x.id).join(','), accession_number: String(labs[0].accession_number || ''), emr_print_preview_flag: true, payment_date_time: payShort });
        if (pr.Data) pdfs.push({ name: 'Kết quả xét nghiệm', path: pr.Data });
      } catch (e) { fails.push('Xét nghiệm: ' + e.message); }
    }

    if (want('Bảng kê')) try {
      say('Đang in bảng kê...');
      const st = await A('/api/emr-storage-sign/search', { private_key: banMd5(vid + '-BKBH'), patient_visit_id: vid }).catch(() => ({}));
      let body = banJson(((st.Data || [])[0] || {}).print_params_obj);
      if (body) body.cli_room_print_flag = true;
      else {
        const pol = await A('/api/policy/get-patient-visit-policy', { patient_visit_id: vid, policy_name: '', get_all_flag: false, payment_date_time: pay || null });
        const lp = (Array.isArray(pol.Data) ? pol.Data : []).filter((x) => x.listjsonb_charge_detail && x.listjsonb_charge_detail.length);
        if (!lp.length) throw new Error('không có chính sách/chi phí để lập bảng kê');
        body = { suffix: '', api_print: '/api/report-print/expense-account-print', policy_id: null, print_mode: 1, document_key: 'BKBH', listjson_policy: lp, list_person_sign: JSON.stringify(signers), patient_visit_id: vid, payment_date_time: pay || null, patient_print_flag: false, payment_status_rcd: [], created_by_user_name: doctor, get_free_charge_flag: false, emr_print_preview_flag: true, cashier_print_check_flag: false, with_selling_medicine_flag: false, cli_room_print_flag: true, private_key: banMd5(vid + '-BKBH') };
      }
      const pr = await banPrintApi('/api/report-print/expense-account-print', body);
      if (pr.Data) pdfs.push({ name: 'Bảng kê', path: pr.Data });
    } catch (e) { fails.push('Bảng kê: ' + e.message); }

    for (const rx of (want('Đơn thuốc') ? (rxs.Data || []) : [])) {
      if (!rx.ph_prescription_id) continue;
      try {
        say('Đang in đơn thuốc...');
        const params = { patient_visit_id: vid, ph_prescription_id: rx.ph_prescription_id, prescription_split_flag: true, created_by_user_name: doctor, signature: null, print_uses_medicines_flag: false, from_date: null, to_date: null, counter: 0, all_flag: false, suffix: '', payment_date_time: pay || null, api_print: '/api/report-print/prescription-opd-print' };
        const pr = await banPrintApi('/api/report-print/prescription-opd-print', Object.assign({}, params, { print_params_obj: JSON.stringify(params), emr_print_preview_flag: false }));
        if (pr.Data) pdfs.push({ name: 'Đơn thuốc', path: pr.Data });
      } catch (e) { fails.push('Đơn thuốc: ' + e.message); }
    }

    const notes = [];
    if (!ctx.drugs.length) notes.push('không có thuốc đã kê');
    if (!specGroups.length) notes.push('không có phiếu chỉ định CLS');
    if (!labs.length) notes.push('chưa có kết quả xét nghiệm');
    if (needRx && !(rxs.Data || []).length) notes.push('không có đơn thuốc');
    notes.push('[đọc được: nhóm chỉ định ' + (grp.Data || []).length + ', thuốc ' + ctx.drugs.length + (ctx.rxGrid ? ' (từ bảng đơn thuốc đang mở)' : ctx.rxDom ? ' (từ giao diện)' : ' (từ API)') + ', đơn ' + (rxs.Data || []).length + ', KQ ' + sub.length + ', lượt khám ' + (v.visit_code ? 'thấy' : 'không thấy') + ', giờ đóng ' + (pay || 'chưa có') + ', pid ' + String(ctx.pid).slice(0, 8) + ', auth ' + (banHdr.Authorization ? 'có' : 'không') + ', pid-trang ' + (banPidByVid[vid] ? String(banPidByVid[vid]).slice(0, 8) : 'chưa học') + '; API: ' + banDiag.slice(-9).join(' | ') + ']');
    if (!pdfs.length) throw new Error('Không in được tờ nào. ' + fails.join(' | '));
    return { pdfs, fails, notes };
  }

async function banPdfLines(PL, page) {
  const ctx = page.doc.context, dec = (st) => { try { return PL.decodePDFRawStream(st).decode(); } catch (e) { return new Uint8Array(0); } };
  const res = page.node.Resources(); const fonts = {};
  const fd = res && res.lookupMaybe(PL.PDFName.of('Font'), PL.PDFDict);
  if (fd) for (const [k] of fd.entries()) {
    const f = fd.lookupMaybe(k, PL.PDFDict); if (!f) continue;
    const map = {}; let bl = 0; const tu = f.lookupMaybe(PL.PDFName.of('ToUnicode'), PL.PDFRawStream);
    if (tu) {
      const t = new TextDecoder('latin1').decode(dec(tu));
      const cs = /begincodespacerange\s*<([0-9a-fA-F]+)>/.exec(t); bl = cs ? cs[1].length / 2 : 0;
      const U = (h) => { let s = ''; for (let i = 0; i + 3 < h.length + 1; i += 4) s += String.fromCharCode(parseInt(h.substr(i, 4), 16)); return s; };
      let m; const rc = /beginbfchar([\s\S]*?)endbfchar/g;
      while ((m = rc.exec(t))) { const re = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g; let x; while ((x = re.exec(m[1]))) map[parseInt(x[1], 16)] = U(x[2]); }
      const rr = /beginbfrange([\s\S]*?)endbfrange/g;
      while ((m = rr.exec(t))) { const re = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<([0-9a-fA-F]+)>|\[([^\]]*)\])/g; let x; while ((x = re.exec(m[1]))) { const lo = parseInt(x[1], 16), hi = parseInt(x[2], 16); if (x[4]) { const b = U(x[4]); for (let c = lo; c <= hi; c++) map[c] = b.slice(0, -1) + String.fromCharCode(b.charCodeAt(b.length - 1) + c - lo); } else { const a = (x[5].match(/<([0-9a-fA-F]+)>/g) || []); for (let c = lo; c <= hi; c++) if (a[c - lo]) map[c] = U(a[c - lo].slice(1, -1)); } } }
    }
    fonts[k.decodeText ? k.decodeText() : String(k)] = { map, bl };
  }
  const c = page.node.Contents(); let parts = [];
  if (c instanceof PL.PDFRawStream) parts = [dec(c)]; else if (c && c.asArray) parts = c.asArray().map((r) => dec(ctx.lookup(r)));
  let len = 0; parts.forEach((p) => { len += p.length + 1; }); const buf = new Uint8Array(len); let o = 0; parts.forEach((p) => { buf.set(p, o); o += p.length; buf[o++] = 10; });
  const src = new TextDecoder('latin1').decode(buf);
  const tk = []; let i = 0; const n = src.length, ws = /[\s]/;
  while (i < n) {
    const ch = src[i];
    if (ws.test(ch)) { i++; continue; }
    if (ch === '%') { while (i < n && src[i] !== '\n' && src[i] !== '\r') i++; continue; }
    if (ch === '(') { let d = 1, s = ''; i++; while (i < n && d) { const x = src[i]; if (x === '\\') { const y = src[i + 1]; if (/[0-7]/.test(y)) { let o2 = ''; let k = 1; while (k <= 3 && /[0-7]/.test(src[i + k])) { o2 += src[i + k]; k++; } s += String.fromCharCode(parseInt(o2, 8)); i += k; continue; } const mp = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }; s += mp[y] !== undefined ? mp[y] : y; i += 2; continue; } if (x === '(') d++; else if (x === ')') { d--; if (!d) { i++; break; } } s += x; i++; } tk.push({ t: 's', v: s }); continue; }
    if (ch === '<' && src[i + 1] !== '<') { const e = src.indexOf('>', i); const h = src.slice(i + 1, e).replace(/\s/g, ''); let s = ''; for (let k = 0; k < h.length; k += 2) s += String.fromCharCode(parseInt(h.substr(k, 2).padEnd(2, '0'), 16)); tk.push({ t: 'h', v: s }); i = e + 1; continue; }
    if (ch === '[' || ch === ']') { tk.push({ t: ch }); i++; continue; }
    if (ch === '<' || ch === '>') { i += 2; continue; }
    if (ch === '/') { let j = i + 1; while (j < n && !/[\s\/\[\]<>()]/.test(src[j])) j++; tk.push({ t: 'n', v: src.slice(i + 1, j) }); i = j; continue; }
    let j = i; while (j < n && !/[\s\/\[\]<>()%]/.test(src[j])) j++; const w = src.slice(i, j); i = j;
    tk.push(/^[-+]?[0-9.]+$/.test(w) ? { t: 'd', v: parseFloat(w) } : { t: 'o', v: w });
  }
  const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
  let ctm = [1, 0, 0, 1, 0, 0]; const st = []; let tm = [1, 0, 0, 1, 0, 0], tl = [1, 0, 0, 1, 0, 0], font = null; const out = []; let cur = null; const st2 = [];
  const dtext = (s, hex) => { const f = font || { map: {}, bl: 0 }; const bl = f.bl || (hex ? 2 : 1); let r = ''; for (let k = 0; k < s.length; k += bl) { let code = 0; for (let b = 0; b < bl; b++) code = code * 256 + (s.charCodeAt(k + b) || 0); r += f.map[code] !== undefined ? f.map[code] : (bl === 1 ? s[k] : ''); } return r; };
  let args = [];
  for (let p = 0; p < tk.length; p++) {
    const t = tk[p];
    if (t.t !== 'o') { args.push(t); continue; }
    const op = t.v;
    if (op === 'q') st.push(ctm.slice()); else if (op === 'Q') ctm = st.pop() || ctm;
    else if (op === 'cm') { const a = args.map((x) => x.v); if (a.length >= 6) ctm = mul(a.slice(-6), ctm); }
    else if (op === 'BT') { tm = [1, 0, 0, 1, 0, 0]; tl = tm; cur = null; }
    else if (op === 'Tf') { const nm = args.find((x) => x.t === 'n'); font = nm ? fonts[nm.v] : null; }
    else if (op === 'Tm') { const a = args.map((x) => x.v); if (a.length >= 6) { tm = a.slice(-6); cur = null; } }
    else if (op === 'Td' || op === 'TD') { const a = args.map((x) => x.v); tm = mul([1, 0, 0, 1, a[0], a[1]], tm); cur = null; }
    else if (op === 'TJ' || op === 'Tj' || op === "'") {
      let s = ''; args.forEach((x) => { if (x.t === 's') s += dtext(x.v, false); else if (x.t === 'h') s += dtext(x.v, true); });
      if (!cur) { const m = mul(tm, ctm); cur = { text: '', x: m[4], y: m[5] }; out.push(cur); }
      cur.text += s;
    }
    args = [];
  }
  return out;
}

  async function banOverlayProg(PL, doc, text) {
    const pg = doc.getPage(0), lines = await banPdfLines(PL, pg);
    const L = lines.find((l) => /^\s*1\.\s*Quá trình bệnh lý:?\s*$/.test(l.text)) || lines.find((l) => /Quá trình bệnh lý:?\s*$/.test(l.text) && !/diễn biến/i.test(l.text) && l.x < 120);
    if (!L) return false;
    const msg = String(text || '').replace(/\s*[\r\n]+\s*/g, '; ').replace(/\s+/g, ' ').trim();
    if (!msg) return false;
    const x0 = L.x + 112, W = pg.getWidth() - 42.5 - x0, SC = 5;
    const cv = document.createElement('canvas'), g = cv.getContext('2d');
    let sz = 11, ln = [];
    const wrap = () => { g.font = sz * SC + 'px "Times New Roman",Times,serif'; const ws = msg.split(' '); ln = []; let c = ''; ws.forEach((w2) => { const t = c ? c + ' ' + w2 : w2; if (g.measureText(t).width > W * SC && c) { ln.push(c); c = w2; } else c = t; }); if (c) ln.push(c); };
    wrap(); if (ln.length > 1) { sz = 9; wrap(); }
    if (ln.length > 2) { ln = ln.slice(0, 2); ln[1] = ln[1].replace(/.{0,3}$/, '') + '…'; }
    const two = ln.length === 2, hh = two ? 20 : 14;
    cv.width = Math.ceil(W * SC); cv.height = Math.ceil(hh * SC);
    g.font = sz * SC + 'px "Times New Roman",Times,serif'; g.fillStyle = '#000'; g.textBaseline = 'alphabetic';
    ln.forEach((t, k) => g.fillText(t, 0, (two ? (k ? 18 : 9) : 11) * SC));
    const png = await doc.embedPng(await new Promise((r) => cv.toBlob((b) => b.arrayBuffer().then(r), 'image/png')));
    pg.drawImage(png, { x: x0, y: two ? L.y - 7 : L.y - 3, width: W, height: hh });
    return true;
  }
  async function banMergePdfs(pdfs, say, opt) {
    const PL = typeof PDFLib !== 'undefined' ? PDFLib : null;
    if (!PL) throw new Error('Chưa nạp được thư viện gộp PDF (pdf-lib). Kiểm tra mạng/Tampermonkey rồi tải lại trang');
    const out = await PL.PDFDocument.create();
    const items = []; const warn = [];
    for (let i = 0; i < pdfs.length; i++) {
      say('Đang tải PDF ' + (i + 1) + '/' + pdfs.length + ' (' + pdfs[i].name + ')...');
      const buf = await banPdfBytes(pdfs[i].path);
      const src = await PL.PDFDocument.load(buf, { ignoreEncryption: true });
      if (/^Đơn thuốc/.test(pdfs[i].name) && src.getPageCount() >= 2 && src.getPageCount() % 2 === 0) {
        try {
          const sig = (pg) => { const c = pg.node.Contents(); const arr = c && c.getContents ? [c] : (c && c.asArray ? c.asArray().map((r) => pg.doc.context.lookup(r)) : []); return arr.map((x) => (x.getContents ? x.getContents().length : 0)).join(',') + '|' + pg.getWidth().toFixed(0); };
          const pgs = src.getPages(), n = pgs.length, h = n / 2;
          let same = true;
          for (let k = 0; k < h; k++) if (sig(pgs[k]) !== sig(pgs[k + h])) { same = false; break; }
          if (same) for (let k = n - 1; k >= h; k--) src.removePage(k);
        } catch (e) {}
      }
      if (/^Bệnh án/.test(pdfs[i].name)) { try { if (!pdfs[i].prog) warn.push('Quá trình bệnh lý: không có nội dung để điền'); else if (!(await banOverlayProg(PL, src, pdfs[i].prog))) warn.push('Quá trình bệnh lý: không tìm thấy dòng III.1 trong PDF'); } catch (e) { warn.push('Quá trình bệnh lý: lỗi chèn chữ (' + e.message + ')'); } }
      if (/^Bảng kê/.test(pdfs[i].name) && opt.stamp !== false) {
        try { const fnt = await src.embedFont(PL.StandardFonts.TimesRomanBold); src.getPages().forEach((pg) => banDrawBant(PL, fnt, pg)); } catch (e) {}
      }
      src.getPages().forEach((pg, k) => { const s = pg.getSize(); items.push({ src, k, w: s.width, h: s.height, ord: items.length, name: pdfs[i].name }); });
    }
    if (opt.pairCls !== false && opt.size !== 'A5' && opt.size !== 'A5x2') {
      const isCls = (it) => /^(Phiếu chỉ định|Kết quả xét nghiệm)/.test(it.name || '');
      const cls = items.filter(isCls);
      if (cls.length) {
        const sheets = [];
        for (let q = 0; q < cls.length; q += 2) sheets.push({ sheet: true, parts: cls.slice(q, q + 2), w: 595.28, h: 841.89, name: 'CLS' });
        const out2 = []; let put = false;
        items.forEach((it) => { if (isCls(it)) { if (!put) { sheets.forEach((x) => out2.push(x)); put = true; } } else out2.push(it); });
        items.length = 0; out2.forEach((x) => items.push(x));
      }
    }
    const isA5 = (it) => !it.sheet && Math.max(it.w, it.h) < 700;
    let a4 = items.filter((x) => !isA5(x)), a5 = items.filter(isA5);
    if (opt.size === 'A5x2') { a5 = items.filter((x) => !x.sheet); a4 = items.filter((x) => x.sheet); }
    const FS = opt.size === 'A4' ? [595.28, 841.89] : opt.size === 'A5' ? [419.53, 595.28] : null;
    let seq = opt.group ? a4.concat(a5) : items;
    const copyOne = async (it) => {
      if (it.sheet) {
        const W = 595.28, H = 841.89, sh = out.addPage([W, H]);
        for (let j = 0; j < it.parts.length; j++) {
          const p = it.parts[j], emb = await out.embedPage(p.src.getPage(p.k));
          const cw = W - 24, ch = H / 2 - 18, y0 = j === 0 ? H / 2 + 6 : 12;
          if (p.h >= p.w) {
            const sc = Math.min(cw / p.h, ch / p.w), dw = p.h * sc, dh = p.w * sc;
            sh.drawPage(emb, { x: 12 + (cw - dw) / 2 + dw, y: y0 + (ch - dh) / 2, xScale: sc, yScale: sc, rotate: PL.degrees(90) });
          } else {
            const sc = Math.min(cw / p.w, ch / p.h);
            sh.drawPage(emb, { x: 12 + (cw - p.w * sc) / 2, y: y0 + (ch - p.h * sc) / 2, xScale: sc, yScale: sc });
          }
        }
        return;
      }
      if (FS) {
        const land = it.w > it.h, W = land ? FS[1] : FS[0], H = land ? FS[0] : FS[1];
        const emb = await out.embedPage(it.src.getPage(it.k)), sc = Math.min(W / it.w, H / it.h), pgN = out.addPage([W, H]);
        pgN.drawPage(emb, { x: (W - it.w * sc) / 2, y: (H - it.h * sc) / 2, xScale: sc, yScale: sc });
        return;
      }
      const [pg] = await out.copyPages(it.src, [it.k]); out.addPage(pg);
    };
    if (!(opt.twoUp || opt.size === 'A5x2')) { for (const it of seq) await copyOne(it); }
    else {
      for (const it of a4) await copyOne(it);
      const por = a5.filter((x) => x.h >= x.w), lan = a5.filter((x) => x.h < x.w);
      const place = async (list, landscapeSheet) => {
        for (let i = 0; i < list.length; i += 2) {
          const W = landscapeSheet ? 841.89 : 595.28, H = landscapeSheet ? 595.28 : 841.89;
          const sheet = out.addPage([W, H]);
          for (let j = 0; j < 2 && i + j < list.length; j++) {
            const it = list[i + j];
            const emb = await out.embedPage(it.src.getPage(it.k));
            const cw = landscapeSheet ? W / 2 : W, ch = landscapeSheet ? H : H / 2;
            const sc = Math.min(cw / it.w, ch / it.h);
            const x0 = landscapeSheet ? j * cw : 0, y0 = landscapeSheet ? 0 : (j === 0 ? ch : 0);
            sheet.drawPage(emb, { x: x0 + (cw - it.w * sc) / 2, y: y0 + (ch - it.h * sc) / 2, xScale: sc, yScale: sc });
          }
        }
      };
      await place(por, true);
      await place(lan, false);
    }
    const bytes = await out.save();
    return { blob: new Blob([bytes], { type: 'application/pdf' }), pages: out.getPageCount(), nA4: a4.length, nA5: a5.length, warn };
  }

  function banPrintBlob(blob) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const f = document.createElement('iframe');
      f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
      let done = false;
      const fin = (ok) => { if (done) return; done = true; setTimeout(() => { try { f.remove(); } catch (e) {} }, 60000); resolve({ ok, url }); };
      f.onload = () => setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); fin(true); } catch (e) { fin(false); } }, 700);
      f.src = url;
      document.body.appendChild(f);
      setTimeout(() => fin(false), 20000);
    });
  }
  function banOpenPanel() {
    const old = document.getElementById('hlx-ban-panel');
    if (old) old.remove();
    const P = document.createElement('div');
    P.id = 'hlx-ban-panel';
    P.style.cssText = 'position:fixed;top:56px;left:50%;transform:translateX(-50%);width:min(1000px,96vw);max-height:84vh;overflow:auto;z-index:2147483000;background:#fff;color:#0f172a;border:1px solid #94a3b8;border-radius:10px;box-shadow:0 10px 40px rgba(0,0,0,.35);font:13px/1.4 Arial,sans-serif;padding:10px';
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    P.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b style="font-size:15px">📝 Danh sách làm bệnh án ngoại trú</b><button type="button" id="hlx-ban-x" style="border:0;background:#e2e8f0;border-radius:6px;padding:2px 9px;cursor:pointer">✕</button></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:6px">' +
      '<span style="display:inline-flex;align-items:center;gap:4px">Ngày ' +
        '<button type="button" id="hlx-ban-prev" title="Ngày trước" style="border:1px solid #94a3b8;border-radius:6px;background:#f1f5f9;padding:2px 9px;cursor:pointer;font-weight:700">‹</button>' +
        '<input type="date" id="hlx-ban-date" style="border:1px solid #94a3b8;border-radius:6px;padding:2px 4px">' +
        '<button type="button" id="hlx-ban-next" title="Ngày sau" style="border:1px solid #94a3b8;border-radius:6px;background:#f1f5f9;padding:2px 9px;cursor:pointer;font-weight:700">›</button>' +
        '<button type="button" id="hlx-ban-today" title="Về hôm nay" style="border:1px solid #94a3b8;border-radius:6px;background:#f1f5f9;padding:2px 8px;cursor:pointer">Hôm nay</button></span>' +
      '<label>Trạng thái <select id="hlx-ban-st" style="border:1px solid #94a3b8;border-radius:6px;padding:2px 4px"><option value="all">Tất cả</option><option value="todo" selected>Chưa làm</option><option value="done">Đã làm</option></select></label>' +
      '<button type="button" id="hlx-ban-go" style="border:0;border-radius:6px;background:#2563eb;color:#fff;padding:5px 12px;cursor:pointer">▶ Phân tích</button></div>' +
      '<div style="margin-bottom:6px"><div style="margin-bottom:4px"><b>Mã ICD cần tìm</b> <span style="color:#64748b">(<b>x</b> = số bất kỳ, vd. I20.x khớp I20.0, I20.9...; tự lưu, đồng bộ cloud trong Cài đặt)</span></div>' +
      '<div id="hlx-ban-chips" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px"></div>' +
      '<div style="display:flex;gap:6px;align-items:center"><input type="text" id="hlx-ban-icd" placeholder="Nhập mã, vd. I25.x rồi bấm Thêm mã (có thể nhập nhiều mã cách nhau dấu phẩy)" style="flex:1;min-width:0;border:1px solid #94a3b8;border-radius:6px;padding:3px 6px">' +
      '<button type="button" id="hlx-ban-icda" style="border:0;border-radius:6px;background:#16a34a;color:#fff;padding:4px 10px;cursor:pointer">＋ Thêm mã</button>' +
      '<button type="button" id="hlx-ban-icdr" title="Xóa các mã riêng, chỉ giữ mã mặc định" style="border:0;border-radius:6px;background:#64748b;color:#fff;padding:4px 10px;cursor:pointer">Mặc định</button></div></div>' +
      '<div style="margin-bottom:6px"><div style="margin-bottom:4px"><b>Từ khóa dịch vụ (Phiếu chỉ định)</b> <span style="color:#64748b">(bệnh nhân có dịch vụ chứa từ khóa này cũng được giữ lại, vd. Thay băng, Rửa vết thương; tự lưu, đồng bộ cloud trong Cài đặt)</span></div>' +
      '<div id="hlx-ban-schips" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px"></div>' +
      '<div style="display:flex;gap:6px;align-items:center"><input type="text" id="hlx-ban-sin" placeholder="Nhập từ khóa, vd. Nắn, Tháo bột (nhiều từ cách nhau dấu phẩy) rồi bấm Thêm từ khóa" style="flex:1;min-width:0;border:1px solid #94a3b8;border-radius:6px;padding:3px 6px">' +
      '<button type="button" id="hlx-ban-sadd" style="border:0;border-radius:6px;background:#16a34a;color:#fff;padding:4px 10px;cursor:pointer">＋ Thêm từ khóa</button>' +
      '<button type="button" id="hlx-ban-sdef" title="Xóa các từ khóa riêng, chỉ giữ từ khóa mặc định" style="border:0;border-radius:6px;background:#64748b;color:#fff;padding:4px 10px;cursor:pointer">Mặc định</button></div></div>' +
      '<div style="color:#475569;margin-bottom:6px">Điều kiện giữ lại: có mã ICD khớp HOẶC phiếu chỉ định có dịch vụ chứa từ khóa. Chọn ngày rồi bấm Phân tích. Tick bệnh nhân + loại giấy tờ + khổ giấy rồi bấm In (mỗi người được tự lưu tờ điều trị trước khi in).</div>' +
      '<div style="border:1px solid #cbd5e1;border-radius:8px;padding:6px 8px;margin-bottom:6px;color:#334155"><b>In hàng loạt cuối ngày</b> (tick bệnh nhân bên dưới; mỗi loại gộp 1 file PDF rồi in lần lượt)' +
        '<div id="hlx-ban-kinds" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:4px 14px;margin:6px 0"></div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center">' +
        '<button type="button" id="hlx-ban-pall" style="border:1px solid #94a3b8;border-radius:6px;background:#f1f5f9;padding:3px 8px;cursor:pointer">Chọn cả bộ</button>' +
        '<button type="button" id="hlx-ban-pba" style="border:1px solid #94a3b8;border-radius:6px;background:#f1f5f9;padding:3px 8px;cursor:pointer">Chỉ BANT</button>' +
        '<label title="Ghi thuốc đã dùng và tóm tắt kết quả xét nghiệm vào bệnh án ngoại trú trước khi in"><input type="checkbox" id="hlx-ban-pfill"> Điền thuốc + tóm tắt CLS vào bệnh án</label>' +
        '<label title="Không tick: loại giấy đã in rồi sẽ được bỏ qua"><input type="checkbox" id="hlx-ban-reprint"> In lại cả loại đã in</label>' +
        '<button type="button" id="hlx-ban-clr" title="Xóa trí nhớ đã in" style="border:1px solid #94a3b8;border-radius:6px;background:#f1f5f9;padding:3px 8px;cursor:pointer">Xóa nhớ đã in</button>' +
        '<button type="button" id="hlx-ban-batch" style="border:0;border-radius:6px;background:#7c3aed;color:#fff;padding:5px 12px;cursor:pointer;font-weight:700">🖨 In các bệnh nhân đã chọn</button></div></div>' +
      '<div id="hlx-ban-msg" style="margin-bottom:4px;font-weight:700"></div><div id="hlx-ban-pdf" style="margin-bottom:6px"></div>' +
      '<div style="overflow:auto"><table style="width:100%;border-collapse:collapse"><thead><tr style="background:#eef2f7;text-align:left"><th style="padding:4px;width:28px"><input type="checkbox" id="hlx-ban-all" checked title="Chọn/bỏ tất cả"></th><th style="padding:4px;width:36px">STT</th><th style="padding:4px">Mã KB</th><th style="padding:4px">Bệnh nhân</th><th style="padding:4px">Ngày</th><th style="padding:4px">ICD / dịch vụ khớp</th><th style="padding:4px">Trạng thái</th><th style="padding:4px">Đã in</th></tr></thead><tbody id="hlx-ban-body"></tbody></table></div>';
    document.body.appendChild(P);
    const q = (s) => P.querySelector(s);
    const icdIn = q('#hlx-ban-icd');
    const isDef = (c) => BAN_ICD_DEF.some((d) => d.toUpperCase() === String(c).toUpperCase());
    let extra = banConf([], BAN_ICD_KEY);
    extra = (Array.isArray(extra) ? extra : []).map((c) => String(c).trim()).filter((c) => c && !isDef(c));
    let codes = BAN_ICD_DEF.concat(extra);
    const pats = () => codes.slice();
    const saveCodes = () => hlxStoreSet(BAN_ICD_KEY, JSON.stringify(codes.filter((c) => !isDef(c))));
    const renderChips = () => {
      const box = q('#hlx-ban-chips');
      box.textContent = '';
      codes.forEach((c, i) => {
        const chip = document.createElement('span');
        chip.style.cssText = 'display:inline-flex;align-items:center;gap:4px;background:#e0f2fe;border:1px solid #7dd3fc;border-radius:12px;padding:1px 4px 1px 9px;font-weight:700;color:#075985';
        chip.appendChild(document.createTextNode(c));
        const x = document.createElement('button');
        if (isDef(c)) { chip.style.paddingRight = '9px'; chip.title = 'Mã mặc định (không xóa được)'; }
        else {
        x.type = 'button'; x.textContent = '×'; x.title = 'Xóa mã ' + c;
        x.style.cssText = 'border:0;background:transparent;color:#075985;cursor:pointer;font-size:15px;line-height:1;padding:0 4px';
        x.addEventListener('click', () => { codes.splice(i, 1); saveCodes(); renderChips(); });
        chip.appendChild(x); }
        box.appendChild(chip);
      });
      if (!codes.length) { const e = document.createElement('span'); e.style.color = '#b91c1c'; e.textContent = 'Chưa có mã nào - hãy thêm mã ICD.'; box.appendChild(e); }
    };
    const addCodes = () => {
      const add = icdIn.value.split(/[,;\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
      let n = 0;
      add.forEach((c) => { if (codes.map((k) => k.toUpperCase()).indexOf(c) === -1) { codes.push(c); n++; } });
      icdIn.value = '';
      if (n) { saveCodes(); renderChips(); msg('Đã thêm ' + n + ' mã ICD (tổng ' + codes.length + ' mã)', '#166534'); }
      else if (add.length) msg('Mã đã có trong danh sách', '#b45309');
    };
    renderChips();
    const isSDef = (c) => BAN_SVC_DEF.some((d) => d.toLowerCase() === String(c).toLowerCase());
    let sEx = banConf([], BAN_SVC_KEY);
    sEx = (Array.isArray(sEx) ? sEx : []).map((c) => String(c).trim()).filter((c) => c && !isSDef(c));
    let svcWords = BAN_SVC_DEF.concat(sEx);
    const saveSvc = () => hlxStoreSet(BAN_SVC_KEY, JSON.stringify(svcWords.filter((c) => !isSDef(c))));
    const renderSvc = () => {
      const box = q('#hlx-ban-schips');
      box.textContent = '';
      svcWords.forEach((c, i) => {
        const chip = document.createElement('span');
        chip.style.cssText = 'display:inline-flex;align-items:center;gap:4px;background:#ecfccb;border:1px solid #a3e635;border-radius:12px;padding:1px 4px 1px 9px;font-weight:700;color:#3f6212';
        chip.appendChild(document.createTextNode(c));
        if (isSDef(c)) { chip.style.paddingRight = '9px'; chip.title = 'Từ khóa mặc định (không xóa được)'; }
        else {
          const x = document.createElement('button');
          x.type = 'button'; x.textContent = '×'; x.title = 'Xóa từ khóa ' + c;
          x.style.cssText = 'border:0;background:transparent;color:#3f6212;cursor:pointer;font-size:15px;line-height:1;padding:0 4px';
          x.addEventListener('click', () => { svcWords.splice(i, 1); saveSvc(); renderSvc(); });
          chip.appendChild(x);
        }
        box.appendChild(chip);
      });
    };
    const addSvc = () => {
      const inp = q('#hlx-ban-sin');
      const add = inp.value.split(/[,;]+/).map((x) => x.trim()).filter(Boolean);
      let n = 0;
      add.forEach((c) => { if (svcWords.map((k) => k.toLowerCase()).indexOf(c.toLowerCase()) === -1) { svcWords.push(c); n++; } });
      inp.value = '';
      if (n) { saveSvc(); renderSvc(); msg('Đã thêm ' + n + ' từ khóa dịch vụ (tổng ' + svcWords.length + ' từ khóa)', '#166534'); }
      else if (add.length) msg('Từ khóa đã có trong danh sách', '#b45309');
    };
    renderSvc();
    const KINDS = [['Bệnh án ngoại trú', 'A4'], ['Tờ điều trị', 'A4'], ['Phiếu chỉ định', 'keep'], ['Kết quả xét nghiệm', 'keep'], ['Bảng kê', 'A4'], ['Đơn thuốc', 'A5']];
    let po = {}; try { po = JSON.parse(localStorage.getItem(BAN_PAPER_KEY) || '{}'); } catch (e) {}
    po.k = po.k || {};
    const kbox = q('#hlx-ban-kinds');
    KINDS.forEach(([k, dz], i) => {
      const cur = po.k[k] || { on: true, size: dz };
      const d = document.createElement('div'); d.style.cssText = 'display:flex;gap:6px;align-items:center';
      d.innerHTML = '<label style="flex:1"><input type="checkbox" data-k="' + i + '"' + (cur.on !== false ? ' checked' : '') + '> ' + esc(k) + '</label><select data-s="' + i + '" style="border:1px solid #94a3b8;border-radius:4px"><option value="keep">Giữ nguyên</option><option value="A4">A4</option><option value="A5">A5</option><option value="A5x2">2×A5 trên A4</option></select>';
      d.querySelector('select').value = cur.size || dz;
      kbox.appendChild(d);
    });
    const savePo = () => { try { const k = {}; KINDS.forEach(([n], i) => { k[n] = { on: kbox.querySelector('[data-k="' + i + '"]').checked, size: kbox.querySelector('[data-s="' + i + '"]').value }; }); localStorage.setItem(BAN_PAPER_KEY, JSON.stringify({ k, fill: q('#hlx-ban-pfill').checked })); } catch (e) {} };
    q('#hlx-ban-pfill').checked = po.fill !== false;
    kbox.addEventListener('change', savePo); q('#hlx-ban-pfill').addEventListener('change', savePo);
    const preset = (only) => { KINDS.forEach(([n], i) => { kbox.querySelector('[data-k="' + i + '"]').checked = !only || only.indexOf(n) >= 0; }); savePo(); };
    q('#hlx-ban-pall').addEventListener('click', () => preset(null));
    q('#hlx-ban-pba').addEventListener('click', () => preset(['Bệnh án ngoại trú']));
    const PRK = 'hlx_ban_printed_v1';
    const getPr = () => { try { return JSON.parse(localStorage.getItem(PRK) || '{}'); } catch (e) { return {}; } };
    const setPr = (v) => { try { localStorage.setItem(PRK, JSON.stringify(v)); } catch (e) {} };
    const renderPr = (td, r) => {
      if (!td) return;
      td.textContent = '';
      const m = getPr()[r.vid] || {};
      Object.keys(m).forEach((k) => {
        const b = document.createElement('button'); b.type = 'button';
        b.textContent = '🖨 ' + k.replace(' ngoại trú', '').replace('Kết quả xét nghiệm', 'KQ XN');
        b.title = 'In lại "' + k + '" (đã in ' + m[k] + ')';
        b.style.cssText = 'margin:1px 3px 1px 0;border:1px solid #9fb6cd;border-radius:6px;background:#eef4fa;padding:1px 6px;cursor:pointer;font-size:11px';
        b.addEventListener('click', async () => {
          if (printing) return; printing = true; b.disabled = true;
          try {
            const sz = (KINDS.find((x) => x[0] === k) || [])[1]; const csel = kbox.querySelector('[data-s="' + KINDS.findIndex((x) => x[0] === k) + '"]'); const size = csel ? csel.value : sz;
            msg(r.name + ': đang in lại "' + k + '"...', '#1d4ed8');
            const res = await banPrintBundle(r, (t) => msg(r.name + ': ' + t), { fillRec: q('#hlx-ban-pfill').checked, kinds: [k] });
            if (!res.pdfs.length) throw new Error(res.fails.join(' | ') || 'không có dữ liệu');
            const mg = await banMergePdfs(res.pdfs, (t) => msg(t), { group: size === 'keep', size: size === 'keep' ? null : size, twoUp: false, pairCls: size === 'keep' });
            await banPrintBlob(mg.blob);
            msg(r.name + ': đã mở hộp thoại in "' + k + '"', '#166534');
          } catch (e) { msg(r.name + ': ' + e.message, '#b91c1c'); }
          printing = false; b.disabled = false;
        });
        td.appendChild(b);
      });
    };
    q('#hlx-ban-clr').addEventListener('click', () => { setPr({}); q('#hlx-ban-body').querySelectorAll('[data-pr]').forEach((c) => { c.textContent = ''; }); msg('Đã xóa trí nhớ đã in (bấm Phân tích để làm mới)', '#166534'); });
    q('#hlx-ban-all').addEventListener('change', (e) => { q('#hlx-ban-body').querySelectorAll('[data-sel]').forEach((c) => { c.checked = e.target.checked; }); });
    const msg = (s, c) => { const m = q('#hlx-ban-msg'); m.textContent = s; m.style.color = c || '#0f172a'; };
    q('#hlx-ban-batch').addEventListener('click', async () => {
      if (printing) return;
      const sel = new Set(Array.from(q('#hlx-ban-body').querySelectorAll('[data-sel]:checked')).map((c) => c.getAttribute('data-sel')));
      const list = curRows.filter((r) => sel.has(r.vid));
      if (!list.length) { msg('Chưa chọn bệnh nhân nào (bấm Phân tích rồi tick).', '#b91c1c'); return; }
      const cfg = {}; KINDS.forEach(([n], i) => { if (kbox.querySelector('[data-k="' + i + '"]').checked) cfg[n] = kbox.querySelector('[data-s="' + i + '"]').value; });
      const kinds = Object.keys(cfg);
      if (!kinds.length) { msg('Chưa chọn loại giấy tờ nào.', '#b91c1c'); return; }
      const reprint = q('#hlx-ban-reprint').checked, pr = getPr();
      const todo = list.map((r) => ({ r, ks: kinds.filter((k) => reprint || !(pr[r.vid] && pr[r.vid][k])) })).filter((x) => x.ks.length);
      if (!todo.length) { msg('Các bệnh nhân đã chọn đều đã in các loại này (tick "In lại" nếu muốn in lại).', '#b45309'); return; }
      if (!confirm('In ' + todo.length + '/' + list.length + ' bệnh nhân, ' + kinds.length + ' loại giấy tờ?\n(Bỏ qua ' + (list.length - todo.length) + ' người đã in.)')) return;
      printing = true;
      const ov = document.createElement('div');
      ov.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2147483647;background:#fff;border:2px solid #7c3aed;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.4);padding:12px 16px;min-width:360px;max-width:80vw;max-height:80vh;overflow:auto;font:13px Arial';
      document.body.appendChild(ov);
      const st = {}; todo.forEach((x) => { st[x.r.vid] = '○'; });
      const kst = {}; kinds.forEach((k) => { kst[k] = '○'; });
      let cur = '';
      const draw = () => { ov.innerHTML = '<b style="font-size:15px">🖨 In hàng loạt</b><div style="margin:6px 0;color:#1d4ed8">' + esc(cur) + '</div><b>Bệnh nhân</b>' + todo.map((x, i) => '<div>' + st[x.r.vid] + ' ' + (i + 1) + '. ' + esc(x.r.name || x.r.code) + '</div>').join('') + '<b>Giấy tờ</b>' + kinds.map((k) => '<div>' + kst[k] + ' ' + esc(k) + ' (' + esc(cfg[k]) + ')</div>').join(''); };
      const say = (t) => { cur = t; draw(); msg(t); }; draw();
      const lnk = q('#hlx-ban-pdf'); lnk.textContent = '';
      const byKind = {}; kinds.forEach((k) => { byKind[k] = []; });
      const errs = []; let n = 0;
      try {
        for (const x of todo) {
          n++; st[x.r.vid] = '▶';
          try {
            const res = await banPrintBundle(x.r, (t) => say('(' + n + '/' + todo.length + ') ' + (x.r.name || '') + ': ' + t), { fillRec: q('#hlx-ban-pfill').checked, kinds: x.ks });
            res.pdfs.forEach((p) => { (byKind[p.name] = byKind[p.name] || []).push(p); });
            res.fails.forEach((f) => errs.push((x.r.name || '') + ' - ' + f));
            st[x.r.vid] = res.fails.length ? '⚠' : '✔';
            x.got = res.pdfs.map((p) => p.name);
          } catch (e) { st[x.r.vid] = '⚠'; errs.push((x.r.name || '') + ': ' + e.message); }
          draw();
        }
        let printed = 0;
        for (const k of kinds) {
          if (!byKind[k] || !byKind[k].length) { kst[k] = '—'; continue; }
          kst[k] = '▶'; say('Đang gộp "' + k + '" (' + byKind[k].length + ' tài liệu)...');
          const sz = cfg[k];
          const m = await banMergePdfs(byKind[k], (t) => say(k + ': ' + t), { group: sz === 'keep', size: sz === 'keep' ? null : sz, twoUp: false, pairCls: sz === 'keep' });
          (m.warn || []).forEach((w) => errs.push(k + ': ' + w));
          addLink(lnk, k + ' (' + m.pages + ' trang)', URL.createObjectURL(m.blob));
          say('In "' + k + '": ' + m.pages + ' trang. In xong/đóng hộp thoại in để sang loại tiếp theo.');
          const pj = await banPrintBlob(m.blob);
          if (!pj.ok) errs.push('Không tự mở được hộp thoại in "' + k + '" (bấm link PDF bên dưới)');
          kst[k] = '✔'; printed++; draw();
        }
        const pr2 = getPr(); const now = new Date().toLocaleString('vi-VN');
        todo.forEach((x) => { (x.got || []).forEach((k) => { (pr2[x.r.vid] = pr2[x.r.vid] || {})[k] = now; }); });
        setPr(pr2);
        todo.forEach((x) => { if (!(x.got || []).length) return; x.r.isDone = true; const c = q('#hlx-ban-body').querySelector('[data-pr="' + x.r.vid + '"]'); renderPr(c, x.r); const t = q('#hlx-ban-body').querySelector('[data-st="' + x.r.vid + '"]'); if (t) t.textContent = '✔ Đã làm'; });
        say('Xong ' + todo.length + ' bệnh nhân, ' + printed + ' loại giấy tờ.');
        ov.insertAdjacentHTML('beforeend', '<div style="margin-top:8px;text-align:right"><button type="button" id="hlx-ban-ovx" style="border:0;border-radius:6px;background:#7c3aed;color:#fff;padding:4px 14px;cursor:pointer">Đóng</button></div>');
        ov.querySelector('#hlx-ban-ovx').onclick = () => ov.remove();
        msg('Xong ' + todo.length + ' bệnh nhân, ' + printed + ' loại.' + (errs.length ? ' Lỗi: ' + errs.join(' | ') : ''), errs.length ? '#b45309' : '#166534');
      } catch (e) { msg('Lỗi in hàng loạt: ' + e.message, '#b91c1c'); ov.remove(); }
      printing = false;
    });
    q('#hlx-ban-x').addEventListener('click', () => P.remove());
    q('#hlx-ban-icda').addEventListener('click', addCodes);
    q('#hlx-ban-sadd').addEventListener('click', addSvc);
    q('#hlx-ban-sin').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addSvc(); } });
    q('#hlx-ban-sdef').addEventListener('click', () => { svcWords = BAN_SVC_DEF.slice(); saveSvc(); renderSvc(); msg('Đã xóa các từ khóa riêng, còn ' + svcWords.length + ' từ khóa mặc định', '#166534'); });
    icdIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addCodes(); } });
    q('#hlx-ban-icdr').addEventListener('click', () => { codes = BAN_ICD_DEF.slice(); saveCodes(); renderChips(); msg('Đã xóa các mã riêng, còn ' + codes.length + ' mã mặc định', '#166534'); });

    let running = false;
    let printing = false;
    let curRows = [];
    const addLink = (box, label, url) => {
      const a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.textContent = '📄 ' + label; a.title = 'Xem lại PDF (không bắt buộc)';
      a.style.cssText = 'margin-right:12px;color:#1d4ed8';
      box.appendChild(a);
    };
    let syncP = Promise.resolve();
    q('#hlx-ban-go').addEventListener('click', async () => {
      if (running) return;
      running = true;
      try { await syncP; } catch (e) {}
      const dsel = q('#hlx-ban-date').value;
      const st = q('#hlx-ban-st').value;
      const P2 = pats();
      const dKeys = banDKeys;
      const dshow = dsel ? dsel.split('-').reverse().join('/') : '';
      let synced = false;
      if (dsel) {
        msg('Đang chọn ngày ' + dshow + ' (00:00 - 23:59) trên trang và tìm kiếm...');
        try { synced = await banSyncPageDate(dsel); } catch (e) { synced = false; banSyncWhy.s = 'lỗi ' + e.message; }
      }
      if (dsel && !synced && banSyncWhy.empty) {
        q('#hlx-ban-body').textContent = '';
        msg('Ngày ' + dshow + ' không có bệnh nhân nào (theo phòng và bộ lọc đang chọn trên trang).', '#b45309');
        running = false; return;
      }
      const cur = banLists.cur || { items: [] };
      let src = cur.items;
      let fetched = synced;
      if (dsel && !synced) {
        const curDate = banCurListDate();
        if (!banListReq.data) { msg('Không chọn được ngày trên trang: ' + (banSyncWhy.s || 'không rõ lý do') + '. Hãy chọn ngày và bấm Tìm kiếm ở trang rồi bấm Phân tích lại.', '#b91c1c'); running = false; return; }
        try {
          msg('Đang nạp danh sách ngày ' + dshow + '...');
          const L = await banFetchList(dsel);
          if (L.items.length) { src = L.items; fetched = true; }
          else if (curDate !== dsel) { msg('Không có bệnh nhân nào của ngày ' + dshow + '. Nếu chắc chắn có, hãy đổi ngày ở trang rồi bấm Tìm kiếm, sau đó bấm Phân tích lại.', '#b91c1c'); running = false; return; }
        } catch (e) {
          if (curDate !== dsel) { msg('Không nạp được danh sách ngày ' + dshow + ': ' + e.message, '#b91c1c'); running = false; return; }
        }
      }
      if (!dsel && !banLists.cur) { msg('Chưa có danh sách bệnh nhân. Hãy bấm Tìm kiếm ở trang rồi bấm Phân tích lại.', '#b91c1c'); running = false; return; }
      let items = src.filter((it) => it.patient_visit_id && !BAN_ZERO.test(String(it.patient_visit_id)));
      if (dsel && !fetched) items = items.filter((it) => { const d = banFirst(it, dKeys); return !d || d.slice(0, 10) === dsel; });
      const ids = Array.from(new Set(items.map((it) => String(it.patient_visit_id))));
      msg('Đang phân tích 0/' + ids.length + '...');
      try {
        const itemBy = {}; items.forEach((x) => { itemBy[String(x.patient_visit_id)] = x; banItemBy[String(x.patient_visit_id)] = x; });
        await banPool(ids, 4, async (k) => { const a0 = await banAnalyze(k); if (a0 && a0.empty) banEmpty[k] = a0.dbg || 1; else delete banEmpty[k]; }, (n) => msg('Đang phân tích ' + n + '/' + ids.length + '...'));
      } catch (e) { msg('Lỗi: ' + e.message, '#b91c1c'); running = false; return; }
      const SK = svcWords.slice();
      let svcErr = 0;
      if (SK.length) {
        const need = ids.filter((k) => { const a = banCache[k] || {}; return !a.err && !(a.icds || []).some((c) => banIcdMatch(c, P2)); });
        if (need.length) {
          try {
            await banPool(need, 4, async (k) => { try { await banSvcNames(k); } catch (e) { svcErr++; } }, (n) => msg('Đang xét dịch vụ trong phiếu chỉ định ' + n + '/' + need.length + '...'));
          } catch (e) {}
        }
      }
      const doneMap = banDoneMap();
      let nEmpty = 0, nDone = 0;
      const rows = [];
      const seen = {};
      items.forEach((it) => {
        const vid = String(it.patient_visit_id);
        if (seen[vid]) return; seen[vid] = 1;
        const a = banCache[vid] || {};
        if (banEmpty[vid]) nEmpty++;
        if (a.err) { rows.push({ vid, code: it.visit_code, name: banFirst(it, ['full_name', 'patient_name', 'person_name']), date: banFirst(it, dKeys), err: a.err }); return; }
        const icdHit = (a.icds || []).filter((c) => banIcdMatch(c, P2));
        const svcHit = banSvcMatch(banSvcCache[vid] || [], SK);
        const hit = icdHit.concat(svcHit.slice(0, 3).map((n) => 'DV: ' + n));
        if (!hit.length) return;
        const isDone = !!doneMap[vid] || Object.keys(getPr()[vid] || {}).length > 0;
        if (isDone) nDone++;
        if ((st === 'todo' && isDone) || (st === 'done' && !isDone)) return;
        rows.push({ vid, pid: it.patient_id, code: it.visit_code, pcode: it.person_code, name: banFirst(it, ['full_name', 'patient_name', 'person_name']), date: banFirst(it, dKeys), hit, isDone });
      });
      const body = q('#hlx-ban-body');
      body.textContent = '';
      rows.forEach((r, i) => {
        const tr = document.createElement('tr');
        tr.style.borderTop = '1px solid #e2e8f0';
        tr.innerHTML = '<td style="padding:4px">' + (r.err ? '' : '<input type="checkbox" data-sel="' + esc(r.vid) + '"' + (r.isDone ? '' : ' checked') + '>') + '</td><td style="padding:4px">' + (i + 1) + '</td><td style="padding:4px">' + esc(r.code) + '</td><td style="padding:4px;font-weight:700">' + esc(r.name || '') + '</td><td style="padding:4px">' + esc((r.date || '').slice(0, 10).split('-').reverse().join('/')) + '</td>' +
          (r.err ? '<td colspan="2" style="padding:4px;color:#b91c1c">Lỗi: ' + esc(r.err) + '</td>' :
            '<td style="padding:4px">' + esc(r.hit.join(', ')) + '</td><td style="padding:4px" data-st="' + esc(r.vid) + '">' + (r.isDone ? '✔ Đã làm' : '⏳ Chưa làm') + '</td>') +
          '<td style="padding:4px" data-pr="' + esc(r.vid) + '"></td>';
        renderPr(tr.querySelector('[data-pr]'), r);
        body.appendChild(tr);
      });
      curRows = rows.filter((x) => !x.err);
      if (rows.length) msg('Có ' + rows.length + ' bệnh nhân phù hợp / ' + ids.length + ' đã quét.', '#166534');
      else if (st === 'todo' && nDone > 0 && !nEmpty && !svcErr) msg('Không còn bệnh nhân chưa làm BANT', '#166534');
      else if (!nDone && !nEmpty && !svcErr) msg('Không có bệnh nhân nào khớp mã ICD / từ khóa dịch vụ (' + ids.length + ' đã quét).', '#b45309');
      else msg('Không có bệnh nhân phù hợp / ' + ids.length + ' đã quét (đã làm: ' + nDone + (nEmpty ? '; không đọc được ICD: ' + nEmpty : '') + (svcErr ? '; không đọc được phiếu chỉ định: ' + svcErr : '') + ').', '#b45309');
      running = false;
    });
    const dv = banLists.cur ? banFirst(banLists.cur.items[0] || {}, ['examination_date', 'actual_visit_date_time', 'visit_date_time', 'created_date_time']) : '';
    if (dv) q('#hlx-ban-date').value = dv.slice(0, 10);

    const banYmd = (dt) => dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
    const banShift = (n) => {
      const el = q('#hlx-ban-date');
      const base = el.value ? new Date(el.value + 'T00:00:00') : new Date();
      base.setDate(base.getDate() + n);
      const v = banYmd(base);
      if (v > banYmd(new Date())) return;
      el.value = v;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    q('#hlx-ban-prev').addEventListener('click', () => banShift(-1));
    q('#hlx-ban-next').addEventListener('click', () => banShift(1));
    q('#hlx-ban-today').addEventListener('click', () => { q('#hlx-ban-date').value = banYmd(new Date()); q('#hlx-ban-date').dispatchEvent(new Event('change', { bubbles: true })); });
    q('#hlx-ban-date').addEventListener('change', () => {
      const v = q('#hlx-ban-date').value;
      if (!v || running) return;
      const dshow = v.split('-').reverse().join('/');
      msg('Đang chọn ngày ' + dshow + ' trên trang...');
      syncP = banSyncPageDate(v).then((ok) => {
        if (running) return;
        const n = banLists.cur && banCurListDate() === v ? banLists.cur.items.length : 0;
        if (!ok && banSyncWhy.empty) { q('#hlx-ban-body').textContent = ''; msg('Ngày ' + dshow + ' không có bệnh nhân nào (theo phòng và bộ lọc đang chọn trên trang).', '#b45309'); return; }
        msg(ok ? 'Đã chọn ngày ' + dshow + ' trên trang (' + n + ' bệnh nhân). Bấm Phân tích.' : 'Chưa chọn được ngày ' + dshow + ' trên trang: ' + (banSyncWhy.s || 'không rõ lý do') + '. Vẫn có thể bấm Phân tích (sẽ nạp qua API).', ok ? '#166534' : '#b45309');
      }).catch(() => {});
    });
    msg(banLists.cur ? 'Đã có danh sách ' + banLists.cur.items.length + ' bệnh nhân. Bấm Phân tích.' : 'Chưa có danh sách: hãy đổi ngày hoặc bấm Tìm ở danh sách bệnh nhân khám trước.', banLists.cur ? '#0f172a' : '#b91c1c');
  }
  banHookNet();
  try {
    hlxEarlyOn = false;
    HLX_EARLY.forEach((e) => {
      try {
        const meta = e.meta;
        Object.keys(meta.h).forEach((k) => { const v = meta.h[k]; if (v !== '' && v != null) banHdr[k] = v; else if (!(k in banHdr)) banHdr[k] = ''; if (/^privatekey$/i.test(k)) banHdr.__pkSeen = (banHdr.__pkSeen || 0) + (v ? 1 : 0); });
        try { const rq0 = JSON.parse(e.body); if (rq0 && rq0.Url) banHdrByUrl[rq0.Url] = Object.assign({}, meta.h); } catch (e2) {}
        if (e.text) banSniff(meta, e.body, e.text); else { let n = 0; const tm = window.setInterval(() => { if (e.text) { window.clearInterval(tm); try { banSniff(meta, e.body, e.text); } catch (e4) {} } else if (++n > 40) window.clearInterval(tm); }, 250); }
      } catch (e3) {}
    });
  } catch (e) {}

  const BAN_QUICK = [
    ['Phương pháp điều trị', 'multi', ['Nội khoa', 'Điều trị ngoại trú theo phác đồ', 'Kiểm soát huyết áp', 'Kiểm soát đường huyết', 'Kiểm soát rối loạn lipid máu', 'Kiểm soát hen/COPD']],
    ['Tình trạng người bệnh ra viện', 'one', ['Tạm ổn', 'Ổn định', 'Đỡ', 'Không thay đổi', 'Nặng hơn']],
    ['Hướng điều trị và các chế độ tiếp theo', 'multi', ['Toa về, tái khám theo hẹn', 'Tiếp tục điều trị ngoại trú', 'Tái khám sau 1 tháng', 'Tái khám khi hết thuốc', 'Tái khám sớm khi có diễn tiến bất thường', 'Chế độ ăn, vận động, theo dõi huyết áp/đường huyết tại nhà']],
  ];
  function banQuickButtons(root) {
    BAN_QUICK.forEach(([label, mode, opts]) => {
      const box = banFieldBox(root, label);
      const ta = box && box.querySelector('textarea');
      if (!ta || box.querySelector('.hlx-ban-qb')) return;
      const bar = document.createElement('div');
      bar.className = 'hlx-ban-qb';
      bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;margin-top:3px;';
      const mk = (txt, fn, extra) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = txt;
        b.style.cssText = 'padding:2px 8px;font-size:12px;border:1px solid #9fb6cd;border-radius:10px;background:#eef4fa;color:#1a4b7a;cursor:pointer;' + (extra || '');
        b.addEventListener('mousedown', (e) => e.preventDefault());
        b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
        return b;
      };
      const parts = () => (ta.value || '').split(/\s*;\s*|\r?\n/).map((s) => s.trim()).filter(Boolean);
      opts.forEach((o) => bar.appendChild(mk(o, () => {
        if (mode === 'one') { setNativeValue(ta, o); return; }
        const cur = parts();
        const i = cur.indexOf(o);
        if (i >= 0) cur.splice(i, 1); else cur.push(o);
        setNativeValue(ta, cur.join('; '));
      })));
      bar.appendChild(mk('Xóa', () => setNativeValue(ta, ''), 'background:#fff;color:#a33;border-color:#d9a0a0;'));
      ta.parentNode.insertBefore(bar, ta.nextSibling);
    });
  }

  function exBenhAnNgoaiTick() {
    const root = banRoot();
    const key = ipdVisitKey() || '_';
    if (!root) { delete banDone[key]; delete banSeen[key]; delete banTry[key]; return; }
    const done = banDone[key] || (banDone[key] = new Set());
    const now = Date.now();
    if (!banSeen[key]) banSeen[key] = now;
    if (now - banSeen[key] < 1200) return;

    if (!done.has('ref')) {
      const box = banFieldBox(root, 'Nơi giới thiệu');
      if (box) {
        const radios = Array.from(box.querySelectorAll('p-radiobutton'));
        const lbl = (r) => baNorm((r.querySelector('label') || {}).textContent);
        if (radios.some((r) => r.querySelector('.p-radiobutton-checked'))) done.add('ref');
        else {
          const w = radios.find((r) => lbl(r) === '2.Tự đến');
          if (w) { (w.querySelector('.p-radiobutton-box') || w).click(); done.add('ref'); }
        }
      }
    }

    const fill = (id, label, getText, oneLine) => {
      if (done.has(id)) return;
      const box = banFieldBox(root, label);
      const el = banCtl(box);
      if (!el || el.disabled || el.readOnly) return;
      if ((el.value || '').trim()) { done.add(id); return; }
      if (document.activeElement === el) return;
      let text = String(getText() || '').trim();
      if (!text) return;
      if (oneLine) text = banOneLine(text);
      setNativeValue(el, text);
      done.add(id);
    };
    const val = (e) => (e ? e.value : '');
    fill('tt', 'Toàn thân', () => val(baSourceByTitle('Toàn thân')));
    fill('bp', 'Các bộ phận', () => val(baSourceByTitle('Các bộ phận')), true);
    if (!done.has('xl') && !banRxBusy) {
      const el = banCtl(banFieldBox(root, 'Đã xử lý'));
      if (el && !el.disabled && !el.readOnly) {
        if ((el.value || '').trim()) done.add('xl');
        else if (document.activeElement !== el && now - (banRxLast[key] || 0) > 2500) {
          banRxLast[key] = now;
          banFillRx(el, done, now - (banSeen[key] || now) > 5000).catch(() => { banRxBusy = false; });
        }
      }
    }
    fill('qt', 'Quá trình bệnh lý và diễn biến lâm sàng', () => {
      const a = val(baSourceByControl('progression'));
      if (String(a || '').trim()) return a;
      const s = Array.from(document.querySelectorAll('textarea[formcontrolname="symptom"]')).find((e) => (e.value || '').trim());
      return s ? s.value : '';
    });
    fill('cls', 'Tóm tắt kết quả xét nghiệm cận lâm sàng có giá trị chẩn đoán', () => val(baSourceByControl('subclinical_result_summary')));
    const vid = banLast.visitId;
    if (vid && !banMedReq[vid]) {
      banMedReq[vid] = 1;
      banApi('/api/medical-record/get-medical-data/' + vid, 'GET', null, 'HC')
        .then((r) => { banMed[vid] = banJson(r.Data) || {}; })
        .catch(() => { banMed[vid] = {}; });
    }
    const medReady = !!banMed[vid] || now - banSeen[key] > 4000;
    if (medReady) {
      const med = banMed[vid] || {};
      const pick = (v, d) => (String(v || '').trim() ? String(v).trim() : d);
      fill('pp', 'Phương pháp điều trị', () => pick((med || {}).treatments, BAN_DEF_PP));
      fill('tt2', 'Tình trạng người bệnh ra viện', () => pick((med || {}).treatment_result_name, BAN_DEF_TT));
      fill('hd', 'Hướng điều trị và các chế độ tiếp theo', () => {
        const r = val(baSourceByControl('recommendation'));
        return pick(r, pick((med || {}).recommendation, BAN_DEF_HD));
      });
    }

    ['từ ngày', 'đến ngày'].forEach((label, i) => {
      const id = 'd' + i;
      if (done.has(id)) return;
      const el = banCtl(banFieldBox(root, label));
      if (!el) return;
      if ((el.value || '').trim()) { done.add(id); return; }
      if (document.activeElement === el) return;
      banTry[key] = banTry[key] || {};
      banTry[key][id] = (banTry[key][id] || 0) + 1;
      if (banTry[key][id] > 3) { done.add(id); return; }
      const dstr = banExamDate();
      if (!dstr) return;
      setNativeValue(el, dstr);
      el.dispatchEvent(new Event('blur', { bubbles: true }));
      setTimeout(() => { if ((el.value || '').trim()) done.add(id); }, 400);
    });

    banQuickButtons(root);
    if (BAN_FILL_ICD && !banBusy) banFillIcd(root, done).catch(() => { banBusy = false; });
  }

  const exDefSeen = {};
  const exDefDone = new Set();
  function exDefaultTick() {
    const key = ipdVisitKey() || '_';
    ['tt', 'bp'].forEach((kind) => {
      const id = key + '|' + kind;
      if (exDefDone.has(id)) return;
      const f = ipdFindDocxField(kind === 'tt' ? EXAM_LABEL_TOAN_THAN : EXAM_LABEL_CAC_BO_PHAN);
      if (!f || f.tagName !== 'TEXTAREA' || f.offsetParent === null) return;
      if ((f.value || '').trim()) { exDefDone.add(id); return; }
      if (f.disabled || f.readOnly || document.activeElement === f) return;
      const now = Date.now();
      if (!exDefSeen[id]) exDefSeen[id] = now;
      if (now - exDefSeen[id] < 1500) return;
      exDefDone.add(id);
      exApply(kind);
    });
  }
  const IPD_VITALS_BTN_ID = 'hlx-vitals-btn';
  const IPD_VITALS_HOSPITAL = 'BỆNH VIỆN ĐA KHOA BÌNH DƯƠNG';

  function ipdVitalsRead(dt) {
    const out = [];
    const txt = (td) => (td ? (td.textContent || '').replace(/\s+/g, ' ').trim() : '');
    dt.querySelectorAll('tbody tr').forEach((tr) => {
      const cell = (k) => tr.querySelector('td[pltablecolumncell="' + k + '"]');
      const nameTd = cell('full_name');
      if (!nameTd) return;
      const sp = nameTd.querySelector('span');
      const name = txt(sp || nameTd);
      if (!name) return;
      const dob = txt(cell('date_of_birth'));
      const ym = dob.match(/(\d{4})\s*$/) || dob.match(/(\d{4})/);
      const gEl = cell('gender') && cell('gender').querySelector('[title]');
      out.push({ name, year: ym ? ym[1] : '', bed: txt(cell('bed_code')), gender: gEl ? gEl.getAttribute('title') : '', khoa: txt(cell('clinical_specialty_name')) });
    });
    return out;
  }

  function ipdVitalsHtml(rows, o) {
    const esc2 = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const total = Math.max(o.minRows, rows.length);
    let body = '';
    for (let i = 0; i < total; i++) {
      const r = rows[i];
      body += '<tr><td class="c">' + (i + 1) + '</td><td class="nm">' + (r ? esc2(r.name) : '') + '</td><td class="c">' + (r ? esc2(r.year) : '') +
        '</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>';
    }
    return '<!doctype html><html><head><meta charset="utf-8"><title>Phiếu theo dõi chức năng sống</title><style>' +
      '@page{size:A4 portrait;margin:11mm 10mm}' +
      '*{box-sizing:border-box}html,body{margin:0;padding:0}' +
      'body{font:13px/1.35 "Segoe UI",Arial,sans-serif;color:#000;padding:0}' +
      '.top{display:flex;justify-content:space-between;align-items:flex-start;font-size:12px;line-height:1.4}' +
      '.top b{font-size:12.5px}' +
      'h1{margin:6px 0 2px;text-align:center;font-size:19px;letter-spacing:.4px;color:#000}' +
      '.sub{text-align:center;font-size:13px;margin-bottom:8px}' +
      '.sub .dot{display:inline-block;min-width:70px;border-bottom:1px dotted #000;height:1em;vertical-align:baseline}' +
      'table{width:100%;border-collapse:collapse;table-layout:fixed}' +
      'thead{display:table-header-group}' +
      'th{background:#fff;border:1px solid #000;padding:4px 2px;font-size:11.5px;font-weight:700;text-align:center;line-height:1.25}' +
      'th small{display:block;font-weight:500;font-size:10px;color:#000}' +
      'td{border:1px solid #000;height:10.2mm;padding:0 4px;font-size:12.5px;overflow:hidden}' +
      'tr{page-break-inside:avoid}' +
            'td.c{text-align:center}td.nm{font-weight:600;white-space:nowrap;text-overflow:ellipsis}' +
      '.foot{display:flex;justify-content:space-between;margin-top:8px;font-size:12px}' +
      '.foot span.dot{display:inline-block;min-width:110px;border-bottom:1px dotted #000;height:1em}' +
      '@media screen{body{padding:12mm 11mm}}' +
      '@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}' +
      '</style></head><body>' +
      '<div class="top"><div><b>' + esc2(IPD_VITALS_HOSPITAL) + '</b><br>Khoa: <b>' + esc2(o.khoa || '') + '</b></div><div style="text-align:right">Tổng số bệnh nhân: <b>' + rows.length + '</b></div></div>' +
      '<h1>PHIẾU THEO DÕI CHỨC NĂNG SỐNG</h1>' +
      '<div class="sub">Ngày: <b>' + esc2(o.date) + '</b> &nbsp;&nbsp;&nbsp; Giờ đo: <span class="dot"></span></div>' +
      '<table><colgroup><col style="width:6%"><col style="width:25%"><col style="width:8%"><col style="width:9%"><col style="width:9%"><col style="width:11%"><col style="width:9%"><col style="width:8%"><col style="width:15%"></colgroup>' +
      '<thead><tr><th>STT</th><th>Họ và tên BN</th><th>Năm sinh</th><th>Mạch<small>(lần/phút)</small></th><th>Nhiệt độ<small>(°C)</small></th><th>Huyết áp<small>(mmHg)</small></th><th>Nhịp thở<small>(lần/phút)</small></th><th>SpO2<small>(%)</small></th><th>Tình trạng khác</th></tr></thead>' +
      '<tbody>' + body + '</tbody></table>' +
      '<div class="foot"><div>Điều dưỡng thực hiện: <span class="dot"></span></div><div>Bác sĩ xác nhận: <span class="dot"></span></div></div>' +
      '</body></html>';
  }

  function ipdVitalsOpen(dt) {
    const base = ipdVitalsRead(dt);
    if (!base.length) { alert('Danh sách bệnh nhân đang trống.'); return; }
    const cnt = {};
    base.forEach((r) => { if (r.khoa) cnt[r.khoa] = (cnt[r.khoa] || 0) + 1; });
    const dd = document.querySelector('ng-combobox[formcontrolname="clinical_specialty_rid"] .ng-value-label');
    const khoa = (dd && (dd.textContent || '').replace(/\s+/g, ' ').trim()) || Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || '';
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const today = pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();

    const old = document.getElementById('hlx-vitals-ov'); if (old) old.remove();
    const ov = document.createElement('div');
    ov.id = 'hlx-vitals-ov';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:rgba(15,23,42,.62);display:flex;flex-direction:column;font:13px "Segoe UI",Arial,sans-serif';
    ov.innerHTML =
      '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:10px 16px;background:#0b3b66;color:#fff">' +
      '<b style="font-size:15px">🩺 In phiếu theo dõi chức năng sống</b>' +
      '<label style="display:flex;gap:6px;align-items:center;color:#fff;font-weight:600;margin:0">Ngày <input id="hlx-v-date" value="' + today + '" style="width:100px;padding:3px 6px;border-radius:5px;border:0;color:#0f172a"></label>' +
      '<label style="display:flex;gap:6px;align-items:center;color:#fff;font-weight:600;margin:0">Sắp xếp <select id="hlx-v-sort" style="padding:3px 6px;border-radius:5px;border:0;color:#0f172a"><option value="list">Theo danh sách</option><option value="bed">Theo giường</option><option value="name">Theo tên</option></select></label>' +
      '<label style="display:flex;gap:6px;align-items:center;color:#fff;font-weight:600;margin:0">Số dòng tối thiểu <input id="hlx-v-min" type="number" min="1" max="60" value="20" style="width:60px;padding:3px 6px;border-radius:5px;border:0;color:#0f172a"></label>' +
      '<span style="flex:1"></span>' +
      '<button id="hlx-v-print" type="button" style="border:0;border-radius:6px;background:#16a34a;color:#fff;padding:7px 16px;font-weight:700;cursor:pointer">🖨 In phiếu</button>' +
      '<button id="hlx-v-close" type="button" style="border:0;border-radius:6px;background:#e2e8f0;color:#0f172a;padding:7px 14px;font-weight:700;cursor:pointer">Đóng</button></div>' +
      '<div style="flex:1;display:flex;justify-content:center;overflow:auto;padding:14px"><iframe id="hlx-v-frame" style="width:794px;max-width:100%;height:1123px;min-height:100%;border:0;background:#fff;box-shadow:0 8px 30px rgba(0,0,0,.45)"></iframe></div>';
    document.body.appendChild(ov);
    const q = (id) => ov.querySelector(id);
    const render = () => {
      let rows = base.slice();
      const s = q('#hlx-v-sort').value;
      if (s === 'bed') rows.sort((a, b) => a.bed.localeCompare(b.bed, 'vi', { numeric: true }));
      else if (s === 'name') rows.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
      q('#hlx-v-frame').srcdoc = ipdVitalsHtml(rows, { date: q('#hlx-v-date').value.trim() || today, khoa, minRows: Math.max(1, parseInt(q('#hlx-v-min').value, 10) || 20) });
    };
    ['#hlx-v-date', '#hlx-v-sort', '#hlx-v-min'].forEach((id) => q(id).addEventListener('input', render));
    q('#hlx-v-close').onclick = () => ov.remove();
    q('#hlx-v-print').onclick = () => { try { const w = q('#hlx-v-frame').contentWindow; w.focus(); w.print(); } catch (e) {} };
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) ov.remove(); });
    render();
  }

  function ipdVitalsTick() {
    document.querySelectorAll('.p-datatable').forEach((dt) => {
      if (!dt.querySelector('th[pltablecolumncell="full_name"]') || !dt.querySelector('th[pltablecolumncell="bed_code"]')) return;
      const left = dt.querySelector('.p-datatable-header .pull-left');
      if (!left || left.querySelector('#' + IPD_VITALS_BTN_ID)) return;
      const b = document.createElement('button');
      b.id = IPD_VITALS_BTN_ID;
      b.type = 'button';
      b.className = 'btn btn-sm btn-info';
      b.style.cssText = 'font-weight:700';
      b.textContent = '🩺 In phiếu theo dõi chức năng sống';
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); ipdVitalsOpen(dt); });
      left.appendChild(b);
    });
  }

  function ipdTick() {
    try { hlxPointerCss(); } catch (e) {}
    if (!hlxQuickPage()) return;
    try { if (hlxFeatOn('icdfill')) hlxIcdAutoFill(); } catch (e) {}
    if (!hlxBaseEnabled()) {
      document.querySelectorAll('.hlx-opt-box, .hlx-ex-panel, .hlx-ts-box').forEach((b) => b.remove());
      return;
    }
    if (!examIsPage() && hlxFeatOn('ipdsync')) ipdSyncTick();
    if (location.pathname.indexOf('/his/ipd') !== -1) {
      if (hlxFeatOn('ipdvitals')) ipdVitalsTick();
      else { const vb = document.getElementById(IPD_VITALS_BTN_ID); if (vb) vb.remove(); }
    }
    if (hlxFeatOn('quick')) {
      ipdEnsureHuongBox();
      ipdEnsureClsBox();
      exEnsurePanel('tt');
      exEnsurePanel('bp');
      exEnsureTienSuBox();
      if (!examIsPage()) exDefaultTick();
    } else {
      document.querySelectorAll('.hlx-opt-box, .hlx-ex-panel, .hlx-ts-box').forEach((b) => b.remove());
    }
    if (examIsPage() && hlxFeatOn('benhan_nt')) exBenhAnNgoaiTick();
    if (location.pathname.indexOf('/his/ipd') !== -1 && hlxFeatOn('benhan')) {
      ipdTreatmentProgTick();
      ipdBenhAnTick();
      baIcdSyncTick();
    }
  }

  if (!HLX_OFF) {
    setInterval(() => { try { ipdTick(); } catch (err) {} }, 300);
  }

  hlxDocListen(
    'input',
    (e) => {
      if (!e.isTrusted) return;
      if (!hlxFeatOn('ipdsync') || !ipdIsPage()) return;
      const t = e.target;
      if (!t || t.tagName !== 'TEXTAREA' || !t.matches(SYMPTOM_SELECTOR)) return;
      if (!(t.value || '').trim()) return;
      setTimeout(ipdApplyOnSymptom, 0);
    },
    true
  );

  const HLX_CAP_LABELS = ['Toàn thân', 'Các bộ phận', 'Yêu cầu xét nghiệm CLS', 'Chỉ định CLS', 'Hướng điều trị'];
  function hlxCapTarget(t) {
    if (!t || !t.closest) return false;
    if (t.tagName !== 'TEXTAREA' && !(t.tagName === 'INPUT' && (t.type || 'text') === 'text')) return false;
    const ctl = t.closest('docx-control');
    const row = t.closest('.ui-form-group');
    if (!ctl || !row) return false;
    const sp = row.querySelector('docx-label span[title]');
    return !!sp && HLX_CAP_LABELS.indexOf((sp.getAttribute('title') || '').trim()) !== -1;
  }
  function hlxCapTargetAll(t) {
    if (!t || !t.closest || t.disabled || t.readOnly) return false;
    if (t.tagName === 'TEXTAREA') {
      if (t.closest('.hlx-rt-box, .hlx-icd-box, .hlx-st-box, [id^="hlx-"], .hlx-treat-wrap')) return false;
      return true;
    }
    if (t.tagName === 'INPUT' && (t.type || 'text') === 'text') {
      if (t.closest('p-autocomplete, ng-select, p-calendar, p-dropdown, p-inputnumber, .ui.dropdown, [id^="hlx-"], .hlx-rt-box, .hlx-icd-box, .hlx-st-box')) return false;
      return hlxCapTarget(t) || !!t.closest('docx-control');
    }
    return false;
  }
  function hlxCapFix(t) {
    const v = t.value || '';
    const up = (c) => c.toLocaleUpperCase('vi-VN');
    const nv = t.tagName === 'TEXTAREA'
      ? v.replace(/(^|\n)([ \t]*(?:[-–•*+]\s+|\d+[.)]\s+)?)(\S)/g, (m, a, b, c) => a + b + up(c))
      : v.replace(/^(\s*)(\S)/, (m, a, c) => a + up(c));
    if (nv === v) return;
    const ss = t.selectionStart, se = t.selectionEnd;
    setNativeValue(t, nv);
    try { t.setSelectionRange(ss, se); } catch (err) {}
  }
  hlxDocListen(
    'input',
    (e) => {
      if (!e.isTrusted || e.isComposing) return;
      if (!hlxFeatOn('cap')) return;
      const t = e.target;
      if (!hlxCapTargetAll(t)) return;
      hlxCapFix(t);
    },
    true
  );
  hlxDocListen(
    'keyup',
    (e) => {
      if (!e.isTrusted || e.key !== 'Enter') return;
      if (!hlxFeatOn('cap')) return;
      const t = e.target;
      if (t && t.tagName === 'TEXTAREA' && hlxCapTargetAll(t)) hlxCapFix(t);
    },
    true
  );
  hlxDocListen(
    'focusout',
    (e) => {
      if (!hlxFeatOn('cap')) return;
      const t = e.target;
      if (hlxCapTargetAll(t)) hlxCapFix(t);
    },
    true
  );

  function hlxCapSweep() {
    if (!hlxFeatOn('cap')) return;
    const ae = document.activeElement;
    document.querySelectorAll('textarea, docx-control input[type="text"], docx-control input:not([type])').forEach((t) => {
      if (t === ae || !t.value) return;
      if (hlxCapTargetAll(t)) hlxCapFix(t);
    });
  }
  if (!HLX_OFF) setInterval(() => { try { hlxCapSweep(); } catch (err) {} }, 600);

  function ensureHelixfastToggleButton() {
    const settingsLink = document.querySelector(HELIXFAST_SETTINGS_LINK_SELECTOR);
    if (!settingsLink) return;
    const settingsLi = settingsLink.closest('li');
    if (!settingsLi) return;

    injectHelixfastToggleCss();

    let li = document.getElementById(HELIXFAST_TOGGLE_LI_ID);
    if (!li) {
      li = createHelixfastToggleLi(settingsLi);
    } else {
      applyHelixfastToggleVisual(li);
    }

    if (settingsLi.previousElementSibling !== li) {
      settingsLi.insertAdjacentElement('beforebegin', li);
    }

    let rxLi = document.getElementById(BSDHA_RX_LI_ID);
    if (!rxLi) rxLi = createBsdhaRxLi(settingsLi);
    if (li.previousElementSibling !== rxLi) {
      li.insertAdjacentElement('beforebegin', rxLi);
    }
  }

  const observer = new MutationObserver(() => {
    if (mainObserverDebounceTimer) return;
    mainObserverDebounceTimer = setTimeout(() => {
      mainObserverDebounceTimer = null;
      hlxMainTick();
    }, 200);
  });

  function hlxSafe(fn) { try { fn(); } catch (err) {  } }

  const HLX_TAB_SEL = 'ul.nav-tabs.fixed_clinic_2';
  let hlxTabUl = null;
  let hlxTabPh = null;
  let hlxTabStuck = false;
  let hlxTabBaseTop = null;
  let hlxTabOffsetCache = null;

  function hlxTabHeaderBottom() {

    try {
      const btn = Array.from(document.querySelectorAll('button')).find(
        (b) => /Lưu lại/.test(b.textContent || '') && b.offsetParent !== null
      );
      let n = btn;
      for (let i = 0; n && n !== document.body && i < 12; i++, n = n.parentElement) {
        const pos = getComputedStyle(n).position;
        if (pos === 'fixed' || pos === 'sticky') {
          const r = n.getBoundingClientRect();
          if (r.height > 0) {
            let b = r.bottom;
            try {
              n.querySelectorAll('button, .nav-search, ul.breadcrumb').forEach((k) => {
                if (!k.getClientRects().length) return;
                const kb = k.getBoundingClientRect().bottom;
                if (kb > b && kb < r.bottom + 150) b = kb;
              });
            } catch (e2) {}
            hlxTabOffsetCache = Math.round(b);
            return hlxTabOffsetCache;
          }
        }
      }
    } catch (err) {  }
    if (hlxTabOffsetCache !== null) return hlxTabOffsetCache;
    return hlxTabBaseTop !== null ? hlxTabBaseTop : 0;
  }

  function hlxTabUnstick() {
    if (!hlxTabUl) return;
    hlxTabUl.style.position = '';
    hlxTabUl.style.top = '';
    hlxTabUl.style.left = '';
    hlxTabUl.style.width = '';
    hlxTabUl.style.zIndex = '';
    hlxTabUl.style.background = '';
    if (hlxTabPh) hlxTabPh.style.display = 'none';
    hlxTabStuck = false;
  }

  function hlxBcFix() {
    const bc = document.getElementById('breadcrumbs');
    const pc = document.querySelector('.page-content');
    if (!bc || !pc) return;
    const base = pc.hasAttribute('data-hlx-bcbase') ? parseFloat(pc.getAttribute('data-hlx-bcbase')) : null;
    const reset = () => {
      if (base === null) return;
      pc.style.removeProperty('padding-top');
      const inl = pc.getAttribute('data-hlx-bcinline'); if (inl) pc.style.paddingTop = inl;
      pc.removeAttribute('data-hlx-bcbase');
      pc.removeAttribute('data-hlx-bcinline');
    };
    if (!hlxFeatOn('misc') || !hlxIsVisible(bc)) { reset(); return; }
    if (hlxMaxScroll() > 2) return;
    const barBottom = () => {
      let b = bc.getBoundingClientRect().bottom;
      bc.querySelectorAll('button, ul.breadcrumb, .nav-search, p.pull-right').forEach((k) => {
        if (!k.getClientRects().length) return;
        const kb = k.getBoundingClientRect().bottom;
        if (kb > b && kb < b + 150) b = kb;
      });
      return b;
    };
    const ul = hlxTabUl && hlxTabUl.isConnected && !hlxTabStuck ? hlxTabUl : null;
    const probe = ul || pc.firstElementChild;
    if (!probe || !probe.getClientRects().length) return;
    for (let i = 0; i < 4; i++) {
      const deficit = Math.round(barBottom() + 3 - probe.getBoundingClientRect().top);
      const cur = parseFloat(getComputedStyle(pc).paddingTop) || 0;
      const b0 = pc.hasAttribute('data-hlx-bcbase') ? parseFloat(pc.getAttribute('data-hlx-bcbase')) : cur;
      if (deficit > 1) {
        if (!pc.hasAttribute('data-hlx-bcbase')) {
          pc.setAttribute('data-hlx-bcbase', String(cur));
          pc.setAttribute('data-hlx-bcinline', pc.style.paddingTop || '');
        }
        pc.style.setProperty('padding-top', Math.min(cur + deficit, b0 + 200) + 'px', 'important');
      } else if (deficit < -2 && cur > b0 + 0.5) {
        pc.style.setProperty('padding-top', Math.max(cur + deficit, b0) + 'px', 'important');
      } else {
        break;
      }
    }
    if (pc.hasAttribute('data-hlx-bcbase') && Math.abs((parseFloat(getComputedStyle(pc).paddingTop) || 0) - parseFloat(pc.getAttribute('data-hlx-bcbase'))) < 0.5) reset();
  }

  function hlxTabUpdate() {
    hlxSafe(hlxBcFix);
    const ul = hlxTabUl;
    if (!ul || !ul.isConnected || !hlxIsVisible(ul)) return;
    const ref = hlxTabStuck ? hlxTabPh.getBoundingClientRect() : ul.getBoundingClientRect();
    const sc = hlxMaxScroll();
    const off = hlxTabHeaderBottom();
    if (hlxTabStuck && sc <= 0) { hlxTabUnstick(); return; }
    if (!hlxTabStuck) {
      if (sc > 0 && ref.top < off) {
        hlxTabPh.style.height = ul.offsetHeight + 'px';
        hlxTabPh.style.display = 'block';
        ul.style.position = 'fixed';
        ul.style.top = off + 'px';
        ul.style.left = ref.left + 'px';
        ul.style.width = ref.width + 'px';
        ul.style.zIndex = '1029';
        ul.style.background = '#fff';
        hlxTabStuck = true;
      }
    } else if (ref.top >= off) {
      hlxTabUnstick();
    } else {
      ul.style.top = off + 'px';
      ul.style.left = ref.left + 'px';
      ul.style.width = ref.width + 'px';
    }
  }

  function hlxScrollToTop() {
    try { window.scrollTo(0, 0); } catch (err) {}
    try {
      const se = document.scrollingElement;
      if (se) se.scrollTop = 0;
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    } catch (err) {}
    const start = hlxTabUl || document.querySelector(HLX_TAB_SEL) || document.querySelector('#opd_visit_list');
    for (let n = start && start.parentElement; n && n !== document.body; n = n.parentElement) {
      if (n.scrollTop > 0) n.scrollTop = 0;
    }
    hlxSafe(hlxTabUpdate);
  }
  function hlxMaxScroll() {
    let m = 0;
    try {
      const se = document.scrollingElement;
      m = Math.max(m, window.pageYOffset || 0, se ? se.scrollTop : 0, document.documentElement.scrollTop || 0, document.body.scrollTop || 0);
      const start = hlxTabUl || document.querySelector(HLX_TAB_SEL);
      for (let n = start && start.parentElement; n && n !== document.body; n = n.parentElement) m = Math.max(m, n.scrollTop || 0);
    } catch (err) {}
    return m;
  }
  hlxDocListen('click', function (e) {
    if (!hlxFeatOn('misc')) return;
    const a = e.target && e.target.closest ? e.target.closest('a[data-toggle="tab"][href="#opd_visit_list"]') : null;
    if (!a) return;

    hlxScrollToTop();
    setTimeout(hlxScrollToTop, 80);
    setTimeout(hlxScrollToTop, 300);
  }, true);

  function hlxTabStickInit() {
    const ul = document.querySelector(HLX_TAB_SEL);
    if (!ul) return;
    if (ul === hlxTabUl && hlxTabPh && hlxTabPh.isConnected) return;
    hlxTabUl = ul;
    hlxTabStuck = false;
    hlxTabBaseTop = Math.round(ul.getBoundingClientRect().top);
    hlxTabPh = document.createElement('div');
    hlxTabPh.style.display = 'none';
    hlxTabPh.className = 'hlx-tab-placeholder';
    ul.parentNode.insertBefore(hlxTabPh, ul);
    if (!window.__hlxTabBound) {
      window.__hlxTabBound = true;
      window.addEventListener('scroll', () => {
        hlxSafe(hlxTabUpdate);
        window.requestAnimationFrame(() => hlxSafe(hlxTabUpdate));
        window.setTimeout(() => hlxSafe(hlxTabUpdate), 150);
      }, true);
      window.addEventListener('resize', () => hlxSafe(hlxTabUpdate));
    }
    try {
      const actKey = () => { const a = ul.querySelector('li.active > a'); return a ? (a.getAttribute('href') || a.textContent || '') : ''; };
      let lastKey = actKey();
      new MutationObserver(() => {
        const cur = actKey();
        if (cur === lastKey) return;
        lastKey = cur;
        if (!hlxFeatOn('misc')) return;
        hlxScrollToTop();
        [80, 300, 700, 1300].forEach((ms) => setTimeout(() => { if (hlxMaxScroll() > 0 && hlxMaxScroll() < 90) hlxScrollToTop(); }, ms));
      }).observe(ul, { attributes: true, attributeFilter: ['class'], subtree: true });
    } catch (err) {}
    try {
      if (window.__hlxBcObs) { try { window.__hlxBcObs.disconnect(); } catch (e0) {} window.__hlxBcObs = null; }
      if (window.__hlxBcRo) { try { window.__hlxBcRo.disconnect(); } catch (e0) {} window.__hlxBcRo = null; }
      const bc = document.getElementById('breadcrumbs') || document.querySelector('.breadcrumbs');
      if (bc) {
        let raf = 0;
        const kick = () => { if (raf) return; raf = window.requestAnimationFrame(() => { raf = 0; hlxSafe(hlxTabUpdate); }); };
        window.__hlxBcObs = new MutationObserver(kick);
        window.__hlxBcObs.observe(bc, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
        if (typeof ResizeObserver === 'function') {
          window.__hlxBcRo = new ResizeObserver(kick);
          window.__hlxBcRo.observe(bc);
          const ns = bc.querySelector('.nav-search'); if (ns) window.__hlxBcRo.observe(ns);
          const bu = bc.querySelector('ul.breadcrumb'); if (bu) window.__hlxBcRo.observe(bu);
        }
      }
    } catch (err) {}
    hlxTabUpdate();
  }

  function hlxMainTick() {
    hlxSafe(ensureHelixfastToggleButton);
    let enabled = false;
    hlxSafe(() => { enabled = hlxFeatOn('misc'); });
    if (!enabled) return;
    hlxSafe(bindSymptomEl);
    hlxSafe(scanForTreatmentTextareas);
    hlxSafe(() => {
      if (paginatorAutoSet && !document.querySelector('.p-paginator-rpp-options')) {
        paginatorAutoSet = false;
      }
      if (!paginatorAutoSet) trySetPaginatorTo100();
    });
    hlxSafe(tryCheckCompletedCheckbox);
    hlxSafe(tryAutoSearchOnEnter);
    hlxSafe(ensureCustomPrintButtonsPlacement);
    hlxSafe(autoFocusSymptomFieldIfNew);
    hlxSafe(setupRxReorder);
    hlxSafe(hlxTabStickInit);
  }

  observer.observe(document.documentElement, { childList: true, subtree: true });
  window.__hlxIsEnabled = hlxBaseEnabled;

  hlxSafe(ensureHelixfastToggleButton);
  hlxSafe(() => {
    if (!hlxFeatOn('misc')) return;
    hlxSafe(bindSymptomEl);
    hlxSafe(scanForTreatmentTextareas);
    hlxSafe(trySetPaginatorTo100);
    hlxSafe(tryCheckCompletedCheckbox);
    hlxSafe(ensureCustomPrintButtonsPlacement);
    hlxSafe(focusSymptomFieldOnly);
    hlxSafe(autoFocusSymptomFieldIfNew);
    hlxSafe(setupRxReorder);
  });

  window.setInterval(() => { hlxSafe(ensureHelixfastToggleButton); }, 1500);
  (function hlxStartupRetry() {
    const t0 = Date.now();
    const iv = window.setInterval(() => {
      hlxSafe(ensureHelixfastToggleButton);
      if (document.getElementById(HELIXFAST_TOGGLE_LI_ID) || Date.now() - t0 > 90000) window.clearInterval(iv);
    }, 250);
    window.addEventListener('focus', () => hlxSafe(ensureHelixfastToggleButton));
    window.addEventListener('online', () => hlxSafe(ensureHelixfastToggleButton));
  })();

  function hlxFindNameSearchForms() {
    const out = [];
    document.querySelectorAll('input[formcontrolname="full_name"]').forEach((inp) => {
      const grp = inp.closest('.ui-form-group');
      if (!grp || !grp.querySelector('input[formcontrolname="person_code"]') || !grp.querySelector('input[formcontrolname="visit_code"]')) return;
      out.push(inp);
    });
    return out;
  }
  function hlxFindSearchBtnFor(inp) {
    const isVis = (b) => !!(b && b.getClientRects && b.getClientRects().length);
    const txt = (b) => (b.textContent || '').replace(/\s+/g, ' ').trim();
    const scopes = [];
    const f = inp.closest('form');
    if (f) scopes.push(f);
    let n = inp.parentElement;
    for (let i = 0; n && i < 8; i++, n = n.parentElement) scopes.push(n);
    for (const sc of scopes) {
      const btns = Array.from(sc.querySelectorAll('button')).filter((b) => !b.classList.contains('hlx-namerefresh') && !b.disabled);
      const hit = btns.find((b) => isVis(b) && b.type === 'submit' && b.classList.contains('btn-primary') && /^tìm kiếm$/i.test(txt(b))) ||
        btns.find((b) => isVis(b) && /^tìm kiếm$/i.test(txt(b))) ||
        btns.find((b) => isVis(b) && b.querySelector('i.fa-search')) ||
        btns.find((b) => isVis(b) && b.type === 'submit') ||
        btns.find((b) => isVis(b) && /tìm kiếm/i.test(txt(b)));
      if (hit) return hit;
    }
    return null;
  }
  function hlxNameRefreshClick(inp) {
    if (inp.disabled) return;
    setNativeValue(inp, '');
    inp.dispatchEvent(new Event('blur', { bubbles: true }));
    setTimeout(() => {
      const b = hlxFindSearchBtnFor(inp);
      if (b) b.click();
      try { inp.focus({ preventScroll: true }); } catch (err) {}
    }, 120);
  }
  function hlxNameRefreshTick() {
    const on = hlxFeatOn('misc');
    if (!on) { document.querySelectorAll('.hlx-namerefresh-wrap').forEach((w) => w.remove()); return; }
    if (!document.getElementById('hlx-namerefresh-css')) {
      const st = document.createElement('style');
      st.id = 'hlx-namerefresh-css';
      st.textContent =
        '.hlx-namerefresh-wrap{display:flex;align-items:center;gap:6px;}' +
        '.hlx-namerefresh-wrap>input{flex:1 1 auto;min-width:0;}' +
        'button.hlx-namerefresh{flex:0 0 auto;display:inline-flex;align-items:center;gap:4px;height:30px;padding:0 10px;border:0;border-radius:6px;' +
        'background:linear-gradient(135deg,#0ea5e9,#2563eb);color:#fff;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap;' +
        'box-shadow:0 1px 3px rgba(37,99,235,.35);transition:filter .12s,transform .12s;}' +
        'button.hlx-namerefresh:hover{filter:brightness(1.1);transform:translateY(-1px);}' +
        'button.hlx-namerefresh:active{transform:none;filter:brightness(.95);}';
      (document.head || document.documentElement).appendChild(st);
    }
    hlxFindNameSearchForms().forEach((inp) => {
      const host = inp.parentElement;
      if (!host) return;
      if (host.querySelector(':scope > button.hlx-namerefresh')) return;
      host.classList.add('hlx-namerefresh-wrap');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hlx-namerefresh';
      btn.title = 'Xóa Họ tên và tìm kiếm lại';
      btn.innerHTML = '<span style="font-size:14px;line-height:1">⟳</span><span>Làm mới</span>';
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        hlxNameRefreshClick(inp);
      });
      inp.insertAdjacentElement('afterend', btn);
    });
  }
  if (!HLX_OFF) setInterval(() => { hlxSafe(hlxNameRefreshTick); }, 700);

  const HLX_TREAT_OPTS = ['Nội khoa', 'Ngoại khoa', 'Xạ trị', 'Hoá trị', 'Xạ trị + Nội khoa'];
  const HLX_TREAT_DEFAULT = 'Nội khoa';
  function hlxTreatTick() {
    const on = hlxFeatOn('ipdtreat');
    if (!on) { document.querySelectorAll('.hlx-treat-bar').forEach((b) => b.remove()); return; }
    document.querySelectorAll('.hlx-treat-bar').forEach((b) => { if (!b.parentElement || !b.parentElement.classList.contains('hlx-treat-wrap')) b.remove(); });
    if (!document.getElementById('hlx-treat-css')) {
      const st = document.createElement('style');
      st.id = 'hlx-treat-css';
      st.textContent =
        '.hlx-treat-wrap{display:block;flex:1 1 0%;min-width:0;width:100%;box-sizing:border-box;}' +
        '.hlx-treat-bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;width:100%;margin:6px 0 2px;}' +
        '.hlx-treat-bar button{flex:0 0 auto;white-space:nowrap;line-height:1.3;border:1px solid #93c5fd;background:#eff6ff;color:#1d4ed8;border-radius:999px;padding:3px 12px;font-size:12px;font-weight:600;cursor:pointer;transition:background .12s,color .12s,transform .12s;}' +
        '.hlx-treat-bar button:hover{background:#dbeafe;transform:translateY(-1px);}' +
        '.hlx-treat-bar button.on{background:linear-gradient(135deg,#16a34a,#22c55e);border-color:#16a34a;color:#fff;}';
      (document.head || document.documentElement).appendChild(st);
    }
    document.querySelectorAll('textarea[formcontrolname="treatments"]').forEach((ta) => {
      if (!ta.getClientRects().length) return;
      let wrap = ta.parentElement;
      if (!wrap || !wrap.classList.contains('hlx-treat-wrap')) {
        wrap = document.createElement('div');
        wrap.className = 'hlx-treat-wrap';
        ta.parentElement.insertBefore(wrap, ta);
        wrap.appendChild(ta);
        ta.style.width = '100%';
        ta.style.boxSizing = 'border-box';
      }
      let bar = wrap.querySelector(':scope > .hlx-treat-bar');
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'hlx-treat-bar';
        HLX_TREAT_OPTS.forEach((t) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = t;
          b.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (ta.disabled || ta.readOnly) return;
            setNativeValue(ta, t);
            ta.dispatchEvent(new Event('blur', { bubbles: true }));
            hlxTreatTick();
          });
          bar.appendChild(b);
        });
        wrap.appendChild(bar);
      }
      if (!ta.disabled && !ta.readOnly && !(ta.value || '').trim() && document.activeElement !== ta) {
        setNativeValue(ta, HLX_TREAT_DEFAULT);
      }
      const cur = (ta.value || '').trim().toLowerCase();
      bar.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.textContent.toLowerCase() === cur));
    });
  }
  if (!HLX_OFF) setInterval(() => { hlxSafe(hlxTreatTick); }, 500);
  setTimeout(() => { hlxCheckUpdate(); }, 4000);
  setInterval(() => { hlxCheckUpdate(); }, 6 * 3600 * 1000);

  document.addEventListener('visibilitychange', () => { if (!document.hidden) hlxMainTick(); });
  window.addEventListener('pageshow', () => hlxMainTick());
  window.addEventListener('load', () => setTimeout(hlxMainTick, 300));
  if (document.readyState === 'complete') setTimeout(hlxMainTick, 100);
  [1000, 3000, 6000].forEach((ms) => setTimeout(() => { try { hlxMainTick(); } catch (err) {} }, ms));

  (function hlxRoomModule() {
    if (HLX_OFF) return;
    const K_ON = 'helixfast_room_on_v1', K_DEF = 'helixfast_room_def_v1';
    const QUICK = ['5', '6', '7'];
    const HOST_SEL = 'ng-selectize[formcontrolname="area_id"]';
    let busy = false, autoDone = false, hostSince = 0, lastSeen = null, searchT = null;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const nz = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd')
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\b0+(\d)/g, '$1');
    const isOn = () => hlxStoreGet(K_ON) === '1';
    function getDef() { try { const v = JSON.parse(hlxStoreGet(K_DEF) || 'null'); return v && v.n ? v : null; } catch (err) { return null; } }
    function setDef(v) { try { hlxStoreSet(K_DEF, JSON.stringify(v || null)); } catch (err) {} }
    function curName(host) {
      const sp = host.querySelector('.selectize-input > span[data-value]');
      if (!sp) return '';
      const dv = sp.querySelector('div');
      return ((dv || sp).textContent || '').replace(/×/g, '').replace(/\s+/g, ' ').trim();
    }
    function ddOf(host) {
      let dd = host.querySelector('.selectize-dropdown');
      if (dd && dd.querySelector('.option')) return dd;
      dd = Array.from(document.querySelectorAll('.selectize-dropdown')).find((x) => x.querySelector('.option') && x.offsetParent !== null);
      return dd || null;
    }
    function optionsOf(host) {
      const dd = ddOf(host);
      return dd ? Array.from(dd.querySelectorAll('.option')) : [];
    }
    function selApi(host) {
      try {
        const sel = host.querySelector('select');
        if (!sel) return null;
        let inst = sel.selectize;
        if (!inst) {
          const u = (typeof unsafeWindow !== 'undefined') ? unsafeWindow : window;
          const $ = u.jQuery || u.$;
          if ($) { const e = $(sel)[0]; inst = e && e.selectize; }
        }
        return inst && inst.options ? inst : null;
      } catch (err) { return null; }
    }
    function apiOptions(inst) {
      const lf = (inst.settings && inst.settings.labelField) || 'text';
      const vf = (inst.settings && inst.settings.valueField) || 'value';
      return Object.keys(inst.options).map((k) => ({ id: inst.options[k][vf] !== undefined ? inst.options[k][vf] : k, text: String(inst.options[k][lf] || '') }));
    }
    const mev = (el, t) => el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window }));
    async function openDd(host) {
      const ctl = host.querySelector('.selectize-input');
      if (!ctl) return [];
      mev(ctl, 'mousedown');
      try { const i = ctl.querySelector('input'); if (i) i.focus(); } catch (err) {}
      for (let i = 0; i < 25; i++) {
        const o = optionsOf(host);
        if (o.length) return o;
        await sleep(100);
      }
      return [];
    }
    function closeDd(host) {
      try { const i = host.querySelector('.selectize-input input'); if (i) i.blur(); } catch (err) {}
    }
    async function selectRoom(host, targetNorm) {
      if (busy) return false;
      busy = true; paintBusy(true);
      try {
        if (nz(curName(host)) === targetNorm) return true;
        const inst = selApi(host);
        if (inst) {
          const ah = apiOptions(inst).find((o) => nz(o.text) === targetNorm);
          if (ah) {
            try { inst.setValue(ah.id); } catch (err) {}
            for (let i = 0; i < 15; i++) { await sleep(100); if (nz(curName(host)) === targetNorm) return true; }
          }
        }
        const opts = await openDd(host);
        const hit = opts.find((o) => nz(o.textContent) === targetNorm);
        if (!hit) {

          closeDd(host); return false;
        }
        mev(hit, 'mousedown'); mev(hit, 'click');
        for (let i = 0; i < 20; i++) {
          await sleep(100);
          if (nz(curName(host)) === targetNorm) return true;
        }
        closeDd(host);
        return false;
      } finally {
        busy = false; paintBusy(false);
        try { const hh = document.querySelector(HOST_SEL); if (hh) lastSeen = nz(curName(hh)); } catch (err) {}
      }
    }
    function doSearch(host) {
      try {
        const f = host.closest('form');
        const b = f && f.querySelector('button[type="submit"]');
        if (b) b.click();
      } catch (err) {}
    }
    function paintBusy(b) {
      const bar = document.getElementById('hlx-room-bar');
      if (bar) bar.classList.toggle('busy', !!b);
    }

    let lastOpen = 0;
    const ddLogged = new WeakSet();
    const visible = (el) => !!(el && el.getClientRects && el.getClientRects().length);
    function fitDd(dd) {
      try {
        let h = +dd.getAttribute('data-hlx-h') || 0;
        if (!h) {
          const top = dd.getBoundingClientRect().top;
          if (top > 0 && top < window.innerHeight - 150) {
            h = Math.max(160, Math.floor(window.innerHeight - top - 16));
            dd.setAttribute('data-hlx-h', String(h));
          } else {
            h = Math.floor(window.innerHeight * 0.6);
          }
        }
        dd.style.setProperty('max-height', h + 'px', 'important');
        dd.style.setProperty('overflow-y', 'auto', 'important');
        dd.style.setProperty('overflow-x', 'hidden', 'important');
        dd.style.setProperty('overscroll-behavior', 'contain', 'important');
        dd.querySelectorAll('.selectize-dropdown-content, [data-hlx-scroll]').forEach((c) => {
          c.style.setProperty('max-height', 'none', 'important');
          c.style.setProperty('overflow', 'visible', 'important');
        });
        if (!dd._hlxWheel) {
          dd._hlxWheel = 1;
          dd.addEventListener('wheel', (e) => {
            const atTop = dd.scrollTop <= 0 && e.deltaY < 0;
            const atBot = dd.scrollTop + dd.clientHeight >= dd.scrollHeight - 1 && e.deltaY > 0;
            e.stopPropagation();
            if (atTop || atBot) e.preventDefault();
          }, { passive: false });
        }
      } catch (err) {}
    }
    function resetDdH() { document.querySelectorAll('[data-hlx-h]').forEach((x) => x.removeAttribute('data-hlx-h')); }
    function isRoomDd(dd) {
      const os = Array.from(dd.querySelectorAll('.option'));
      if (!os.length) return false;
      if (dd.closest && dd.closest(HOST_SEL)) return true;
      const h = document.querySelector(HOST_SEL);
      if (h && visible(dd) && h.querySelector('.dropdown-active, .focus')) return true;
      return os.some((o) => /^phong \d/.test(nz(o.textContent)));
    }
    function findRoomListByText() {
      const host = document.querySelector(HOST_SEL);
      const cnt = new Map();
      document.querySelectorAll('div,li,span,a,p').forEach((el) => {
        if (el.firstElementChild) return;
        const tx = el.textContent || '';
        if (tx.length > 80 || !/^phong \d/.test(nz(tx))) return;
        if (el.closest('table,td,th,tr,.p-datatable,#hlx-room-bar,.hlx-ddi-panel,#hlx-ddi-panel')) return;
        if (host && host.contains(el)) return;
        if (!visible(el)) return;
        const p = el.parentElement;
        if (p) cnt.set(p, (cnt.get(p) || 0) + 1);
      });
      let best = null, bn = 2;
      cnt.forEach((n, p) => { if (n > bn) { bn = n; best = p; } });
      return best;
    }
    function applyDd(dd, why) {
      dd.classList.add('hlx-room-dd');
      if (!ddLogged.has(dd)) {
        ddLogged.add(dd);
        try {
          const chain = []; let x = dd;
          for (let i = 0; i < 4 && x; i++, x = x.parentElement) chain.push(x.tagName.toLowerCase() + (x.className ? '.' + String(x.className).trim().split(/\s+/).join('.') : ''));

        } catch (err) {}
      }
      fitDd(dd);
      setTimeout(() => fitDd(dd), 60);
      setTimeout(() => fitDd(dd), 250);
    }
    function markDd() {
      let found = false;
      document.querySelectorAll('.selectize-dropdown').forEach((dd) => {
        if (!isRoomDd(dd)) return;
        applyDd(dd, 'class'); found = true;
      });
      if (found) return;
      const open = Date.now() - lastOpen < 2500;
      const marked = Array.from(document.querySelectorAll('.hlx-room-dd')).filter(visible);
      if (marked.length) { marked.forEach(fitDd); return; }
      if (!open) return;
      const c = findRoomListByText();
      if (!c) return;
      c.setAttribute('data-hlx-scroll', '1');
      const wrap = (c.closest && c.closest('.selectize-dropdown')) || c.parentElement || c;
      applyDd(wrap, 'text');
    }
    function css() {
      if (document.getElementById('hlx-room-css')) return;
      const st = document.createElement('style');
      st.id = 'hlx-room-css';
      st.textContent = `
        #hlx-room-bar { position:absolute; left:100%; top:0; bottom:0; display:flex; align-items:center; gap:4px; padding-left:6px; white-space:nowrap; z-index:5; }
        #hlx-room-bar.atbtn { left:0; top:0; bottom:auto; padding-left:0; }
        #hlx-room-bar.busy { opacity:.6; pointer-events:none; }
        #hlx-room-bar.below { left:0; top:100%; bottom:auto; height:28px; padding-left:0; margin-top:2px; }
        #hlx-room-bar .tg { position:relative; flex:none; width:26px; height:14px; border-radius:7px; background:#94a3b8; cursor:pointer; transition:background .15s; margin-right:2px; }
        #hlx-room-bar .tg::after { content:''; position:absolute; top:2px; left:2px; width:10px; height:10px; border-radius:50%; background:#fff; transition:left .15s; }
        #hlx-room-bar .tg.on { background:#16a34a; }
        #hlx-room-bar .tg.on::after { left:14px; }
        #hlx-room-bar .q { width:24px; height:24px; padding:0; border-radius:50%; border:1px solid #1e3a8a; background:#fff; color:#1e3a8a; font-weight:700; font-size:11px; cursor:pointer; line-height:1; }
        #hlx-room-bar .q:hover { background:#eff6ff; }
        #hlx-room-bar .q.on { background:#1e3a8a; color:#fff; }
        #hlx-room-bar .q.bad { border-color:#dc2626; color:#dc2626; }
        .selectize-dropdown.hlx-room-dd { width:auto !important; min-width:380px; z-index:100000; white-space:nowrap; box-shadow:0 8px 24px rgba(0,0,0,.25); }
        .selectize-dropdown.hlx-room-dd .option { white-space:nowrap; padding:7px 12px; font-size:14px; border-bottom:1px solid #f1f5f9; }
      `;
      document.head.appendChild(st);
    }

    function build(host) {
      css();
      const old = document.getElementById('hlx-room-bar');
      if (old) old.remove();
      const sb = atBtnMode(host);
      const col = host.parentElement;
      if (col && !sb) col.style.position = 'relative';
      const bar = document.createElement('div');
      bar.id = 'hlx-room-bar';
      const tg = document.createElement('span');
      tg.className = 'tg';
      tg.addEventListener('click', () => {
        if (isOn()) {
          try { hlxStoreSet(K_ON, '0'); } catch (err) {}
        } else {
          const c = curName(host);
          if (!c) return;
          setDef({ n: nz(c), t: c });
          try { hlxStoreSet(K_ON, '1'); } catch (err) {}
        }
        refresh(host);
      });
      bar.appendChild(tg);
      QUICK.forEach((n) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'q'; b.textContent = '0' + n; b.title = 'Chọn nhanh Phòng 0' + n + ' và tìm kiếm'; b.dataset.n = n;
        b.addEventListener('click', async (e) => {
          e.preventDefault(); e.stopPropagation();
          const ok = await selectRoom(host, 'phong ' + n);
          if (ok) { await sleep(400); doSearch(host); }
          else { b.classList.add('bad'); setTimeout(() => b.classList.remove('bad'), 1500); }
          refresh(host);
        });
        bar.appendChild(b);
      });
      if (sb) {
        bar.classList.add('atbtn');
        if (sb.parentElement) sb.parentElement.style.position = 'relative';
        sb.insertAdjacentElement('afterend', bar);
      } else host.insertAdjacentElement('afterend', bar);
      return bar;
    }

    function atBtnMode(host) {
      if (!/radiology-report/.test(location.pathname)) return null;
      const f = host.closest('form');
      return f && f.querySelector('button[type="submit"]');
    }
    function place(sb, bar) {
      const l = sb.offsetLeft + sb.offsetWidth + 8;
      const t = sb.offsetTop + Math.round((sb.offsetHeight - bar.offsetHeight) / 2);
      if (bar.style.left !== l + 'px') bar.style.left = l + 'px';
      if (bar.style.top !== t + 'px') bar.style.top = t + 'px';
    }

    const OVL_SEL = 'button,input,select,textarea,a,label,[role="button"],[role="switch"],[class*="switch"],[class*="toggle"],[class*="btn"]';
    function avoidOverlap(host, bar) {
      const els = document.querySelectorAll(OVL_SEL);
      const hr = host.getBoundingClientRect();
      const key = [els.length, Math.round(hr.left), Math.round(hr.top), Math.round(hr.width), window.innerWidth].join('|');
      if (bar.dataset.ovk === key) return;
      bar.dataset.ovk = key;
      bar.classList.remove('below');
      const r = bar.getBoundingClientRect();
      if (!r.width) return;
      const col = host.parentElement;
      let hit = r.right > window.innerWidth - 4;
      if (!hit) {
        for (const el of els) {
          if (bar.contains(el) || (col && col.contains(el))) continue;
          const b = el.getBoundingClientRect();
          if (b.width && b.height && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top) { hit = true; break; }
        }
      }
      if (hit) bar.classList.add('below');
    }

    function refresh(host) {
      const bar = document.getElementById('hlx-room-bar');
      if (!bar) return;
      try { const sb = atBtnMode(host); if (sb && bar.classList.contains('atbtn')) place(sb, bar); else if (!sb) bar.classList.remove('below'); } catch (err) {}
      const tg = bar.querySelector('.tg');
      const def = getDef();
      tg.classList.toggle('on', isOn());
      tg.title = isOn() && def
        ? 'Đang ghim: ' + def.t + '. F5 sẽ tự chọn phòng này và bấm Tìm kiếm. Bấm để tắt (bật lại sẽ ghim phòng đang chọn).'
        : 'Bật để ghim phòng đang chọn làm mặc định: F5 sẽ tự chọn phòng đó và bấm Tìm kiếm.';
      const cn = nz(curName(host));
      bar.querySelectorAll('.q').forEach((b) => b.classList.toggle('on', cn === 'phong ' + b.dataset.n));
    }

    async function startup(host) {
      const def = getDef();
      if (!(isOn() && def)) return;
      for (let i = 0; i < 3; i++) {
        if (!document.body.contains(host)) return;
        if (await selectRoom(host, def.n)) { await sleep(400); doSearch(host); refresh(host); return; }
        await sleep(1500);
      }
    }

    function tick() {
      let host = null, enabled = false;
      try { host = document.querySelector(HOST_SEL); enabled = hlxFeatOn('room'); } catch (err) {}
      const bar = document.getElementById('hlx-room-bar');
      if (!host || !enabled) { if (bar) bar.remove(); hostSince = 0; return; }
      if (!hostSince) hostSince = Date.now();
      const sb = atBtnMode(host);
      if (!bar || bar.previousElementSibling !== (sb || host) || bar.classList.contains('atbtn') !== !!sb) build(host);
      if (!busy) refresh(host);
      if (!autoDone && !busy && Date.now() - hostSince > 900) {
        autoDone = true;
        if (isOn() && getDef()) startup(host);
        else doSearch(host);
      }
    }
    setInterval(() => { try { tick(); } catch (err) {} }, 800);
    setInterval(() => {
      try {
        const host = document.querySelector(HOST_SEL);
        if (!host || !hlxFeatOn('room')) { lastSeen = null; return; }
        const cur = nz(curName(host));
        if (busy) return;
        if (lastSeen === null) { lastSeen = cur; return; }
        if (cur === lastSeen) return;
        lastSeen = cur;
        if (!cur) return;
        clearTimeout(searchT);
        searchT = setTimeout(() => {
          try {
            const h = document.querySelector(HOST_SEL);
            if (h && !busy && nz(curName(h)) === cur) doSearch(h);
          } catch (err) {}
        }, 400);
      } catch (err) {}
    }, 250);
    let mdT = null;
    let mdLast = 0;
    new MutationObserver(() => {
      if (mdT) return;
      const w = 80 - (performance.now() - mdLast);
      const run = () => { mdT = null; mdLast = performance.now(); try { markDd(); } catch (err) {} };
      mdT = w > 0 ? setTimeout(run, w) : requestAnimationFrame(run);
    })
      .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    window.addEventListener('resize', () => { try { resetDdH(); markDd(); } catch (err) {} });
    document.addEventListener('mousedown', (e) => { try { if (e.target && e.target.closest && e.target.closest(HOST_SEL)) { lastOpen = Date.now(); resetDdH(); setTimeout(markDd, 120); setTimeout(markDd, 400); } } catch (err) {} }, true);

  })();

  (function hlxDdiModule() {
  if (HLX_OFF) return;
  const HLX_DDI_LV = {
    contra: { r: 4, t: 'Chống chỉ định', ic: '⛔' },
    major: { r: 3, t: 'Quan trọng', ic: '🔴' },
    moderate: { r: 2, t: 'Vừa', ic: '🟠' },
    minor: { r: 1, t: 'Lưu ý', ic: '🟡' }
  };
  const HLX_DDI_ING = {
    losartan: ['Losartan', 'arb raas', 'losartan|cozaar|hyzaar'],
    valsartan: ['Valsartan', 'arb raas', 'valsartan|diovan'],
    irbesartan: ['Irbesartan', 'arb raas', 'irbesartan|aprovel|coaprovel'],
    telmisartan: ['Telmisartan', 'arb raas', 'telmisartan|micardis'],
    candesartan: ['Candesartan', 'arb raas', 'candesartan|atacand'],
    olmesartan: ['Olmesartan', 'arb raas', 'olmesartan|olmetec'],
    perindopril: ['Perindopril', 'acei raas', 'perindopril|coversyl|prestarium'],
    enalapril: ['Enalapril', 'acei raas', 'enalapril|renitec'],
    lisinopril: ['Lisinopril', 'acei raas', 'lisinopril|zestril'],
    captopril: ['Captopril', 'acei raas', 'captopril'],
    ramipril: ['Ramipril', 'acei raas', 'ramipril|tritace'],
    imidapril: ['Imidapril', 'acei raas', 'imidapril|tanatril'],
    meloxicam: ['Meloxicam', 'nsaid', 'meloxicam|mobic|coxnis'],
    ibuprofen: ['Ibuprofen', 'nsaid', 'ibuprofen|brufen|nurofen'],
    diclofenac: ['Diclofenac', 'nsaid', 'diclofenac|voltaren'],
    naproxen: ['Naproxen', 'nsaid', 'naproxen|apranax'],
    celecoxib: ['Celecoxib', 'nsaid', 'celecoxib|celebrex'],
    etoricoxib: ['Etoricoxib', 'nsaid', 'etoricoxib|arcoxia'],
    piroxicam: ['Piroxicam', 'nsaid', 'piroxicam|feldene'],
    ketorolac: ['Ketorolac', 'nsaid', 'ketorolac|toradol'],
    indomethacin: ['Indomethacin', 'nsaid', 'indomethacin|indometacin'],
    aceclofenac: ['Aceclofenac', 'nsaid', 'aceclofenac|airtal'],
    nimesulide: ['Nimesulid', 'nsaid', 'nimesulid'],
    aspirin: ['Aspirin', 'antiplatelet', 'aspirin|aspilets|cardiopirin|astrapirin'],
    clopidogrel: ['Clopidogrel', 'antiplatelet', 'clopidogrel|plavix|tunadimet'],
    ticagrelor: ['Ticagrelor', 'antiplatelet', 'ticagrelor|brilinta'],
    prasugrel: ['Prasugrel', 'antiplatelet', 'prasugrel|effient'],
    warfarin: ['Warfarin', 'anticoag vka', 'warfarin|coumadin'],
    rivaroxaban: ['Rivaroxaban', 'anticoag doac', 'rivaroxaban|xarelto'],
    apixaban: ['Apixaban', 'anticoag doac', 'apixaban|eliquis'],
    dabigatran: ['Dabigatran', 'anticoag doac', 'dabigatran|pradaxa'],
    omeprazole: ['Omeprazol', 'ppi', 'omeprazol|losec|kagasdine'],
    esomeprazole: ['Esomeprazol', 'ppi', 'esomeprazol|nexium'],
    lansoprazole: ['Lansoprazol', 'ppi', 'lansoprazol|lanzor'],
    pantoprazole: ['Pantoprazol', 'ppi', 'pantoprazol|pantoloc'],
    rabeprazole: ['Rabeprazol', 'ppi', 'rabeprazol|pariet'],
    gliclazide: ['Gliclazid', 'sulfonylurea', 'gliclazid|diamicron|pyme diapro|predian'],
    glimepiride: ['Glimepirid', 'sulfonylurea', 'glimepirid|amaryl'],
    glibenclamide: ['Glibenclamid', 'sulfonylurea', 'glibenclamid|daonil'],
    metformin: ['Metformin', '', 'metformin|glucophage|panfor|stadovas'],
    insulin: ['Insulin', '', 'insulin|mixtard|lantus|novorapid'],
    fenofibrate: ['Fenofibrat', 'fibrate', 'fenofibrat|lipanthyl|tricor'],
    gemfibrozil: ['Gemfibrozil', 'fibrate', 'gemfibrozil|lopid'],
    atorvastatin: ['Atorvastatin', 'statin', 'atorvastatin|lipitor'],
    rosuvastatin: ['Rosuvastatin', 'statin', 'rosuvastatin|crestor'],
    simvastatin: ['Simvastatin', 'statin', 'simvastatin|zocor'],
    lovastatin: ['Lovastatin', 'statin', 'lovastatin'],
    pravastatin: ['Pravastatin', 'statin', 'pravastatin'],
    tramadol: ['Tramadol', 'serotonergic opioid', 'tramadol|dinalvic|ultracet'],
    paracetamol: ['Paracetamol', '', 'paracetamol|acetaminophen|panadol|efferalgan|hapacol|dinalvic|ultracet'],
    trimetazidine: ['Trimetazidin', '', 'trimetazidin|vastarel|vaspycar'],
    magnesium: ['Magnesi', 'chelator', 'magnesi|magne|mazzgin'],
    calcium: ['Calci', 'chelator', 'calcium|calci carbonat'],
    iron: ['Sắt', 'chelator', 'sat fumarat|sat sulfat|sat gluconat|ferrous|tardyferon|ferrovit'],
    aluminium: ['Nhôm hydroxid (antacid)', 'chelator', 'aluminium|nhom hydroxid|nhom hydroxyd|magnesi hydroxyd|magnesi hydroxid|maalox|phosphalugel|almagate|hamigel'],
    nitrate: ['Nitrat', 'nitrate', 'isosorbid|nitroglycerin|nitromint|imdur|nitrostad'],
    sildenafil: ['Sildenafil', 'pde5', 'sildenafil|viagra'],
    tadalafil: ['Tadalafil', 'pde5', 'tadalafil|cialis'],
    vardenafil: ['Vardenafil', 'pde5', 'vardenafil|levitra'],
    moclobemide: ['Moclobemid', 'maoi', 'moclobemid|aurorix'],
    selegiline: ['Selegilin', 'maoi', 'selegilin'],
    fluoxetine: ['Fluoxetin', 'ssri serotonergic', 'fluoxetin|prozac'],
    sertraline: ['Sertralin', 'ssri serotonergic', 'sertralin|zoloft'],
    paroxetine: ['Paroxetin', 'ssri serotonergic', 'paroxetin|paxil'],
    citalopram: ['Citalopram', 'ssri serotonergic', 'citalopram'],
    escitalopram: ['Escitalopram', 'ssri serotonergic', 'escitalopram|lexapro'],
    fluvoxamine: ['Fluvoxamin', 'ssri serotonergic', 'fluvoxamin'],
    clarithromycin: ['Clarithromycin', 'macrolide', 'clarithromycin|klacid'],
    erythromycin: ['Erythromycin', 'macrolide', 'erythromycin'],
    ketoconazole: ['Ketoconazol', 'azole', 'ketoconazol|nizoral'],
    itraconazole: ['Itraconazol', 'azole', 'itraconazol|sporanox'],
    fluconazole: ['Fluconazol', 'azole', 'fluconazol|diflucan'],
    ciprofloxacin: ['Ciprofloxacin', 'quinolone', 'ciprofloxacin|ciprobay'],
    levofloxacin: ['Levofloxacin', 'quinolone', 'levofloxacin|tavanic'],
    moxifloxacin: ['Moxifloxacin', 'quinolone', 'moxifloxacin|avelox'],
    cotrimoxazole: ['Co-trimoxazol', '', 'co trimoxazol|cotrimoxazol|sulfamethoxazol|bactrim|biseptol|septrin'],
    metronidazole: ['Metronidazol', '', 'metronidazol|flagyl'],
    methotrexate: ['Methotrexat', '', 'methotrexat'],
    digoxin: ['Digoxin', '', 'digoxin|lanoxin'],
    amiodarone: ['Amiodaron', '', 'amiodaron|cordarone'],
    verapamil: ['Verapamil', 'ndhp', 'verapamil|isoptin'],
    amlodipine: ['Amlodipin', 'dhp', 'amlodipin|amlor|norvasc'],
    allopurinol: ['Allopurinol', '', 'allopurinol|zyloric'],
    azathioprine: ['Azathioprin', '', 'azathioprin|imuran'],
    theophylline: ['Theophyllin', '', 'theophyllin|theostat'],
    tizanidine: ['Tizanidin', 'musclerelax', 'tizanidin|sirdalud'],
    ergotamine: ['Ergotamin', '', 'ergotamin|dihydroergotamin'],
    lithium: ['Lithi', '', 'lithi|lithium'],
    spironolactone: ['Spironolacton', 'kspare', 'spironolacton|aldactone'],
    potassium: ['Kali clorid', 'kspare', 'kali clorid|kcl|potassium chlorid'],
    furosemide: ['Furosemid', 'loop kwasting', 'furosemid|lasix'],
    prednisolone: ['Prednisolon', 'corticoid', 'prednisolon|medrol|methylprednisolon|dexamethason|hydrocortison'],
    gabapentin: ['Gabapentin/Pregabalin', 'cnsdep', 'gabapentin|pregabalin|lyrica'],
    benzodiazepine: ['Benzodiazepin', 'cnsdep', 'diazepam|alprazolam|lorazepam|clonazepam|seduxen'],
    levothyroxine: ['Levothyroxin', '', 'levothyroxin|levothyrox|berlthyrox'],
    bisphosphonate: ['Bisphosphonat', '', 'alendronat|fosamax'],
    tetracycline: ['Tetracyclin/Doxycyclin', '', 'doxycyclin|tetracyclin'],
  entresto: ['Sacubitril/valsartan', 'arni arb raas', 'sacubitril|entresto'],
  aliskiren: ['Aliskiren', '', 'aliskiren|rasilez'],
  linezolid: ['Linezolid', '', 'linezolid|zyvox'],
  dextromethorphan: ['Dextromethorphan', '', 'dextromethorphan'],
  pethidine: ['Pethidin', 'opioid', 'pethidin|meperidin|dolargan'],
  morphine: ['Morphin', 'opioid', 'morphin'],
  codeine: ['Codein', 'opioid', 'codein'],
  fentanyl: ['Fentanyl', 'opioid', 'fentanyl|durogesic'],
  colchicine: ['Colchicin', '', 'colchicin'],
  cyclosporine: ['Ciclosporin', '', 'ciclosporin|cyclosporin|sandimmun|neoral'],
  repaglinide: ['Repaglinid', '', 'repaglinid|novonorm'],
  ivabradine: ['Ivabradin', '', 'ivabradin|procoralan|coralan'],
  diltiazem: ['Diltiazem', 'ndhp', 'diltiazem|tildiem'],
  domperidone: ['Domperidon', '', 'domperidon|motilium'],
  enoxaparin: ['Enoxaparin/heparin', 'anticoag', 'enoxaparin|lovenox|heparin|nadroparin|fraxiparine'],
  mercaptopurine: ['Mercaptopurin', '', 'mercaptopurin|purinethol'],
  febuxostat: ['Febuxostat', '', 'febuxostat|adenuric|febuxo'],
  carbamazepine: ['Carbamazepin', '', 'carbamazepin|tegretol'],
  valproate: ['Valproat', '', 'valproat|depakine|depakin'],
  carbapenem: ['Carbapenem', 'carbapenem', 'meropenem|imipenem|ertapenem|meronem|tienam'],
  triptan: ['Triptan', '', 'sumatriptan|rizatriptan|zolmitriptan|naratriptan|imigran'],
  nicorandil: ['Nicorandil', 'nitrate', 'nicorandil|sigmart'],
  bblocker: ['Chẹn beta', 'bblocker', 'metoprolol|betaloc|bisoprolol|concor|carvedilol|atenolol|propranolol|nebivolol'],
    acenocoumarol: ['Acenocoumarol', 'anticoag vka', 'acenocoumarol|acenocoumarin|sintrom|azenmarol'],
    tenoxicam: ['Tenoxicam', 'nsaid', 'tenoxicam|tilcotil'],
    ciprofibrate: ['Ciprofibrat', 'fibrate', 'ciprofibrat|lipanor'],
    azithromycin: ['Azithromycin', 'macrolide', 'azithromycin|azizi|zithromax'],
    spiramycin: ['Spiramycin', '', 'spiramycin|rovamycin|infecin'],
    amoxicillin: ['Amoxicilin (± acid clavulanic)', 'penicillin', 'amoxicilin|amoxicillin|augmentin|curam|midantin|moxacin|clavulan'],
    penicillinv: ['Penicilin V', 'penicillin', 'penicilin v|penicillin v|phenoxymethylpenicilin|phenoxy methylpenicilin|ospen'],
    cefpodoxime: ['Cefpodoxim', 'cephalosporin', 'cefpodoxim|cebest'],
    cefixime: ['Cefixim', 'cephalosporin', 'cefixim|imexime|suprax'],
    acetazolamide: ['Acetazolamid', 'kwasting', 'acetazolamid|diamox'],
    acyclovir: ['Aciclovir', '', 'aciclovir|acyclovir|zovirax|cadirovib'],
    tenofovir: ['Tenofovir', '', 'tenofovir|agifovir|viread'],
    dutasteride: ['Dutasterid', '', 'dutasterid|avodart'],
    budesonide: ['Budesonid', 'inhcs', 'budesonid|benita|pulmicort'],
    fluticasone: ['Fluticason', 'inhcs', 'fluticason|meseca|flixonase'],
    fluorometholone: ['Fluorometholon (nhỏ mắt)', '', 'fluorometholon|flumetholon'],
    pirenoxine: ['Pirenoxin (nhỏ mắt)', '', 'pirenoxin|kary uni'],
    hyaluronate: ['Natri hyaluronat (nhỏ mắt)', '', 'natri hyaluronat|hyaluronat|tearbalance'],
    acetylcysteine: ['Acetylcystein', 'mucolytic', 'acetylcystein|stacytine|acemuc'],
    bromhexine: ['Bromhexin', 'mucolytic', 'bromhexin|bisolvon'],
    ambroxol: ['Ambroxol', 'mucolytic', 'ambroxol|mucosolvan'],
    carbocisteine: ['Carbocistein', 'mucolytic', 'carbocistein|xalermus|mucitux'],
    diosmin: ['Diosmin/Hesperidin', '', 'diosmin|hesperidin|agiosmin|daflon'],
    montelukast: ['Montelukast', '', 'montelukast|singulair|airlukast'],
    cetirizine: ['Cetirizin', 'antihist', 'cetirizin|zyrtec|certiryl'],
    desloratadine: ['Desloratadin', 'antihist', 'desloratadin|aerius|setbozi'],
    rupatadine: ['Rupatadin', 'antihist sedhist', 'rupatadin|rupafin|rustifim'],
    bilastine: ['Bilastin', 'antihist', 'bilastin|bilaxten'],
    chlorpheniramine: ['Clorpheniramin', 'antihist sedhist', 'clorpheniramin|chlorpheniramin|chlorphenamin'],
    alimemazine: ['Alimemazin', 'antihist sedhist neuroleptic', 'alimemazin|thenadin|theralen'],
    sulpiride: ['Sulpirid', 'neuroleptic', 'sulpirid|dogmatil'],
    drotaverine: ['Drotaverin', '', 'drotaverin|no spa|drotusc'],
    dydrogesterone: ['Dydrogesteron', 'progestogen', 'dydrogesteron|duphaston'],
    progesterone: ['Progesteron', 'progestogen', 'progesteron|utrogestan'],
    lactulose: ['Lactulose', '', 'lactulose|duphalac'],
    diosmectite: ['Diosmectit', 'adsorbent', 'diosmectit|smecta'],
    racecadotril: ['Racecadotril', '', 'racecadotril|hidrasec'],
    sboulardii: ['Saccharomyces boulardii', '', 'saccharomyces boulardii|boulardii|bolabio|normagut'],
    bclausii: ['Bacillus clausii', '', 'bacillus clausii|enterogolds|enterogermina'],
    nystatin: ['Nystatin', '', 'nystatin|nystatab'],
    simethicone: ['Simethicon', '', 'simethicon|simecol'],
    piracetam: ['Piracetam', '', 'piracetam|kacetam|nootropil'],
    alphachymo: ['Alpha chymotrypsin', '', 'chymotrypsin|katrypsin'],
    nacleucine: ['N-acetyl-leucin', '', 'acetyl dl leucin|acetyl leucin|gikanin|tanganil'],
    cmpump: ['Cytidin/Uridin', '', 'cytidin|uridin|hornol'],
    mecobalamin: ['Mecobalamin', '', 'mecobalamin|methylcobalamin|mebaal'],
    vitaminb6: ['Vitamin B6', '', 'pyridoxin|vitamin b6'],
    vitaminc: ['Vitamin C', '', 'acid ascorbic|vitamin c|natri ascorbat|cesyrup'],
    vitamine: ['Vitamin E', '', 'vitamin e|tocopherol|incepavit'],
    zinc: ['Kẽm', 'chelator', 'zinc|kem gluconat|kem sulfat'],
    copper: ['Đồng', '', 'dong sulfat|dong gluconat|gysudo'],
    manganese: ['Mangan', '', 'mangan gluconat|mangan sulfat'],
    indapamide: ['Indapamid', 'thiazide kwasting', 'indapamid|natrilix|natrixam'],
    hydrochlorothiazide: ['Hydroclorothiazid', 'thiazide kwasting', 'hydroclorothiazid|hydrochlorothiazid|hctz'],
    nifedipine: ['Nifedipin', 'dhp', 'nifedipin|adalat'],
    methyldopa: ['Methyldopa', '', 'methyldopa|aldomet'],
    eperisone: ['Eperison', 'musclerelax', 'eperison|myonal'],
    thiocolchicoside: ['Thiocolchicosid', 'musclerelax', 'thiocolchicosid|lucitromyl|coltramyl']
  };

  function hlxDdiNorm(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function hlxDdiBrandKey(name) {
    const full = String(name || '');
    const head = full.split('(')[0];
    const base = head.trim() ? head : full.replace(/\([^)]*\)/g, ' ');
    return hlxDdiNorm(base.replace(/\d+([.,]\d+)?\s*(mg|mcg|g|ml|iu|%)?/gi, ' '));
  }
  const HLX_DDI_ALIASES = (() => {
    const out = [];
    Object.keys(HLX_DDI_ING).forEach((id) => {
      String(HLX_DDI_ING[id][2] || '').split('|').forEach((a) => {
        a = hlxDdiNorm(a);
        if (a) out.push([a, id]);
      });
    });
    return out;
  })();
  function hlxDdiAutoIds(normName) {
    const hay = ' ' + normName;
    const ids = [];
    HLX_DDI_ALIASES.forEach((p) => {
      if (hay.indexOf(' ' + p[0]) !== -1 && ids.indexOf(p[1]) === -1) ids.push(p[1]);
    });
    return ids;
  }

  const HLX_DDI_RULES = [
    { a: ['nitrate'], b: ['pde5'], lv: 'contra', t: 'Nitrat/nicorandil + thuốc ức chế PDE5',
      why: 'Cùng giãn mạch qua cGMP → tụt huyết áp nặng, ngất, có thể gây thiếu máu cơ tim/nhồi máu.',
      adv: 'Không dùng chung. Chỉ dùng nitrat sau ≥24 giờ kể từ liều sildenafil/vardenafil, ≥48 giờ với tadalafil.' },
    { a: ['maoi'], b: ['tramadol', 'ssri', 'dextromethorphan', 'pethidine'], lv: 'contra', t: 'Thuốc ức chế MAO + tramadol/SSRI/dextromethorphan/pethidin',
      why: 'Tăng serotonin quá mức → hội chứng serotonin (sốt cao, co giật, rối loạn ý thức), có thể tử vong.',
      adv: 'Không dùng chung; phải có thời gian rửa thuốc theo nhãn (thường ≥2 tuần).' },
    { a: ['ketorolac'], b: ['nsaid', 'aspirin'], lv: 'contra', t: 'Ketorolac + NSAID/aspirin khác', same: true,
      why: 'Cộng hưởng độc tính: xuất huyết tiêu hóa, chảy máu, suy thận. Nhãn ketorolac chống chỉ định phối hợp.',
      adv: 'Chỉ giữ một thuốc giảm đau kháng viêm.' },
    { a: ['simvastatin', 'lovastatin'], b: ['itraconazole', 'ketoconazole', 'clarithromycin', 'erythromycin'], lv: 'contra',
      t: 'Simvastatin/lovastatin + thuốc ức chế CYP3A4 mạnh',
      why: 'Nồng độ statin tăng nhiều lần → nguy cơ tiêu cơ vân, suy thận cấp. Nhãn chống chỉ định.',
      adv: 'Không dùng chung; tạm ngưng statin trong đợt kháng sinh/kháng nấm hoặc đổi thuốc.' },
    { a: ['tizanidine'], b: ['ciprofloxacin', 'fluvoxamine'], lv: 'contra', t: 'Tizanidin + ciprofloxacin/fluvoxamin',
      why: 'Ức chế CYP1A2 làm nồng độ tizanidin tăng mạnh → hạ huyết áp nặng, an thần, chậm nhịp.',
      adv: 'Không dùng chung; đổi kháng sinh hoặc thuốc giãn cơ.' },
    { a: ['ergotamine'], b: ['clarithromycin', 'erythromycin', 'itraconazole', 'ketoconazole'], lv: 'contra',
      t: 'Ergotamin + macrolid/azol ức chế CYP3A4',
      why: 'Tăng nồng độ ergotamin → co mạch nặng, thiếu máu chi/não (ergotism).',
      adv: 'Không dùng chung.' },
    { a: ['arni'], b: ['acei'], lv: 'contra', t: 'Sacubitril/valsartan + ức chế men chuyển',
    why: 'Nguy cơ phù mạch nặng. Nhãn chống chỉ định; phải ngừng ACEi ≥36 giờ trước khi dùng sacubitril/valsartan.',
    adv: 'Không dùng chung.' },
  { a: ['maoi'], b: ['linezolid', 'triptan', 'carbamazepine', 'methyldopa'], lv: 'contra', t: 'Thuốc ức chế MAO + linezolid/triptan/carbamazepin/methyldopa',
    why: 'Nguy cơ hội chứng serotonin, cơn tăng huyết áp hoặc tăng độc tính (nhãn các thuốc này chống chỉ định phối hợp với MAOI).',
    adv: 'Không dùng chung; cần thời gian rửa thuốc theo nhãn.' },
  { a: ['triptan'], b: ['ergotamine'], lv: 'contra', t: 'Triptan + ergotamin',
    why: 'Cộng hưởng co mạch kéo dài → thiếu máu mạch vành/ngoại biên. Nhãn chống chỉ định dùng trong vòng 24 giờ.',
    adv: 'Không dùng chung; cách nhau ít nhất 24 giờ.' },
  { a: ['simvastatin', 'lovastatin'], b: ['gemfibrozil', 'cyclosporine'], lv: 'contra', t: 'Simvastatin/lovastatin + gemfibrozil/ciclosporin',
    why: 'Tăng mạnh nồng độ statin → tiêu cơ vân, suy thận cấp. Nhãn chống chỉ định.',
    adv: 'Không dùng chung; đổi statin hoặc fibrat.' },
  { a: ['repaglinide'], b: ['gemfibrozil'], lv: 'contra', t: 'Repaglinid + gemfibrozil',
    why: 'Gemfibrozil làm tăng mạnh nồng độ repaglinid → hạ đường huyết nặng, kéo dài.',
    adv: 'Không dùng chung.' },
  { a: ['ivabradine'], b: ['ketoconazole', 'itraconazole', 'clarithromycin', 'erythromycin'], lv: 'contra', t: 'Ivabradin + ức chế CYP3A4 mạnh',
    why: 'Tăng nồng độ ivabradin → chậm nhịp tim nặng, block dẫn truyền. Nhãn chống chỉ định.',
    adv: 'Không dùng chung.' },
  { a: ['domperidone'], b: ['ketoconazole', 'itraconazole', 'clarithromycin', 'erythromycin'], lv: 'contra', t: 'Domperidon + ức chế CYP3A4 mạnh/macrolid',
    why: 'Tăng nồng độ domperidon, kéo dài QT → nguy cơ loạn nhịp thất (xoắn đỉnh).',
    adv: 'Không dùng chung; đổi thuốc chống nôn/kháng sinh.' },
  { a: ['ticagrelor'], b: ['ketoconazole', 'itraconazole', 'clarithromycin'], lv: 'contra', t: 'Ticagrelor + ức chế CYP3A4 mạnh',
    why: 'Tăng nồng độ ticagrelor nhiều lần → nguy cơ chảy máu. Nhãn chống chỉ định.',
    adv: 'Không dùng chung.' },
  { a: ['febuxostat'], b: ['azathioprine', 'mercaptopurine'], lv: 'contra', t: 'Febuxostat + azathioprin/mercaptopurin',
    why: 'Ức chế xanthin oxidase làm tăng nồng độ thuốc ức chế miễn dịch → ức chế tủy nặng. Nhãn chống chỉ định.',
    adv: 'Không dùng chung.' },
  { a: ['colchicine'], b: ['clarithromycin', 'erythromycin', 'ketoconazole', 'itraconazole', 'cyclosporine'], lv: 'major', t: 'Colchicin + ức chế CYP3A4/P-gp',
    why: 'Tăng nồng độ colchicin → ngộ độc (tiêu chảy nặng, ức chế tủy, suy đa cơ quan); đặc biệt nguy hiểm khi suy thận/gan.',
    adv: 'Tránh phối hợp hoặc giảm liều colchicin mạnh; chống chỉ định nếu có suy thận/gan.' },
  { a: ['anticoag'], b: ['anticoag'], lv: 'major', t: 'Hai thuốc chống đông cùng lúc', same: true,
    why: 'Cộng hưởng tác dụng → nguy cơ chảy máu nặng.',
    adv: 'Thường chỉ dùng một thuốc chống đông (trừ giai đoạn chuyển đổi có kế hoạch).' },
  { a: ['doac'], b: ['ketoconazole', 'itraconazole'], lv: 'major', t: 'DOAC + ketoconazol/itraconazol',
    why: 'Tăng nồng độ thuốc chống đông đường uống → nguy cơ chảy máu.',
    adv: 'Tránh phối hợp hoặc đổi thuốc.' },
  { a: ['aliskiren'], b: ['acei', 'arb'], lv: 'major', t: 'Aliskiren + ACEi/ARB',
    why: 'Phong tỏa kép hệ renin-angiotensin → tăng kali, suy thận; chống chỉ định ở bệnh nhân đái tháo đường.',
    adv: 'Tránh phối hợp.' },
  { a: ['opioid'], b: ['benzodiazepine'], lv: 'major', t: 'Opioid/tramadol + benzodiazepin',
    why: 'Ức chế hô hấp, hôn mê, có thể tử vong (cảnh báo hộp của nhà sản xuất).',
    adv: 'Tránh phối hợp; nếu bắt buộc dùng liều thấp nhất, thời gian ngắn, theo dõi sát.' },
  { a: ['bblocker'], b: ['ndhp'], lv: 'major', t: 'Chẹn beta + verapamil/diltiazem',
    why: 'Nguy cơ chậm nhịp nặng, block nhĩ thất, suy tim.',
    adv: 'Tránh phối hợp (nhất là đường tiêm); nếu cần phải theo dõi nhịp, ECG.' },
  { a: ['ivabradine'], b: ['ndhp'], lv: 'major', t: 'Ivabradin + verapamil/diltiazem',
    why: 'Tăng nồng độ ivabradin và cộng hưởng làm chậm nhịp.',
    adv: 'Không khuyến cáo phối hợp.' },
  { a: ['amiodarone'], b: ['clarithromycin', 'erythromycin', 'azithromycin', 'spiramycin', 'moxifloxacin', 'levofloxacin', 'sulpiride'], lv: 'major', t: 'Amiodaron + thuốc kéo dài QT',
    why: 'Cộng hưởng kéo dài QT → nguy cơ xoắn đỉnh, loạn nhịp thất.',
    adv: 'Tránh phối hợp hoặc theo dõi ECG, điện giải.' },
  { a: ['amiodarone'], b: ['warfarin', 'acenocoumarol'], lv: 'major', t: 'Amiodaron + warfarin/acenocoumarol',
    why: 'Amiodaron làm tăng mạnh tác dụng warfarin (tăng INR).', adv: 'Giảm liều warfarin và theo dõi INR sát.' },
  { a: ['carbamazepine'], b: ['clarithromycin', 'erythromycin', 'verapamil', 'diltiazem'], lv: 'major', t: 'Carbamazepin + macrolid/verapamil/diltiazem',
    why: 'Tăng nồng độ carbamazepin → ngộ độc (chóng mặt, nhìn đôi, thất điều).', adv: 'Tránh hoặc theo dõi nồng độ thuốc.' },
  { a: ['valproate'], b: ['carbapenem'], lv: 'major', t: 'Valproat + carbapenem',
    why: 'Carbapenem làm giảm mạnh nồng độ valproat → mất kiểm soát cơn co giật.', adv: 'Tránh phối hợp; dùng kháng sinh khác.' },
  { a: ['statin'], b: ['statin'], lv: 'major', t: 'Hai statin cùng lúc', same: true,
    why: 'Không tăng hiệu quả mà tăng nguy cơ độc tính cơ, gan.', adv: 'Chỉ giữ một statin.' },
  { a: ['sulfonylurea'], b: ['sulfonylurea'], lv: 'major', t: 'Hai sulfonylurea cùng lúc', same: true,
    why: 'Nguy cơ hạ đường huyết nặng.', adv: 'Chỉ giữ một sulfonylurea.' },
  { a: ['ssri'], b: ['ssri'], lv: 'major', t: 'Hai SSRI cùng lúc', same: true,
    why: 'Nguy cơ hội chứng serotonin.', adv: 'Chỉ giữ một thuốc (chuyển đổi cần có kế hoạch).' },
  { a: ['acei'], b: ['acei'], lv: 'major', t: 'Hai ACEi cùng lúc', same: true,
    why: 'Tăng nguy cơ hạ huyết áp, tăng kali, suy thận mà không thêm lợi ích.', adv: 'Chỉ giữ một thuốc.' },
  { a: ['arb'], b: ['arb'], lv: 'major', t: 'Hai ARB cùng lúc', same: true,
    why: 'Tăng nguy cơ hạ huyết áp, tăng kali, suy thận mà không thêm lợi ích.', adv: 'Chỉ giữ một thuốc.' },
    { a: ['clopidogrel'], b: ['omeprazole', 'esomeprazole'], lv: 'major', t: 'Clopidogrel + omeprazol/esomeprazol',
      why: 'Omeprazol/esomeprazol ức chế CYP2C19 → giảm chuyển clopidogrel thành chất có hoạt tính, giảm tác dụng chống kết tập tiểu cầu.',
      adv: 'Nên đổi PPI ít ảnh hưởng CYP2C19 (vd pantoprazol, rabeprazol) hoặc cân nhắc có cần PPI hay không.' },
    { a: ['antiplatelet', 'anticoag'], b: ['nsaid'], lv: 'major', t: 'Thuốc chống kết tập/chống đông + NSAID',
      why: 'NSAID làm tổn thương niêm mạc dạ dày và ức chế tiểu cầu → tăng nguy cơ xuất huyết tiêu hóa và chảy máu.',
      adv: 'Hạn chế NSAID; nếu bắt buộc dùng thì thời gian ngắn, liều thấp và cân nhắc bảo vệ dạ dày.' },
    { a: ['anticoag'], b: ['antiplatelet'], lv: 'major', t: 'Thuốc chống đông + thuốc chống kết tập tiểu cầu',
      why: 'Cộng hưởng tác dụng → tăng nguy cơ chảy máu. Có thể là chủ ý (ví dụ sau đặt stent kèm rung nhĩ).',
      adv: 'Chỉ phối hợp khi có chỉ định rõ, xác định thời gian dùng và theo dõi chảy máu.' },
    { a: ['nsaid'], b: ['nsaid'], lv: 'major', t: 'Hai NSAID cùng lúc', same: true, skipIf: ['ketorolac'],
      why: 'Không tăng hiệu quả nhưng tăng độc tính tiêu hóa, thận, tim mạch.',
      adv: 'Chỉ giữ một NSAID.' },
    { a: ['acei'], b: ['arb'], lv: 'major', skipIf: ['arni'], t: 'Ức chế men chuyển + chẹn thụ thể angiotensin',
      why: 'Phong tỏa kép hệ renin-angiotensin → tăng kali máu, hạ huyết áp, suy thận cấp mà không thêm lợi ích rõ.',
      adv: 'Thường tránh phối hợp.' },
    { a: ['warfarin', 'acenocoumarol'], b: ['clarithromycin', 'erythromycin', 'fluconazole', 'ketoconazole', 'itraconazole', 'ciprofloxacin', 'levofloxacin', 'metronidazole', 'cotrimoxazole'],
      lv: 'major', t: 'Warfarin/acenocoumarol + kháng sinh/kháng nấm',
      why: 'Làm tăng tác dụng warfarin (tăng INR) → nguy cơ chảy máu.',
      adv: 'Theo dõi INR sát, cân nhắc đổi thuốc hoặc chỉnh liều warfarin.' },
    { a: ['tramadol'], b: ['ssri'], lv: 'major', t: 'Tramadol + SSRI',
      why: 'Nguy cơ hội chứng serotonin và co giật; fluoxetin/paroxetin còn làm giảm tác dụng giảm đau của tramadol (ức chế CYP2D6).',
      adv: 'Tránh phối hợp hoặc theo dõi sát; cân nhắc thuốc giảm đau khác.' },
    { a: ['digoxin'], b: ['amiodarone', 'clarithromycin', 'erythromycin', 'verapamil'], lv: 'major', t: 'Digoxin + thuốc làm tăng nồng độ digoxin',
      why: 'Tăng nồng độ digoxin → ngộ độc (buồn nôn, loạn nhịp, rối loạn thị giác).',
      adv: 'Giảm liều digoxin/theo dõi nồng độ và ECG.' },
    { a: ['theophylline'], b: ['ciprofloxacin', 'clarithromycin', 'erythromycin'], lv: 'major', t: 'Theophyllin + ciprofloxacin/macrolid',
      why: 'Giảm thanh thải theophyllin → ngộ độc (nôn, loạn nhịp, co giật).',
      adv: 'Theo dõi nồng độ theophyllin, giảm liều hoặc đổi kháng sinh.' },
    { a: ['methotrexate'], b: ['nsaid', 'cotrimoxazole'], lv: 'major', t: 'Methotrexat + NSAID/co-trimoxazol',
      why: 'Giảm thải methotrexat hoặc cộng độc tính → ức chế tủy, độc thận.',
      adv: 'Tránh phối hợp hoặc theo dõi công thức máu, chức năng thận.' },
    { a: ['spironolactone'], b: ['potassium'], lv: 'major', t: 'Spironolacton + kali clorid',
      why: 'Cộng hưởng tăng kali máu → loạn nhịp tim.',
      adv: 'Tránh phối hợp hoặc theo dõi kali máu sát.' },
    { a: ['statin'], b: ['gemfibrozil'], lv: 'major', skipIf: ['simvastatin', 'lovastatin'], t: 'Statin + gemfibrozil',
      why: 'Tăng nguy cơ bệnh cơ/tiêu cơ vân.',
      adv: 'Tránh; nếu cần fibrat nên chọn fenofibrat với liều thấp và theo dõi CK, triệu chứng cơ.' },
    { a: ['allopurinol'], b: ['azathioprine', 'mercaptopurine'], lv: 'major', t: 'Allopurinol + azathioprin/mercaptopurin',
      why: 'Giảm chuyển hóa azathioprin → ức chế tủy xương nặng.',
      adv: 'Giảm liều azathioprin theo hướng dẫn và theo dõi công thức máu.' },
    { a: ['lithium'], b: ['nsaid', 'raas', 'thiazide'], lv: 'major', t: 'Lithi + NSAID/ACEi/ARB/thiazid',
      why: 'Giảm thải lithi → tăng nồng độ, ngộ độc lithi.',
      adv: 'Theo dõi nồng độ lithi hoặc tránh phối hợp.' },
    { a: ['raas'], b: ['nsaid'], lv: 'moderate', t: 'ACEi/ARB + NSAID',
      why: 'NSAID làm giảm tác dụng hạ áp và tăng nguy cơ suy thận cấp, tăng kali, nhất là người lớn tuổi, mất nước hoặc có bệnh thận.',
      adv: 'Theo dõi huyết áp, creatinin/eGFR, kali máu; hạn chế NSAID dài ngày.' },
    { a: ['sulfonylurea'], b: ['fibrate'], lv: 'moderate', t: 'Sulfonylurea + fibrat',
      why: 'Có thể làm tăng tác dụng hạ đường huyết của sulfonylurea.',
      adv: 'Theo dõi đường huyết, dặn bệnh nhân dấu hiệu hạ đường huyết.' },
    { a: ['sulfonylurea'], b: ['fluconazole', 'ketoconazole', 'ciprofloxacin', 'levofloxacin'], lv: 'moderate', t: 'Sulfonylurea + azol/quinolon',
      why: 'Nguy cơ hạ hoặc rối loạn đường huyết.',
      adv: 'Theo dõi đường huyết trong đợt dùng chung.' },
    { a: ['statin'], b: ['fenofibrate'], lv: 'moderate', t: 'Statin + fenofibrat',
      why: 'Tăng nhẹ nguy cơ độc tính trên cơ.',
      adv: 'Theo dõi đau cơ, CK nếu có triệu chứng.' },
    { a: ['raas'], b: ['kspare'], lv: 'moderate', t: 'ACEi/ARB + spironolacton/kali',
      why: 'Nguy cơ tăng kali máu.',
      adv: 'Theo dõi kali máu và creatinin.' },
    { a: ['corticoid'], b: ['nsaid'], lv: 'moderate', t: 'Corticoid + NSAID',
      why: 'Tăng nguy cơ loét và xuất huyết tiêu hóa.',
      adv: 'Cân nhắc bảo vệ dạ dày, dùng ngắn ngày.' },
    { a: ['nsaid'], b: ['ssri'], lv: 'moderate', t: 'NSAID + SSRI',
      why: 'Tăng nguy cơ chảy máu tiêu hóa.',
      adv: 'Cân nhắc bảo vệ dạ dày.' },
    { a: ['nsaid'], b: ['furosemide'], lv: 'moderate', t: 'NSAID + furosemid',
      why: 'Giảm tác dụng lợi tiểu, tăng nguy cơ suy thận.',
      adv: 'Theo dõi cân nặng, huyết áp, chức năng thận.' },
    { a: ['quinolone'], b: ['corticoid'], lv: 'moderate', t: 'Quinolon + corticoid',
      why: 'Tăng nguy cơ viêm/đứt gân.',
      adv: 'Dặn bệnh nhân ngưng và báo ngay khi đau gân.' },
    { a: ['quinolone', 'tetracycline', 'levothyroxine', 'bisphosphonate'], b: ['chelator'], lv: 'moderate', t: 'Thuốc bị giảm hấp thu bởi Mg/Ca/Fe/nhôm',
      why: 'Tạo phức khó hấp thu ở ruột nên giảm nồng độ thuốc.',
      adv: 'Uống cách nhau ít nhất 2–6 giờ (đọc nhãn từng thuốc).' },
    { a: ['warfarin', 'acenocoumarol'], b: ['fenofibrate'], lv: 'moderate', t: 'Warfarin/acenocoumarol + fenofibrat',
      why: 'Có thể tăng INR.', adv: 'Theo dõi INR.' },
    { a: ['amlodipine'], b: ['simvastatin'], lv: 'moderate', t: 'Amlodipin + simvastatin',
      why: 'Tăng nồng độ simvastatin → nguy cơ độc tính cơ.',
      adv: 'Giới hạn simvastatin ≤20 mg/ngày hoặc đổi statin.' },
    { a: ['opioid'], b: ['gabapentin'], lv: 'moderate', t: 'Opioid/tramadol + gabapentin/pregabalin',
    why: 'Cộng hưởng ức chế thần kinh trung ương và hô hấp.',
    adv: 'Dùng liều thấp nhất, theo dõi an thần/hô hấp, nhất là người lớn tuổi.' },
  { a: ['atorvastatin'], b: ['clarithromycin', 'itraconazole'], lv: 'moderate', t: 'Atorvastatin + clarithromycin/itraconazol',
    why: 'Tăng nồng độ atorvastatin → nguy cơ độc tính cơ.',
    adv: 'Giới hạn liều atorvastatin hoặc tạm ngưng trong đợt kháng sinh/kháng nấm.' },
  { a: ['ppi'], b: ['ppi'], lv: 'moderate', t: 'Hai thuốc ức chế bơm proton', same: true,
    why: 'Cùng nhóm, không tăng hiệu quả mà tăng tác dụng phụ.', adv: 'Chỉ giữ một PPI.' },
  { a: ['corticoid'], b: ['sulfonylurea', 'metformin', 'insulin'], lv: 'moderate', t: 'Corticoid + thuốc hạ đường huyết',
      why: 'Corticoid làm tăng đường huyết, giảm hiệu quả thuốc đái tháo đường.',
      adv: 'Theo dõi đường huyết, có thể cần chỉnh liều.' },
    { a: ['sulpiride'], b: ['amiodarone', 'clarithromycin', 'erythromycin', 'azithromycin', 'spiramycin', 'moxifloxacin', 'levofloxacin', 'domperidone'], lv: 'major', t: 'Sulpirid + thuốc kéo dài QT',
      why: 'Cộng hưởng kéo dài khoảng QT → nguy cơ xoắn đỉnh, loạn nhịp thất.', adv: 'Tránh phối hợp; nếu cần phải theo dõi ECG và điện giải (K, Mg).' },
    { a: ['fibrate'], b: ['fibrate'], lv: 'major', same: true, t: 'Hai fibrat cùng lúc',
      why: 'Không tăng hiệu quả mà tăng nguy cơ bệnh cơ/tiêu cơ vân, độc gan.', adv: 'Chỉ giữ một fibrat.' },
    { a: ['methotrexate'], b: ['penicillin'], lv: 'major', t: 'Methotrexat + penicilin/amoxicilin',
      why: 'Penicilin làm giảm thải trừ methotrexat qua thận → tăng độc tính (ức chế tủy, loét niêm mạc).', adv: 'Tránh hoặc theo dõi công thức máu, chức năng thận, nồng độ methotrexat.' },
    { a: ['vka'], b: ['azithromycin'], lv: 'moderate', t: 'Warfarin/acenocoumarol + azithromycin',
      why: 'Có thể làm tăng INR và nguy cơ chảy máu.', adv: 'Theo dõi INR trong và sau đợt kháng sinh.' },
    { a: ['vka'], b: ['ciprofibrate'], lv: 'moderate', t: 'Warfarin/acenocoumarol + ciprofibrat',
      why: 'Fibrat làm tăng tác dụng thuốc chống đông kháng vitamin K (tăng INR).', adv: 'Theo dõi INR sát, có thể cần giảm liều thuốc chống đông.' },
    { a: ['vka'], b: ['tetracycline'], lv: 'moderate', t: 'Warfarin/acenocoumarol + doxycyclin/tetracyclin',
      why: 'Có thể làm tăng INR.', adv: 'Theo dõi INR.' },
    { a: ['azithromycin'], b: ['digoxin'], lv: 'moderate', t: 'Azithromycin + digoxin',
      why: 'Có thể tăng nồng độ digoxin (ức chế P-gp) → nguy cơ ngộ độc digoxin.', adv: 'Theo dõi triệu chứng, nồng độ digoxin và ECG.' },
    { a: ['azithromycin'], b: ['colchicine'], lv: 'moderate', t: 'Azithromycin + colchicin',
      why: 'Có thể tăng nồng độ colchicin → nguy cơ ngộ độc, nhất là khi suy thận.', adv: 'Theo dõi triệu chứng tiêu hóa/độc tính; giảm liều colchicin nếu cần.' },
    { a: ['azithromycin', 'spiramycin'], b: ['domperidone'], lv: 'moderate', t: 'Macrolid + domperidon',
      why: 'Cộng hưởng nguy cơ kéo dài QT.', adv: 'Tránh phối hợp ở bệnh nhân có bệnh tim, rối loạn điện giải.' },
    { a: ['statin'], b: ['ciprofibrate'], lv: 'moderate', t: 'Statin + ciprofibrat',
      why: 'Tăng nguy cơ bệnh cơ/tiêu cơ vân.', adv: 'Theo dõi đau cơ, CK nếu có triệu chứng.' },
    { a: ['thiazide'], b: ['nsaid'], lv: 'moderate', t: 'Thiazid/indapamid + NSAID',
      why: 'NSAID làm giảm tác dụng lợi tiểu, hạ áp và tăng nguy cơ suy thận cấp.', adv: 'Theo dõi huyết áp, creatinin/eGFR, điện giải.' },
    { a: ['thiazide'], b: ['sulfonylurea', 'metformin', 'insulin'], lv: 'moderate', t: 'Thiazid/indapamid + thuốc hạ đường huyết',
      why: 'Thiazid có thể làm tăng đường huyết, giảm hiệu quả thuốc đái tháo đường.', adv: 'Theo dõi đường huyết, chỉnh liều nếu cần.' },
    { a: ['thiazide'], b: ['thiazide'], lv: 'moderate', same: true, t: 'Hai thuốc lợi tiểu thiazid/tương tự',
      why: 'Tăng nguy cơ hạ natri, hạ kali, mất nước mà không thêm lợi ích rõ.', adv: 'Thường chỉ giữ một thuốc; kiểm tra có chủ ý hay không.' },
    { a: ['kwasting'], b: ['digoxin'], lv: 'moderate', t: 'Lợi tiểu thải kali/acetazolamid + digoxin',
      why: 'Hạ kali máu làm tăng độc tính của digoxin (loạn nhịp).', adv: 'Theo dõi kali, magnesi và ECG.' },
    { a: ['kwasting'], b: ['amiodarone'], lv: 'moderate', t: 'Lợi tiểu thải kali/acetazolamid + amiodaron',
      why: 'Hạ kali/magnesi làm tăng nguy cơ kéo dài QT và loạn nhịp.', adv: 'Theo dõi điện giải và ECG.' },
    { a: ['corticoid'], b: ['loop', 'thiazide', 'acetazolamide'], lv: 'moderate', t: 'Corticoid + lợi tiểu thải kali/acetazolamid',
      why: 'Cộng hưởng gây hạ kali máu.', adv: 'Theo dõi kali máu, bổ sung nếu cần.' },
    { a: ['calcium'], b: ['thiazide'], lv: 'minor', t: 'Calci + thiazid/indapamid',
      why: 'Thiazid giảm thải calci qua thận → có thể tăng calci máu khi dùng calci liều cao kéo dài.', adv: 'Theo dõi calci máu nếu dùng lâu dài.' },
    { a: ['acetazolamide'], b: ['aspirin'], lv: 'moderate', t: 'Acetazolamid + aspirin',
      why: 'Aspirin liều cao làm tăng độc tính acetazolamid (toan chuyển hóa, ngộ độc thần kinh) và ngược lại.', adv: 'Tránh aspirin liều cao; theo dõi nếu bắt buộc.' },
    { a: ['acetazolamide'], b: ['lithium'], lv: 'moderate', t: 'Acetazolamid + lithi',
      why: 'Acetazolamid làm tăng thải lithi, giảm nồng độ lithi.', adv: 'Theo dõi nồng độ lithi.' },
    { a: ['acetazolamide'], b: ['carbamazepine'], lv: 'moderate', t: 'Acetazolamid + carbamazepin',
      why: 'Tăng nồng độ carbamazepin và nguy cơ hạ natri máu.', adv: 'Theo dõi nồng độ carbamazepin và natri máu.' },
    { a: ['acetazolamide'], b: ['metformin'], lv: 'minor', t: 'Acetazolamid + metformin',
      why: 'Cùng có thể gây toan chuyển hóa → tăng nguy cơ nhiễm toan lactic.', adv: 'Thận trọng khi suy thận; theo dõi điện giải, bicarbonat.' },
    { a: ['methyldopa'], b: ['iron'], lv: 'moderate', t: 'Methyldopa + sắt',
      why: 'Sắt làm giảm hấp thu methyldopa → giảm tác dụng hạ áp.', adv: 'Uống cách nhau ≥2 giờ; theo dõi huyết áp.' },
    { a: ['methyldopa'], b: ['lithium'], lv: 'moderate', t: 'Methyldopa + lithi',
      why: 'Có thể gây độc thần kinh do lithi dù nồng độ lithi chưa tăng.', adv: 'Tránh hoặc theo dõi sát triệu chứng thần kinh.' },
    { a: ['methyldopa'], b: ['nsaid'], lv: 'minor', t: 'Methyldopa + NSAID',
      why: 'NSAID có thể làm giảm tác dụng hạ áp.', adv: 'Theo dõi huyết áp.' },
    { a: ['dhp'], b: ['ndhp'], lv: 'moderate', t: 'Amlodipin/nifedipin + diltiazem/verapamil',
      why: 'Diltiazem/verapamil ức chế CYP3A4 làm tăng nồng độ nhóm dihydropyridin → hạ huyết áp, phù, nhịp nhanh phản xạ.', adv: 'Theo dõi huyết áp; cân nhắc giảm liều dihydropyridin.' },
    { a: ['dhp'], b: ['clarithromycin', 'erythromycin', 'ketoconazole', 'itraconazole'], lv: 'moderate', t: 'Amlodipin/nifedipin + ức chế CYP3A4 mạnh',
      why: 'Tăng nồng độ thuốc chẹn kênh calci → hạ huyết áp, phù.', adv: 'Theo dõi huyết áp, cân nhắc giảm liều.' },
    { a: ['dhp'], b: ['dhp'], lv: 'moderate', same: true, t: 'Hai thuốc chẹn kênh calci dihydropyridin',
      why: 'Cùng nhóm, không tăng hiệu quả mà tăng tác dụng phụ (phù, hạ áp).', adv: 'Chỉ giữ một thuốc, trừ khi thuốc phối hợp có chủ ý.' },
    { a: ['sulpiride'], b: ['aluminium'], lv: 'moderate', t: 'Sulpirid + antacid nhôm/magnesi',
      why: 'Antacid làm giảm hấp thu sulpirid.', adv: 'Uống cách nhau ≥2 giờ.' },
    { a: ['sulpiride', 'sedhist'], b: ['benzodiazepine', 'gabapentin', 'opioid'], lv: 'moderate', t: 'Sulpirid/kháng histamin an thần + benzodiazepin/opioid/gabapentinoid',
      why: 'Cộng hưởng ức chế thần kinh trung ương: buồn ngủ, giảm tỉnh táo, ức chế hô hấp.', adv: 'Dùng liều thấp nhất, thận trọng ở người lớn tuổi, dặn tránh lái xe.' },
    { a: ['neuroleptic'], b: ['neuroleptic'], lv: 'moderate', same: true, t: 'Hai thuốc an thần kinh/phenothiazin',
      why: 'Cộng hưởng an thần, hạ huyết áp, kéo dài QT, triệu chứng ngoại tháp.', adv: 'Chỉ giữ một thuốc nếu không có chỉ định phối hợp rõ.' },
    { a: ['sedhist'], b: ['sulpiride'], lv: 'moderate', skipIf: ['alimemazine'], t: 'Kháng histamin an thần + sulpirid',
      why: 'Cộng hưởng an thần, giảm tỉnh táo.', adv: 'Dặn bệnh nhân tránh lái xe/vận hành máy.' },
    { a: ['rupatadine'], b: ['clarithromycin', 'erythromycin', 'ketoconazole', 'itraconazole'], lv: 'moderate', t: 'Rupatadin + ức chế CYP3A4 mạnh',
      why: 'Tăng nồng độ rupatadin → nguy cơ tác dụng phụ (buồn ngủ, QT).', adv: 'Tránh phối hợp hoặc đổi thuốc.' },
    { a: ['antihist'], b: ['antihist'], lv: 'minor', same: true, t: 'Hai thuốc kháng histamin H1',
      why: 'Cùng nhóm, tăng tác dụng phụ (buồn ngủ, khô miệng) mà ít thêm lợi ích.', adv: 'Thường chỉ giữ một thuốc.' },
    { a: ['bilastine'], b: ['ketoconazole', 'erythromycin', 'diltiazem', 'verapamil'], lv: 'minor', t: 'Bilastin + ức chế P-gp',
      why: 'Tăng nồng độ bilastin trong máu.', adv: 'Theo dõi tác dụng phụ.' },
    { a: ['musclerelax'], b: ['musclerelax'], lv: 'moderate', same: true, t: 'Hai thuốc giãn cơ',
      why: 'Cộng hưởng an thần, chóng mặt, hạ huyết áp.', adv: 'Chỉ giữ một thuốc giãn cơ.' },
    { a: ['tenofovir'], b: ['nsaid'], lv: 'moderate', t: 'Tenofovir + NSAID',
      why: 'Tăng nguy cơ tổn thương thận (độc thận cộng hưởng).', adv: 'Tránh NSAID liều cao/kéo dài; theo dõi creatinin, eGFR.' },
    { a: ['tenofovir'], b: ['acyclovir'], lv: 'moderate', t: 'Tenofovir + aciclovir',
      why: 'Cạnh tranh bài xuất ở ống thận và cùng độc thận → tăng nồng độ cả hai thuốc.', adv: 'Theo dõi chức năng thận; chỉnh liều theo độ thanh thải creatinin.' },
    { a: ['acyclovir'], b: ['cyclosporine'], lv: 'moderate', t: 'Aciclovir + ciclosporin',
      why: 'Cộng hưởng độc thận.', adv: 'Theo dõi chức năng thận, bù đủ dịch.' },
    { a: ['acyclovir'], b: ['theophylline'], lv: 'minor', t: 'Aciclovir + theophyllin',
      why: 'Aciclovir có thể làm tăng nồng độ theophyllin.', adv: 'Theo dõi triệu chứng ngộ độc theophyllin.' },
    { a: ['inhcs'], b: ['ketoconazole', 'itraconazole', 'clarithromycin'], lv: 'moderate', t: 'Corticoid hít/xịt mũi + ức chế CYP3A4 mạnh',
      why: 'Tăng tác dụng toàn thân của budesonid/fluticason (hội chứng Cushing, ức chế thượng thận).', adv: 'Tránh phối hợp kéo dài; theo dõi tác dụng toàn thân.' },
    { a: ['progestogen'], b: ['carbamazepine'], lv: 'moderate', t: 'Progesteron/dydrogesteron + carbamazepin',
      why: 'Carbamazepin cảm ứng enzym gan, làm giảm nồng độ progestogen → giảm hiệu quả.', adv: 'Theo dõi đáp ứng điều trị, cân nhắc tăng liều hoặc đổi thuốc.' },
    { a: ['progestogen'], b: ['ketoconazole', 'itraconazole', 'clarithromycin'], lv: 'minor', t: 'Progestogen + ức chế CYP3A4 mạnh',
      why: 'Có thể tăng nồng độ progestogen.', adv: 'Theo dõi tác dụng phụ.' },
    { a: ['progestogen'], b: ['progestogen'], lv: 'moderate', same: true, t: 'Hai thuốc progestogen cùng lúc',
      why: 'Trùng nhóm, nguy cơ quá liều nội tiết.', adv: 'Kiểm tra chỉ định; thường chỉ giữ một thuốc.' },
    { a: ['dutasteride'], b: ['diltiazem', 'verapamil', 'ketoconazole', 'itraconazole', 'clarithromycin'], lv: 'minor', t: 'Dutasterid + ức chế CYP3A4',
      why: 'Có thể tăng nồng độ dutasterid.', adv: 'Thường không cần chỉnh liều; theo dõi tác dụng phụ.' },
    { a: ['cefpodoxime'], b: ['aluminium', 'ppi'], lv: 'moderate', t: 'Cefpodoxim + antacid/PPI',
      why: 'Giảm pH dạ dày làm giảm hấp thu cefpodoxim → giảm hiệu quả kháng sinh.', adv: 'Uống antacid cách cefpodoxim ≥2 giờ; cân nhắc có cần PPI hay không.' },
    { a: ['adsorbent'], b: ['quinolone', 'tetracycline', 'levothyroxine', 'digoxin', 'cephalosporin', 'macrolide', 'iron', 'vka'], lv: 'moderate', t: 'Diosmectit (Smecta) + thuốc uống khác',
      why: 'Diosmectit có thể hấp phụ và làm giảm/chậm hấp thu thuốc uống dùng cùng lúc.', adv: 'Uống Smecta cách các thuốc khác ≥2 giờ.' },
    { a: ['racecadotril'], b: ['acei', 'arni'], lv: 'moderate', t: 'Racecadotril + ACEi/sacubitril',
      why: 'Cùng ức chế thoái giáng bradykinin → tăng nguy cơ phù mạch.', adv: 'Thận trọng; dặn bệnh nhân báo ngay khi sưng môi, mặt, lưỡi.' },
    { a: ['mucolytic'], b: ['codeine', 'dextromethorphan'], lv: 'moderate', t: 'Thuốc tiêu nhầy + thuốc ho trung ương',
      why: 'Thuốc ho ức chế phản xạ ho trong khi thuốc tiêu nhầy làm loãng đờm → đờm ứ đọng ở đường thở.', adv: 'Tránh phối hợp, nhất là ở trẻ em, người già, bệnh phổi mạn.' },
    { a: ['mucolytic'], b: ['mucolytic'], lv: 'minor', same: true, t: 'Hai thuốc tiêu nhầy/long đờm',
      why: 'Cùng nhóm, ít thêm lợi ích, tăng tác dụng phụ tiêu hóa.', adv: 'Thường chỉ giữ một thuốc.' },
    { a: ['acetylcysteine'], b: ['nitrate'], lv: 'moderate', t: 'Acetylcystein + nitrat',
      why: 'Acetylcystein làm tăng tác dụng giãn mạch của nitroglycerin → đau đầu, hạ huyết áp.', adv: 'Theo dõi huyết áp, triệu chứng đau đầu.' },
    { a: ['sboulardii'], b: ['azole'], lv: 'moderate', t: 'Saccharomyces boulardii + thuốc kháng nấm azol',
      why: 'Thuốc kháng nấm tiêu diệt men sống nên làm mất tác dụng của chế phẩm.', adv: 'Không nên dùng chung; dùng sau khi hết đợt kháng nấm.' },
    { a: ['sboulardii'], b: ['nystatin'], lv: 'minor', t: 'Saccharomyces boulardii + nystatin',
      why: 'Nystatin đường uống có thể tiêu diệt men sống (không áp dụng nếu nystatin dùng tại chỗ/đặt âm đạo).', adv: 'Xem đường dùng của nystatin; tránh dùng chung nếu là đường uống.' },
    { a: ['zinc'], b: ['copper'], lv: 'minor', t: 'Kẽm + đồng',
      why: 'Kẽm liều cao dùng lâu ngày làm giảm hấp thu đồng.', adv: 'Chỉ cần lưu ý khi dùng kéo dài.' },
    { a: ['vitamine'], b: ['anticoag', 'antiplatelet'], lv: 'minor', t: 'Vitamin E liều cao + thuốc chống đông/chống kết tập tiểu cầu',
      why: 'Vitamin E liều cao (≥400 UI) có thể làm tăng nguy cơ chảy máu.', adv: 'Theo dõi dấu hiệu chảy máu, INR nếu dùng warfarin/acenocoumarol.' },
    { a: ['piracetam'], b: ['vka'], lv: 'minor', t: 'Piracetam + warfarin/acenocoumarol',
      why: 'Piracetam liều cao có thể ảnh hưởng đông máu, làm thay đổi INR.', adv: 'Theo dõi INR khi bắt đầu hoặc ngừng piracetam.' },
    { a: ['alphachymo'], b: ['anticoag'], lv: 'minor', t: 'Alpha chymotrypsin + thuốc chống đông',
      why: 'Enzym có thể làm tăng nguy cơ chảy máu khi dùng cùng thuốc chống đông.', adv: 'Thận trọng, theo dõi dấu hiệu chảy máu.' },
    { a: ['vka'], b: ['cephalosporin', 'penicillin'], lv: 'minor', t: 'Warfarin/acenocoumarol + cephalosporin/penicilin',
      why: 'Kháng sinh phổ rộng có thể làm tăng INR (giảm vi khuẩn tạo vitamin K, một số cephalosporin ảnh hưởng đông máu).', adv: 'Theo dõi INR trong đợt kháng sinh.' },
    { a: ['spiramycin'], b: ['digoxin'], lv: 'minor', t: 'Spiramycin + digoxin',
      why: 'Có thể tăng nhẹ nồng độ digoxin.', adv: 'Theo dõi triệu chứng, nồng độ digoxin nếu cần.' },
    { a: ['warfarin', 'acenocoumarol'], b: ['paracetamol'], lv: 'minor', t: 'Warfarin/acenocoumarol + paracetamol',
      why: 'Paracetamol liều cao kéo dài có thể làm tăng INR.', adv: 'Theo dõi INR nếu dùng đều đặn.' }
  ];

  const HLX_DDI_DUP_MINOR = { vitaminc: 1, vitaminb6: 1, zinc: 1, simethicone: 1, magnesium: 1, calcium: 1, lactulose: 1, mecobalamin: 1, aluminium: 1, hyaluronate: 1 };
  function hlxDdiTopical(name) {
    const s = String(name || '');
    return /-\s*(lọ|tuýp|tuyp)\s*(\(|$)/i.test(s) || /(ophthalmic|nhỏ mắt|nhỏ mũi|xịt mũi|bôi ngoài da)/i.test(s);
  }
  function hlxDdiAnalyze(drugs, custom) {
    custom = custom || {};
    const list = drugs.map((d) => {
      const key = hlxDdiBrandKey(d.name);
      const cu = custom[key];
      const ignored = !!(cu && cu.indexOf('_none') !== -1);
      const ids = cu ? cu.filter((x) => x !== '_none' && HLX_DDI_ING[x]) : hlxDdiAutoIds(hlxDdiNorm(d.name));
      const topical = hlxDdiTopical(d.name);
      const tags = new Set();
      ids.forEach((id) => {
        const gtags = String(HLX_DDI_ING[id][1] || '').split(' ').filter(Boolean);
        if (topical && gtags.indexOf('inhcs') === -1) return;
        tags.add(id);
        gtags.forEach((t) => tags.add(t));
      });
      return { name: d.name, idx: d.idx, ref: d.ref, key, ids, tags, ignored, byUser: !!cu, topical };
    });
    const has = (d, arr) => arr.some((t) => d.tags.has(t));
    const issues = [];
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const X = list[i], Y = list[j];
        if (!X.tags.size || !Y.tags.size) continue;
        const shared = (X.topical || Y.topical) ? [] : X.ids.filter((id) => Y.ids.indexOf(id) !== -1);
        shared.forEach((id) => {
          if (id === 'paracetamol') {
            issues.push({ lv: 'minor', x: X, y: Y, t: 'Cùng chứa paracetamol',
              why: 'Hai thuốc cùng chứa paracetamol: dễ vượt tổng liều an toàn.',
              adv: 'Tổng paracetamol ≤ 4 g/ngày (≤ 3 g/ngày nếu người lớn tuổi, suy gan, nghiện rượu, suy dinh dưỡng).' });
          } else {
            issues.push({ lv: HLX_DDI_DUP_MINOR[id] ? 'minor' : 'moderate', x: X, y: Y, t: 'Trùng hoạt chất: ' + HLX_DDI_ING[id][0],
              why: 'Cùng một hoạt chất xuất hiện ở hai dòng thuốc → nguy cơ quá liều.',
              adv: 'Kiểm tra có chủ ý hay không; thường chỉ giữ một dòng.' });
          }
        });
        HLX_DDI_RULES.forEach((r) => {
          if (r.same && shared.length) return;
          if (r.skipIf && (has(X, r.skipIf) || has(Y, r.skipIf))) return;
          if ((has(X, r.a) && has(Y, r.b)) || (has(Y, r.a) && has(X, r.b))) {
            issues.push({ lv: r.lv, x: X, y: Y, t: r.t, why: r.why, adv: r.adv });
          }
        });
      }
    }
    issues.sort((p, q) => (HLX_DDI_LV[q.lv].r - HLX_DDI_LV[p.lv].r) || (p.x.idx - q.x.idx) || (p.y.idx - q.y.idx));
    issues.forEach((it) => { it.key = it.lv + '|' + it.t + '|' + it.x.key + '|' + it.y.key; });
    return { drugs: list, issues, unresolved: list.filter((d) => !d.ids.length && !d.ignored) };
  }

  const HLX_DDI_ALIAS_KEY = 'helixfast_ddi_alias_v1';
  const HLX_DDI_ON_KEY = 'helixfast_ddi_on_v1';
  function ddiOn() { return hlxStoreGet(HLX_DDI_ON_KEY) !== '0'; }
  function ddiSetOn(on) {
    hlxStoreSet(HLX_DDI_ON_KEY, on ? '1' : '0');
    if (!on) ddiTurnedOffCleanup();
    else { ddiSig = ''; ddiNotifiedKey = ''; }
    ddiSyncButtons();
  }
  const HLX_DDI_COL = {
    contra: ['#7f1d1d', '#fee2e2'], major: ['#b91c1c', '#fef2f2'],
    moderate: ['#c2410c', '#fff7ed'], minor: ['#a16207', '#fefce8']
  };
  let ddiOpen = false;
  let ddiFilter = true;
  let ddiRes = null;
  let ddiSig = '';
  let ddiAliasVer = 0;
  let ddiNotifiedKey = '';
  const ddiExpanded = new Set();

  function ddiLoadCustom() {
    try { return JSON.parse(hlxStoreGet(HLX_DDI_ALIAS_KEY) || '{}') || {}; } catch (err) { return {}; }
  }
  function ddiSaveCustom(map) {
    try { hlxStoreSet(HLX_DDI_ALIAS_KEY, JSON.stringify(map)); } catch (err) {}
    ddiAliasVer++;
  }
  function ddiReadDrugs() {
    const out = [];
    findRxTables().forEach((t) => {
      const tb = t.querySelector('tbody');
      if (!tb) return;
      getRxRows(tb).forEach((row) => {
        const nc = rxNameCell(row);
        const name = nc ? nc.textContent.replace(/\s+/g, ' ').trim() : '';
        if (name) out.push({ name, idx: out.length + 1, ref: row });
      });
    });
    return out;
  }
  function ddiRun() { return hlxDdiAnalyze(ddiReadDrugs(), ddiCustomAll()); }

  function ddiH(tag, props, kids) {
    const el = document.createElement(tag);
    if (props) Object.keys(props).forEach((k) => {
      if (k === 'text') el.textContent = props[k];
      else if (k === 'style') el.style.cssText = props[k];
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), props[k]);
      else el.setAttribute(k, props[k]);
    });
    (kids || []).forEach((c) => { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }

  function ddiCss() {
    if (document.getElementById('hlx-ddi-css')) return;
    const st = document.createElement('style');
    st.id = 'hlx-ddi-css';
    st.textContent = `
      #hlx-ddi-btn { background:#fff !important; border:1px solid #d97706 !important; color:#d97706 !important; font-weight:600; margin-right:5px; }
      #hlx-ddi-btn:hover { background:#fff7ed !important; }
      #hlx-ddi-btn .hlx-ddi-badge { display:inline-block; min-width:18px; margin-left:6px; padding:0 5px; border-radius:9px; background:#fff7ed; border:1px solid currentColor; color:#b91c1c; font-weight:700; font-size:12px; line-height:18px; text-align:center; }
      #hlx-ddi-panel { position:fixed; right:14px; bottom:14px; width:430px; max-height:74vh; overflow:auto; z-index:100050; background:#fff; border:1px solid #cbd5e1; border-radius:10px; box-shadow:0 10px 34px rgba(0,0,0,.35); font-size:13px; color:#1f2937; }
      #hlx-ddi-panel .hd { position:sticky; top:0; z-index:1; display:flex; align-items:center; gap:8px; padding:10px 12px; background:#1e3a8a; color:#fff; font-weight:700; }
      #hlx-ddi-panel .hd .x { margin-left:auto; cursor:pointer; background:transparent; border:0; color:#fff; font-size:18px; line-height:1; }
      #hlx-ddi-panel .bd { padding:10px 12px; }
      #hlx-ddi-panel .ban { margin:0 0 8px; padding:8px 10px; border-radius:6px; background:#fee2e2; color:#7f1d1d; font-weight:600; }
      #hlx-ddi-panel .okb { margin:0 0 8px; padding:8px 10px; border-radius:6px; background:#ecfdf5; color:#065f46; }
      #hlx-ddi-panel .card { margin:0 0 8px; padding:8px 10px; border-radius:8px; border:1px solid; }
      #hlx-ddi-panel .pair { font-weight:700; }
      #hlx-ddi-panel .sub { margin-top:2px; }
      #hlx-ddi-panel .bt { display:inline-block; margin:6px 6px 0 0; padding:2px 8px; border:1px solid #94a3b8; border-radius:5px; background:#fff; color:#0f172a; cursor:pointer; font-size:12px; }
      #hlx-ddi-panel .bt:hover { background:#e2e8f0; }
      #hlx-ddi-panel .dt { display:none; margin-top:6px; padding:6px 8px; background:rgba(255,255,255,.75); border-radius:6px; line-height:1.45; }
      #hlx-ddi-panel .dt.on { display:block; }
      #hlx-ddi-panel .un { margin:8px 0; padding:8px 10px; border:1px dashed #94a3b8; border-radius:8px; background:#f8fafc; }
      #hlx-ddi-panel select { max-width:150px; margin:2px 4px 2px 0; font-size:12px; }
      #hlx-ddi-panel .net { margin:6px 0 0; padding:6px 8px; border:1px solid #fdba74; border-radius:6px; background:#fff7ed; font-size:12px; line-height:1.4; }
      #hlx-ddi-panel .net .sn { color:#475569; font-size:11.5px; margin-top:2px; }
      #hlx-ddi-panel input.ddi-in { width:130px; margin:2px 4px 2px 0; font-size:12px; padding:1px 4px; border:1px solid #94a3b8; border-radius:4px; }
      #hlx-ddi-panel .ft { margin-top:8px; color:#64748b; font-size:11.5px; line-height:1.4; }
    #hlx-ddi-btn { display:inline-flex; align-items:center; }
    #hlx-ddi-btn.off { background:#fff !important; border-color:#94a3b8 !important; color:#94a3b8 !important; }
    #hlx-ddi-btn.off .p-button-label, #hlx-ddi-btn.off .hlx-ddi-badge { opacity:.75; }
    #hlx-ddi-btn .hlx-ddi-tg { position:relative; display:inline-block; flex:none; width:30px; height:16px; margin-right:8px; border-radius:8px; background:#16a34a; cursor:pointer; transition:background .15s; }
    #hlx-ddi-btn .hlx-ddi-tg::after { content:''; position:absolute; top:2px; left:16px; width:12px; height:12px; border-radius:50%; background:#fff; transition:left .15s; }
    #hlx-ddi-btn.off .hlx-ddi-tg { background:#64748b; }
    #hlx-ddi-btn.off .hlx-ddi-tg::after { left:2px; }
    #hlx-ddi-btn.hlx-ddi-inrow { margin:0 0 0 14px; vertical-align:middle; padding:3px 10px; font-size:13px; }
    #hlx-ddi-btn.hlx-ddi-hot { background:var(--hb,#dc2626) !important; border-color:var(--hb,#dc2626) !important; color:#fff !important; transition:none !important; }
    #hlx-ddi-btn.hlx-ddi-hot .hlx-ddi-badge { background:#fff !important; color:var(--hb,#b91c1c) !important; border-color:#fff !important; }
    #hlx-ddi-btn.hlx-ddi-hot-contra { --hb:#7f1d1d; }
    #hlx-ddi-btn.hlx-ddi-hot-major { --hb:#dc2626; }
    #hlx-ddi-btn.hlx-ddi-hot-moderate { --hb:#ea580c; }
    #hlx-ddi-btn.hlx-ddi-hot-minor { --hb:#ca8a04; }
    #hlx-ddi-panel .catlist { max-height:220px; overflow:auto; margin-top:6px; border:1px solid #cbd5e1; border-radius:6px; background:#fff; }
    #hlx-ddi-panel .catlist .it { padding:4px 8px; border-bottom:1px solid #e2e8f0; font-size:12px; line-height:1.35; }
    #hlx-ddi-panel .bt.pri { background:#1d4ed8; border-color:#1d4ed8; color:#fff; font-weight:600; }
    #hlx-ddi-panel .bt.pri:hover { background:#1e40af; }
    tr.hlx-ddi-hide { display:none !important; }
      tr.hlx-ddi-r-contra > td:first-child { box-shadow: inset 5px 0 0 #7f1d1d; }
      tr.hlx-ddi-r-major > td:first-child { box-shadow: inset 5px 0 0 #dc2626; }
      tr.hlx-ddi-r-moderate > td:first-child { box-shadow: inset 5px 0 0 #f97316; }
      tr.hlx-ddi-r-minor > td:first-child { box-shadow: inset 5px 0 0 #eab308; }
      tr.hlx-ddi-flash > td { animation: hlxDdiFlash 1.2s ease 2; }
      @keyframes hlxDdiFlash { 50% { background:#fde68a; } }
      button.hlx-ddi-locked { opacity:.45 !important; cursor:not-allowed !important; filter:grayscale(.6); }
      #hlx-ddi-toast { position:fixed; top:84px; left:50%; transform:translateX(-50%); z-index:100060; max-width:620px; padding:10px 16px; border-radius:8px; background:#7f1d1d; color:#fff; font-weight:600; box-shadow:0 8px 24px rgba(0,0,0,.4); }
    `;
    document.head.appendChild(st);
  }

  function ddiToast(msg) {
    const old = document.getElementById('hlx-ddi-toast');
    if (old) old.remove();
    const t = ddiH('div', { id: 'hlx-ddi-toast', text: msg });
    document.body.appendChild(t);
    setTimeout(() => { try { t.remove(); } catch (err) {} }, 7000);
  }

  function ddiLabel(d) { return '[' + d.idx + '] ' + d.name.replace(/\s*\(.*$/, ''); }

  function ddiSelectRow(d) {
    const row = d.ref;
    if (!row || !row.isConnected) return;
    const nc = rxNameCell(row) || row;
    try { row.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (err) {}
    try { nc.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window })); } catch (err) {}
    row.classList.add('hlx-ddi-flash');
    setTimeout(() => row.classList.remove('hlx-ddi-flash'), 2600);
  }

  function ddiBadge() {
    const b = document.getElementById('hlx-ddi-btn');
    if (!b || !ddiRes) return;
    const sp = b.querySelector('.hlx-ddi-badge');
    const n = ddiRes.issues.length;
    const un = ddiRes.unresolved.length;
    if (sp) {
      let nh = 0; ddiNetFind.forEach((f) => { nh += f.items.length; });
      sp.style.display = n || un || nh ? '' : 'none';
      sp.textContent = n ? String(n) : (nh ? '!' : '?');
      const top = ddiRes.issues[0];
      sp.style.color = n ? HLX_DDI_COL[top.lv][0] : (nh ? '#c2410c' : '#475569');
    }
    b.title = n ? n + ' tương tác trong toa' : (un ? un + ' thuốc chưa nhận diện hoạt chất' : 'Chưa phát hiện tương tác theo bộ quy tắc hiện có');
  }

  function ddiSyncButtons() {
    const b = document.getElementById('hlx-ddi-btn');
    const on = ddiOn();
    if (b) {
      b.classList.toggle('off', !on);
      b.title = on ? 'Kiểm tra tương tác thuốc. Công tắc bên trái để tắt (được lưu lại).' : 'Đang tắt kiểm tra tương tác thuốc. Bật công tắc bên trái để dùng lại (được lưu lại).';
    }
    if (on) ddiBadge();
  }
  function ddiTurnedOffCleanup() {
    ddiOpen = false;
    const p = document.getElementById('hlx-ddi-panel');
    if (p) p.remove();
    const t = document.getElementById('hlx-ddi-toast');
    if (t) t.remove();
    ddiRes = null;
    document.querySelectorAll('tr[class*="hlx-ddi-"]').forEach((r) => { r.className = r.className.replace(/\s*hlx-ddi-(hide|r-\w+|flash)/g, ''); });
    document.querySelectorAll('button.hlx-ddi-locked').forEach((x) => { x.classList.remove('hlx-ddi-locked'); x.removeAttribute('title'); });
  }

  function ddiBuildBtn() {
    const tg = ddiH('span', { class: 'hlx-ddi-tg', onclick: (e) => { e.preventDefault(); e.stopPropagation(); ddiSetOn(!ddiOn()); } });
    return ddiH('button', {
      id: 'hlx-ddi-btn', type: 'button', class: 'p-ripple p-element p-button p-component',
      onclick: (e) => { e.preventDefault(); e.stopPropagation(); if (!ddiOn()) return; ddiOpen ? ddiClose() : ddiShow(); }
    }, [tg, ddiH('span', { class: 'p-button-label', text: 'Kiểm tra tương tác thuốc' }), ddiH('span', { class: 'hlx-ddi-badge', style: 'display:none' })]);
  }
  function ddiFindHost() {
    const cbs = Array.from(document.querySelectorAll('p-checkbox')).filter((p) => /Theo đợt|Thang YHCT/.test(p.textContent || ''));
    if (!cbs.length) return null;
    const after = cbs[cbs.length - 1];
    return after.parentNode ? { host: after.parentNode, after } : null;
  }
  function ddiEnsureButton() {
    ddiCss();
    const cur = document.getElementById('hlx-ddi-btn');
    const old = document.getElementById('hlx-ddi-sw');
    if (old) old.remove();
    const tgt = ddiFindHost();
    const foot = Array.from(document.querySelectorAll('.p-datatable-footer p-button')).find((p) => /Kê vật tư/.test(p.textContent || ''));
    if (!tgt && !foot) { if (cur && !cur.isConnected) cur.remove(); return; }
    if (tgt) {
      if (cur && cur.parentNode === tgt.host && cur.previousElementSibling === tgt.after) return;
      const btn = cur || ddiBuildBtn();
      btn.classList.add('hlx-ddi-inrow');
      tgt.host.insertBefore(btn, tgt.after.nextSibling);
    } else {
      if (cur && cur.nextElementSibling === foot) return;
      const btn = cur || ddiBuildBtn();
      btn.classList.remove('hlx-ddi-inrow');
      foot.parentNode.insertBefore(btn, foot);
    }
    ddiSyncButtons();
  }

  const HLX_DDI_EXT_KEY = 'helixfast_ddi_ext_v1';
  function ddiLoadExt() { try { return JSON.parse(hlxStoreGet(HLX_DDI_EXT_KEY) || '{}') || {}; } catch (err) { return {}; } }
  function ddiSaveExt(m) { try { hlxStoreSet(HLX_DDI_EXT_KEY, JSON.stringify(m)); } catch (err) {} }
  const ddiNetSug = new Map();
  const ddiNetFind = new Map();
  const ddiLabelCache = new Map();
  const HLX_DDI_CLASS_TERMS = {
    nsaid: ['nsaid', 'nonsteroidal'], ppi: ['proton pump'], anticoag: ['anticoagulant'], antiplatelet: ['antiplatelet'],
    statin: ['statin'], ssri: ['ssri', 'serotonin'], acei: ['ace inhibitor', 'angiotensin converting'], arb: ['angiotensin receptor'],
    corticoid: ['corticosteroid'], opioid: ['opioid'], chelator: ['antacid', 'magnesium', 'aluminum']
  };

  function ddiHttp(url) {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest === 'function') {
        GM_xmlhttpRequest({
          method: 'GET', url, timeout: 15000, headers: { Accept: 'application/json' },
          onload: (r) => { try { resolve(JSON.parse(r.responseText)); } catch (err) { reject(err); } },
          onerror: () => reject(new Error('network')), ontimeout: () => reject(new Error('timeout'))
        });
      } else {
        fetch(url).then((r) => r.json()).then(resolve, reject);
      }
    });
  }
  function ddiCleanTerm(s) {
    return String(s || '').replace(/\([^)]*\)/g, ' ').replace(/\d+([.,]\d+)?\s*(mg|mcg|g|ml|iu|%)?/gi, ' ')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').replace(/[^A-Za-z0-9 -]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  async function ddiNetSuggest(d, typed) {
    const term = ddiCleanTerm(typed || d.name);
    const st = { busy: true, list: [], err: '' };
    ddiNetSug.set(d.key, st);
    if (ddiOpen) ddiRenderPanel();
    const add = (g, src, note) => {
      g = String(g || '').toLowerCase().trim();
      if (g && !st.list.some((x) => x.g === g)) st.list.push({ g, src, note: note || '' });
    };
    let netFail = 0;
    if (term.length >= 3) {
      const w = term.split(' ')[0];
      try {
        const j = await ddiHttp('https://api.fda.gov/drug/label.json?limit=2&search=openfda.brand_name:%22' + encodeURIComponent(term) + '%22');
        (j.results || []).forEach((r) => ((r.openfda && r.openfda.generic_name) || []).forEach((g) => add(g, 'openFDA', 'trùng tên biệt dược')));
      } catch (err) { netFail++; }
      if (typed) {
        try {
          const j = await ddiHttp('https://api.fda.gov/drug/label.json?limit=1&search=openfda.generic_name:' + encodeURIComponent(w + '*'));
          (j.results || []).forEach((r) => ((r.openfda && r.openfda.generic_name) || []).forEach((g) => add(g, 'openFDA', 'có nhãn thuốc')));
        } catch (err) { netFail++; }
      }
      try {
        const j = await ddiHttp('https://rxnav.nlm.nih.gov/REST/approximateTerm.json?maxEntries=3&term=' + encodeURIComponent(term));
        const cand = ((j.approximateGroup && j.approximateGroup.candidate) || []).slice(0, 3);
        const seen = new Set();
        for (const c of cand) {
          if (seen.has(c.rxcui)) continue;
          seen.add(c.rxcui);
          const r = await ddiHttp('https://rxnav.nlm.nih.gov/REST/rxcui/' + c.rxcui + '/related.json?tty=IN');
          ((r.relatedGroup && r.relatedGroup.conceptGroup) || []).forEach((cg) => (cg.conceptProperties || []).forEach((p) => {
            add(p.name, 'RxNorm', 'khớp gần đúng với “' + (c.name || term) + '” (điểm ' + Math.round(+c.score || 0) + ')');
          }));
        }
      } catch (err) { netFail++; }
    }
    if (typed && !st.list.some((x) => x.g === typed.toLowerCase().trim())) add(typed, 'tự gõ', 'chưa xác minh được trên FDA/RxNorm');
    st.busy = false;
    if (st.list.length === 1 && !typed) {
      const x = st.list[0];
      const m = /điểm (\d+)/.exec(x.note || '');
      if (x.src === 'openFDA' || (x.src === 'RxNorm' && m && +m[1] >= 75)) {
        st.busy = false;
        ddiUseGeneric(d, x.g);
        return;
      }
    }
    if (!st.list.length) st.err = netFail >= 2 ? 'Không kết nối được dịch vụ online.' : 'Không tìm thấy (biệt dược nội địa thường không có trên cơ sở dữ liệu Mỹ). Hãy gõ tên hoạt chất đọc trên hộp thuốc.';
    if (ddiOpen) ddiRenderPanel();
  }

  function ddiUseGeneric(d, g) {
    const ids = hlxDdiAutoIds(hlxDdiNorm(g));
    const map = ddiLoadCustom();
    if (ids.length) {
      map[d.key] = ids;
    } else {
      const ext = ddiLoadExt(); ext[d.key] = [g]; ddiSaveExt(ext);
      map[d.key] = ['_none'];
    }
    ddiSaveCustom(map);
    ddiNetSug.delete(d.key); ddiNetFind.clear();
    ddiRefresh(true);
  }
  function ddiForgetExt(d) {
    const ext = ddiLoadExt(); delete ext[d.key]; ddiSaveExt(ext);
    const map = ddiLoadCustom(); delete map[d.key]; ddiSaveCustom(map);
    ddiNetFind.clear(); ddiRefresh(true);
  }

  async function ddiFdaLabel(generic) {
    const w = ddiCleanTerm(generic).split(' ')[0].toLowerCase();
    if (w.length < 3) return '';
    if (ddiLabelCache.has(w)) return ddiLabelCache.get(w);
    let txt = '';
    try {
      const j = await ddiHttp('https://api.fda.gov/drug/label.json?limit=3&search=openfda.generic_name:' + encodeURIComponent(w + '*'));
      (j.results || []).forEach((r) => { (r.drug_interactions || []).forEach((s) => { txt += ' ' + s; }); });
    } catch (err) { return null; }
    txt = txt.toLowerCase().replace(/\s+/g, ' ');
    ddiLabelCache.set(w, txt);
    return txt;
  }
  function ddiOtherTerms(o) {
    const out = [];
    o.ids.forEach((id) => { const a = hlxDdiNorm(String(HLX_DDI_ING[id][2]).split('|')[0]); if (a) out.push(a); });
    (ddiLoadExt()[o.key] || []).forEach((g) => out.push(hlxDdiNorm(g).split(' ')[0]));
    Object.keys(HLX_DDI_CLASS_TERMS).forEach((tg) => { if (o.tags.has(tg)) HLX_DDI_CLASS_TERMS[tg].forEach((x) => out.push(x)); });
    return Array.from(new Set(out.filter((x) => x.length >= 3)));
  }
  function ddiSnip(txt, i) { return '…' + txt.slice(Math.max(0, i - 90), i + 140).trim() + '…'; }

  async function ddiNetCheck(d) {
    const st = { busy: true, items: [], notes: [], done: false };
    ddiNetFind.set(d.key, st);
    if (ddiOpen) ddiRenderPanel();
    const gens = (ddiLoadExt()[d.key] || []).map((g) => hlxDdiNorm(g));
    const others = (ddiRes ? ddiRes.drugs : []).filter((x) => x.key !== d.key);
    for (const g of gens) {
      const labG = await ddiFdaLabel(g);
      if (labG === null) { st.notes.push('Không kết nối được openFDA.'); continue; }
      if (!labG) st.notes.push('Không tìm thấy mục tương tác trên nhãn FDA của “' + g + '”.');
      for (const o of others) {
        const terms = ddiOtherTerms(o);
        if (!terms.length) { st.notes.push(ddiLabel(o) + ': chưa biết hoạt chất nên không đối chiếu.'); continue; }
        let hit = null;
        for (const tm of terms) { const i = labG.indexOf(tm); if (i !== -1) { hit = { snip: ddiSnip(labG, i), by: g }; break; } }
        if (!hit) {
          const labO = await ddiFdaLabel(terms[0]);
          const gw = g.split(' ')[0];
          if (labO) { const i = labO.indexOf(gw); if (i !== -1) hit = { snip: ddiSnip(labO, i), by: terms[0] }; }
        }
        if (hit) st.items.push({ a: g, b: ddiLabel(o), snip: hit.snip, by: hit.by });
      }
    }
    st.busy = false; st.done = true;
    ddiBadge();
    if (ddiOpen) ddiRenderPanel();
  }

  function ddiAutoNet() {
    if (!ddiRes || !ddiOn()) return;
    const ext = ddiLoadExt();
    ddiRes.unresolved.forEach((d) => { if (ddiAutoFromCat(d)) return; if (!ddiNetSug.has(d.key)) ddiNetSuggest(d, ''); });
    ddiRes.drugs.forEach((d) => { if (ext[d.key] && !ddiNetFind.has(d.key)) ddiNetCheck(d); });
  }

  function ddiRenderNet(bd, res) {
    const ext = ddiLoadExt();
    const exts = res.drugs.filter((d) => ext[d.key]);
    if (!exts.length) return;
    const box = ddiH('div', { class: 'un' }, [ddiH('div', { style: 'font-weight:700;margin-bottom:4px', text: '🌐 Hoạt chất tra online (chưa có trong bộ quy tắc) — đối chiếu nhãn FDA:' })]);
    exts.forEach((d) => {
      const f = ddiNetFind.get(d.key);
      const row = ddiH('div', { style: 'margin:4px 0' }, [
        ddiH('div', { text: ddiLabel(d) + '  →  ' + ext[d.key].join(', ') }),
        ddiH('button', { type: 'button', class: 'bt', text: f && f.busy ? 'Đang quét…' : '🔎 Quét nhãn FDA', onclick: () => { if (!(f && f.busy)) ddiNetCheck(d); } }),
        ddiH('button', { type: 'button', class: 'bt', text: 'Bỏ gán', onclick: () => ddiForgetExt(d) })
      ]);
      if (f && f.done) {
        if (!f.items.length) row.appendChild(ddiH('div', { class: 'net', text: 'Nhãn FDA không nhắc tới các thuốc còn lại trong toa (không đồng nghĩa là an toàn).' }));
        f.items.forEach((it) => row.appendChild(ddiH('div', { class: 'net' }, [
          ddiH('b', { text: it.a + ' ⟷ ' + it.b }),
          ddiH('div', { class: 'sn', text: 'Trích nhãn ' + it.by + ': ' + it.snip })
        ])));
        f.notes.forEach((n) => row.appendChild(ddiH('div', { class: 'sn', style: 'color:#64748b;font-size:11.5px', text: 'ℹ ' + n })));
        row.appendChild(ddiH('div', { class: 'sn', style: 'color:#b45309;font-size:11.5px', text: 'Quét từ khóa tự động trên nhãn tiếng Anh của Mỹ, chưa phân mức độ — cần bác sĩ/dược sĩ đọc lại.' }));
      }
      box.appendChild(row);
    });
    bd.appendChild(box);
  }

  const HLX_DDI_CAT_KEY = 'helixfast_ddi_cat_v1';
  let ddiCatBusy = false, ddiCatMsg = '', ddiCatStat = null, ddiCatStatVer = -1, ddiCatShow = false, ddiCatQ = '';
  function ddiCatLoad() {
    try { const c = JSON.parse(hlxStoreGet(HLX_DDI_CAT_KEY) || 'null'); if (c && Array.isArray(c.names)) return c; } catch (err) {}
    return { t: 0, names: [] };
  }
  let ddiCatMapCache = null, ddiCatMapT = -1;
  function ddiCatMap() {
    const c = ddiCatLoad();
    if (ddiCatMapCache && ddiCatMapT === c.t) return ddiCatMapCache;
    const m = {};
    c.names.forEach((n) => {
      const k = hlxDdiBrandKey(n);
      if (!k) return;
      const ids = hlxDdiAutoIds(hlxDdiNorm(n));
      if (!ids.length) return;
      const cur = m[k] || [];
      ids.forEach((id) => { if (cur.indexOf(id) === -1) cur.push(id); });
      m[k] = cur;
    });
    ddiCatMapCache = m; ddiCatMapT = c.t;
    return m;
  }
  function ddiCustomAll() { return Object.assign({}, ddiCatMap(), ddiLoadCustom()); }
  function ddiCatSave(c) { try { hlxStoreSet(HLX_DDI_CAT_KEY, JSON.stringify(c)); } catch (err) {} }
  function ddiCatLearn(raw) {
    try {
      if (!raw || hlxDoseGrp(raw) === 'yhct') return;
      const nm = hlxDoseClean(raw);
      if (!nm) return;
      const k = hlxDoseKey(raw);
      const c = ddiCatLoad();
      if (c.names.some((n) => hlxDoseKey(n) === k)) return;
      c.names.push(nm);
      c.scan = c.scan || c.t || 0;
      c.t = Date.now();
      ddiCatSave(c);
      ddiAliasVer++;
      ddiCatMapCache = null;
      setTimeout(() => { try { ddiRefresh(true); } catch (err) {} }, 300);
    } catch (err) {}
  }
  hlxDdiLearnHook = ddiCatLearn;
  const HLX_DDI_GRAPH_KEY = 'helixfast_ddi_graph_v1';
  const HLX_DDI_STEM_STOP = new Set(['acid', 'natri', 'calci', 'kali', 'magnesi', 'sat', 'kem', 'vitamin', 'dung', 'dich', 'sodium', 'potassium', 'calcium']);
  function ddiGenStem(g) {
    const ws = hlxDdiNorm(g).split(' ').filter(Boolean);
    const w = ws.find((x) => x.length >= 5 && !HLX_DDI_STEM_STOP.has(x)) || ws[0] || '';
    return w.length > 8 ? w.slice(0, 8) : w;
  }
  function ddiFindWord(txt, stem) {
    let i = txt.indexOf(stem);
    while (i !== -1) {
      if (i === 0 || !/[a-z]/.test(txt.charAt(i - 1))) return i;
      i = txt.indexOf(stem, i + 1);
    }
    return -1;
  }
  const ddiStemCache = new Map();
  async function ddiFdaLabelStem(stem) {
    if (ddiStemCache.has(stem)) return ddiStemCache.get(stem);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const j = await ddiHttp('https://api.fda.gov/drug/label.json?limit=3&search=openfda.generic_name:' + encodeURIComponent(stem + '*'));
        let txt = '';
        (j.results || []).forEach((r) => { (r.drug_interactions || []).forEach((x) => { txt += ' ' + x; }); });
        txt = txt.toLowerCase().replace(/\s+/g, ' ');
        ddiStemCache.set(stem, txt);
        return txt;
      } catch (err) { await hlxDoseSleep(4000); }
    }
    return null;
  }
  let ddiGraphCache = null, ddiGraphRaw = null;
  function ddiGraphLoad() {
    const raw = hlxStoreGet(HLX_DDI_GRAPH_KEY) || '';
    if (ddiGraphCache && raw === ddiGraphRaw) return ddiGraphCache;
    let g = { t: 0, ings: {}, pairs: {}, nolabel: [] };
    try { const o = JSON.parse(raw || 'null'); if (o && o.pairs) g = o; } catch (err) {}
    ddiGraphCache = g; ddiGraphRaw = raw;
    return g;
  }
  async function ddiNetBuild() {
    const c = ddiCatLoad();
    const ing = new Map();
    c.names.forEach((n) => ddiCatGenerics(n).forEach((g) => {
      const st = ddiGenStem(g);
      if (st && st.length >= 5 && !ing.has(st)) ing.set(st, g.toLowerCase());
    }));
    const stems = Array.from(ing.keys());
    if (!stems.length) { ddiCatSetMsg('⚠ Danh mục chưa có hoạt chất nào để tải dữ liệu tương tác.'); return; }
    const texts = new Map();
    const nolabel = [];
    let fail = 0;
    for (let i = 0; i < stems.length && !hlxDoseScanStop; i++) {
      ddiCatSetMsg('Tải nhãn tương tác FDA ' + (i + 1) + '/' + stems.length + ': ' + ing.get(stems[i]));
      const t = await ddiFdaLabelStem(stems[i]);
      if (t === null) { if (++fail >= 5) { ddiCatSetMsg('⚠ Không kết nối được openFDA (lỗi liên tiếp). Thử lại sau.'); break; } }
      else if (!t) nolabel.push(ing.get(stems[i]));
      else texts.set(stems[i], t);
      await hlxDoseSleep(350);
    }
    if (!texts.size) { if (!hlxDoseScanStop) ddiCatSetMsg('⚠ Không tải được nhãn FDA nào.'); return; }
    ddiCatSetMsg('Đang đối chiếu các cặp hoạt chất…');
    await hlxDoseSleep(30);
    const pairs = {};
    let n = 0;
    texts.forEach((txtA, a) => {
      stems.forEach((b) => {
        if (b === a || n >= 4000) return;
        const i = ddiFindWord(txtA, b);
        if (i === -1) return;
        pairs[a + '|' + b] = ('…' + txtA.slice(Math.max(0, i - 60), i + 110).trim() + '…');
        n++;
      });
    });
    const ings = {};
    stems.forEach((st) => { ings[st] = ing.get(st); });
    try { hlxStoreSetRaw(HLX_DDI_GRAPH_KEY, JSON.stringify({ t: Date.now(), ings, pairs, nolabel })); } catch (err) {}
    ddiGraphCache = null;
    ddiCatSetMsg((hlxDoseScanStop ? '⏹ Đã dừng. ' : '✅ Xong. ') + 'Đã tải nhãn FDA của ' + texts.size + '/' + stems.length + ' hoạt chất, ghi nhận ' + n + ' cặp có nhắc tới nhau.');
  }
  async function ddiNetBuildRun() {
    if (ddiCatBusy) return;
    ddiCatBusy = true;
    hlxDoseScanStop = false;
    ddiRenderPanel();
    try { await ddiNetBuild(); }
    catch (err) { ddiCatSetMsg('⚠ Lỗi: ' + (err && err.message ? err.message : err)); }
    finally { ddiCatBusy = false; ddiRefresh(true); ddiRenderPanel(); }
  }
  function ddiDrugStems(d) {
    const out = new Set();
    const add = (g) => { const st = ddiGenStem(g); if (st && st.length >= 5) out.add(st); };
    (ddiLoadExt()[d.key] || []).forEach(add);
    const full = ddiCatLoad().names.find((n) => hlxDdiBrandKey(n) === d.key);
    if (full) ddiCatGenerics(full).forEach(add);
    (d.ids || []).forEach((id) => String((HLX_DDI_ING[id] || [])[2] || '').split('|').forEach(add));
    return Array.from(out);
  }
  function ddiGraphHits(res) {
    const g = ddiGraphLoad();
    if (!g.t) return [];
    const have = new Set(res.issues.map((i) => i.x.idx + '|' + i.y.idx));
    const stems = res.drugs.map((d) => ddiDrugStems(d));
    const hits = [];
    for (let i = 0; i < res.drugs.length; i++) {
      for (let j = i + 1; j < res.drugs.length; j++) {
        if (have.has(res.drugs[i].idx + '|' + res.drugs[j].idx)) continue;
        let hit = null;
        stems[i].forEach((a) => stems[j].forEach((b) => {
          if (hit || a === b) return;
          if (g.pairs[a + '|' + b]) hit = { by: g.ings[a] || a, other: g.ings[b] || b, snip: g.pairs[a + '|' + b] };
          else if (g.pairs[b + '|' + a]) hit = { by: g.ings[b] || b, other: g.ings[a] || a, snip: g.pairs[b + '|' + a] };
        }));
        if (hit) hits.push({ x: res.drugs[i], y: res.drugs[j], hit });
      }
    }
    return hits;
  }
  function ddiRenderGraph(bd, res) {
    const g = ddiGraphLoad();
    if (!g.t) return;
    const hits = ddiGraphHits(res);
    if (!hits.length) return;
    const box = ddiH('div', { class: 'un' }, [ddiH('div', { style: 'font-weight:700;margin-bottom:4px', text: '📥 Nhãn FDA (đã tải sẵn) có nhắc tới nhau — ' + hits.length + ' cặp, chưa phân mức độ:' })]);
    hits.forEach((h) => box.appendChild(ddiH('div', { class: 'net' }, [
      ddiH('b', { text: ddiLabel(h.x) + '  ⟷  ' + ddiLabel(h.y) }),
      ddiH('div', { class: 'sn', text: 'Trích nhãn ' + h.hit.by + ' (nhắc tới ' + h.hit.other + '): ' + h.hit.snip })
    ])));
    box.appendChild(ddiH('div', { class: 'sn', style: 'color:#b45309;font-size:11.5px', text: 'Dò từ khóa tự động trên nhãn tiếng Anh của Mỹ: có thể chỉ là cảnh báo chung, cần bác sĩ/dược sĩ đọc lại.' }));
    bd.appendChild(box);
  }
  function ddiCatGenerics(full) {
    const groups = String(full || '').match(/\([^()]*\)/g) || [];
    for (const g of groups) {
      const inner = g.slice(1, -1).trim();
      if (!inner || /^\d/.test(inner) || /^(hộp|vỉ|lọ|chai|ống|viên|gói|túi|bơm|bút)\b/i.test(inner) || !/[A-Za-zÀ-ỹ]{3}/.test(inner)) continue;
      return inner.split(/\s*(?:\+|,|;|\/|\svà\s)\s*/i).map((x) => x.trim()).filter(Boolean);
    }
    return [];
  }
  function ddiAutoFromCat(d) {
    const full = ddiCatLoad().names.find((n) => hlxDdiBrandKey(n) === d.key);
    if (!full) return false;
    const gens = ddiCatGenerics(full);
    if (!gens.length) return false;
    const map = ddiLoadCustom();
    const ids = [];
    gens.forEach((g) => hlxDdiAutoIds(hlxDdiNorm(g)).forEach((id) => { if (ids.indexOf(id) === -1) ids.push(id); }));
    if (ids.length) map[d.key] = ids;
    else {
      const ext = ddiLoadExt();
      ext[d.key] = gens.map((g) => g.toLowerCase());
      ddiSaveExt(ext);
      map[d.key] = ['_none'];
    }
    ddiSaveCustom(map);
    ddiNetSug.delete(d.key); ddiNetFind.clear();
    setTimeout(() => ddiRefresh(true), 0);
    return true;
  }
  function ddiCatSetMsg(m) {
    ddiCatMsg = m;
    const el = document.getElementById('hlx-ddi-cat-msg');
    if (el) el.textContent = m;
  }
  function ddiCatCompute(force) {
    const c = ddiCatLoad();
    if (!force && ddiCatStat && ddiCatStatVer === ddiAliasVer && ddiCatStat.t === c.t) return ddiCatStat;
    const res = hlxDdiAnalyze(c.names.map((n, i) => ({ name: n, idx: i + 1 })), ddiCustomAll());
    const issues = res.issues.filter((i) => !/^(Trùng hoạt chất|Cùng chứa)/.test(i.t));
    const cnt = { contra: 0, major: 0, moderate: 0, minor: 0 };
    issues.forEach((i) => cnt[i.lv]++);
    ddiCatStat = { t: c.t, total: res.drugs.length, unresolved: res.unresolved, issues, cnt };
    ddiCatStatVer = ddiAliasVer;
    return ddiCatStat;
  }
  function ddiCatSummary() {
    const c = ddiCatLoad();
    if (!c.names.length) return 'Chưa có danh mục. Mở tab Đơn thuốc rồi bấm “Tra cứu tương tác thuốc mới” để đọc danh sách thuốc trực tiếp từ HIS.';
    const st = ddiCatCompute(false);
    const d = new Date(c.scan || c.t);
    return st.total + ' thuốc · ' + (st.total - st.unresolved.length) + ' đã nhận diện · ' + st.unresolved.length + ' chưa nhận diện · ' +
      st.issues.length + ' cặp tương tác (' + ['contra', 'major', 'moderate', 'minor'].map((k) => HLX_DDI_LV[k].ic + st.cnt[k]).join(' ') + ')' +
      ' — quét lúc ' + d.toLocaleDateString('vi-VN') + ' ' + d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  }
  async function ddiCatScan() {
    if (ddiCatBusy) return;
    ddiCatBusy = true;
    hlxDoseScanStop = false;
    ddiCatSetMsg('Đang chuẩn bị quét…');
    ddiRenderPanel();
    try {
      const r = await hlxDoseScan((m) => ddiCatSetMsg(m));
      if (r.error) { ddiCatSetMsg('⚠ ' + r.error); return; }
      const seen = new Map();
      (r.list || []).forEach((raw) => {
        if (hlxDoseGrp(raw) === 'yhct') return;
        const nm = hlxDoseClean(raw), k = hlxDoseKey(raw);
        if (nm && !seen.has(k)) seen.set(k, nm);
      });
      const scanned = Array.from(seen.values());
      if (!scanned.length) { ddiCatSetMsg('⚠ Không đọc được thuốc nào từ ô “Thuốc”. Hãy mở tab Đơn thuốc rồi thử lại.'); return; }
      const keyOf = (n) => hlxDoseKey(n);
      const have = new Set(ddiCatLoad().names.map(keyOf));
      const names = ddiCatLoad().names.concat(scanned.filter((n) => !have.has(keyOf(n))));
      const now = Date.now();
      ddiCatSave({ t: now, scan: now, names });
      ddiAliasVer++;
      ddiCatSetMsg('Đã đọc ' + names.length + ' thuốc. Đang đối chiếu hoạt chất…');
      await hlxDoseSleep(50);
      const st = ddiCatCompute(true);
      const todo = st.unresolved.slice();
      for (let i = 0; i < todo.length && !hlxDoseScanStop; i++) {
        ddiCatSetMsg('Tra online hoạt chất ' + (i + 1) + '/' + todo.length + ': ' + ddiLabel(todo[i]));
        if (!ddiNetSug.has(todo[i].key) && !ddiLoadCustom()[todo[i].key]) await ddiNetSuggest(todo[i], '');
        await hlxDoseSleep(250);
      }
      ddiCatCompute(true);
      if (!hlxDoseScanStop) await ddiNetBuild();
      ddiCatSetMsg((hlxDoseScanStop ? '⏹ Đã dừng. ' : '✅ Xong. ') + ddiCatSummary());
    } catch (err) {
      ddiCatSetMsg('⚠ Lỗi khi quét: ' + (err && err.message ? err.message : err));
    } finally {
      ddiCatBusy = false;
      ddiRefresh(true);
      ddiRenderPanel();
    }
  }
  function ddiCatBox() {
    const box = ddiH('div', { class: 'un', style: 'border-style:solid;background:#eff6ff;border-color:#93c5fd;margin-top:0' });
    box.appendChild(ddiH('div', { style: 'font-weight:700;margin-bottom:4px', text: '📚 Danh mục thuốc bệnh viện' }));
    box.appendChild(ddiH('div', { id: 'hlx-ddi-cat-msg', style: 'font-size:12px;color:#334155;margin:2px 0;line-height:1.4', text: ddiCatMsg || ddiCatSummary() }));
    const row = ddiH('div', {});
    row.appendChild(ddiH('button', { type: 'button', class: 'bt pri', text: ddiCatBusy ? 'Đang quét…' : '🔄 Tra cứu tương tác thuốc mới',
      title: 'Đọc toàn bộ danh sách thuốc trực tiếp từ ô “Thuốc” của HIS (giống Liều dùng tự động), tự nhận diện hoạt chất và rà soát các cặp tương tác',
      onclick: () => { if (!ddiCatBusy) ddiCatScan(); } }));
    if (ddiCatBusy) row.appendChild(ddiH('button', { type: 'button', class: 'bt', text: '⏹ Dừng', onclick: () => { hlxDoseScanStop = true; } }));
    const c = ddiCatLoad();
    if (c.names.length && !ddiCatBusy) {
      row.appendChild(ddiH('button', { type: 'button', class: 'bt', text: '🌐 Tải tương tác FDA', title: 'Tải mục tương tác trên nhãn FDA cho mọi hoạt chất trong danh mục (không quét lại HIS)', onclick: () => ddiNetBuildRun() }));
    }
    const gr = ddiGraphLoad();
    if (gr.t) {
      const gd = new Date(gr.t);
      box.appendChild(ddiH('div', { style: 'font-size:11.5px;color:#475569;margin:2px 0', text: 'Dữ liệu FDA: ' + Object.keys(gr.ings).length + ' hoạt chất, ' + Object.keys(gr.pairs).length + ' cặp — tải lúc ' + gd.toLocaleDateString('vi-VN') + ' ' + gd.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) }));
    }
    if (c.names.length && !ddiCatBusy) {
      row.appendChild(ddiH('button', { type: 'button', class: 'bt', text: ddiCatShow ? '▲ Ẩn danh sách cặp' : '▼ Xem các cặp tương tác', onclick: () => { ddiCatShow = !ddiCatShow; ddiRenderPanel(); } }));
    }
    box.appendChild(row);
    if (ddiCatShow && c.names.length && !ddiCatBusy) {
      const st = ddiCatCompute(false);
      const inp = ddiH('input', { type: 'text', class: 'ddi-in', style: 'width:97%;margin-top:6px', placeholder: 'Lọc theo tên thuốc / hoạt chất…', value: ddiCatQ });
      const list = ddiH('div', { class: 'catlist' });
      const draw = () => {
        list.textContent = '';
        const q = hlxDdiNorm(ddiCatQ);
        const rows = st.issues.filter((i) => !q || hlxDdiNorm(i.x.name + ' ' + i.y.name + ' ' + i.t).indexOf(q) !== -1);
        rows.slice(0, 150).forEach((i) => {
          const col = HLX_DDI_COL[i.lv];
          list.appendChild(ddiH('div', { class: 'it', style: 'border-left:4px solid ' + col[0] + ';background:' + col[1], title: i.why + ' — ' + i.adv }, [
            ddiH('b', { text: HLX_DDI_LV[i.lv].ic + ' ' + i.x.name.replace(/\s*\(.*$/, '') + '  ⟷  ' + i.y.name.replace(/\s*\(.*$/, '') }),
            ddiH('div', { text: i.t })
          ]));
        });
        if (!rows.length) list.appendChild(ddiH('div', { class: 'it', text: 'Không có cặp nào khớp.' }));
        else if (rows.length > 150) list.appendChild(ddiH('div', { class: 'it', style: 'color:#64748b', text: 'Hiển thị 150/' + rows.length + ' cặp — gõ vào ô lọc để thu hẹp.' }));
      };
      inp.addEventListener('input', () => { ddiCatQ = inp.value; draw(); });
      draw();
      box.appendChild(inp);
      box.appendChild(list);
      if (st.unresolved.length) box.appendChild(ddiH('div', { style: 'font-size:11.5px;color:#92400e;margin-top:4px', text: 'Chưa nhận diện: ' + st.unresolved.slice(0, 12).map((d) => d.name.replace(/\s*\(.*$/, '')).join(', ') + (st.unresolved.length > 12 ? '…' : '') }));
    }
    return box;
  }

  function ddiRenderPanel() {
    let p = document.getElementById('hlx-ddi-panel');
    if (!p) { p = ddiH('div', { id: 'hlx-ddi-panel' }); document.body.appendChild(p); }
    const res = ddiRes || ddiRun();
    const cnt = { contra: 0, major: 0, moderate: 0, minor: 0 };
    res.issues.forEach((i) => cnt[i.lv]++);
    p.textContent = '';
    p.appendChild(ddiH('div', { class: 'hd' }, [
      ddiH('span', { text: '💊 Kiểm tra tương tác thuốc' }),
      ddiH('button', { class: 'x', type: 'button', title: 'Đóng', text: '✕', onclick: ddiClose })
    ]));
    const bd = ddiH('div', { class: 'bd' });
    bd.appendChild(ddiCatBox());
    bd.appendChild(ddiH('div', { style: 'margin-bottom:8px', text:
      res.drugs.length + ' thuốc · ' + res.issues.length + ' tương tác' +
      (res.issues.length ? '  (' + ['contra', 'major', 'moderate', 'minor'].filter((k) => cnt[k]).map((k) => HLX_DDI_LV[k].ic + cnt[k]).join(' ') + ')' : '') }));
    if (cnt.contra) {
      bd.appendChild(ddiH('div', { class: 'ban', text: '⛔ Có phối hợp CHỐNG CHỈ ĐỊNH: nút “Lưu lại” bị khóa cho đến khi bỏ một trong các thuốc liên quan.' }));
    } else if (!res.issues.length && !res.unresolved.length) {
      bd.appendChild(ddiH('div', { class: 'okb', text: 'Không phát hiện tương tác theo bộ quy tắc hiện có. Đây không phải bảo đảm an toàn tuyệt đối.' + (Object.keys(ddiLoadExt()).length ? ' Hoạt chất tra online được quét nhãn FDA riêng ở bên dưới.' : '') }));
    }
    if (res.issues.length) {
      const lab = ddiH('label', { style: 'display:block;margin:0 0 8px;cursor:pointer' }, [
        ddiH('input', { type: 'checkbox', style: 'margin-right:6px', onchange: (e) => { ddiFilter = e.target.checked; ddiApplyFilter(); } }),
        'Chỉ hiện các thuốc có tương tác trong bảng'
      ]);
      lab.firstChild.checked = ddiFilter;
      bd.appendChild(lab);
    }
    res.issues.forEach((it) => {
      const c = HLX_DDI_COL[it.lv];
      const card = ddiH('div', { class: 'card', style: 'background:' + c[1] + ';border-color:' + c[0] });
      card.appendChild(ddiH('div', { style: 'color:' + c[0] + ';font-weight:700', text: HLX_DDI_LV[it.lv].ic + ' ' + HLX_DDI_LV[it.lv].t }));
      card.appendChild(ddiH('div', { class: 'pair', text: ddiLabel(it.x) + '  ⟷  ' + ddiLabel(it.y) }));
      card.appendChild(ddiH('div', { class: 'sub', text: it.t }));
      const dt = ddiH('div', { class: 'dt' + (ddiExpanded.has(it.key) ? ' on' : '') }, [
        ddiH('div', {}, [ddiH('b', { text: 'Vì sao không nên dùng chung: ' }), it.why]),
        ddiH('div', { style: 'margin-top:4px' }, [ddiH('b', { text: 'Khuyến nghị: ' }), it.adv])
      ]);
      const infoBtn = ddiH('button', { type: 'button', class: 'bt', text: 'ⓘ Chi tiết', onclick: () => {
        const on = dt.classList.toggle('on');
        if (on) ddiExpanded.add(it.key); else ddiExpanded.delete(it.key);
      } });
      card.appendChild(infoBtn);
      [it.x, it.y].forEach((d) => card.appendChild(ddiH('button', { type: 'button', class: 'bt', title: 'Chọn dòng này trong bảng để bấm Xóa', text: 'Chọn dòng ' + d.idx + ' để xóa', onclick: () => ddiSelectRow(d) })));
      card.appendChild(dt);
      bd.appendChild(card);
    });
    ddiRenderGraph(bd, res);
    if (res.unresolved.length) {
      const un = ddiH('div', { class: 'un' }, [ddiH('div', { style: 'font-weight:700;margin-bottom:4px', text: '❓ Chưa nhận diện hoạt chất, CHƯA được kiểm tra:' })]);
      const opts = Object.keys(HLX_DDI_ING).sort((a, b) => HLX_DDI_ING[a][0].localeCompare(HLX_DDI_ING[b][0], 'vi'));
      res.unresolved.forEach((d) => {
        const mk = () => {
          const s = ddiH('select');
          s.appendChild(ddiH('option', { value: '', text: '— chọn hoạt chất —' }));
          opts.forEach((id) => s.appendChild(ddiH('option', { value: id, text: HLX_DDI_ING[id][0] })));
          s.appendChild(ddiH('option', { value: '_none', text: 'Không cần đối chiếu' }));
          return s;
        };
        const s1 = mk(), s2 = mk();
        const row = ddiH('div', { style: 'margin:4px 0' }, [
          ddiH('div', { text: ddiLabel(d) }), s1, s2,
          ddiH('button', { type: 'button', class: 'bt', text: 'Lưu', onclick: () => {
            const v = [s1.value, s2.value].filter(Boolean);
            if (!v.length) return;
            const map = ddiLoadCustom();
            map[d.key] = v.indexOf('_none') !== -1 ? ['_none'] : v;
            ddiSaveCustom(map);
            ddiRefresh(true);
          } })
        ]);
        const sg = ddiNetSug.get(d.key);
        const inp = ddiH('input', { type: 'text', class: 'ddi-in', placeholder: 'hoặc gõ hoạt chất' });
        row.appendChild(ddiH('div', {}, [
          ddiH('button', { type: 'button', class: 'bt', text: sg && sg.busy ? 'Đang tra…' : '🌐 Tra online', onclick: () => { if (!(sg && sg.busy)) ddiNetSuggest(d, ''); } }),
          inp,
          ddiH('button', { type: 'button', class: 'bt', text: 'Tra', onclick: () => { const v = inp.value.trim(); if (v && !(sg && sg.busy)) ddiNetSuggest(d, v); } }),
          ddiH('a', { class: 'bt', style: 'text-decoration:none', target: '_blank', rel: 'noopener', title: 'Mở Google tìm thành phần', text: '🔎 Google',
            href: 'https://www.google.com/search?q=' + encodeURIComponent(ddiCleanTerm(d.name) + ' thành phần hoạt chất') })
        ]));
        if (sg && !sg.busy) {
          if (sg.err) row.appendChild(ddiH('div', { class: 'net', text: sg.err }));
          sg.list.forEach((x) => row.appendChild(ddiH('div', { class: 'net' }, [
            ddiH('b', { text: x.g }),
            ddiH('span', { text: '  (' + x.src + (x.note ? ' — ' + x.note : '') + ')' }),
            ddiH('button', { type: 'button', class: 'bt', style: 'margin-left:6px', text: 'Dùng', title: 'Xác nhận gán hoạt chất này cho thuốc', onclick: () => ddiUseGeneric(d, x.g) })
          ])));
        }
        un.appendChild(row);
      });
      bd.appendChild(un);
    }
    ddiRenderNet(bd, res);
    bd.appendChild(ddiH('div', { class: 'ft', text: 'Công cụ hỗ trợ rà soát dựa trên bộ quy tắc nội bộ của Helixfast (chưa bao phủ hết mọi thuốc/tương tác, chưa xét liều và bệnh nền của người bệnh). Quyết định lâm sàng thuộc về bác sĩ; nên đối chiếu thêm dược thư/Drugs.com/Lexicomp khi cần.' }));
    p.appendChild(bd);
  }

  function ddiApplyFilter() {
    const involved = new Map();
    if (ddiOpen && ddiRes) {
      ddiRes.issues.forEach((i) => [i.x, i.y].forEach((d) => {
        const cur = involved.get(d.ref);
        if (!cur || HLX_DDI_LV[i.lv].r > HLX_DDI_LV[cur].r) involved.set(d.ref, i.lv);
      }));
    }
    const rows = ddiRes ? ddiRes.drugs.map((d) => d.ref) : [];
    document.querySelectorAll('tr.hlx-ddi-hide, tr[class*="hlx-ddi-r-"]').forEach((r) => {
      if (rows.indexOf(r) === -1) r.className = r.className.replace(/\s*hlx-ddi-(hide|r-\w+)/g, '');
    });
    rows.forEach((r) => {
      if (!r || !r.isConnected) return;
      r.className = r.className.replace(/\s*hlx-ddi-(hide|r-\w+)/g, '');
      if (!ddiOpen) return;
      const lv = involved.get(r);
      if (lv) r.classList.add('hlx-ddi-r-' + lv);
      else if (ddiFilter && involved.size) r.classList.add('hlx-ddi-hide');
    });
  }

  function ddiShow() {
    ddiOpen = true;
    ddiRefresh(true);
  }
  function ddiClose() {
    ddiOpen = false;
    const p = document.getElementById('hlx-ddi-panel');
    if (p) p.remove();
    ddiApplyFilter();
  }
  function ddiRefresh(force) {
    const drugs = ddiReadDrugs();
    const sig = drugs.map((d) => d.name).join('¦') + '#' + ddiAliasVer + '#' + ddiCatMapT;
    if (!force && sig === ddiSig && ddiRes) return;
    ddiSig = sig;
    ddiNetFind.clear();
    ddiRes = hlxDdiAnalyze(drugs, ddiCustomAll());
    ddiBadge();
    if (ddiOpen) ddiRenderPanel();
    setTimeout(ddiAutoNet, 0);
    ddiApplyFilter();
    const c = ddiRes.issues.filter((i) => i.lv === 'contra');
    const ck = c.map((i) => i.key).join('~');
    if (c.length && ck !== ddiNotifiedKey) {
      ddiToast('⛔ Phối hợp chống chỉ định: ' + ddiLabel(c[0].x) + ' + ' + ddiLabel(c[0].y) + ' — đã khóa nút Lưu lại.');
    }
    ddiNotifiedKey = ck;
  }

  function ddiIsSaveBtn(btn) {
    if (!btn || btn.textContent.replace(/\s+/g, ' ').trim() !== 'Lưu lại') return false;
    if (btn.closest('.p-dialog')) return false;
    try { if (btn === findNapButton()) return false; } catch (err) {}
    return true;
  }
  function ddiApplyLock() {
    const locked = !!(ddiRes && ddiRes.issues.some((i) => i.lv === 'contra'));
    document.querySelectorAll('button').forEach((b) => {
      if (!ddiIsSaveBtn(b)) { if (b.classList.contains('hlx-ddi-locked')) b.classList.remove('hlx-ddi-locked'); return; }
      if (locked && findRxTables().length) { b.classList.add('hlx-ddi-locked'); b.title = 'Toa có phối hợp chống chỉ định: loại bỏ thuốc liên quan để lưu'; }
      else if (b.classList.contains('hlx-ddi-locked')) { b.classList.remove('hlx-ddi-locked'); b.removeAttribute('title'); }
    });
  }

  const HLX_DDI_BLINK_MS = 500;
  let ddiBlinkOn = false;
  setInterval(() => {
    try {
      const b = document.getElementById('hlx-ddi-btn');
      if (!b) return;
      const alert = hlxFeatOn('ddi') && ddiOn() && ddiRes && ddiRes.issues.length > 0;
      ['contra', 'major', 'moderate', 'minor'].forEach((k) => b.classList.toggle('hlx-ddi-hot-' + k, !!alert && ddiRes.issues[0].lv === k));
      if (alert) { ddiBlinkOn = !ddiBlinkOn; b.classList.toggle('hlx-ddi-hot', ddiBlinkOn); }
      else { ddiBlinkOn = false; b.classList.remove('hlx-ddi-hot'); }
    } catch (err) {}
  }, HLX_DDI_BLINK_MS);

  hlxDocListen('click', (e) => {
    if (!hlxFeatOn('ddi') || !ddiOn()) return;
    const btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!btn || !ddiIsSaveBtn(btn) || !findRxTables().length) return;
    const res = ddiRun();
    const c = res.issues.filter((i) => i.lv === 'contra');
    if (!c.length) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    ddiRes = res;
    ddiToast('⛔ Không thể lưu: ' + ddiLabel(c[0].x) + ' + ' + ddiLabel(c[0].y) + ' (' + c[0].t + '). Hãy bỏ một trong các thuốc.');
    ddiOpen = true;
    ddiRenderPanel();
    ddiApplyFilter();
  }, true);

  setInterval(() => {
    try {
      if (!hlxFeatOn('ddi')) {
        if (ddiOpen) ddiClose();
        ['hlx-ddi-btn', 'hlx-ddi-sw'].forEach((id) => { const b = document.getElementById(id); if (b) b.remove(); });
        document.querySelectorAll('button.hlx-ddi-locked').forEach((x) => x.classList.remove('hlx-ddi-locked'));
        return;
      }
      ddiEnsureButton();
      if (!ddiOn()) { if (ddiRes || ddiOpen) ddiTurnedOffCleanup(); ddiSyncButtons(); return; }
      ddiRefresh(false);
      ddiApplyLock();
      if (ddiOpen) ddiApplyFilter();
    } catch (err) {}
  }, 500);

  })();
})();

(function hlxQsInit() {
    'use strict';
    if (window.__hlxIsEnabled && !window.__hlxIsEnabled()) { setTimeout(hlxQsInit, 1500); return; }

    const GROUPS = [
        { label: 'Glucose', color: '#2196a8',
          keywords: ['Định lượng Glucose [Máu]'] },

        { label: 'Mỡ máu', color: '#e65c00',
          keywords: [
              'Triglycerid (máu) [Máu]',
              'Cholesterol toàn phần (máu)',
              'Định lượng HDL-C (High density lipoprotein Cholesterol)'
          ] },

        { label: 'AST + ALT', color: '#7b3f9e',
          keywords: [
              'ALT (GPT) [Máu]',
              'AST (GOT) [Máu]'
          ] },

        { label: 'Creatinin', color: '#1565c0',
          keywords: ['Định lượng Creatinin (máu)'] },

        { label: 'PT Nước tiểu', color: '#558b2f',
          keywords: ['Tổng phân tích nước tiểu (Bằng máy tự động)'] },

        { label: 'CTM', color: '#c62828',
          keywords: ['Tổng phân tích tế bào máu ngoại vi'] },

        { label: 'Điện giải đồ', color: '#0097a7',
          keywords: ['Điện giải đồ (Na, K, Cl) [Máu]'] },

        { label: 'Acid Uric', color: '#00695c',
          keywords: ['Định lượng Acid Uric [Máu]'] },

        { label: 'ĐHMM', color: '#039be5',
          keywords: ['Xét nghiệm đường máu mao mạch tại giường'] },

        { label: 'HbA1c', color: '#8d6e63',
          keywords: ['HbA1c [Máu]'] },

        { label: 'Canxi TP', color: '#37474f',
          keywords: ['Định lượng Canxi toàn phần [Máu]'] },

        { label: 'Đông cầm máu', color: '#ad1457',
          keywords: [
              'Thời gian máu chảy phương pháp Duke',
              'Xét nghiệm đông máu nhanh tại giường'
          ] },

        { label: 'Viêm gan B/C', color: '#4527a0',
          sub: [
              { label: 'HBsAg test nhanh', keywords: ['HBsAg test nhanh'] },
              { label: 'HCV Ab test nhanh', keywords: ['HCV Ab test nhanh'] },
              { label: 'Cả 2 (HBsAg + HCV Ab)', keywords: ['HBsAg test nhanh', 'HCV Ab test nhanh'] }
          ] },

        { label: 'Test nhanh HIV', color: '#b71c1c',
          keywords: ['HIV Ab test nhanh'] },

        { label: 'Sốt xuất huyết', color: '#f57f17',
          sub: [
              { label: 'NS1Ag test nhanh', keywords: ['Dengue virus NS1Ag test nhanh'] },
              { label: 'IgM/IgG test nhanh', keywords: ['Dengue virus IgM/IgG test nhanh'] }
          ] },

        { label: 'Nhóm máu ABO', color: '#4e342e',
          keywords: ['Định nhóm máu hệ ABO (Kỹ thuật phiến đá)'] },

        { label: 'X-quang', color: '#3949ab',
          sub: [
              { header: 'Đầu mặt' },
              { label: 'Sọ thẳng/nghiêng', keywords: ['Chụp Xquang sọ thẳng/nghiêng'] },
              { label: 'Blondeau (1 phim)', keywords: ['Chụp Xquang Blondeau [B - 01 phim]'] },
              { label: 'Blondeau + Hirtz (2 phim)', keywords: ['Chụp Xquang Blondeau [Blondeau + Hirtz số hóa 2 phim]'] },
              { label: 'Hirtz (1 phim)', keywords: ['Chụp Xquang Hirtz [H - 01 phim]'] },

              { header: 'Ngực / Cột sống' },
              { label: 'Ngực thẳng', keywords: ['Chụp Xquang ngực thẳng [01 phim]'] },
              { label: 'CS cổ thẳng/nghiêng', keywords: ['Chụp Xquang cột sống cổ thẳng nghiêng [ thẳng hoặc nghiêng 01 phim]'] },
              { label: 'CS thắt lưng thẳng/nghiêng', keywords: ['Chụp Xquang cột sống thắt lưng thẳng nghiêng [thẳng hoặc nghiêng, 01 phim]'] },
              { label: 'CS thắt lưng L5-S1', keywords: ['Chụp Xquang cột sống thắt lưng L5-S1 thẳng nghiêng [thẳng hoặc nghiêng, 01 phim]'] },

              { header: 'Chi trên' },
              { label: 'Khớp vai', keywords: ['Chụp Xquang khớp vai thẳng [01 phim]'] },
              { label: 'Xương bả vai', keywords: ['Chụp Xquang xương bả vai thẳng nghiêng [thẳng hoặc nghiêng, 01 phim]'] },
              { label: 'Xương cánh tay', keywords: ['Chụp Xquang xương cánh tay thẳng nghiêng [thẳng hoặc nghiêng, 01 phim]'] },
              { label: 'Xương cẳng tay', keywords: ['Chụp Xquang xương cẳng tay thẳng nghiêng [thẳng hoặc nghiêng, 01 phim]'] },
              { label: 'Khớp khuỷu', keywords: ['[18.0104.0028] Chụp Xquang khớp khuỷu thẳng, nghiêng hoặc chếch [T hoặc N hoặc C, 01 phim] 18.0104.0028'] },
              { label: 'Xương cổ tay', keywords: ['Chụp Xquang xương cổ tay thẳng, nghiêng hoặc chếch [T hoặc N hoặc C, 01 phim]'] },
              { label: 'Bàn, ngón tay', keywords: ['Chụp Xquang xương bàn ngón tay thẳng, nghiêng hoặc chếch [T hoặc N hoặc C, 01 phim]'] },

              { header: 'Chi dưới' },
              { label: 'Khung chậu thẳng', keywords: ['Chụp Xquang khung chậu thẳng [01 phim]'] },
              { label: 'Xương đùi', keywords: ['Chụp Xquang xương đùi thẳng nghiêng [thẳng hoặc nghiêng, 01 phim]'] },
              { label: 'Khớp gối', keywords: ['Chụp Xquang khớp gối thẳng, nghiêng hoặc chếch [01 phim]'] },
              { label: 'Xương cẳng chân', keywords: ['Chụp Xquang xương cẳng chân thẳng nghiêng [thẳng hoặc nghiêng, 01 phim]'] },
              { label: 'Xương cổ chân', keywords: ['Chụp Xquang xương cổ chân thẳng, nghiêng hoặc chếch [01 phim]'] },
              { label: 'Bàn, ngón chân', keywords: ['Chụp Xquang xương bàn, ngón chân thẳng, nghiêng hoặc chếch [01 phim]'] },
              { label: 'Xương gót', keywords: ['Chụp Xquang xương gót thẳng nghiêng [thẳng hoặc nghiêng, 01 phim]'] }
          ] },

        { label: 'Siêu âm / Điện tim', color: '#00838f',
          sub: [
              { header: 'Siêu âm' },
              { label: 'Ổ bụng', keywords: ['Siêu âm ổ bụng'] },
              { label: 'Ổ bụng (gan mật, tụy, lách, thận, bàng quang)', keywords: ['[18.0015.0001] Siêu âm ổ bụng (gan mật, tụy, lách, thận, bàng quang)'] },
              { label: 'Tử cung phần phụ', keywords: ['[18.0018.0001] Siêu âm tử cung phần phụ'] },
              { label: 'Thai nhi 3 tháng đầu', keywords: ['[18.0034.0001] Siêu âm thai nhi trong 3 tháng đầu'] },
              { label: 'Thai nhi 3 tháng giữa', keywords: ['[18.0035.0001] Siêu âm thai nhi trong 3 tháng giữa'] },
              { label: 'Thai nhi 3 tháng cuối', keywords: ['[18.0036.0001] Siêu âm thai nhi trong 3 tháng cuối'] },
              { label: 'Tuyến vú hai bên', keywords: ['[18.0054.0001] Siêu âm tuyến vú hai bên'] },
              { label: 'Tuyến giáp', keywords: ['Siêu âm tuyến giáp'] },
              { label: 'Khớp (gối, háng, khuỷu, cổ tay...)', keywords: ['Siêu âm khớp (gối, háng, khuỷu, cổ tay...)'] },
              { label: 'Phần mềm cổ mặt', keywords: ['Siêu âm cơ phần mềm vùng cổ mặt'] },
              { label: 'Phần mềm (da, dưới da, cơ)', keywords: ['Siêu âm phần mềm (da, tổ chức dưới da, cơ'] },
              { label: 'Tuyến nước bọt', keywords: ['[18.0002.0001] Siêu âm các tuyến nước bọt'] },

              { header: 'Điện tim' },

              { label: 'Điện tim thường', keywords: ['[21.0014.1778] Điện tim thường'] }
          ] },

        { label: 'Thủ thuật', color: '#00695c',
          sub: [
              { label: 'Hút dịch khớp gối', keywords: ['Hút dịch khớp gối'] },
              { label: 'Hút ổ viêm / áp xe phần mềm', keywords: ['Hút ổ viêm/ áp xe phần mềm'] },
              { label: 'Thay băng, cắt chỉ vết mổ (<15cm)', keywords: ['Thay băng, cắt chỉ vết mổ [(vết mổ, nhi + người lớn) (dưới 15cm)]'] },
              { label: 'Khâu vết thương nông (<10cm)', keywords: ['Khâu vết thương phần mềm dài dưới 10cm [tổn thương nông]'] }
          ] },

        { label: 'Điện châm', color: '#d81b60', type: 'yhct',
          keywords: ['[08.0005.0230] Điện châm 08.0005.0230'] },

        { label: 'XBBH thoái hóa khớp', color: '#8e24aa', type: 'yhct',
          keywords: ['[08.0429.0280] Xoa bóp bấm huyệt điều trị đau do thoái hoá khớp 08.0429.0280'] },

        { label: 'XBBH đau lưng', color: '#ef6c00', type: 'yhct',
          keywords: ['[08.0430.0280] Xoa bóp bấm huyệt điều trị đau lưng 08.0430.0280'] },

        { label: 'XBBH vai gáy', color: '#00897b', type: 'yhct',
          keywords: ['[08.0432.0280] Xoa bóp bấm huyệt điều trị hội chứng vai gáy 08.0432.0280'] },

        { label: 'XBBH thắt lưng - hông', color: '#3949ab', type: 'yhct',
          keywords: ['[08.0392.0280] Xoa bóp bấm huyệt điều trị hội chứng thắt lưng- hông 08.0392.0280'] },

        { label: 'XBBH mất ngủ', color: '#5e35b1', type: 'yhct',
          keywords: ['[08.0409.0280] Xoa bóp bấm huyệt điều trị mất ngủ 08.0409.0280'] },

        { label: 'XBBH liệt nửa người (TBMMN)', color: '#2e7d32', type: 'yhct',
          keywords: ['[08.0391.0280] Xoa bóp bấm huyệt điều trị liệt nửa người do tai biến mạch máu não 08.0391.0280'] },
    ];

    const QS_FILTER_KEY = 'hlx_qs_filter_v1';
    function getQsFilter() { try { const v = localStorage.getItem(QS_FILTER_KEY); return v === 'yhhd' || v === 'yhct' ? v : 'all'; } catch (e) { return 'all'; } }
    function setQsFilter(v) { try { localStorage.setItem(QS_FILTER_KEY, v); } catch (e) {} }
    function applyQsFilter(toolbar) {
        const mode = getQsFilter();
        toolbar.querySelectorAll('button[data-hlx-qs-type]').forEach(b => {
            b.style.display = (mode === 'all' || b.dataset.hlxQsType === mode) ? '' : 'none';
        });
        toolbar.querySelectorAll('button[data-hlx-qs-filter]').forEach(b => {
            const on = b.dataset.hlxQsFilter === mode;
            b.style.background = on ? '#0b3b66' : '#fff';
            b.style.color = on ? '#fff' : '#0b3b66';
            b.style.fontWeight = on ? '700' : '600';
        });
    }

    const TOOLBAR_ID = 'cls_qs_toolbar';
    const STATUS_ID = 'cls_qs_status';
    const OVERLAY_ID = 'cls_qs_overlay';
    const OVERLAY_STYLE_ID = 'cls_qs_overlay_style';

    function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

    function injectOverlayCss() {
        if (document.getElementById(OVERLAY_STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = OVERLAY_STYLE_ID;
        style.textContent = `
            #${OVERLAY_ID} {
                position: fixed;
                inset: 0;
                z-index: 2147483647;
                background: rgba(20, 24, 31, 0.28);
                display: flex;
                align-items: center;
                justify-content: center;
                cursor: wait;
            }
            #${OVERLAY_ID} .cls-qs-box {
                background: #fff;
                border-radius: 10px;
                padding: 18px 26px;
                box-shadow: 0 10px 30px rgba(0,0,0,.28);
                display: flex;
                align-items: center;
                gap: 12px;
                font-size: 14px;
                font-weight: 600;
                color: #1c1f26;
                min-width: 220px;
            }
            #${OVERLAY_ID} .cls-qs-spinner {
                width: 18px;
                height: 18px;
                border-radius: 50%;
                border: 3px solid #cfd6e0;
                border-top-color: #1a56db;
                animation: cls-qs-spin 0.7s linear infinite;
                flex-shrink: 0;
            }
            #${OVERLAY_ID}.cls-qs-done .cls-qs-spinner {
                border: none;
                background: #0f9d78;
                animation: none;
                position: relative;
            }
            #${OVERLAY_ID}.cls-qs-done .cls-qs-spinner::after {
                content: '✓';
                position: absolute;
                inset: 0;
                display: flex;
                align-items: center;
                justify-content: center;
                color: #fff;
                font-size: 12px;
            }
            #${OVERLAY_ID} .cls-qs-text {
                white-space: pre-line;
            }
            @keyframes cls-qs-spin {
                to { transform: rotate(360deg); }
            }
        `;
        document.head.appendChild(style);
    }

    function showOverlay(text) {
        injectOverlayCss();
        let ov = document.getElementById(OVERLAY_ID);
        if (!ov) {
            ov = document.createElement('div');
            ov.id = OVERLAY_ID;
            ov.innerHTML = '<div class="cls-qs-box"><div class="cls-qs-spinner"></div><div class="cls-qs-text"></div></div>';
            document.body.appendChild(ov);
        }
        ov.classList.remove('cls-qs-done');
        ov.querySelector('.cls-qs-text').textContent = text;
        return ov;
    }

    function overlaySetText(text) {
        const ov = document.getElementById(OVERLAY_ID);
        if (ov) ov.querySelector('.cls-qs-text').textContent = text;
    }

    function hideOverlayWithSuccess(text, delay) {
        const ov = document.getElementById(OVERLAY_ID);
        if (!ov) return;
        ov.classList.add('cls-qs-done');
        ov.querySelector('.cls-qs-text').textContent = text;
        setTimeout(() => {
            const el = document.getElementById(OVERLAY_ID);
            if (el) el.remove();
        }, delay === undefined ? 700 : delay);
    }

    function hideOverlayNow() {
        const ov = document.getElementById(OVERLAY_ID);
        if (ov) ov.remove();
    }

    function getSearchInput() {
        const all = document.querySelectorAll('#specify-search-kw');
        for (const el of all) {
            if (el.getClientRects().length > 0) return el;
        }
        return all.length ? all[0] : null;
    }

    function getRoot() {
        const inp = getSearchInput();
        if (!inp) return document;
        return inp.closest('.datatable-container') || inp.closest('.ui-g-12') || document;
    }

    function getToolbar() {
        return getRoot().querySelector('.cls-qs-toolbar');
    }

    function getSearchForm() {
        const input = getSearchInput();
        return input ? input.closest('form') : null;
    }

    function getSearchSubmitBtn() {
        const form = getSearchForm();
        return form ? form.querySelector('button[type="submit"]') : null;
    }

    function getTable() {
        const wrapper = getRoot().querySelector('.ui-table-wrapper');
        return wrapper ? wrapper.querySelector('table') : null;
    }

    function getTheadRow() {
        const table = getTable();
        if (!table) return null;
        const thead = table.querySelector('thead');
        return thead ? thead.querySelector('tr') : null;
    }

    function getRows() {
        const table = getTable();
        if (!table) return [];
        const tbody = table.querySelector('tbody');
        if (!tbody) return [];
        return Array.from(tbody.querySelectorAll('tr'));
    }

    function getServiceNameCell(row) {
        return Array.from(row.querySelectorAll('td')).find(td => /^\s*\[/.test(td.textContent || ''));
    }

    function getServiceName(row) {
        const cell = getServiceNameCell(row);
        return cell ? cell.textContent.trim() : '';
    }

    function getHeaderIndex(headerText) {
        const headRow = getTheadRow();
        if (!headRow) return -1;
        const ths = Array.from(headRow.children);
        for (let i = 0; i < ths.length; i++) {
            const txt = (ths[i].textContent || '').trim();
            if (txt.includes(headerText)) return i;
        }
        return -1;
    }

    function getAddButton(row) {
        return row.querySelector('.btn-add-to-list-specify');
    }

    function getRemoveButton(row) {
        const icon = row.querySelector('i.fa-minus-circle');
        return icon ? icon.closest('button') : null;
    }

    function getOrderedCount(row) {
        const idx = getHeaderIndex('Đã chỉ định');
        if (idx === -1) return 0;
        const cells = row.querySelectorAll('td');
        const cell = cells[idx];
        if (!cell) return 0;
        const n = parseInt((cell.textContent || '0').trim(), 10);
        return isNaN(n) ? 0 : n;
    }

    function setNativeInputValue(input, value) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function waitForTableRefresh(timeout = 4000) {
        const wrapper = getRoot().querySelector('.ui-table-wrapper');
        if (!wrapper) return sleep(300);
        return new Promise(resolve => {
            let done = false;
            let debounceTimer = null;
            const finish = () => {
                if (done) return;
                done = true;
                observer.disconnect();
                resolve();
            };
            const observer = new MutationObserver(() => {
                clearTimeout(debounceTimer);
                debounceTimer = setTimeout(finish, 250);
            });
            observer.observe(wrapper, { childList: true, subtree: true });
            debounceTimer = setTimeout(finish, 350);
            setTimeout(finish, timeout);
        });
    }

    function searchTextOf(keyword) {
        return String(keyword).replace(/^\s*\[[^\]]*\]\s*/, '').trim();
    }

    function tableSig() {
        return getRows().map(r => getServiceName(r) + '#' + getOrderedCount(r)).join('|');
    }

    const QS_MEMO_KEY = 'hlx_qs_query_v1';
    function qsMemoGet(keyword) { try { return (JSON.parse(localStorage.getItem(QS_MEMO_KEY) || '{}') || {})[keyword] || ''; } catch (e) { return ''; } }
    function qsMemoSet(keyword, q) { try { const o = JSON.parse(localStorage.getItem(QS_MEMO_KEY) || '{}') || {}; if (o[keyword] === q) return; o[keyword] = q; localStorage.setItem(QS_MEMO_KEY, JSON.stringify(o)); } catch (e) {} }
    function keywordCode(keyword) { const m = /^\s*\[([^\]]+)\]/.exec(String(keyword)); return m ? m[1].trim() : ''; }
    function searchCandidates(keyword) {
        const full = searchTextOf(keyword);
        const code = keywordCode(keyword);
        const noTail = code ? full.replace(new RegExp('\\s*' + code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$'), '').trim() : full;
        const short = noTail.split(/\s+/).slice(0, 6).join(' ');
        const out = [];
        [qsMemoGet(keyword), noTail, full, code, short].forEach((q) => { if (q && out.indexOf(q) === -1) out.push(q); });
        return out;
    }
    async function searchKeyword(keyword, text) {
        const input = getSearchInput();
        const submitBtn = getSearchSubmitBtn();
        if (!input || !submitBtn) return false;
        const before = tableSig();
        setNativeInputValue(input, text || qsMemoGet(keyword) || searchTextOf(keyword));
        await sleep(40);
        submitBtn.click();
        const t0 = Date.now();
        while (Date.now() - t0 < 3000) {
            await sleep(40);
            if (tableSig() !== before) break;
            if (Date.now() - t0 > 300) break;
        }
        return true;
    }

    function normSvc(x) {
        return String(x || '')
            .normalize('NFC')
            .toLowerCase()
            .replace(/oá/g, 'óa').replace(/oà/g, 'òa').replace(/oả/g, 'ỏa').replace(/oã/g, 'õa').replace(/oạ/g, 'ọa')
            .replace(/uý/g, 'úy').replace(/uỳ/g, 'ùy').replace(/uỷ/g, 'ủy').replace(/uỹ/g, 'ũy').replace(/uỵ/g, 'ụy')
            .replace(/[^\p{L}\p{N}]+/gu, ' ')
            .trim();
    }

    function findBestMatchingRow(keyword) {
        const rows = getRows();
        const hasCode = /^\s*\[/.test(keyword);
        const kwNorm = normSvc(keyword);
        const nameOnly = normSvc(searchTextOf(keyword));
        const codeNorm = hasCode ? normSvc(keywordCode(keyword)) : '';
        let exact = null;
        let contains = null;
        for (const row of rows) {
            const raw = getServiceName(row);
            if (!raw) continue;
            if (hasCode) {
                const name = normSvc(raw);
                if (!exact && name.startsWith(kwNorm)) exact = row;
                if (!contains && (name.includes(kwNorm) || (codeNorm && name.includes(codeNorm)))) contains = row;
            } else {
                const name = normSvc(searchTextOf(raw));
                if (!exact && (name === nameOnly || name.startsWith(nameOnly + ' '))) exact = row;
                if (!contains && name.includes(nameOnly)) contains = row;
            }
        }
        return exact || contains || null;
    }

    async function waitForMatch(keyword, timeout = 6000) {
        const t0 = Date.now();
        while (Date.now() - t0 < timeout) {
            const r = findBestMatchingRow(keyword);
            if (r) return r;
            await sleep(50);
        }
        return null;
    }

    async function waitCountChange(keyword, prev, dir, timeout = 3500) {
        const t0 = Date.now();
        let c = prev;
        while (Date.now() - t0 < timeout) {
            const r = findBestMatchingRow(keyword);
            if (r) {
                c = getOrderedCount(r);
                if (dir > 0 ? c > prev : c < prev) return c;
            }
            await sleep(50);
        }
        return c;
    }

    function findConfirmDialog() {
        const candidates = document.querySelectorAll('.modal, .p-dialog, [role="dialog"], .ui-dialog');
        for (const d of candidates) {
            if (d.offsetParent === null) continue;
            const txt = d.textContent || '';
            if (/xác nhận/i.test(txt)) return d;
        }
        return null;
    }

    function getDialogButton(dialog, pattern) {
        return Array.from(dialog.querySelectorAll('button')).find(b => pattern.test(b.textContent || ''));
    }

    async function dismissDialogIfAny() {
        await sleep(250);
        const dialog = findConfirmDialog();
        if (!dialog) return null;
        const text = dialog.textContent || '';
        const already = /đã có trong phiếu/i.test(text);
        const cancelBtn = getDialogButton(dialog, /Thoát|Hủy|Đóng|Cancel/i);
        if (cancelBtn) {
            cancelBtn.click();
            await sleep(200);
        }
        return already ? 'already' : 'other';
    }

    async function locateKeyword(keyword) {
        const cands = searchCandidates(keyword);
        for (let i = 0; i < cands.length; i++) {
            const last = i === cands.length - 1;
            const ok = await searchKeyword(keyword, cands[i]);
            if (!ok) return null;
            let row = await waitForMatch(keyword, i === 0 ? 3000 : 3500);
            if (!row && cands.length === 1) {
                if (!(await searchKeyword(keyword, cands[i]))) return null;
                row = await waitForMatch(keyword, 3000);
            }
            if (!row && last && i > 0) row = await waitForMatch(keyword, 1800);
            if (row) { qsMemoSet(keyword, cands[i]); return { count: getOrderedCount(row) }; }
        }
        return null;
    }

    function freshRow(keyword) {
        return findBestMatchingRow(keyword);
    }

    async function afterClick(keyword, prev, dir, timeout = 3500) {
        const t0 = Date.now();
        while (Date.now() - t0 < timeout) {
            const dialog = findConfirmDialog();
            if (dialog) {
                const already = /đã có trong phiếu/i.test(dialog.textContent || '');
                const cancelBtn = getDialogButton(dialog, /Thoát|Hủy|Đóng|Cancel/i);
                if (cancelBtn) { cancelBtn.click(); await sleep(150); }
                return { dialog: already ? 'already' : 'other', count: prev };
            }
            const r = findBestMatchingRow(keyword);
            if (r) {
                const c = getOrderedCount(r);
                if (dir > 0 ? c > prev : c < prev) return { dialog: null, count: c };
            }
            await sleep(50);
        }
        return { dialog: null, count: prev };
    }

    async function setKeywordCount(keyword, currentCount, targetCount) {
        let count = currentCount;
        let guard = 0;

        while (count < targetCount && guard < 6) {
            const row = (await waitForMatch(keyword, 4000));
            if (!row) break;
            const addBtn = getAddButton(row);
            if (!addBtn || addBtn.disabled) { await sleep(200); guard++; continue; }
            addBtn.click();

            const res = await afterClick(keyword, count, 1);
            if (res.dialog === 'already') {
                count = Math.max(count, 1);
                break;
            }
            count = res.dialog ? await waitCountChange(keyword, count, 1, 2000) : res.count;
            guard++;
        }

        guard = 0;
        while (count > targetCount && guard < 6) {
            const row = (await waitForMatch(keyword, 4000));
            if (!row) break;
            const removeBtn = getRemoveButton(row);
            if (!removeBtn || removeBtn.disabled) { await sleep(200); guard++; continue; }
            removeBtn.click();

            const res = await afterClick(keyword, count, -1);
            count = res.dialog ? await waitCountChange(keyword, count, -1, 2000) : res.count;
            guard++;
        }

        return count;
    }

    function setStatus(text) {
        const tb = getToolbar();
        const el = tb ? tb.querySelector('.cls-qs-status') : null;
        if (el) el.textContent = text;
    }

    function setToolbarDisabled(disabled) {
        const toolbar = getToolbar();
        if (!toolbar) return;
        toolbar.querySelectorAll('button').forEach(b => (b.disabled = disabled));
    }

    function setBtnActive(btn, color, active) {
        const orig = btn.dataset.origLabel;
        if (active) {
            btn.textContent = '✓ ' + orig;
            btn.style.background = '#fff';
            btn.style.color = color;
            btn.style.border = '2px solid ' + color;
            btn.style.padding = '2px 8px';
        } else {
            btn.textContent = orig;
            btn.style.background = color;
            btn.style.color = '#fff';
            btn.style.border = 'none';
            btn.style.padding = '4px 10px';
        }
    }

    async function toggleGroup(label, keywords, btn, color) {
        setStatus(`Đang kiểm tra nhóm "${label}"...`);
        setToolbarDisabled(true);
        showOverlay(`Đang chọn "${label}", vui lòng chờ...`);

        const missed = [];
        const infos = [];
        let added = 0;

        for (const kw of keywords) {
            const kwShown = searchTextOf(kw);
            setStatus(`[${label}] Đang chọn: ${kwShown}`);
            overlaySetText(`Đang chọn "${label}"\n${kwShown}`);
            const info = await locateKeyword(kw);
            if (!info) { missed.push(kw); continue; }
            const item = { kw, count: info.count };
            infos.push(item);
            if (item.count >= 1) continue;
            item.count = await setKeywordCount(kw, item.count, 1);
            if (item.count >= 1) added++; else missed.push(kw);
        }

        const allActive = keywords.length > 0 && missed.length === 0 &&
            infos.length === keywords.length && added === 0 && infos.every(i => i.count >= 1);
        const target = allActive ? 0 : 1;
        let okCount = 0;

        if (allActive) {
            for (let i = infos.length - 1; i >= 0; i--) {
                const item = infos[i];
                const kwShown = searchTextOf(item.kw);
                setStatus(`[${label}] Đang bỏ chọn: ${kwShown}`);
                overlaySetText(`Đang bỏ chọn "${label}"\n${kwShown}`);
                if (i !== infos.length - 1) {
                    const ok = await searchKeyword(item.kw);
                    if (!ok) { missed.push(item.kw); continue; }
                }
                const finalCount = await setKeywordCount(item.kw, item.count, 0);
                if (finalCount === 0) okCount++;
                else missed.push(item.kw);
            }
        } else {
            okCount = infos.filter(i => i.count >= 1).length;
        }

        setToolbarDisabled(false);

        if (btn) setBtnActive(btn, color, target === 1 && missed.length === 0);

        if (missed.length === 0) {
            const doneMsg = target === 1
                ? `Đã CHỌN nhóm "${label}" (${okCount}/${keywords.length}).`
                : `Đã BỎ CHỌN nhóm "${label}" (${okCount}/${keywords.length}).`;
            setStatus(doneMsg);
            hideOverlayWithSuccess(target === 1 ? 'Đã chọn xong!' : 'Đã bỏ chọn xong!', 300);
        } else {
            const errMsg = `Nhóm "${label}": xong ${okCount}, lỗi/không tìm thấy: ${missed.map(searchTextOf).join(', ')}`;
            setStatus(errMsg);
            hideOverlayWithSuccess('Xong, nhưng có mục lỗi — xem dòng trạng thái.', 1400);
        }

        return target === 1 && missed.length === 0;
    }

    const ORDER_KEY = 'hlx_cls_qs_order_v1';
    function loadOrders() {
        try { return JSON.parse(localStorage.getItem(ORDER_KEY) || '{}') || {}; } catch (e) { return {}; }
    }
    function saveOrder(scope, labels) {
        try {
            const o = loadOrders();
            o[scope] = labels;
            localStorage.setItem(ORDER_KEY, JSON.stringify(o));
        } catch (e) {  }
    }
    function sortByOrder(items, scope) {
        return items.slice();
        const saved = loadOrders()[scope];
        if (!Array.isArray(saved) || !saved.length) return items.slice();
        const known = items.filter(it => saved.indexOf(it.label) >= 0)
            .sort((a, b) => saved.indexOf(a.label) - saved.indexOf(b.label));
        const out = known.slice();
        items.forEach((it, i) => {
            if (saved.indexOf(it.label) >= 0) return;
            let pos = 0;
            for (let j = i - 1; j >= 0; j--) {
                const k = out.indexOf(items[j]);
                if (k >= 0) { pos = k + 1; break; }
            }
            out.splice(pos, 0, it);
        });
        return out;
    }

    function orderedSub(group) {
        const saved = loadOrders()['sub:' + group.label];
        if (!Array.isArray(saved) || !saved.length) return group.sub;
        const out = [];
        let seg = [];
        const flush = () => { out.push(...sortByOrder(seg, 'sub:' + group.label)); seg = []; };
        group.sub.forEach(o => { if (o.header) { flush(); out.push(o); } else seg.push(o); });
        flush();
        return out;
    }
    const HANDLE = '⠿ ';

    function enableDrag(container, selector, onDone) {
        const items = Array.from(container.querySelectorAll(selector));
        let dragEl = null;
        items.forEach(el => {
            el.draggable = true;
            el.dataset.hlxSorting = '1';
            el.style.cursor = 'move';
            el.style.outline = '1px dashed #888';
            el.textContent = HANDLE + el.textContent.replace(HANDLE, '');
            el.addEventListener('dragstart', (e) => {
                dragEl = el; el.style.opacity = '0.4';
                e.dataTransfer.effectAllowed = 'move';
                try { e.dataTransfer.setData('text/plain', el.dataset.origLabel || ''); } catch (x) {}
            });
            el.addEventListener('dragend', () => { el.style.opacity = '1'; dragEl = null; onDone && onDone(); });
            el.addEventListener('dragover', (e) => {
                if (!dragEl || dragEl === el || dragEl.parentNode !== el.parentNode) return;

                const sibs = Array.from(el.parentNode.children);
                const a = sibs.indexOf(dragEl), b = sibs.indexOf(el);
                const [lo, hi] = a < b ? [a, b] : [b, a];
                for (let i = lo + 1; i < hi; i++) if (sibs[i].dataset.hlxHeader) return;
                if (sibs[lo].dataset.hlxHeader || sibs[hi].dataset.hlxHeader) return;
                e.preventDefault();
                const r = el.getBoundingClientRect();
                const horizontal = Math.abs(r.top - dragEl.getBoundingClientRect().top) < r.height / 2;
                const after = horizontal ? (e.clientX > r.left + r.width / 2) : (e.clientY > r.top + r.height / 2);
                el.parentNode.insertBefore(dragEl, after ? el.nextSibling : el);
            });
        });
    }
    function disableDrag(container, selector) {
        container.querySelectorAll(selector).forEach(el => {
            el.draggable = false;
            delete el.dataset.hlxSorting;
            el.style.cursor = 'pointer';
            el.style.outline = '';
            el.textContent = el.textContent.replace(HANDLE, '');
        });
    }

    function makeBaseBtn(label, color) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = label;
        btn.dataset.origLabel = label;
        Object.assign(btn.style, {
            padding: '4px 10px', fontSize: '12px', fontWeight: '600',
            color: '#fff', background: color, border: 'none',
            borderRadius: '4px', cursor: 'pointer', whiteSpace: 'nowrap',
            transition: 'opacity 0.15s',
        });
        btn.addEventListener('mouseenter', () => (btn.style.opacity = '0.85'));
        btn.addEventListener('mouseleave', () => (btn.style.opacity = '1'));
        return btn;
    }

    function makeGroupBtn(label, color, keywords) {
        const btn = makeBaseBtn(label, color);
        btn.addEventListener('click', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            await toggleGroup(label, keywords, btn, color);
        });
        return btn;
    }

    function updateSubMenuParentState(group, parentBtn) {
        const anyActive = group.sub.some((o) => o.active);
        const orig = group.label + ' ▾';
        if (anyActive) {
            parentBtn.textContent = '✓ ' + orig;
            parentBtn.style.background = '#fff';
            parentBtn.style.color = group.color;
            parentBtn.style.border = '2px solid ' + group.color;
            parentBtn.style.padding = '2px 8px';
        } else {
            parentBtn.textContent = orig;
            parentBtn.style.background = group.color;
            parentBtn.style.color = '#fff';
            parentBtn.style.border = 'none';
            parentBtn.style.padding = '4px 10px';
        }
    }

    function makeSubMenuBtn(group) {
        const btn = makeBaseBtn(group.label + ' ▾', group.color);
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const menuId = 'cls_submenu_' + group.label;
            const existing = document.getElementById(menuId);
            if (existing) { existing.remove(); return; }

            const menu = document.createElement('div');
            menu.id = menuId;
            Object.assign(menu.style, {
                position: 'fixed', zIndex: '2147483647',
                background: '#fff', border: '1px solid #bbb',
                borderRadius: '6px', boxShadow: '0 4px 14px rgba(0,0,0,.22)',
                padding: '6px', display: 'flex', flexDirection: 'column',
                gap: '5px', minWidth: '200px'
            });

            orderedSub(group).forEach(opt => {
                if (opt.header) {
                    const h = document.createElement('div');
                    h.dataset.hlxHeader = '1';
                    h.textContent = opt.header;
                    Object.assign(h.style, {
                        fontSize: '11px', fontWeight: '700', color: group.color,
                        textTransform: 'uppercase', letterSpacing: '.3px',
                        padding: '4px 2px 2px', borderBottom: '1px solid #ddd', marginTop: '2px',
                    });
                    menu.appendChild(h);
                    return;
                }
                const optBtn = makeBaseBtn(opt.label, group.color);
                optBtn.style.textAlign = 'left';
                optBtn.style.width = '100%';
                setBtnActive(optBtn, group.color, !!opt.active);
                optBtn.addEventListener('click', async (e2) => {
                    e2.preventDefault(); e2.stopPropagation();
                    menu.querySelectorAll('button').forEach((b) => (b.disabled = true));
                    const isActive = await toggleGroup(opt.label, opt.keywords, optBtn, group.color);
                    opt.active = isActive;
                    menu.querySelectorAll('button').forEach((b) => (b.disabled = false));
                    updateSubMenuParentState(group, btn);
                });
                optBtn.addEventListener('click', (e3) => {
                    if (optBtn.dataset.hlxSorting) { e3.stopImmediatePropagation(); e3.preventDefault(); }
                }, true);
                menu.appendChild(optBtn);
            });

            const sortBtn = makeBaseBtn('↕ Sắp xếp', '#607d8b');
            sortBtn.style.marginTop = '4px';
            sortBtn.style.width = '100%';
            let sorting = false;
            const optSel = 'button:not([data-hlx-sort-btn])';
            sortBtn.dataset.hlxSortBtn = '1';
            sortBtn.addEventListener('click', (e4) => {
                e4.preventDefault(); e4.stopPropagation();
                sorting = !sorting;
                if (sorting) {
                    sortBtn.textContent = '✔ Xong';
                    enableDrag(menu, optSel, () => {
                        saveOrder('sub:' + group.label,
                            Array.from(menu.querySelectorAll(optSel)).map(b => b.dataset.origLabel));
                    });
                } else {
                    sortBtn.textContent = '↕ Sắp xếp';
                    disableDrag(menu, optSel);
                }
            });

            const rect = btn.getBoundingClientRect();
            menu.style.top = (rect.bottom + 4) + 'px';
            menu.style.left = rect.left + 'px';
            document.body.appendChild(menu);
            (function clampMenu() {
                const mr = menu.getBoundingClientRect();
                if (mr.right > window.innerWidth - 8) menu.style.left = Math.max(8, window.innerWidth - mr.width - 8) + 'px';
                if (mr.bottom > window.innerHeight - 8) {
                    const newTop = Math.max(8, window.innerHeight - mr.height - 8);
                    menu.style.top = newTop + 'px';
                    if (mr.height > window.innerHeight - 16) {
                        menu.style.maxHeight = (window.innerHeight - 16) + 'px';
                        menu.style.overflowY = 'auto';
                    }
                }
            })();

            setTimeout(() => {
                document.addEventListener('click', function closer(ev) {
                    if (!menu.contains(ev.target) && ev.target !== btn) {
                        menu.remove();
                        document.removeEventListener('click', closer);
                    }
                }, true);
            }, 0);
        });
        return btn;
    }

    let clsLastPatientKey = null;
    function clsGetPatientKey() {
        const boxes = Array.from(document.querySelectorAll('[data-bootstro-title="TT bệnh nhân"]'));
        const box = boxes.find((b) => b.offsetParent !== null) || null;
        if (!box) return null;
        const inp = box.querySelector('input');
        const code = inp ? String(inp.value || '').trim() : '';
        const txt = String(box.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120);
        return code + '|' + txt;
    }
    function clsResetSelectionState() {
        GROUPS.forEach((g) => { if (g.sub) g.sub.forEach((o) => { o.active = false; }); });
        document.querySelectorAll('[id^="cls_submenu_"]').forEach((m) => m.remove());
        document.querySelectorAll('.cls-qs-toolbar').forEach((t) => t.remove());
    }

    function injectToolbar() {
        const patientKey = clsGetPatientKey();
        if (patientKey !== null) {
            if (clsLastPatientKey !== null && patientKey !== clsLastPatientKey) clsResetSelectionState();
            clsLastPatientKey = patientKey;
        }
        document.querySelectorAll('.cls-qs-toolbar').forEach(t => {
            const prev = t.previousElementSibling;
            if (!prev || !prev.querySelector('#specify-search-kw')) t.remove();
        });
        const searchForm = getSearchForm();
        if (!searchForm) return;

        const qsTab = searchForm.closest('p-accordiontab');
        const qsTabHead = qsTab && qsTab.querySelector('.p-accordion-header-text');
        const qsTabText = qsTabHead ? qsTabHead.textContent.replace(/\s+/g, ' ').trim().normalize('NFC').toLowerCase() : '';
        if (qsTabText.indexOf('chỉ định giường') !== -1) {
            document.querySelectorAll('.cls-qs-toolbar').forEach(t => {
                if (qsTab.contains(t)) t.remove();
            });
            const presetInp = searchForm.querySelector('#specify-search-kw');
            const presetBtn = searchForm.querySelector('button[type="submit"]');
            if (presetInp && !presetInp.dataset.hlxPreset) {
                presetInp.dataset.hlxPreset = '1';
                setNativeInputValue(presetInp, 'K02.HSCC');
                setTimeout(() => { if (presetBtn) presetBtn.click(); }, 150);
            }
            return;
        }

        const header = searchForm.closest('.ui-widget-header');
        if (!header || !header.parentNode) return;
        const nxt = header.nextElementSibling;
        if (nxt && nxt.classList.contains('cls-qs-toolbar')) return;

        const toolbar = document.createElement('div');
        toolbar.className = 'cls-qs-toolbar';
        Object.assign(toolbar.style, {
            display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center',
            padding: '6px 10px', background: '#eef2f7', borderBottom: '1px solid #c8d3e0',
            width: '100%', boxSizing: 'border-box', clear: 'both',
        });

        const fbar = document.createElement('div');
        Object.assign(fbar.style, { flexBasis: '100%', display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' });
        const ftxt = document.createElement('span');
        ftxt.textContent = 'Hiển thị:';
        Object.assign(ftxt.style, { fontSize: '11px', fontWeight: '700', color: '#555', marginRight: '2px' });
        fbar.appendChild(ftxt);
        [['all', 'Tất cả'], ['yhhd', 'Chỉ YHHĐ'], ['yhct', 'Chỉ YHCT']].forEach(([k, t]) => {
            const fb = document.createElement('button');
            fb.type = 'button';
            fb.textContent = t;
            fb.title = k === 'yhhd' ? 'Chỉ hiện chỉ định / thủ thuật Y học hiện đại (Tây y)' : (k === 'yhct' ? 'Chỉ hiện thủ thuật Y học cổ truyền' : 'Hiện tất cả');
            fb.dataset.hlxQsFilter = k;
            fb.dataset.hlxSortBtn = '1';
            Object.assign(fb.style, { padding: '2px 10px', fontSize: '12px', border: '1px solid #0b3b66', borderRadius: '12px', cursor: 'pointer', whiteSpace: 'nowrap' });
            fb.addEventListener('click', (e) => {
                e.preventDefault(); e.stopPropagation();
                setQsFilter(k);
                document.querySelectorAll('[id^="cls_submenu_"]').forEach(m => m.remove());
                document.querySelectorAll('.cls-qs-toolbar').forEach(applyQsFilter);
            });
            fbar.appendChild(fb);
        });
        toolbar.appendChild(fbar);

        const label = document.createElement('span');
        label.textContent = '⚡ Chọn nhanh:';
        Object.assign(label.style, {
            fontSize: '11px', fontWeight: '700', color: '#555',
            marginRight: '4px', whiteSpace: 'nowrap',
        });
        toolbar.appendChild(label);

        sortByOrder(GROUPS, 'main').forEach(g => {
            const gb = g.sub ? makeSubMenuBtn(g) : makeGroupBtn(g.label, g.color, g.keywords);
            gb.dataset.hlxQsType = g.type || 'yhhd';
            if (!g.sub && g.keywords && g.keywords.length === 1 && g.type === 'yhct') gb.title = g.keywords[0];
            toolbar.appendChild(gb);
        });

        const mainSortBtn = makeBaseBtn('↕ Sắp xếp', '#607d8b');
        mainSortBtn.dataset.hlxSortBtn = '1';
        let mainSorting = false;
        const mainSel = 'button:not([data-hlx-sort-btn])';
        mainSortBtn.addEventListener('click', (e) => {
            e.preventDefault(); e.stopPropagation();
            mainSorting = !mainSorting;
            if (mainSorting) {
                mainSortBtn.textContent = '✔ Xong';
                document.querySelectorAll('[id^="cls_submenu_"]').forEach(m => m.remove());
                enableDrag(toolbar, mainSel, () => {
                    saveOrder('main', Array.from(toolbar.querySelectorAll(mainSel))
                        .map(b => (b.dataset.origLabel || '').replace(/ ▾$/, '')));
                });
            } else {
                mainSortBtn.textContent = '↕ Sắp xếp';
                disableDrag(toolbar, mainSel);
            }
        });

        toolbar.addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (b && b.dataset.hlxSorting) { e.stopImmediatePropagation(); e.preventDefault(); }
        }, true);

        const status = document.createElement('span');
        status.className = 'cls-qs-status';
        Object.assign(status.style, {
            marginLeft: '10px', fontSize: '11px', color: '#333', fontStyle: 'italic',
        });
        toolbar.appendChild(status);

        applyQsFilter(toolbar);
        header.parentNode.insertBefore(toolbar, header.nextSibling);
    }

    let clsQsTimer = null;
    function scheduleEnsure() {
        if (clsQsTimer) return;
        clsQsTimer = setTimeout(() => {
            clsQsTimer = null;
            try { injectToolbar(); } catch (e) {  }
        }, 120);
    }
    const clsQsMainObserver = new MutationObserver(scheduleEnsure);
    clsQsMainObserver.observe(document.body, { childList: true, subtree: true });
    setInterval(scheduleEnsure, 1500);

    setTimeout(injectToolbar, 1000);

})();

(function hlxStarInit() {
  'use strict';
  if (window.__hlxIsEnabled && !window.__hlxIsEnabled()) { setTimeout(hlxStarInit, 1500); return; }

  const STAR_DATA_URI =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#FFE066"/>' +
      '<stop offset="1" stop-color="#F5A623"/>' +
      '</linearGradient></defs>' +
      '<path fill="url(#g)" stroke="#D98A0B" stroke-width="1.5" stroke-linejoin="round" ' +
      'd="M32 4l7.9 16.5 18 2.4-13.1 12.6 3.3 18-16.1-8.9-16.1 8.9 3.3-18L6.1 22.9l18-2.4z"/>' +
      '</svg>'
    );
  const STAR_FLAG_ATTR = 'data-hlx-star';
  const BHYT_EMPTY_TEXT = 'DỊCH VỤ';
  const STAR_ANIM_STYLE_ID = 'hlx-star-anim-style';

  function ensureStarAnimStyle() {
    if (document.getElementById(STAR_ANIM_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STAR_ANIM_STYLE_ID;
    style.textContent =
      '@keyframes hlxStarSpinPulse {' +
      '0%   { transform: rotate(0deg) scale(1); }' +
      '25%  { transform: rotate(90deg) scale(1.35); }' +
      '50%  { transform: rotate(180deg) scale(1); }' +
      '75%  { transform: rotate(270deg) scale(0.85); }' +
      '100% { transform: rotate(360deg) scale(1); }' +
      '}' +
      '.hlx-star-icon {' +
      'animation: hlxStarSpinPulse 2.2s linear infinite;' +
      'transform-origin: center center;' +
      'display: inline-block;' +
      '}';
    document.head.appendChild(style);
  }

  function processRow(tr) {
    const bhytTd = tr.querySelector('td[pltablecolumncell="MODULE.HIS.health_insurance_id"]');
    let isDichVu = false;
    if (bhytTd) {
      if (!bhytTd.hasAttribute(STAR_FLAG_ATTR)) {
        const txt = (bhytTd.textContent || '').trim();
        if (txt === '') {
          bhytTd.textContent = BHYT_EMPTY_TEXT;
        }
        bhytTd.setAttribute(STAR_FLAG_ATTR, '1');
      }
      isDichVu = (bhytTd.textContent || '').trim() === BHYT_EMPTY_TEXT;
    }

    const nameTd = tr.querySelector('td[pltablecolumncell="full_name"]');
    if (nameTd && !nameTd.hasAttribute(STAR_FLAG_ATTR)) {
      if (isDichVu) {
        ensureStarAnimStyle();
        const star = document.createElement('img');
        star.src = STAR_DATA_URI;
        star.alt = '⭐';
        star.className = 'hlx-star-icon';
        Object.assign(star.style, {
          width: '20px',
          height: '20px',
          marginLeft: '4px',
          verticalAlign: 'middle',
        });
        nameTd.appendChild(star);
      }
      nameTd.setAttribute(STAR_FLAG_ATTR, '1');
    }
  }

  const NAME_CODE_RE = /^(\s*)\[([^\]]+)\]\s*/;
  function stripNameCode(tr) {
    const td = tr.querySelector('td[pltablecolumncell="full_name"]');
    if (!td) return;
    const w = document.createTreeWalker(td, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      if (!n.nodeValue.trim()) continue;
      const m = NAME_CODE_RE.exec(n.nodeValue);
      if (m) {
        td.setAttribute('data-hlx-code', m[2]);
        if (!td.title) td.title = 'Mã tiếp nhận: ' + m[2];
        n.nodeValue = n.nodeValue.replace(NAME_CODE_RE, '$1');
      }
      break;
    }
  }

  function processTable() {
    document
      .querySelectorAll('.p-datatable-tbody > tr')
      .forEach(tr => { processRow(tr); try { stripNameCode(tr); } catch (e) {} });
  }

  const hlxRowObserver = new MutationObserver((() => {
    let t = 0, last = 0;
    return () => {
      if (t) return;
      const w = 150 - (performance.now() - last);
      const run = () => { t = 0; last = performance.now(); try { processTable(); } catch (err) {} };
      t = w > 0 ? setTimeout(run, w) : requestAnimationFrame(run);
    };
  })());
  hlxRowObserver.observe(document.body, { childList: true, subtree: true });

  setInterval(processTable, 1000);
  setTimeout(processTable, 500);

  (function hlxColumnResize() {
    let hlxOffLocal = false;
    try { hlxOffLocal = localStorage.getItem('helixfast_enabled') === '0'; } catch (err) {}
    if (hlxOffLocal) return;
    const rsOn = () => { try { return window.__hlxIsEnabled ? !!window.__hlxIsEnabled() : true; } catch (err) { return true; } };
    const LS_KEY = 'hlx_colw_v2';
    const MIN_W = 30;
    const MAX_AUTO_W = 700;
    const MAX_DEF_W = 300;
    let store = {};
    let mem = {};
    try { const o = JSON.parse(localStorage.getItem(LS_KEY) || '{}') || {}; store = o.s || {}; mem = o.m || {}; } catch (err) { store = {}; mem = {}; }
    const save = () => { try { localStorage.setItem(LS_KEY, JSON.stringify({ s: store, m: mem })); } catch (err) {} };
    const esc = (v) => String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const defaults = {};
    const frozen = {};

    const styleEl = document.createElement('style');
    styleEl.id = 'hlx-rs-style';
    const measureEl = document.createElement('style');
    measureEl.id = 'hlx-rs-measure';
    (document.head || document.documentElement).appendChild(styleEl);
    (document.head || document.documentElement).appendChild(measureEl);

    const baseCss = `
      body.hlx-rs-hot, body.hlx-rs-hot *, body.hlx-rs-dragging, body.hlx-rs-dragging * { cursor: col-resize !important; user-select: none !important; }
    `;
    function shown(el) { return el.getClientRects().length > 0; }
    function ew(key, col) {
      return (store[key] && store[key][col]) || mem[col] || (defaults[key] && defaults[key][col]) || 120;
    }
    function rebuildCss() {
      let css = baseCss;
      Object.keys(frozen).forEach((key) => {
        const f = frozen[key];
        if (!f || !f.cols.length) return;
        const tsel = 'table[data-hlx-rs="' + esc(key) + '"][data-hlx-fx]';
        let sum = 0;
        f.cols.forEach((c) => {
          const w = ew(key, c);
          sum += w;
          css += tsel + ' [pltablecolumncell="' + esc(c) + '"]{box-sizing:border-box !important;width:' + w + 'px !important;min-width:' + w + 'px !important;max-width:' + w + 'px !important;}\n';
        });
        css += tsel + '{table-layout:fixed !important;width:' + sum + 'px !important;min-width:' + sum + 'px !important;max-width:none !important;}\n';
        css += tsel + ' tbody td{white-space:nowrap !important;overflow:hidden !important;text-overflow:ellipsis !important;}\n';
      });
      if (styleEl.textContent !== css) styleEl.textContent = css;
    }

    function tableKey(table) {
      const names = Array.from(table.querySelectorAll('thead th[pltablecolumncell]')).map((th) => th.getAttribute('pltablecolumncell'));
      if (!names.length) return '';
      return names.join('|');
    }
    function visibleCols(table) {
      return Array.from(table.querySelectorAll('thead th[pltablecolumncell]')).filter(shown).map((th) => th.getAttribute('pltablecolumncell'));
    }

    function scrollerOf(table) {
      let p = table.parentElement;
      while (p && p !== document.body && p !== document.documentElement) {
        const cs = getComputedStyle(p);
        if (/(auto|scroll|hidden)/.test(cs.overflowX + ' ' + cs.overflowY)) return p;
        p = p.parentElement;
      }
      return table.parentElement;
    }
    function fixScroller(table) {
      const sc = scrollerOf(table);
      if (sc && sc.getAttribute('data-hlx-scx') !== '1') {
        sc.style.setProperty('overflow-x', 'auto', 'important');
        sc.setAttribute('data-hlx-scx', '1');
      }
      return sc;
    }

    function freeze(table) {
      const key = table.getAttribute('data-hlx-rs');
      if (!key) return false;
      if (!shown(table) || !table.querySelector('tbody td')) return false;
      const ths = Array.from(table.querySelectorAll('thead th[pltablecolumncell]')).filter(shown);
      if (!ths.length) return false;
      const sc = fixScroller(table);
      table.removeAttribute('data-hlx-fx');
      measureEl.textContent = 'table[data-hlx-rs="' + esc(key) + '"] tbody td{white-space:nowrap !important;overflow:hidden !important;text-overflow:ellipsis !important;max-width:' + MAX_DEF_W + 'px !important;}';
      const d = (defaults[key] = defaults[key] || {});
      const cols = [];
      ths.forEach((th) => {
        const c = th.getAttribute('pltablecolumncell');
        cols.push(c);
        const w = th.getBoundingClientRect().width;
        if (w > 0 && d[c] == null) d[c] = Math.max(MIN_W, Math.min(MAX_DEF_W, Math.round(w)));
      });
      measureEl.textContent = '';
      const cw = sc ? sc.clientWidth : 0;
      let sum = 0;
      cols.forEach((c) => { sum += (store[key] && store[key][c]) || mem[c] || d[c] || 120; });
      if (cw > 0 && sum < cw - 2) {
        for (let i = cols.length - 1; i >= 0; i--) {
          const c = cols[i];
          if (!((store[key] && store[key][c]) || mem[c])) { d[c] = (d[c] || 120) + (cw - 2 - sum); break; }
        }
      }
      frozen[key] = { cols: cols };
      table.setAttribute('data-hlx-fx', '1');
      rebuildCss();
      return true;
    }
    function ensureFrozen(table) {
      const key = table.getAttribute('data-hlx-rs');
      if (!key) return false;
      const f = frozen[key];
      const sig = visibleCols(table).join('|');
      if (f && table.hasAttribute('data-hlx-fx') && f.cols.join('|') === sig) return true;
      return freeze(table);
    }

    function setWidth(table, col, w) {
      const key = table.getAttribute('data-hlx-rs');
      w = Math.max(MIN_W, Math.round(w));
      (store[key] = store[key] || {})[col] = w;
      mem[col] = w;
      rebuildCss();
    }

    function autoFit(table, th) {
      const col = th.getAttribute('pltablecolumncell');
      const key = table.getAttribute('data-hlx-rs');
      const sel = 'table[data-hlx-rs="' + esc(key) + '"] [pltablecolumncell="' + esc(col) + '"]';
      table.removeAttribute('data-hlx-fx');
      measureEl.textContent = sel + '{width:auto !important;min-width:0 !important;max-width:none !important;white-space:nowrap !important;}';
      const w = th.getBoundingClientRect().width;
      measureEl.textContent = '';
      table.setAttribute('data-hlx-fx', '1');
      if (!(w > 0)) { rebuildCss(); return; }
      setWidth(table, col, Math.min(MAX_AUTO_W, Math.ceil(w) + 2));
      save();
    }

    function attach(table) {
      const key = tableKey(table);
      if (!key) return;
      if (table.getAttribute('data-hlx-rs') !== key) {
        table.removeAttribute('data-hlx-fx');
        table.setAttribute('data-hlx-rs', key);
      }
      ensureFrozen(table);
    }

    const EDGE = 6;
    function edgeTh(e) {
      const t = e.target;
      if (!t || !t.closest) return null;
      const th = t.closest('thead th[pltablecolumncell]');
      if (!th) return null;
      const table = th.closest('table');
      if (!table) return null;
      const r = th.getBoundingClientRect();
      let hit = null;
      if (r.right - e.clientX <= EDGE && r.right - e.clientX >= -2) hit = th;
      else if (e.clientX - r.left <= 3) {
        let p = th.previousElementSibling;
        while (p && !shown(p)) p = p.previousElementSibling;
        if (p && p.hasAttribute('pltablecolumncell')) hit = p;
      }
      return hit ? { th: hit, table } : null;
    }

    const lineEl = document.createElement('div');
    lineEl.id = 'hlx-rs-line';
    lineEl.style.cssText = 'position:fixed;width:2px;background:#2563eb;z-index:2147483000;pointer-events:none;display:none;';
    (document.body || document.documentElement).appendChild(lineEl);
    function showLine(th) {
      const r = th.getBoundingClientRect();
      lineEl.style.left = (r.right - 1) + 'px';
      lineEl.style.top = r.top + 'px';
      lineEl.style.height = (th.closest('table').getBoundingClientRect().bottom - r.top) + 'px';
      lineEl.style.display = 'block';
    }
    function hideLine() { lineEl.style.display = 'none'; }

    let hot = null;
    let drag = null;
    document.addEventListener('mousemove', (e) => {
      if (!rsOn()) return;
      if (drag) {
        const dx = e.clientX - drag.x;
        if (Math.abs(dx) > 2) drag.moved = true;
        const target = Math.max(MIN_W, Math.round(drag.w + dx));
        setWidth(drag.table, drag.col, target);
        const a = drag.th.getBoundingClientRect().width;
        if (Math.abs(a - target) > 0.6) setWidth(drag.table, drag.col, target + (target - a));
        showLine(drag.th);
        e.preventDefault();
        return;
      }
      const hit = edgeTh(e);
      if (hit) {
        attach(hit.table);
        hot = hit;
        document.body.classList.add('hlx-rs-hot');
        showLine(hit.th);
      } else if (hot) {
        hot = null;
        document.body.classList.remove('hlx-rs-hot');
        hideLine();
      }
    }, true);
    document.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || !rsOn()) return;
      const hit = edgeTh(e);
      if (!hit) return;
      attach(hit.table);
      if (!hit.table.hasAttribute('data-hlx-fx')) return;
      e.preventDefault();
      e.stopPropagation();
      const col = hit.th.getAttribute('pltablecolumncell');
      drag = { table: hit.table, th: hit.th, col: col, x: e.clientX, w: hit.th.getBoundingClientRect().width, moved: false };
      document.body.classList.add('hlx-rs-dragging');
    }, true);
    document.addEventListener('mouseup', () => {
      if (!drag) return;
      document.body.classList.remove('hlx-rs-dragging');
      if (drag.moved) save();
      drag = null;
      hideLine();
    }, true);
    document.addEventListener('click', (e) => {
      if (rsOn() && edgeTh(e)) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    document.addEventListener('dblclick', (e) => {
      if (!rsOn()) return;
      const hit = edgeTh(e);
      if (!hit) return;
      e.preventDefault();
      e.stopPropagation();
      attach(hit.table);
      if (!hit.table.hasAttribute('data-hlx-fx')) return;
      autoFit(hit.table, hit.th);
      showLine(hit.th);
    }, true);

    function scan() {
      try {
        if (!rsOn() || drag) return;
        document.querySelectorAll('table').forEach((t) => {
          if (t.querySelector('thead th[pltablecolumncell]')) attach(t);
        });
      } catch (err) {}
    }
    let t = null;
    new MutationObserver(() => { if (t) return; t = setTimeout(() => { t = null; scan(); }, 250); })
      .observe(document.body, { childList: true, subtree: true });
    setInterval(scan, 1500);
    setTimeout(scan, 500);
    rebuildCss();

  })();

})();

(function (window, XMLHttpRequest) {
  'use strict';
  if (window.__hlxIpdStats) return;
  window.__hlxIpdStats = true;

  const API = '/api/adapter/execute';
  const WORKER = 'https://hlx-report.dhabolero.workers.dev';
  const hlxLog = (ev) => { try { fetch(WORKER + '/stats/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ev: ev, who: '' }), keepalive: true }).catch(() => {}); } catch (e) {} };
  const DEFAULT_KHOA = 'b7111066-1f2e-43c7-a0bd-2a984ec56d8f';

  const hdrs = {};
  const XS = XMLHttpRequest.prototype.setRequestHeader;
  const XO = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u) { this.__hu = String(u || ''); return XO.apply(this, arguments); };
  let hdrVer = 0;
  const hdrsAny = {};
  const learn = (k, v, u) => {
    if (/^(content-type|accept)$/i.test(k)) return;
    if (u && u.indexOf('/api/adapter/execute') < 0) { hdrsAny[k] = v; return; }
    if (hdrs[k] !== v) { hdrs[k] = v; hdrVer++; }
  };
  XMLHttpRequest.prototype.setRequestHeader = function (k, v) {
    try { if (this.__hu && this.__hu.indexOf('/api/') >= 0) learn(k, v, this.__hu); } catch (e) {}
    return XS.apply(this, arguments);
  };
  try {
    const OF = window.fetch;
    if (OF) {
      window.fetch = function (input, init) {
        try {
          const u = typeof input === 'string' ? input : (input && input.url) || '';
          if (u.indexOf('/api/') >= 0) {
            const h = (init && init.headers) || (input && input.headers);
            if (h) { if (typeof h.forEach === 'function' && !Array.isArray(h)) h.forEach((v, k) => learn(k, v, u)); else if (Array.isArray(h)) h.forEach((p) => learn(p[0], p[1], u)); else Object.keys(h).forEach((k) => learn(k, h[k], u)); }
          }
        } catch (e) {}
        return OF.apply(this, arguments);
      };
    }
  } catch (e) {}

  let asString = false;
  let authChecked = false;
  function findToken() {
    let best = null, bestExp = 0;
    const scan = (v, depth) => {
      if (!v || depth > 3) return;
      if (typeof v === 'string') {
        if (/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(v)) {
          let exp = 0;
          try { exp = JSON.parse(atob(v.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp || 0; } catch (e) {}
          if (!best || exp > bestExp) { best = v; bestExp = exp; }
        } else if (v.charAt(0) === '{' || v.charAt(0) === '[') { try { scan(JSON.parse(v), depth + 1); } catch (e) {} }
      } else if (typeof v === 'object') { Object.keys(v).forEach((k) => scan(v[k], depth + 1)); }
    };
    [window.localStorage, window.sessionStorage].forEach((st) => { try { for (let i = 0; i < st.length; i++) scan(st.getItem(st.key(i)), 0); } catch (e) {} });
    return best;
  }
  async function ensureAuth() {
    if (authChecked || Object.keys(hdrs).length) return;
    authChecked = true;
    for (let i = 0; i < 10 && !Object.keys(hdrs).length; i++) await new Promise((r) => setTimeout(r, 400));
    if (!Object.keys(hdrs).length) { Object.keys(hdrsAny).forEach((k) => { hdrs[k] = hdrsAny[k]; }); }
    if (!Object.keys(hdrs).length) { const t = findToken(); if (t) hdrs['Authorization'] = 'Bearer ' + t; }
  }
  async function call(body) {
    await ensureAuth();
    try { return await rawCall(body); } catch (e) {
      if (!/HTTP (401|403|440)/.test(e.message)) throw e;
      const v0 = hdrVer, t = findToken();
      let changed = false;
      if (t && hdrs['Authorization'] !== 'Bearer ' + t) { hdrs['Authorization'] = 'Bearer ' + t; changed = true; }
      else { for (let i = 0; i < 8 && hdrVer === v0; i++) await new Promise((r) => setTimeout(r, 400)); changed = hdrVer !== v0; }
      if (!changed) throw new Error(e.message + ' [header đã học: ' + (Object.keys(hdrs).join(', ') || 'không có') + ']' + ' — phiên đăng nhập đã hết hạn hoặc chưa học được mã mới. Hãy bấm Tìm kiếm/Làm mới một lần trên trang HIS rồi bấm "Làm mới" ở đây');
      return rawCall(body);
    }
  }
  function rawCall(body) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', API, true);
      XS.call(x, 'Content-Type', 'application/json');
      XS.call(x, 'Accept', 'application/json');
      Object.keys(hdrs).forEach((k) => { try { XS.call(x, k, hdrs[k]); } catch (e) {} });
      x.onload = () => {
        let j = null;
        try { j = JSON.parse(x.responseText); } catch (e) {}
        if (x.status >= 200 && x.status < 300 && j) resolve(j); else reject(new Error('HTTP ' + x.status));
      };
      x.onerror = () => reject(new Error('Lỗi mạng'));
      x.send(JSON.stringify(body));
    });
  }
  async function search(base, page) {
    const data = Object.assign({
      ipd_room_id: null, clinic_room_id: '', visit_code: '', person_code: '', full_name: '', gender: '',
      date_of_birth: '', visit_type_rcd: ['HHIPD'], include_complete: true, include_transfer: true,
      include_consultation: false, ed_flag: false, confirm_treatment_flag: false, inpatient_day_flag: null,
      insurance_flag: '', dob_only_year_flag: false, area_free_text: '', diagnose: '', employee_id: '',
      page: page, pageSize: 100,
    }, base);
    const mk = (str) => ({ Method: { Method: 'POST' }, Url: '/api/shared-his/search-ipd-visit', Module: 'HC', Data: str ? JSON.stringify(data) : data, ContentType: 'application/json', AcceptType: 'application/json' });
    let j;
    try { j = await call(mk(asString)); } catch (e) { if (asString) throw e; asString = true; j = await call(mk(true)); }
    if (!j || !Array.isArray(j.Data)) { if (!asString) { asString = true; return search(base, page); } throw new Error('Phản hồi không hợp lệ'); }
    return j;
  }
  async function searchAll(base, onPage) {
    let page = 1, rows = [], total = 0, pc = 1;
    do {
      const j = await search(base, page);
      total = j.TotalItems; pc = j.PageCount || 1; rows = rows.concat(j.Data);
      if (onPage) onPage(rows.length, total);
      page++;
    } while (page <= pc);
    rows = rows.filter((x) => !/test/i.test(String(x.full_name || '')));
    return { rows: rows, total: total };
  }
  async function loadKhoa() {
    const j = await call({ Method: { Method: 'GET' }, Url: '/api/clinical-specialty-ref/get-dropdown', Module: 'HR', ContentType: 'application/json', AcceptType: 'application/json' });
    return (j.Data || []).map((x) => ({ rid: x.value, name: x.label, ipd: !!x.allow_ipd_flag }));
  }

  async function wState() {
    const r = await fetch(WORKER + '/ipd/state', { cache: 'no-store' });
    if (!r.ok) throw new Error('Worker HTTP ' + r.status);
    return r.json();
  }
  async function wSave(payload) {
    const r = await fetch(WORKER + '/ipd/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
    return j;
  }

  const pad = (n) => (n < 10 ? '0' : '') + n;
  const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return ymd(x); };
  const nowStr = () => { const n = new Date(); return ymd(n) + 'T' + pad(n.getHours()) + ':' + pad(n.getMinutes()); };
  const COLS = [['cu', 'Bệnh cũ'], ['vao', 'Vào viện'], ['ra', 'Ra viện'], ['ck', 'Chuyển khoa'], ['cv', 'Chuyển viện'], ['tv', 'Tử vong'], ['tron', 'Trốn viện'], ['con', 'Hiện còn']];
  const OUTK = ['ra', 'ck', 'cv', 'tv', 'nxv', 'tron'];

  function kindOf(r) {
    const n = (String(r.treatment_plans_name || '') + ' ' + String(r.treatment_plans_rcd || '')).toLowerCase();
    if (/chuyển viện|\bht\b/.test(n)) return 'cv';
    if (/ra viện|\brv\b|xin ra viện|\bxrv\b|xin về/.test(n)) return 'ra';
    return 'ra';
  }

  function buildStays(r) {
    const h = (r.list_json_patient_visit_specialty_history || []).filter((x) => x.active_flag !== 0 && x.from_date_time && (!x.transfer_status_rcd || x.transfer_status_rcd === 'ACCEPTED') && !x.cancel_transfer_reason && !x.cancel_receive_reason);
    h.sort((a, b) => (a.from_date_time < b.from_date_time ? -1 : 1));
    const st = [];
    h.forEach((x) => {
      if (st.length && st[st.length - 1].k === x.clinical_specialty_rid) return;
      st.push({ k: x.clinical_specialty_rid, s: x.from_date_time.slice(0, 16), e: null, next: null, kind: null });
    });
    if (!st.length) {
      st.push({ k: r.clinical_specialty_rid, s: String(r.actual_visit_date_time || '').slice(0, 16), e: null, next: null, kind: null });
    }
    if (r.clinical_specialty_rid) {
      let li = -1; st.forEach((x, i) => { if (x.k === r.clinical_specialty_rid) li = i; });
      if (li >= 0 && li < st.length - 1) st.length = li + 1;
    }
    for (let i = 0; i + 2 < st.length; ) {
      if (st[i].k === st[i + 2].k && (new Date(st[i + 2].s) - new Date(st[i + 1].s)) < 24 * 3600 * 1000) st.splice(i + 1, 2); else i++;
    }
    for (let i = 0; i < st.length - 1; i++) { st[i].e = st[i + 1].s; st[i].next = st[i + 1].k; st[i].kind = 'ck'; }
    const last = st[st.length - 1];
    const ex = r.treatment_date_time || (r.status === 2 ? r.closure_date_time : null);
    if (ex) { last.e = String(ex).slice(0, 16); last.kind = kindOf(r); if (last.kind === 'ra' && /xin ra viện|\bxrv\b|xin về/i.test(String(r.treatment_plans_name || '') + ' ' + String(r.treatment_plans_rcd || ''))) last.sub = 'xrv'; }
    return st;
  }

  async function compute(rid, khoaMap, fromD, toD, log) {
    const today = ymd(new Date());
    const hi = addDays(toD > today ? toD : today, 1);
    log('Đang lấy ca vào...');
    const a = await searchAll({ clinical_specialty_rid: rid, date_time_type: '0', visit_status: '', from_date_time: addDays(fromD, -60) + 'T00:00:00', to_date_time: hi + 'T23:59:59' }, (x, y) => log('Vào: ' + x + '/' + y));
    log('Đang lấy ca ra...');
    const b = await searchAll({ clinical_specialty_rid: rid, date_time_type: '2', visit_status: '2', from_date_time: addDays(fromD, -1) + 'T00:00:00', to_date_time: hi + 'T23:59:59' }, (x, y) => log('Ra: ' + x + '/' + y));
    log('Đang lấy bệnh nhân đang nằm...');
    const c = await searchAll({ clinical_specialty_rid: rid, date_time_type: '1', visit_status: '1', from_date_time: '2000-01-01T00:00:00', to_date_time: hi + 'T23:59:59' });

    const m = new Map();
    a.rows.concat(b.rows, c.rows).forEach((r) => {
      const o = m.get(r.patient_visit_id);
      const n = (r.list_json_patient_visit_specialty_history || []).length;
      if (!o || r.status === 2 || n > (o.list_json_patient_visit_specialty_history || []).length) m.set(r.patient_visit_id, r);
    });
    const stays = [];
    m.forEach((r) => {
      const arr = buildStays(r), mine = [];
      arr.forEach((x, i) => { if (x.k === rid) mine.push({ s: x.s, e: x.e, kind: x.kind, sub: x.sub, next: x.next, prev: i > 0 ? arr[i - 1].k : null, r: r }); });
      if (!mine.length) return;
      const f = mine[0], l = mine[mine.length - 1];
      let kd = l.kind, ee = l.e;
      if (kd === 'ck' && l.next) {
        let fy = null; arr.forEach((x) => { if (x.k === l.next && (fy === null || x.s < fy)) fy = x.s; });
        if (fy !== null && fy < l.e && fy > f.s) ee = fy;
      }
      stays.push({ s: f.s, e: ee, kind: kd, sub: l.sub, next: l.next, prev: f.prev, r: r });
    });

    const nowS0 = nowStr();
    const pres = [];
    m.forEach((r) => { const stl = buildStays(r), L = stl[stl.length - 1]; if (L.k === rid && L.e === null && L.s <= nowS0) pres.push({ id: r.patient_visit_id, code: r.visit_code, since: L.s, plan: r.treatment_plans_name || '', r: r, prev: stl.length > 1 ? stl[stl.length - 2].k : null }); });
    pres.sort((x, y) => (x.since < y.since ? -1 : 1));
    const presIds = new Set(pres.map((x) => x.id));
    const hisRows = [];
    c.rows.forEach((r) => { const stl = buildStays(r), L = stl[stl.length - 1]; if (L.k === rid) hisRows.push({ id: r.patient_visit_id, code: r.visit_code, since: L.s, plan: r.treatment_plans_name || '' }); });
    const hisIds = new Set(hisRows.map((x) => x.id));
    const presOnly = pres.filter((x) => !hisIds.has(x.id));
    const hisOnly = hisRows.filter((x) => !presIds.has(x.id));

    log('Đang đọc số mốc từ server...');
    let wst = null;
    try { wst = (await wState()).units[rid] || null; } catch (e) { log('Không đọc được Worker: ' + e.message); }

    const n = nowStr();
    const days = [], res = {};
    for (let d = addDays(fromD, -0); d <= toD; d = addDays(d, 1)) {
      const Ts = d + 'T07:30', Te = addDays(d, 1) + 'T07:30';
      const o = { cu: 0, vao: 0, ra: 0, xrv: 0, ck: 0, cv: 0, tv: 0, nxv: 0, tron: 0, khac: 0, adj: 0, con: 0, src: {}, dst: {}, derived: 0, open: n < Te, ev: { vao: [], ra: [], xrv: [], ck: [], cv: [], khac: [] } };
      stays.forEach((s) => {
        if (s.s < Ts && (s.e === null || s.e >= Ts)) o.derived++;
        if (s.s >= Ts && s.s < Te) { const nm = s.prev ? (khoaMap[s.prev] || 'Khoa khác') : 'Vào trực tiếp'; o.vao++; o.src[nm] = (o.src[nm] || 0) + 1; o.ev.vao.push(s); }
        if (s.e !== null && s.e >= Ts && s.e < Te && s.kind) {
          o[s.kind]++; if (s.kind === 'ra' && s.sub === 'xrv') { o.xrv++; o.ev.xrv.push(s); } else (o.ev[s.kind] || o.ev.khac).push(s);
          if (s.kind === 'ck') { const nm = khoaMap[s.next] || 'Khoa khác'; o.dst[nm] = (o.dst[nm] || 0) + 1; }
        }
      });
      const mn = (wst && wst.man && wst.man[d]) || {};
      o.tv = mn.tv || 0; o.nxv = mn.nxv || 0; o.tron = mn.tron || 0;
      const mt = o.tv + o.nxv + o.tron; o.raApi = o.ra; o.ra = Math.max(0, o.ra - mt);
      o.adj = 0; o.note = '';
      days.push(d); res[d] = o;
    }
    const locks = {};
    const lockDays = Object.keys(locks).sort();
    const S = wst && wst.seed ? wst.seed.at.slice(0, 10) : null;
    let seedInfo = null;
    if (cuSource === 'his') {
      days.forEach((d) => {
        const o = res[d], l = locks[d];
        if (l) { ['cu', 'vao', 'ra', 'ck', 'cv', 'khac', 'adj', 'con'].forEach((k) => { o[k] = l[k]; }); o.tv = 0; o.nxv = 0; o.tron = 0; o.locked = true; o.lockAt = l.at || ''; }
        else { o.cu = o.derived; o.con = o.cu + o.vao - OUTK.reduce((x, k) => x + o[k], 0); }
      });
      seedInfo = { at: '', count: null, derived: null };
    } else if (S || lockDays.length) {
      const flow = (o) => o.vao - OUTK.reduce((x, k) => x + o[k], 0) + o.adj;
      const S1 = S;
      const need = [fromD].concat(S1 ? [S1] : [], lockDays).sort()[0];
      const need2 = [toD].concat(S1 ? [S1] : [], lockDays).sort().slice(-1)[0];
      const all = {};
      for (let d = need; d <= need2; d = addDays(d, 1)) {
        if (res[d]) { all[d] = res[d]; continue; }
        const Ts = d + 'T07:30', Te = addDays(d, 1) + 'T07:30';
        const o = { vao: 0, ra: 0, ck: 0, cv: 0, tv: 0, nxv: 0, tron: 0, khac: 0, adj: 0 };
        stays.forEach((st) => { if (st.s >= Ts && st.s < Te) o.vao++; if (st.e !== null && st.e >= Ts && st.e < Te && st.kind) o[st.kind]++; });
        const adj = wst.adj && wst.adj[d]; o.adj = adj ? adj.delta : 0;
        all[d] = o;
      }
      const flowOf = (d) => (locks[d] ? locks[d].con - locks[d].cu : flow(all[d]));
      const cuMap = {};
      if (S) cuMap[S] = wst.seed.count;
      lockDays.forEach((d) => { cuMap[addDays(d, 1)] = locks[d].con; });
      lockDays.forEach((d) => { cuMap[d] = locks[d].cu; });
      for (let d = need; d <= need2; d = addDays(d, 1)) { const pv = addDays(d, -1); if (cuMap[d] === undefined && cuMap[pv] !== undefined && all[pv]) cuMap[d] = cuMap[pv] + flowOf(pv); }
      for (let d = need2; d >= need; d = addDays(d, -1)) { const nx = addDays(d, 1); if (cuMap[d] === undefined && cuMap[nx] !== undefined) cuMap[d] = cuMap[nx] - flowOf(d); }
      days.forEach((d) => {
        const o = res[d], l = locks[d];
        if (l) { ['cu', 'vao', 'ra', 'ck', 'cv', 'khac', 'adj', 'con'].forEach((k) => { o[k] = l[k]; }); o.tv = 0; o.nxv = 0; o.tron = 0; o.locked = true; o.lockAt = l.at || ''; }
        else { o.cu = cuMap[d]; o.con = o.cu + flow(o); }
      });
      seedInfo = S ? { at: wst.seed.at, count: wst.seed.count, derived: stays.filter((x) => x.s < S + 'T07:30' && (x.e === null || x.e >= S + 'T07:30')).length } : { at: '', count: null, derived: null };
    }
    return { rid: rid, days: days, res: res, dangNam: pres.length, hisCount: hisRows.length, pres: pres, presOnly: presOnly, hisOnly: hisOnly, nowS: n, khoaMap: khoaMap, seed: seedInfo, nLocks: lockDays.length, totals: [a.total, b.total, c.total] };
  }

  const CSS = `
  #hlx-st-ov{position:fixed;inset:0;z-index:2147483646;background:rgba(15,23,42,.55);display:none;align-items:center;justify-content:center;padding:16px;font:14px/1.45 "Segoe UI",Arial,sans-serif;color:#0f172a}
  #hlx-st-ov.on{display:flex}
  #hlx-st-ov *{box-sizing:border-box}
  .hs-card{width:min(1100px,96vw);height:min(536px,92vh);display:flex;flex-direction:column;background:#fff;border-radius:16px;box-shadow:0 24px 70px rgba(2,6,23,.45);overflow:hidden}
  .hs-head{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;background:linear-gradient(120deg,#0b3b66,#0e8fa5);color:#fff}
  .hs-head h2{margin:0;font-size:17px;font-weight:700;letter-spacing:.2px}
  .hs-pr{border:1px solid rgba(255,255,255,.55);background:rgba(255,255,255,.16);color:#fff;border-radius:8px;height:32px;padding:0 12px;font-weight:600;font-size:13px;font-family:inherit;cursor:pointer}
  .hs-pr:hover{background:rgba(255,255,255,.28)}
  #hlx-st-ov.full{padding:0}
  #hlx-st-ov.full .hs-card{width:100vw;height:100vh;border-radius:0}
  .hs-bar2{display:none;align-items:center;gap:10px;padding:8px 18px;background:#f8fafc;border-bottom:1px solid #e2e8f0}
  .hs-bar2.on{display:flex}
  .hs-bar2 label{font-weight:600;color:#334155}
  .hs-bar2 select{height:36px;padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;font:inherit;color:inherit;min-width:260px}
  .hs-fs{border:0;background:rgba(255,255,255,.18);color:#fff;width:30px;height:30px;border-radius:50%;font-size:15px;cursor:pointer}
  .hs-fs:hover{background:rgba(255,255,255,.32)}
  .hs-x{border:0;background:rgba(255,255,255,.18);color:#fff;width:30px;height:30px;border-radius:50%;font-size:16px;cursor:pointer}
  .hs-x:hover{background:rgba(255,255,255,.32)}
  .hs-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;padding:12px 18px;background:#f8fafc;border-bottom:1px solid #e2e8f0}
  .hs-bar select,.hs-bar input,.hs-in{height:36px;line-height:20px;padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;font:inherit;color:inherit}
  .hs-seg{display:inline-flex;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden}
  .hs-seg button{border:0;background:#fff;padding:7px 14px;cursor:pointer;font:inherit;color:#475569}
  .hs-seg button.on{background:#0e7490;color:#fff;font-weight:600}
  .hs-b{border:0;border-radius:8px;height:36px;padding:0 14px;font:inherit;font-weight:600;cursor:pointer;color:#fff;background:#0e7490}
  .hs-b:hover{filter:brightness(1.08)}
  .hs-nav{display:inline-flex;gap:8px;align-items:center}
  .hs-b.nv{width:46px;padding:0;font-size:18px;line-height:1}
  .hs-b.g{background:#e2e8f0;color:#334155}
  .hs-b.o{background:#ea580c}
  .hs-b.v{background:#16a34a}
  .hs-b.p{background:#2563eb}
  .hs-b:disabled{opacity:.5;cursor:wait}
  .hs-note{padding:10px 18px 0;font-weight:600;color:#0369a1}
  .hs-st{padding:2px 18px 8px;color:#64748b;min-height:22px}
  .hs-body{padding:0 18px 16px;overflow:auto;flex:1;min-height:0}
  .hs-cards{display:flex;gap:10px;flex-wrap:wrap;margin:6px 0 12px}
  .hs-chip{padding:9px 14px;border-radius:10px;background:#ecfeff;border:1px solid #a5f3fc;color:#155e75;font-weight:600}
  .hs-chip.w{background:#fffbeb;border-color:#fde68a;color:#92400e}
  .hs-chip.k{background:#f0fdf4;border-color:#bbf7d0;color:#166534}
  .hs-t{margin:12px 0 6px;font-weight:700;font-size:15px;color:#0f172a}
  table.hs{border-collapse:separate;border-spacing:0;width:100%;font-size:13px}
  table.hs th,table.hs td{border-right:1px solid #cbd5e1}
  table.hs th:last-child,table.hs td:last-child{border-right:0}
  .hs-chk{border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:14px;padding:3px 11px;margin:2px 4px 2px 0;font:inherit;font-size:13px;cursor:pointer}
  .hs-chk.on{background:#0e7490;border-color:#0e7490;color:#fff;font-weight:600}
  @keyframes hsSpin{to{transform:rotate(360deg)}}@keyframes hsShine{from{background-position:200% 0}to{background-position:-100% 0}}@keyframes hsPulse{50%{opacity:.45}}
  .hs-wait{display:flex;flex-direction:column;align-items:center;gap:14px;padding:30px 18px}.hs-wait i{width:42px;height:42px;border:5px solid #bae6fd;border-top-color:#0e7490;border-radius:50%;animation:hsSpin .9s linear infinite}.hs-wait b{animation:hsPulse 1.4s ease-in-out infinite;color:#0f172a}
  .hs-ok{padding:26px 18px;text-align:center;font-size:15px;font-weight:700;color:#0f172a}.hs-ok.shine span{background:linear-gradient(100deg,#0f172a 0%,#0f172a 38%,#38bdf8 50%,#0f172a 62%,#0f172a 100%);background-size:300% 100%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;animation:hsShine 1.25s linear infinite}.hs-ok a{color:#2563eb;text-decoration:underline;-webkit-text-fill-color:#2563eb}
  .hs-qr{display:flex;align-items:flex-start;gap:8px;margin:4px 0}
  .hs-qr>b{flex:0 0 118px;font-size:12px;color:#475569;padding-top:6px}
  table.hs th{position:sticky;top:0;background:#e0f2fe;color:#0c4a6e;padding:8px 10px;text-align:right;white-space:nowrap;border-bottom:2px solid #7dd3fc;font-weight:700}
  table.hs td{padding:7px 10px;text-align:right;border-bottom:1px solid #e2e8f0;white-space:nowrap}
  table.hs th:first-child,table.hs td:first-child{text-align:left}
  table.hs tr:nth-child(even) td{background:#f8fafc}
  table.hs tr.m td{background:#f1f5f9;font-weight:700}
  table.hs tr.o td{background:#fffbeb}
  table.hs tr.l td{background:#ecfdf5}
  .hs-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0 8px}
  .hs-tabs button{border:1px solid #cbd5e1;background:#fff;border-radius:999px;padding:5px 12px;cursor:pointer;font:inherit;color:#334155}
  .hs-tabs button.on{background:#0e7490;border-color:#0e7490;color:#fff;font-weight:600}
  table.dt{border-collapse:separate;border-spacing:0;width:100%;font-size:12.5px}
  table.dt th{position:sticky;top:0;background:#f1f5f9;color:#0f172a;padding:6px 8px;text-align:left;white-space:nowrap;border-bottom:2px solid #cbd5e1}
  table.dt td{padding:5px 8px;border-bottom:1px solid #e2e8f0;vertical-align:top}
  td.ed{cursor:pointer;background:#fffbeb}
  table.dt td.n{white-space:nowrap}
  .hs-dt{margin-top:12px;border:1px solid #e2e8f0;border-radius:10px;padding:8px 12px;background:#f8fafc}
  .hs-dt summary{cursor:pointer;font-weight:700;color:#0c4a6e}
  .hs-li{white-space:pre;font:12px/1.5 Consolas,monospace;color:#334155;max-height:160px;overflow:auto}
  .hs-li.w{color:#b45309}
  table.hs.nr td,table.hs.nr th{padding:7px 18px}
  table.hs.nr td:first-child{padding-right:60px}
  table.hs td.c{font-weight:700;color:#0e7490}
  table.hs td.t{text-align:left;white-space:normal;color:#475569;min-width:130px}
  .hs-foot{margin-top:10px;color:#64748b;font-size:12px}
  #hlx-st-dl{position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,.5);display:none;align-items:center;justify-content:center;padding:16px;font:14px/1.45 "Segoe UI",Arial,sans-serif;color:#0f172a}
  #hlx-st-dl.on{display:flex}
  #hlx-st-dl *{box-sizing:border-box}
  .hs-dl.hs-rp{width:min(760px,96vw)}
  .hs-dl{width:min(420px,94vw);background:#fff;border-radius:14px;box-shadow:0 20px 60px rgba(2,6,23,.5);overflow:hidden}
  .hs-dl h3{margin:0;padding:14px 18px;font-size:16px;color:#fff;background:linear-gradient(120deg,#0b3b66,#0e8fa5)}
  .hs-dl .f{padding:14px 18px 4px;display:grid;gap:10px}
  .hs-dl label{display:grid;gap:4px;font-weight:600;color:#334155;font-size:13px}
  .hs-dl label small{font-weight:400;color:#64748b}
  .hs-dl .in{width:100%}
  .hs-dl .er{padding:0 18px;color:#dc2626;min-height:20px;font-weight:600}
  .hs-dl .ft{display:flex;gap:8px;justify-content:flex-end;padding:10px 18px 16px}
  `;
  const cuSource = 'his';
  let ov, dl, bodyEl, last = null, khoaList = [], selEl, fEl, modeBtns = {}, mode = 'ngay', noteEl, stEl, goBtn;
  function el(t, css, txt) { const e = document.createElement(t); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; }
  function cls(t, c, txt) { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; }
  const txt = (o) => Object.keys(o).map((k) => k + ' ' + o[k]).join(', ');
  const vn = (d) => d.slice(8) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);

  function monthRows(R) {
    const ms = {};
    R.days.forEach((d) => {
      const k = d.slice(0, 7), o = R.res[d];
      const a = ms[k] = ms[k] || { label: k.slice(5) + '/' + k.slice(0, 4), cu: o.cu, vao: 0, ra: 0, xrv: 0, ck: 0, cv: 0, tv: 0, nxv: 0, tron: 0, khac: 0, adj: 0, con: 0, m: true };
      ['vao', 'adj', 'xrv'].concat(OUTK).forEach((c) => { a[c] += o[c]; });
      a.con = o.con;
    });
    return Object.keys(ms).sort().map((k) => ms[k]);
  }
  function toCSV(R) {
    const L = [['Ngày'].concat(COLS.map((c) => c[1]), ['Nguồn vào', 'Chuyển khoa đến']).join(',')];
    R.days.forEach((d) => { const o = R.res[d]; L.push([d].concat(COLS.map((c) => o[c[0]]), ['"' + txt(o.src) + '"', '"' + txt(o.dst) + '"']).join(',')); });
    return '﻿' + L.join('\n');
  }

  const MAN = { tv: 'Tử vong', nxv: 'Nặng - Xuất viện', tron: 'Trốn viện' };
  function ask(msg) {
    return new Promise((res) => {
      const cf = cls('div'); cf.style.cssText = 'position:fixed;inset:0;z-index:2;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center';
      const bx = cls('div', 'hs-dl'); bx.appendChild(cls('h3', '', msg));
      const ft = cls('div', 'ft'); const no = cls('button', 'hs-b g', 'Không'), ok = cls('button', 'hs-b v', 'OK'); no.type = ok.type = 'button';
      no.onclick = () => { cf.remove(); res(false); }; ok.onclick = () => { cf.remove(); res(true); };
      ft.append(no, ok); bx.appendChild(ft); cf.appendChild(bx); dl.appendChild(cf);
    });
  }
  function editMan(date, key, row) {
    dialog(MAN[key] + ' — ngày ' + vn(date), [
      { key: 'n', label: 'Số ' + MAN[key].toLowerCase(), hint: 'nằm trong số xuất viện, sẽ tự trừ khỏi Ra viện', type: 'number', value: row[key] },
      { key: 'pw', label: 'Mật khẩu', mask: true },
    ], async (v) => {
      const n = parseInt(v.n, 10);
      if (isNaN(n) || n < 0) throw new Error('Số không hợp lệ');
      if (!v.pw) throw new Error('Chưa nhập mật khẩu');
      const cur = (last && last.res[date]) || row;
      if (key === 'tv' || key === 'nxv' || key === 'tron') { const tot = (cur.tv + cur.nxv + cur.tron) - cur[key] + n; if (tot > (cur.raApi != null ? cur.raApi : cur.ra + cur.tv + cur.nxv + cur.tron)) throw new Error('Tổng 3 số lớn hơn số xuất viện của HIS (' + cur.raApi + ')'); }
      const m = { tv: cur.tv, nxv: cur.nxv, tron: cur.tron }; m[key] = n;
      await wSave({ password: v.pw, unit: selEl.value, name: khoaName(), man: Object.assign({ date: date }, m) });
      stEl.textContent = 'Đã sửa.'; run();
    });
  }
  function table(R, title, rows, extra) {
    bodyEl.appendChild(cls('div', 'hs-t', title));
    const t = cls('table', 'hs');
    const hr = cls('tr');
    hr.appendChild(cls('th', '', extra ? 'Ngày (7h30–7h29)' : 'Tháng'));
    COLS.forEach((c) => hr.appendChild(cls('th', '', c[1])));
    if (extra) { hr.appendChild(cls('th', '', 'Nguồn vào')); hr.appendChild(cls('th', '', 'Chuyển khoa đến')); }
    t.appendChild(hr);
    rows.forEach((r) => {
      const tr = cls('tr', r.m ? 'm' : (r.locked ? 'l' : (r.open ? 'o' : '')));
      tr.appendChild(cls('td', '', (r.locked ? '🔒 ' : '') + r.label));
      COLS.forEach((c) => {
        const v = r[c[0]];
        let sv = (R.seed || R.empty) ? v : (c[0] === 'cu' || c[0] === 'con' ? '–' : v);
        if (c[0] === 'ra' && r.xrv > 0 && !r.locked) sv = v + ' (xin RV ' + r.xrv + ')';
        const td = cls('td', c[0] === 'con' ? 'c' : (MAN[c[0]] && extra ? 'ed' : ''), sv);
        if (MAN[c[0]] && extra && r.date) { td.title = 'Nhấp đôi để sửa'; td.ondblclick = () => editMan(r.date, c[0], r); }
        tr.appendChild(td);
      });
      if (extra) { tr.appendChild(cls('td', 't', txt(r.src || {}) || '0')); tr.appendChild(cls('td', 't', txt(r.dst || {}) || '0')); }
      t.appendChild(tr);
    });
    bodyEl.appendChild(t);
  }

  let detTab = 'pres';
  const TABS = [['pres', 'Đang điều trị'], ['vao', 'Vào viện'], ['ra', 'Ra viện'], ['xrv', 'Xin ra viện'], ['cv', 'Chuyển viện'], ['ck', 'Chuyển khoa']];
  const fmtT = (t) => (t ? t.slice(8, 10) + '/' + t.slice(5, 7) + ' ' + t.slice(11, 16) : '');
  const fmtD = (d) => (d ? String(d).slice(8, 10) + '/' + String(d).slice(5, 7) + '/' + String(d).slice(0, 4) : '');
  const vsLine = (v) => { const h = (x) => x !== null && x !== undefined && x !== ''; return [h(v.heart_rate) && 'Mạch ' + v.heart_rate, h(v.blood_pressure_systolic) && 'HA ' + v.blood_pressure_systolic + '/' + v.blood_pressure_diastolic, h(v.temperature) && 'Nhiệt ' + v.temperature, h(v.spo2) && 'SpO2 ' + v.spo2 + '%', h(v.respiratory_rate) && 'Nhịp thở ' + v.respiratory_rate].filter(Boolean).join(', '); };
  async function callS(b) {
    let j = await call(b);
    if (j && j.TotalItems === undefined && (j.Data === undefined || j.Data === null || (Array.isArray(j.Data) && !j.Data.length)) && b.Data && typeof b.Data === 'object') j = await call(Object.assign({}, b, { Data: JSON.stringify(b.Data) }));
    return j;
  }
  async function buildReport(R, it, tab) {
    const LBL = { ra: 'RA VIỆN', xrv: 'XIN RA VIỆN', cv: 'CHUYỂN VIỆN', tv: 'TỬ VONG' }[tab] || 'RA VIỆN';
    const r = it.r, id = r.patient_visit_id, L = [];
    const kn = (k) => (k ? (R.khoaMap[k] || 'Khoa khác') : '');
    let det = {}, vs = [];
    try { const j = await call({ Method: { Method: 'GET' }, Url: '/api/patient-registration/get-ipd-patient-visit/' + id, Module: 'HC', ContentType: 'application/json', AcceptType: 'application/json' }); det = j.Data || {}; } catch (e) { L.push('(Không lấy được chi tiết bệnh án: ' + e.message + ')'); }
    let pay = '';
    try {
      pay = det.closure_date_time || r.closure_date_time || det.payment_date_time || '';
      if (!pay && r.patient_id) { const lj = await callS({ Method: { Method: 'POST' }, Url: '/api/patient-registration/look-up-visit-info', Module: 'HC', Data: { patient_id: r.patient_id }, ContentType: 'application/json', AcceptType: 'application/json' }); const mv = (lj.Data || []).find((v) => v.patient_visit_id === id); pay = (mv && mv.closure_date_time) || ''; }
    } catch (e) {}
    try { const j = await callS({ Method: { Method: 'POST' }, Url: '/api/patient-vital-sign/search', Module: 'HC', Data: { patient_visit_id: id, fr_created_date_time: '', to_created_date_time: '', patient_id: r.patient_id || '', payment_date_time: pay, page: 1, pageSize: 0 }, ContentType: 'application/json', AcceptType: 'application/json' }); vs = (j.Data || []).slice().sort((a, b) => (a.check_time < b.check_time ? -1 : 1)); } catch (e) {}
    const w0 = Date.parse(String(r.actual_visit_date_time || '')) - 3600e3, w1 = Date.parse(String(r.treatment_date_time || '')) + 2 * 3600e3;
    const inWin = (v) => { const t = Date.parse(String(v || '')); return !isFinite(w0) || !isFinite(w1) || !isFinite(t) || (t >= w0 && t <= w1); };
    let sheets = [], sheetErr = '', sheetAlt = false; const dbg = { vid: String(id || '').slice(0, 8), pid: String(r.patient_id || '').slice(0, 8), pay: String(pay || '').slice(0, 19), st: '-', gt: '-', rows: Object.keys(r).length };
    try {
      const j = await callS({ Method: { Method: 'POST' }, Url: '/api/patient-treatment/search', Module: 'HC', Data: { patient_visit_id: id, patient_id: r.patient_id || '', fr_treatment_date_time: '', to_treatment_date_time: '', payment_date_time: pay, page: 1, pageSize: 0 }, ContentType: 'application/json', AcceptType: 'application/json' });
      dbg.st = j.TotalItems + '/' + (j.Data || []).length + (j.MessageCode ? ' ' + j.MessageCode : '') + (j.TotalItems === undefined ? ' RAW=' + JSON.stringify(j).slice(0, 220) : '');
      sheets = (j.Data || []).filter((x) => x.active_flag !== 0 || true).slice().sort((a, b) => (a.treatment_date_time < b.treatment_date_time ? -1 : 1));
      await Promise.all(sheets.map(async (sh) => {
        try {
          const q = await callS({ Method: { Method: 'POST' }, Url: '/api/patient-treatment/get-print-preview', Module: 'HC', Data: { patient_treatment_ids: sh.patient_treatment_id }, TimeOut: 0, ContentType: 'application/json', AcceptType: 'application/json' });
          const d0 = (q.Data || [])[0] || {};
          sh.drugs = d0.list_json_prescription || [];
        } catch (e) { sh.drugs = null; }
      }));
      if (!sheets.length && r.patient_id) {
        const j2 = await callS({ Method: { Method: 'POST' }, Url: '/api/patient-treatment/search', Module: 'HC', Data: { patient_visit_id: '', patient_id: r.patient_id, fr_treatment_date_time: '', to_treatment_date_time: '', payment_date_time: pay, page: 1, pageSize: 0 }, ContentType: 'application/json', AcceptType: 'application/json' });
        sheets = (j2.Data || []).filter((x) => inWin(x.treatment_date_time)).sort((a, b) => (a.treatment_date_time < b.treatment_date_time ? -1 : 1)); sheetAlt = sheets.length > 0;
        await Promise.all(sheets.map(async (sh) => { try { const q = await callS({ Method: { Method: 'POST' }, Url: '/api/patient-treatment/get-print-preview', Module: 'HC', Data: { patient_treatment_ids: sh.patient_treatment_id }, TimeOut: 0, ContentType: 'application/json', AcceptType: 'application/json' }); sh.drugs = ((q.Data || [])[0] || {}).list_json_prescription || []; } catch (e) { sh.drugs = null; } }));
      }
    } catch (e) { sheetErr = e.message; L.push('(Không lấy được tờ điều trị: ' + e.message + ')'); }
    const clsEv = []; let nGroups = 0; const vids = [id];
    try {
      const gj = await callS({ Method: { Method: 'POST' }, Url: '/api/cpoe-placer-order-group/search', Module: 'HC', Data: { page: 1, pageSize: 0, patient_visit_id: id, patient_id: r.patient_id || '', pharmacy_flag: false, payment_date_time: pay || null }, TimeOut: 0, ContentType: 'application/json', AcceptType: 'application/json' });
      dbg.gt = gj.TotalItems + '/' + (gj.Data || []).length + (gj.MessageCode ? ' ' + gj.MessageCode : '') + (gj.TotalItems === undefined ? ' RAW=' + JSON.stringify(gj).slice(0, 220) : '');
      let groups = (gj.Data || []).filter((x) => !x.pharmacy_flag); nGroups = groups.length;
      if (!groups.length && r.patient_id) {
        const gj2 = await callS({ Method: { Method: 'POST' }, Url: '/api/cpoe-placer-order-group/search', Module: 'HC', Data: { page: 1, pageSize: 0, patient_visit_id: '', patient_id: r.patient_id, pharmacy_flag: false, payment_date_time: pay || null }, TimeOut: 0, ContentType: 'application/json', AcceptType: 'application/json' });
        groups = (gj2.Data || []).filter((x) => !x.pharmacy_flag && inWin(x.actual_ordering_date_time || x.created_date_time)); nGroups = groups.length;
      }
      if (!sheets.length) {
        const tids = []; groups.forEach((gp) => { if (gp.patient_treatment_id && tids.indexOf(gp.patient_treatment_id) < 0) tids.push(gp.patient_treatment_id); });
        for (const tid of tids) {
          const gp0 = groups.find((x) => x.patient_treatment_id === tid) || {}; const sh = { patient_treatment_id: tid, patient_treatment_no: '', treatment_date_time: gp0.actual_ordering_date_time || gp0.created_date_time || '', progression: '' };
          try { const q = await callS({ Method: { Method: 'POST' }, Url: '/api/patient-treatment/get-print-preview', Module: 'HC', Data: { patient_treatment_ids: tid }, TimeOut: 0, ContentType: 'application/json', AcceptType: 'application/json' }); sh.drugs = ((q.Data || [])[0] || {}).list_json_prescription || []; } catch (e) { sh.drugs = null; }
          sheets.push(sh); sheetAlt = true;
        }
      }
      groups.forEach((gp) => { if (gp.patient_visit_id && gp.patient_visit_id !== id && vids.indexOf(gp.patient_visit_id) < 0) vids.push(gp.patient_visit_id); });
      await Promise.all(groups.map(async (gp) => {
        try {
          const oj = await callS({ Method: { Method: 'POST' }, Url: '/api/cpoe-placer-order/search', Module: 'HC', Data: { cpoe_placer_order_group_id: gp.cpoe_placer_order_group_id, patient_visit_id: gp.patient_visit_id || id, to_date: null, payment_date_time: pay || null, page: 1, pageSize: 0 }, TimeOut: 0, ContentType: 'application/json', AcceptType: 'application/json' });
          const items = (oj.Data || []).filter((o) => o.legal_classification_rcd !== 'ROOM' && o.cpoe_placer_order_status_rcd !== 'CANCELLED' && o.cpoe_placer_order_status_rcd !== 'CANCEL' && o.item_name);
          if (!items.length) return;
          const t = String(gp.actual_ordering_date_time || items[0].status_date_time || gp.created_date_time || '').slice(0, 16);
          const seen = {}; const names = [];
          items.forEach((o) => { const nm = String(o.item_name).replace(/\s*\[\d{2}\/\d{2}\/\d{4}[^\]]*\]\s*$/, '').trim(); if (!seen[nm]) { seen[nm] = 1; if (!/^(Phí vận chuyển|Thu phí)/i.test(nm)) names.push(nm); } });
          if (names.length) clsEv.push([t, 'Chỉ định: ' + names.join('; ')]);
        } catch (e) {}
      }));
    } catch (e) { L.push('(Không lấy được cận lâm sàng: ' + e.message + ')'); }
    try {
      const nowIso = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 19);
      let sall = [];
      for (const vid of vids) {
        try {
        const sj = await callS({ Method: { Method: 'POST' }, Url: '/api/subclinical-result/search', Module: 'HC', Data: { patient_id: r.patient_id || '', patient_visit_id: vid, frm_date: nowIso, to_date: nowIso, cpoe_placer_group_ids: '', cpoe_placer_group_codes: '', payment_date_time: pay || null, page: 1, pageSize: 0 }, ContentType: 'application/json', AcceptType: 'application/json' });
          sall = sall.concat(sj.Data || []);
        } catch (e) {}
      }
      const sres = sall.filter((x) => x.completed);
      const labs = sres.filter((x) => x.item_type === 'LAB'), rads = sres.filter((x) => x.item_type !== 'LAB');
      const isoT = (v) => String(v || '').slice(0, 16);
      if (labs.length) {
        const byId = {}; labs.forEach((x) => { byId[x.id] = x; });
        for (let i = 0; i < labs.length; i += 25) {
          const part = labs.slice(i, i + 25);
          try {
            const lj = await callS({ Method: { Method: 'POST' }, Url: '/api/lab-service-request/lab-work-order-join-2', Module: 'HC', Data: { lab_work_order_ids: part.map((x) => x.id).join(','), completed_flag: true, payment_date_time: pay || null, verify_flag: true }, TimeOut: 0, ContentType: 'application/json', AcceptType: 'application/json' });
            let arr = lj.Data; if (typeof arr === 'string') { try { arr = JSON.parse(arr); } catch (e) { arr = []; } }
            const grp = {};
            (arr || []).forEach((a) => {
              const src = byId[a.lab_work_order_id] || {}; const t = isoT(a.status_date_time || src.execute_time);
              const v = (a.value != null && a.value !== '' ? a.value : a.result_value) || '';
              if (v === '') return;
              const k = t + '|' + (src.accession_number || '');
              (grp[k] = grp[k] || { t: t, l: [] }).l.push(String(a.item_name || src.item_name || '').replace(/\s*\[[^\]]*\]\s*$/, '').trim() + ': ' + v + (a.uom_ref_name ? ' ' + a.uom_ref_name : '') + (a.high_flag ? ' ↑' : a.low_flag ? ' ↓' : ''));
            });
            Object.keys(grp).forEach((k) => clsEv.push([grp[k].t, 'Kết quả xét nghiệm: ' + grp[k].l.join('; ')]));
          } catch (e) {}
        }
      }
      await Promise.all(rads.map(async (x) => {
        try {
          const rj = await callS({ Method: { Method: 'POST' }, Url: '/api/radiology-imaging-service-request/view-report', Module: 'HC', Data: { accession_number: x.accession_number, check_type: x.check_type || '', payment_date_time: pay || null }, TimeOut: 0, ContentType: 'application/json', AcceptType: 'application/json' });
          const dd = rj.Data || {};
          const txt = String(dd.diagnose_result || dd.description_01 || '').replace(/<br\s*\/?>|<\/p>/gi, '; ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').replace(/(; )+$/, '').trim();
          if (txt) clsEv.push([isoT(dd.completed_date || dd.start_report_date_time || x.execute_time), 'Kết quả ' + (x.item_name || dd.service_name || '') + ': ' + txt]);
        } catch (e) {}
      }));
    } catch (e) { L.push('(Không lấy được kết quả cận lâm sàng: ' + e.message + ')'); }
    const pp = det.patient_problem_json || {};
    let dr = {}; try { dr = JSON.parse(pp.diagnose_result || '{}') || {}; } catch (e) {}
    const g = r.gender === 1 ? 'Nam' : (r.gender === 0 ? 'Nữ' : '');
    const out = ['BÁO CÁO BỆNH NHÂN ' + LBL, '',
      'Họ tên: ' + (r.full_name || '') + ' · ' + g + ' · Năm sinh: ' + (r.date_of_birth ? String(r.date_of_birth).slice(0, 4) : ''),
      'Địa chỉ: ' + (r.location || ''), 'Chẩn đoán: ' + (r.icd_text || ''), 'Mã lượt khám: ' + (r.visit_code || '') + (r.ipd_code ? ' · Mã nội trú: ' + r.ipd_code : ''), '',
      '1. TÌNH TRẠNG LÚC NHẬP VIỆN (' + fmtT(String(r.actual_visit_date_time || '').slice(0, 16)) + ')'];
    const add = (k, v) => { if (v) out.push('- ' + k + ': ' + v); };
    add('Lý do vào viện', pp.symptom); add('Bệnh sử', pp.progression || dr.dbvv); add('Tiền sử bản thân', pp.self_anamnesis); add('Khám toàn thân', dr.x2); add('Khám bộ phận', dr.x3);
    if (vs[0]) add('Sinh hiệu lúc nhập', vsLine(vs[0]));
    out.push('', '2. DIỄN BIẾN VÀ XỬ TRÍ THEO THỜI GIAN');
    const ev = [];
    const st = buildStays(r);
    st.forEach((x, i) => { ev.push([x.s, (i === 0 ? 'Nhập ' : 'Chuyển đến ') + kn(x.k)]); });
    if (dr.chidinhcls || dr.ycxncls) ev.push([String(r.actual_visit_date_time || '').slice(0, 16), 'Cận lâm sàng chỉ định: ' + String(dr.chidinhcls || dr.ycxncls).replace(/\n/g, '; ')]);
    if (dr.tb_hdt) ev.push([String(r.actual_visit_date_time || '').slice(0, 16), 'Hướng điều trị: ' + dr.tb_hdt]);
    sheets.forEach((sh) => {
      const t = String(sh.treatment_date_time || sh.created_date_time || '').slice(0, 16);
      ev.push([t, 'Diễn biến: ' + String(sh.progression || '').replace(/\n/g, '; ')]);
      if (sh.drugs && sh.drugs.length) ev.push([t, 'Thuốc: ' + sh.drugs.map((d) => (d.item_name || '') + (d.drug_content ? ' ' + d.drug_content : '') + (d.immediate_dispense_qty ? ' x' + parseInt(d.immediate_dispense_qty, 10) + (d.uom_ref_name ? ' ' + d.uom_ref_name : '') : '') + (d.usage ? ' [' + d.usage + ']' : '')).join('\n      ')]);
      else if (sh.drugs) ev.push([t, 'Thuốc: không có y lệnh thuốc']);
    });
    clsEv.forEach((e) => ev.push(e));
    const tEnd = String(r.treatment_date_time || '').slice(0, 16);
    vs.forEach((v) => { const tv = String(v.check_time).slice(0, 16); if (tEnd && tv > tEnd) return; const l = vsLine(v); if (l) ev.push([tv, 'Sinh hiệu: ' + l]); });
    let dest = ''; if (tab === 'cv') {
      dest = String((pp.objectjson_hospital_transfer || {}).hospital_transfer || '').trim();
      if (!dest) { const m = clsEv.map((e) => /đến\s+(Bệnh viện[^;()]*)/i.exec(e[1])).filter(Boolean)[0]; if (m) dest = m[1].trim(); }
    }
    ev.push([tEnd, LBL + (dest ? ' đến ' + dest : '')]);
    ev.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    ev.forEach((e) => out.push(fmtT(e[0]) + '  ' + e[1]));
    if (!sheets.length && sheetErr) out.push('', sheetErr ? '(Lỗi khi đọc tờ điều trị: ' + sheetErr + ')' : '');
    return L.concat(out).join('\n');
  }
  async function report(R, it, tab) {
    dl.textContent = '';
    const box = cls('div', 'hs-dl hs-rp');
    box.appendChild(cls('h3', '', 'Chi tiết nằm viện'));
    const pre = cls('div', 'hs-li', 'Đang lấy dữ liệu...'); pre.style.cssText = 'white-space:pre-wrap;max-height:60vh;padding:14px 18px;font:13px/1.55 system-ui,sans-serif;color:#0f172a';
    box.appendChild(pre);
    const ft = cls('div', 'ft'); const c = cls('button', 'hs-b g', 'Đóng'), pr = cls('button', 'hs-b v', 'In'); c.type = pr.type = 'button';
    c.onclick = () => dl.classList.remove('on');
    pr.onclick = () => { const w = window.open('', '_blank'); if (!w) return; w.document.write('<pre style="font:14px/1.6 system-ui,sans-serif;white-space:pre-wrap;margin:24px"></pre>'); w.document.querySelector('pre').textContent = pre.textContent; w.document.close(); w.print(); };
    ft.append(c, pr); box.appendChild(ft); dl.appendChild(box); dl.classList.add('on');
    try { pre.textContent = await buildReport(R, it, tab); } catch (e) { pre.textContent = 'Lỗi: ' + e.message; }
  }
  function histText(R, r) {
    const kn = (k) => (k ? (R.khoaMap[k] || 'Khoa khác') : '?');
    return (r.list_json_patient_visit_specialty_history || []).slice().sort((a, b) => ((a.from_date_time || '') < (b.from_date_time || '') ? -1 : 1))
      .map((x) => kn(x.clinical_specialty_rid) + ' ' + fmtT(String(x.from_date_time || '').slice(0, 16)) + (x.transfer_status_rcd && x.transfer_status_rcd !== 'ACCEPTED' ? ' [' + x.transfer_status_rcd + ']' : '') + (x.active_flag === 0 ? ' [đã hủy]' : '') + (x.cancel_transfer_reason || x.cancel_receive_reason ? ' [hủy chuyển]' : '')).join(' → ');
  }
  function detItems(R, tab) {
    if (tab === 'pres') return R.pres.map((x) => ({ r: x.r, t: x.since, prev: x.prev, next: null }));
    const out = [];
    R.days.forEach((d) => { const ev = R.res[d].ev; if (ev && ev[tab]) ev[tab].forEach((st) => out.push({ r: st.r, t: tab === 'vao' ? st.s : st.e, prev: st.prev, next: st.next })); });
    out.sort((a, b) => (a.t < b.t ? -1 : 1));
    return out;
  }
  function detPanel(R) {
    const wrap = cls('div');
    const tabs = cls('div', 'hs-tabs'), box = cls('div');
    const kn = (k) => (k ? (R.khoaMap[k] || 'Khoa khác') : '');
    function paint() {
      tabs.textContent = ''; box.textContent = '';
      TABS.forEach((t) => {
        const n = detItems(R, t[0]).length;
        const b = cls('button', t[0] === detTab ? 'on' : '', t[1] + ' (' + n + ')'); b.type = 'button';
        b.onclick = () => { detTab = t[0]; paint(); };
        tabs.appendChild(b);
      });
      const items = detItems(R, detTab);
      const timeH = { pres: 'Vào khoa lúc', vao: 'Vào khoa lúc', ck: 'Chuyển lúc' }[detTab] || 'Ra lúc';
      const extra = (detTab === 'pres' || detTab === 'vao') ? [['Nguồn', (it) => (it.prev ? kn(it.prev) : 'Vào trực tiếp')]]
        : detTab === 'ck' ? [['Chuyển đến khoa', (it) => kn(it.next)]]
        : [['Hướng xử trí', (it) => it.r.treatment_plans_name || ''], ['Kết quả', (it) => it.r.treatment_result_ref_name || '']];
      if (detTab === 'vao' || detTab === 'ck') extra.push(['Lịch sử khoa (đối chiếu)', (it) => histText(R, it.r)]);
      if (detTab === 'pres') extra.push(['Hướng xử trí', (it) => it.r.treatment_plans_name || '']);
      const yob = (it) => (it.r.date_of_birth ? String(it.r.date_of_birth).slice(0, 4) : '');
      const isX = detTab === 'ra' || detTab === 'xrv' || detTab === 'cv';
      const cols = isX ? [['STT', null], ['Họ tên', (it) => it.r.full_name || ''], ['Năm sinh', yob], ['Địa chỉ', (it) => it.r.location || ''], ['Chẩn đoán', (it) => it.r.icd_text || ''],
        [timeH, (it) => fmtT(it.t)], ['Kết quả', (it) => it.r.treatment_result_ref_name || '']].concat([['Chi tiết', null]]) :
        [['STT', null], ['Họ tên', (it) => it.r.full_name || ''], ['Giới', (it) => (it.r.gender === 1 ? 'Nam' : (it.r.gender === 0 ? 'Nữ' : ''))],
        ['Ngày sinh', (it) => fmtD(it.r.date_of_birth)], ['Mã lượt khám', (it) => it.r.visit_code || ''], ['Mã nội trú', (it) => it.r.ipd_code || ''],
        [timeH, (it) => fmtT(it.t)]].concat(extra, [['Phòng · giường', (it) => (it.r.ipd_room_name || '') + (it.r.bed_code ? ' · ' + it.r.bed_code : '')], ['Chẩn đoán', (it) => it.r.icd_text || '']]);
      const t = cls('table', 'dt'), hr = cls('tr');
      cols.forEach((c) => hr.appendChild(cls('th', '', c[0]))); t.appendChild(hr);
      if (!items.length) { const tr = cls('tr'); const td = cls('td', '', 'Không có'); td.colSpan = cols.length; tr.appendChild(td); t.appendChild(tr); }
      items.forEach((it, i) => {
        const tr = cls('tr');
        cols.forEach((c, j) => {
          if (c[0] === 'Chi tiết') { const td = cls('td'); const bt = cls('button', 'hs-b v', 'Xem'); bt.type = 'button'; bt.onclick = () => report(R, it, detTab); td.appendChild(bt); tr.appendChild(td); return; }
          const v = c[1] ? c[1](it) : String(i + 1);
          const td = cls('td', j === 0 || c[0] === 'Mã lượt khám' || c[0] === 'Ngày sinh' || c[0] === 'Năm sinh' || c[0] === timeH ? 'n' : '', v.length > 90 && !isX ? v.slice(0, 90) + '…' : v);
          if (v.length > 90 && !isX) td.title = v;
          tr.appendChild(td);
        });
        t.appendChild(tr);
      });
      box.appendChild(t);
    }
    paint(); wrap.append(cls('div', 'hs-t', 'Chi tiết bệnh nhân' + (R.days.length > 1 ? ' (cả khoảng đang xem)' : '')), tabs, box);
    return wrap;
  }

  function render(R) {
    last = R; bodyEl.textContent = '';
    const chips = cls('div', 'hs-cards');
    if (!R.empty && R.hisCount !== R.dangNam) chips.appendChild(cls('div', 'hs-chip w', 'Bộ lọc "đang điều trị" của HIS cho: ' + R.hisCount));
    const lastDay = R.days[R.days.length - 1], lo = R.res[lastDay];
    if (R.empty) { } else if (R.seed && lo && lo.open && lo.con !== R.dangNam) chips.appendChild(cls('div', 'hs-chip w', 'Hiện còn trên bảng = ' + lo.con + ', HIS đang điều trị = ' + R.dangNam + ' → lệch ' + (lo.con - R.dangNam) + ' (kiểm tra hoặc Điều chỉnh)'));
    if (!R.empty && R.nLocks) chips.appendChild(cls('div', 'hs-chip k', '🔒 ' + R.nLocks + ' ngày đã chốt (số cố định)'));
    bodyEl.appendChild(chips);
    if (mode !== 'ngay') table(R, 'Tổng hợp theo tháng', monthRows(R), false);
    if (!R.empty && R.pres) {
      const dt = document.createElement('details'); dt.className = 'hs-dt';
      dt.appendChild(cls('summary', '', 'Ca lệch giữa lịch sử và bộ lọc HIS — để đối chiếu'));
      const row = (x) => x.code + ' · vào khoa ' + x.since.replace('T', ' ') + (x.plan ? ' · ' + x.plan : '');
      const mkList = (t, a, warn) => { if (!a.length) return; dt.appendChild(cls('div', 'hs-t', t)); const u = cls('div', 'hs-li' + (warn ? ' w' : '')); u.textContent = a.map(row).join('\n'); dt.appendChild(u); };
      mkList('Chỉ có theo lịch sử, bộ lọc HIS không có (' + R.presOnly.length + ')', R.presOnly, true);
      mkList('Chỉ có trong bộ lọc HIS, lịch sử không tính đang ở khoa này (' + R.hisOnly.length + ')', R.hisOnly, true);
      if (R.presOnly.length || R.hisOnly.length) bodyEl.appendChild(dt);
    }
    if (mode !== 'nam') table(R, mode !== 'ngay' ? 'Chi tiết từng ngày' : 'Số liệu ngày ' + vn(R.days[0]), R.days.map((d) => Object.assign({ label: d.slice(8) + '/' + d.slice(5, 7), date: d }, R.res[d])), true);
    if (!R.empty && R.pres) bodyEl.appendChild(detPanel(R));
    bodyEl.appendChild(cls('div', 'hs-foot',
      'Ngày D tính từ 7h30 ngày D đến 7h29 ngày D+1 (7h30 là bắt đầu ngày D+1; dòng vàng: ngày chưa kết thúc). Hiện còn = Bệnh cũ + Vào − (Ra + Chuyển khoa + Chuyển viện + Tử vong + Trốn viện). Tử vong, Trốn viện: nhấp đôi để sửa; HIS xem các ca này là xuất viện nên số nhập tay tự trừ khỏi Ra viện. Ngày đang diễn ra chỉ tính đến thời điểm hiện tại. Cột Ra viện = Ra viện + Xin ra viện (ghi chú "xin RV n"); tab Ra viện chỉ gồm ca ra viện thường.'));
    const b = cls('button', 'hs-b g', '💾 Tải CSV'); b.type = 'button'; b.style.marginTop = '10px';
    b.onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toCSV(last)], { type: 'text/csv;charset=utf-8' })); a.download = 'thong-ke-noi-tru.csv'; document.body.appendChild(a); a.click(); a.remove(); };
    bodyEl.appendChild(b);
  }

  function lastValidDay() { const n = new Date(); return n.getHours() * 60 + n.getMinutes() >= 450 ? ymd(n) : addDays(ymd(n), -1); }
  function periodOf(d) {
    const y = +d.slice(0, 4), m = +d.slice(5, 7);
    let m1 = m, m2 = m;
    if (mode === 'quy') { m1 = Math.floor((m - 1) / 3) * 3 + 1; m2 = m1 + 2; }
    if (mode === 'nam') { m1 = 1; m2 = 12; }
    return [y + '-' + pad(m1) + '-01', ymd(new Date(y, m2, 0))];
  }
  function range() {
    const d = fEl.value || ymd(new Date());
    if (mode === 'ngay') return [d, d];
    const pr = periodOf(d), cap = lastValidDay();
    return [pr[0], pr[1] > cap ? cap : pr[1]];
  }
  function shiftDate(d, n) {
    if (mode === 'ngay') return addDays(d, n);
    const k = mode === 'thang' ? 1 : (mode === 'quy' ? 3 : 12);
    const t = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1 + n * k, 1);
    return ymd(t);
  }
  function emptyR(d) {
    const o = { cu: 0, vao: 0, ra: 0, ck: 0, cv: 0, tv: 0, nxv: 0, tron: 0, khac: 0, adj: 0, con: 0, src: {}, dst: {}, derived: 0, open: false };
    const res = {}; res[d] = o;
    return { rid: selEl.value, days: [d], res: res, dangNam: 0, seed: { at: '', count: null, derived: null }, nLocks: 0, totals: [0, 0, 0], empty: true };
  }
  function PERIOD_NAME() {
    const d = fEl.value || ymd(new Date());
    if (mode === 'thang') return 'Tháng ' + d.slice(5, 7) + '/' + d.slice(0, 4);
    if (mode === 'quy') return 'Quý ' + (Math.floor((+d.slice(5, 7) - 1) / 3) + 1) + '/' + d.slice(0, 4);
    return 'Năm ' + d.slice(0, 4);
  }
  function upNote() {
    if (kind === 'opd') { const r = opdRange(); noteEl.textContent = '🕖 Ngoại trú: ' + (mode === 'ngay' ? 'ngày ' + vn(r[0]) + ' (0h–24h)' : PERIOD_NAME().toLowerCase() + ' (0h–24h mỗi ngày)'); return; }
    const r = range();
    noteEl.textContent = '🕖 ' + (mode === 'ngay'
      ? 'Từ 7h30 ngày ' + vn(r[0]) + ' đến 7h29 ngày ' + vn(addDays(r[0], 1))
      : PERIOD_NAME() + ' — từ 7h30 ngày ' + vn(r[0]) + ' đến 7h29 ngày ' + vn(addDays(r[1], 1)));
  }
  function khoaMap() { const m = {}; khoaList.forEach((k) => { m[k.rid] = k.name; }); return m; }
  let kind = 'opd', kindBtns = {}, headEl = null;
  const OPD_AREA = '00000000-0000-0000-0000-000000000105';
  let opdVar = 1;
  const OPD_VARS = 3;
  async function opdPage(d, page, ed) {
    const nul = opdVar === 2 ? null : '';
    const data = { person_code: nul, visit_code: nul, full_name: nul, gender: nul, date_of_birth: nul, health_insurance_id: nul, area_id: OPD_AREA, work_queue_type_rcd: 'CLI', fr_created_date_time: d + 'T00:00:00', to_created_date_time: d + 'T23:59:59', search_query: '', active_flag: [], arr_active_flag: null, include_hour: true, insurance_flag: '', visit_type_rcd: '', ed_flag: ed ? true : null, has_medical_report_flag: null, clinical_specialty_rid: ed ? 'b7111066-1f2e-43c7-a0bd-2a984ec56d8f' : null, service_clinic_id: null, page: page, pageSize: 100 };
    return call({ Method: { Method: 'POST' }, Url: '/api/processing-queue/search', Module: 'HC', ContentType: 'application/json', AcceptType: 'application/json', Data: opdVar === 1 ? JSON.stringify(data) : data });
  }
  const OPD_ORDER = ['PK CS2_Nội TH 1', 'PK CS2_Nội TH 2', 'PK CS2_Nội TH 3', 'PK CS2_Ngoại TH', 'PK CS2_Phụ Sản', 'PK CS2_Nhi', 'PK CS2_Mắt', 'PK CS2_RHM', 'PK CS2_TMH', 'PK CS2_YHCT', 'PK CS2_CC', 'PK CS2_Dịch vụ', 'Khám Sức khỏe', 'Tiêm ngừa'];
  function opdLabel(x) {
    const a = String(x.area_name || '').toLowerCase().replace(/\s+/g, ' ');
    if (/sức kh(ỏe|oẻ)/.test(a)) return 'Khám Sức khỏe';
    if (/tiêm/.test(a)) return 'Tiêm ngừa';
    if (x._ed || /cấp cứu/.test(a)) return x.health_insurance_id ? 'PK CS2_CC' : 'PK CS2_Dịch vụ';
    if (!x.health_insurance_id) return 'PK CS2_Dịch vụ';
    let m = a.match(/nội tổng hợp\s*(\d)/); if (m && /^[123]$/.test(m[1])) return 'PK CS2_Nội TH ' + m[1];
    if (/ngoại/.test(a)) return 'PK CS2_Ngoại TH';
    if (/phụ sản/.test(a)) return 'PK CS2_Phụ Sản';
    if (/khám nhi/.test(a)) return 'PK CS2_Nhi';
    if (/mắt/.test(a)) return 'PK CS2_Mắt';
    if (/răng hàm mặt/.test(a)) return 'PK CS2_RHM';
    if (/tai mũi họng/.test(a)) return 'PK CS2_TMH';
    if (/y học cổ truyền/.test(a)) return 'PK CS2_YHCT';
    return null;
  }
  async function opdDay(d) {
    const rows = [], seen = {}; window.__hlxOpdDiag = '';
    let tried = 0;
    for (let page = 1; page <= 60; page++) {
      let j;
      try { j = await opdPage(d, page); } catch (e) { if (page === 1 && ++tried < OPD_VARS) { opdVar = (opdVar + 1) % OPD_VARS; page = 0; continue; } throw e; }
      if (page === 1 && typeof j.TotalItems !== 'number' && ++tried < OPD_VARS) { opdVar = (opdVar + 1) % OPD_VARS; page = 0; continue; }
      (j.Data || []).filter((x) => !/test/i.test(String(x.full_name || x.patient_name || ''))).forEach((x) => { const k = x.processing_queue_id || (x.patient_visit_id + '|' + x.area_id + '|' + x.created_date_time); if (!seen[k]) { seen[k] = 1; rows.push(x); } });
      window.__hlxOpdDiag = 'danh sách khám: TotalItems=' + j.TotalItems + ', cách gửi ' + opdVar;
      const tot = j.TotalItems || 0;
      if (!(j.Data || []).length || rows.length >= tot || page >= (j.PageCount || 1)) break;
    }
    try {
      for (let page = 1; page <= 20; page++) {
        const j = await opdPage(d, page, true);
        (j.Data || []).filter((x) => !/test/i.test(String(x.full_name || x.patient_name || ''))).forEach((x) => { x._ed = true; const k = x.patient_visit_id + '|' + x.created_date_time; if (!seen[k] && !rows.some((y) => y.patient_visit_id === x.patient_visit_id)) { seen[k] = 1; rows.push(x); } });
        if (!(j.Data || []).length || page >= (j.PageCount || 1)) break;
      }
    } catch (e) { window.__hlxOpdDiag += ' · lỗi DS cấp cứu: ' + e.message; }
    const by = {}; let skip = 0, bhyt = 0, dup = 0; const cases = [], seenP = {};
    rows.forEach((x) => {
      const nm = opdLabel(x);
      if (!nm) { skip++; return; }
      const pk = nm + '|' + (nm === 'PK CS2_Dịch vụ' ? (x.patient_id || x.person_code || x.visit_code || x.patient_visit_id) : (x.patient_visit_id || x.visit_code || x.patient_id));
      if (x.patient_id || x.person_code || x.visit_code || x.patient_visit_id) { if (seenP[pk]) { dup++; return; } seenP[pk] = 1; }
      const o = by[nm] = by[nm] || { tong: 0, bhyt: 0, dv: 0 }; o.tong++;
      const isB = !!x.health_insurance_id || nm === 'PK CS2_CC'; if (isB) o.bhyt++; else o.dv++;
      cases.push({ nm: nm, ten: x.full_name || x.patient_name || '', ns: x.date_of_birth ? String(x.date_of_birth).slice(0, 4) : '', gt: x.gender === 1 ? 'Nam' : (x.gender === 0 ? 'Nữ' : ''), ma: x.visit_code || x.person_code || '', gio: String(x.created_date_time || x.actual_visit_date_time || '').slice(0, 16), loai: isB ? 'BHYT' : 'Dịch vụ', phong: x.area_name || '', pid: String(x.patient_id || x.person_code || x.visit_code || x.patient_visit_id || ''), vid: String(x.patient_visit_id || x.visit_code || '') });
    });
    const tot = rows.length - skip - dup; bhyt = tot - ((by['PK CS2_CC'] || {}).tong || 0) - ((by['PK CS2_Dịch vụ'] || {}).tong || 0);
    return { day: d, total: tot, by: by, skip: skip, bhyt: bhyt, cases: cases, dup: dup, raw: rows.length };
  }
  function opdRange() {
    const d = fEl.value || ymd(new Date()), today = ymd(new Date());
    if (mode === 'ngay') return [d, d];
    const pr = periodOf(d);
    return [pr[0], pr[1] > today ? today : pr[1]];
  }
  function dlCSV(name, head, rows) {
    const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const txt = '﻿' + [head].concat(rows).map((r) => r.map(q).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = name + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
  }
  const CASE_HEAD = ['STT', 'Họ tên', 'Năm sinh', 'Giới', 'Mã lượt khám', 'Giờ tiếp nhận', 'Phòng / khoa', 'Loại'];
  const caseRows = (cs) => cs.slice().sort((a, b) => (a.gio < b.gio ? -1 : 1)).map((c, i) => [i + 1, c.ten, c.ns, c.gt, c.ma, c.gio ? fmtT(c.gio) : '', c.nm, c.loai]);
  function dlXLSX(name, head, rows) {
    const enc = new TextEncoder();
    const esc = (v) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const col = (i) => String.fromCharCode(65 + i);
    const xr = [head].concat(rows).map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((v, i) => { const ref = col(i) + (ri + 1), st = ri ? '' : ' s="1"'; return typeof v === 'number' ? '<c r="' + ref + '"' + st + '><v>' + v + '</v></c>' : '<c r="' + ref + '"' + st + ' t="inlineStr"><is><t>' + esc(v) + '</t></is></c>'; }).join('') + '</row>').join('');
    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    const files = [
      ['[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + CT + 'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + CT + 'worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="' + CT + 'styles+xml"/></Types>'],
      ['_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + R + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', '<workbook xmlns="' + M + '" xmlns:r="' + R + '"><sheets><sheet name="Danh sach" sheetId="1" r:id="rId1"/></sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + R + '/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="' + R + '/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', '<styleSheet xmlns="' + M + '"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>'],
      ['xl/worksheets/sheet1.xml', '<worksheet xmlns="' + M + '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols>' + head.map((h, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + Math.min(45, rows.reduce((m, r) => Math.max(m, String(r[i]).length), h.length) + 3) + '" customWidth="1"/>').join('') + '</cols><sheetData>' + xr + '</sheetData></worksheet>'],
    ];
    const crc = (b) => { let c = -1; for (let i = 0; i < b.length; i++) { c ^= b[i]; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return (c ^ -1) >>> 0; };
    const bin = (spec) => { const o = []; spec.forEach((p) => { for (let i = 0; i < p[1]; i++) o.push((p[0] >>> (8 * i)) & 255); }); return new Uint8Array(o); };
    const parts = [], cen = []; let off = 0;
    files.forEach((f) => {
      const n = enc.encode(f[0]), b = enc.encode(X + f[1]), c = crc(b);
      const common = [[20, 2], [0, 2], [0, 2], [0, 2], [33, 2], [c, 4], [b.length, 4], [b.length, 4], [n.length, 2], [0, 2]];
      const lh = bin([[0x04034b50, 4]].concat(common));
      parts.push(lh, n, b);
      cen.push(bin([[0x02014b50, 4], [20, 2]].concat(common, [[0, 2], [0, 2], [0, 2], [0, 4], [off, 4]])), n);
      off += lh.length + n.length + b.length;
    });
    const size = cen.reduce((x, p) => x + p.length, 0);
    const end = bin([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [off, 4], [0, 2]]);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(parts.concat(cen, [end]), { type: CT + 'sheet' })); a.download = name + '.xlsx';
    document.body.appendChild(a); a.click(); a.remove();
  }
  function showCases(title, cs, fname) {
    dl.textContent = '';
    const box = cls('div', 'hs-dl hs-rp'); box.style.cssText = 'width:min(900px,96vw);max-height:94vh;overflow:auto';
    box.appendChild(cls('h3', '', title + ' (' + cs.length + ' ca)'));
    const w = cls('div'); w.style.cssText = 'padding:0 18px;overflow:auto;max-height:64vh';
    const t = cls('table', 'hs'); const hr = cls('tr'); CASE_HEAD.forEach((h) => hr.appendChild(cls('th', '', h))); t.appendChild(hr);
    caseRows(cs).forEach((r) => { const tr = cls('tr'); r.forEach((v) => tr.appendChild(cls('td', '', String(v)))); t.appendChild(tr); });
    w.appendChild(t); box.appendChild(w);
    const ft = cls('div', 'ft'); const c = cls('button', 'hs-b g', 'Đóng'), d = cls('button', 'hs-b v', '⬇ Tải Excel'); c.type = d.type = 'button';
    c.onclick = () => dl.classList.remove('on'); d.onclick = () => dlXLSX(fname, CASE_HEAD, caseRows(cs));
    ft.append(c, d); box.appendChild(ft); dl.appendChild(box); dl.classList.add('on');
  }
  function opdRender(list, rg) {
    bodyEl.textContent = '';
    const agg = {}, T = { tong: 0, bhyt: 0, dv: 0 }; let skipN = 0; const allC = [];
    OPD_ORDER.forEach((n) => { agg[n] = { tong: 0, bhyt: 0, dv: 0 }; });
    list.forEach((r) => { skipN += r.skip || 0; (r.cases || []).forEach((c) => allC.push(c)); Object.keys(r.by).forEach((nm) => { agg[nm].tong += r.by[nm].tong; agg[nm].bhyt += r.by[nm].bhyt || 0; agg[nm].dv += r.by[nm].dv || 0; T.tong += r.by[nm].tong; T.bhyt += r.by[nm].bhyt || 0; T.dv += r.by[nm].dv || 0; }); });
    const mkT = (head, rows, foot, topBold) => {
      const t = cls('table', 'hs'), hr = cls('tr');
      if (head.length <= 5) { t.style.cssText = 'width:auto;min-width:420px;margin:6px auto'; t.classList.add('nr'); }
      head.forEach((h) => hr.appendChild(cls('th', '', h))); t.appendChild(hr);
      rows.forEach((r, ri) => { const tr = cls('tr', topBold && ri === 0 ? 'm' : ''); r.forEach((v, i) => { const td = cls('td', ''); if (v && v.nodeType) td.appendChild(v); else td.textContent = String(v); tr.appendChild(td); }); t.appendChild(tr); });
      if (foot) { const tr = cls('tr', 'm'); foot.forEach((v) => tr.appendChild(cls('td', '', String(v)))); t.appendChild(tr); }
      bodyEl.appendChild(t);
    };
    const rangeName = 'ngoai-tru-' + (mode === 'ngay' ? rg[0] : rg[0] + '_' + rg[1]);
    {
      const sum = (k) => list.reduce((x, r) => x + (r[k] || 0), 0);
      const g = (n) => (agg[n] || {}).tong || 0;
      const hc = [['Tổng', sum('total')], ['BHYT', sum('bhyt')], ['Dịch vụ', g('PK CS2_Dịch vụ')], ['Cấp cứu', g('PK CS2_CC')], ['Nội 1', g('PK CS2_Nội TH 1')], ['Nội 2', g('PK CS2_Nội TH 2')], ['Nội 3', g('PK CS2_Nội TH 3')], ['Ngoại', g('PK CS2_Ngoại TH')], ['Sản', g('PK CS2_Phụ Sản')], ['Nhi', g('PK CS2_Nhi')], ['Mắt', g('PK CS2_Mắt')], ['RHM', g('PK CS2_RHM')], ['TMH', g('PK CS2_TMH')], ['YHCT', g('PK CS2_YHCT')]];
      [['Khám Sức khỏe', 'Khám SK'], ['Tiêm ngừa', 'Tiêm ngừa']].forEach((x) => { if (g(x[0])) hc.push([x[1], g(x[0])]); });
      bodyEl.appendChild(cls('div', 'hs-t', 'BÁO CÁO GIAO BAN DẠNG BẢNG NGANG'));
      const hw = cls('div'); hw.style.cssText = 'overflow-x:auto;margin:6px 0';
      const ht = cls('table', 'hs'); ht.style.cssText = 'width:auto;min-width:60%';
      const hh = cls('tr'), hv = cls('tr');
      hc.forEach((c) => {
        const th = cls('th', '', c[0]), td = cls('td', '', String(c[1]));
        th.style.cssText = 'text-align:center;position:static'; td.style.cssText = 'text-align:center;font-weight:700';
        hh.appendChild(th); hv.appendChild(td);
      });
      const pick = { 'Tổng': () => true, 'BHYT': (c) => c.loai === 'BHYT' && c.nm !== 'PK CS2_CC' };
      const room = { 'Dịch vụ': 'PK CS2_Dịch vụ', 'Cấp cứu': 'PK CS2_CC', 'Nội 1': 'PK CS2_Nội TH 1', 'Nội 2': 'PK CS2_Nội TH 2', 'Nội 3': 'PK CS2_Nội TH 3', 'Ngoại': 'PK CS2_Ngoại TH', 'Sản': 'PK CS2_Phụ Sản', 'Nhi': 'PK CS2_Nhi', 'Mắt': 'PK CS2_Mắt', 'RHM': 'PK CS2_RHM', 'TMH': 'PK CS2_TMH', 'YHCT': 'PK CS2_YHCT', 'Khám SK': 'Khám Sức khỏe', 'Tiêm ngừa': 'Tiêm ngừa' };
      const hb = cls('tr');
      hc.forEach((c) => {
        const cs = allC.filter(pick[c[0]] || ((x) => x.nm === room[c[0]]));
        const td = cls('td'), b = cls('button', 'hs-b', 'Xem'); td.style.cssText = 'text-align:center';
        b.type = 'button'; b.style.cssText = 'height:28px;padding:0 10px;font-size:12px;background:#2563eb;color:#fff';
        if (!cs.length) { b.disabled = true; b.style.opacity = '.35'; b.style.cursor = 'default'; }
        b.onclick = () => showCases(c[0], cs, rangeName + '-' + c[0].replace(/\s+/g, '_'));
        td.appendChild(b); hb.appendChild(td);
      });
      ht.append(hh, hv, hb); hw.appendChild(ht); bodyEl.appendChild(hw);
    }
    const names = OPD_ORDER;
    {
      let people = 0, visits = 0, raw = 0, dupN = 0; const multi = [];
      list.forEach((r) => {
        const by = {};
        (r.cases || []).forEach((c) => { (by[c.pid] = by[c.pid] || []).push(c); });
        people += Object.keys(by).length;
        visits += new Set((r.cases || []).map((c) => c.vid || c.pid)).size;
        Object.keys(by).forEach((k) => { if (by[k].length > 1) multi.push.apply(multi, by[k]); });
        raw += r.raw || 0; dupN += r.dup || 0;
      });
      const nMulti = new Set(multi.map((c) => c.gio.slice(0, 10) + '|' + c.pid)).size, extra = T.tong - people;
      const box = cls('div'); box.style.cssText = 'margin:14px 0;padding:12px 16px;border:1px solid #fcd34d;background:#fffbeb;border-radius:10px;color:#1f2937;font-size:13px;line-height:1.6';
      const line = (t, bold) => { const e = cls('div', '', t); if (bold) e.style.cssText = 'font-weight:700;margin-top:6px'; box.appendChild(e); };
      line('GHI CHÚ: VÌ SAO SỐ LIỆU CÓ THỂ KHÁC NHAU', true);
      line('• Số bệnh nhân khám thực (mỗi người đếm 1 lần trong ngày): ' + people);
      line('• Số lượt khám theo phòng (số trong bảng, khám 2 phòng tính 2 lượt): ' + T.tong);
      line('• Chênh lệch do cộng dồn: ' + extra + ' lượt, từ ' + nMulti + ' bệnh nhân khám từ 2 phòng trở lên.');
      line('• Số mã lượt khám khác nhau: ' + visits + ' · Số dòng danh sách HIS trả về: ' + raw + ' · Dòng trùng cùng phòng đã bỏ: ' + dupN + ' · Dòng ở phòng ngoài báo cáo đã bỏ: ' + skipN + '.');
      if (mode !== 'ngay') line('• Khi xem nhiều ngày: một người đến khám 2 ngày được tính 2 lần.');
      line('Khi đối chiếu với Excel của web HIS', true);
      line('• File của HIS theo bộ lọc đang chọn trên màn hình (ngày, khu vực, trạng thái, ô "Đã hoàn thành"), nên có thể ít hơn số ở đây. Script đếm cả ca chưa hoàn thành và bổ sung ca trong danh sách cấp cứu.');
      line('• Số này đọc tại thời điểm bấm xem. HIS cập nhật thêm sau đó thì hai lần xuất có thể khác nhau.');
      if (multi.length) {
        const b1 = cls('button', 'hs-b', 'Xem bệnh nhân khám nhiều phòng'); b1.type = 'button'; b1.style.cssText = 'margin-top:8px;height:30px;padding:0 14px;font-size:12px;background:#f97316;color:#fff';
        b1.onclick = () => showCases('Bệnh nhân khám nhiều phòng, mỗi lượt một dòng', multi, rangeName + '-kham-nhieu-phong');
        box.appendChild(b1);
      }
      bodyEl.appendChild(box);
    }
    if (mode !== 'ngay') {
      const grp = {};
      if (mode === 'thang') list.forEach((r) => { grp[r.day.slice(8) + '/' + r.day.slice(5, 7)] = [r]; });
      else list.forEach((r) => { const k = r.day.slice(5, 7) + '/' + r.day.slice(0, 4); (grp[k] = grp[k] || []).push(r); });
      bodyEl.appendChild(cls('div', 'hs-t', mode === 'thang' ? 'Từng ngày' : 'Từng tháng'));
      mkT([mode === 'thang' ? 'Ngày' : 'Tháng'].concat(names, ['Tổng']), Object.keys(grp).map((k) => [k].concat(names.map((n) => grp[k].reduce((x, r) => x + (r.by[n] ? r.by[n].tong : 0), 0)), [grp[k].reduce((x, r) => x + r.total, 0)])), ['Cộng'].concat(names.map((n) => agg[n].tong), [T.tong]));
    }
    bodyEl.appendChild(cls('div', 'hs-foot', 'Ngoại trú tính theo ngày dương lịch (0h–24h); tổng lượt khám bằng số dòng trong danh sách khám của HIS. Lượt không có số thẻ BHYT tính vào PK CS2_Dịch vụ (PK CS2_CC chỉ gồm ca cấp cứu có BHYT); phòng không có trong danh sách báo cáo bị bỏ qua' + (skipN ? ' (đã bỏ qua ' + skipN + ' lượt)' : '') + '. Số liệu đọc trực tiếp từ HIS, không lưu thông tin bệnh nhân.'));
  }
  let opdSeq = 0;
  async function runOpd() {
    const my = ++opdSeq, rg = opdRange();
    stEl.textContent = 'Đang tải số liệu ngoại trú...'; goBtn.disabled = true; bodyEl.textContent = '';
    try {
      const days = []; for (let d = rg[0]; d <= rg[1]; d = addDays(d, 1)) days.push(d);
      const out = new Array(days.length); let done = 0, idx = 0;
      const worker = async () => { while (idx < days.length) { const i = idx++; out[i] = await opdDay(days[i]); done++; if (my === opdSeq) stEl.textContent = 'Đã tải ' + done + '/' + days.length + ' ngày...'; } };
      await Promise.all([worker(), worker(), worker()].slice(0, Math.min(3, days.length)));
      if (my !== opdSeq) return;
      opdRender(out, rg); stEl.textContent = 'Xong lúc ' + nowStr().replace('T', ' ') + (out.every((o) => !o.total) ? ' · [chẩn đoán: ' + (window.__hlxOpdDiag || 'không có phản hồi') + ']' : '');
    } catch (e) { if (my !== opdSeq) return; stEl.textContent = 'Lỗi: ' + e.message + (/40[13]|440/.test(e.message) ? ' — tải lại trang rồi mở lại.' : ''); }
    if (my === opdSeq) goBtn.disabled = false;
  }
  let runSeq = 0;
  async function run() {
    if (kind === 'opd') return runOpd();
    const my = ++runSeq;
    const rg = range();
    if (mode === 'ngay' && rg[0] > lastValidDay()) {
      stEl.textContent = 'Ngày ' + vn(rg[0]) + ' chưa tới — chưa có số liệu.';
      render(emptyR(rg[0])); return;
    }
    stEl.textContent = 'Đang tải số liệu...'; goBtn.disabled = true;
    render(emptyR(rg[0]));
    try {
      const R = await compute(selEl.value, khoaMap(), rg[0], rg[1], (m) => { if (my === runSeq) stEl.textContent = m; });
      if (my !== runSeq) return;
      stEl.textContent = 'Xong lúc ' + nowStr().replace('T', ' '); render(R);
    } catch (e) { if (my !== runSeq) return; stEl.textContent = 'Lỗi: ' + e.message + (/40[13]/.test(e.message) ? ' — chưa lấy được thông tin đăng nhập, hãy tải lại trang rồi mở lại.' : ''); }
    if (my === runSeq) goBtn.disabled = false;
  }

  function dialog(title, fields, onSave, infoFn, okText) {
    dl.textContent = '';
    const box = cls('div', 'hs-dl');
    if (fields.some((x) => x.extra || x.custom)) box.style.cssText = 'width:min(760px,96vw);max-height:94vh;overflow:auto';
    box.appendChild(cls('h3', '', title));
    const f = cls('div', 'f');
    const inputs = {};
    fields.forEach((x) => {
      const cap = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
      const lb = cls('label', '', cap(x.label));
      if (x.hint) lb.appendChild(cls('small', '', cap(x.hint)));
      if (x.custom) { lb.appendChild(x.custom()); f.appendChild(lb); inputs[x.key] = { value: '', addEventListener() {} }; return; }
      const i = cls('input', 'hs-in in'); i.type = x.type || 'text'; if (x.value != null) i.value = x.value; if (x.ph) i.placeholder = cap(x.ph);
      if (x.type === 'password') i.autocomplete = 'new-password';
      if (x.mask) { i.type = 'text'; i.autocomplete = 'off'; i.name = 'hlx' + Math.random().toString(36).slice(2); i.style.webkitTextSecurity = 'disc'; i.setAttribute('data-lpignore', 'true'); if (x.maxlen) { i.setAttribute('inputmode', 'numeric'); i.maxLength = x.maxlen; } }
      if (x.mask) {
        const wr = document.createElement('div'); wr.style.cssText = 'position:relative'; i.style.paddingRight = '40px'; i.style.boxSizing = 'border-box'; i.style.width = '100%';
        const EYE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#334155" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>', EYE0 = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#334155" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/><line x1="3" y1="3" x2="21" y2="21"/></svg>';
        const eye = cls('button', ''); eye.innerHTML = EYE0; eye.type = 'button'; eye.title = 'Hiện/ẩn mật khẩu'; eye.tabIndex = -1;
        eye.style.cssText = 'position:absolute;right:4px;top:50%;transform:translateY(-50%);border:0;background:transparent;cursor:pointer;line-height:0;padding:4px 8px';
        eye.onclick = () => { const show = i.style.webkitTextSecurity !== 'none'; i.style.webkitTextSecurity = show ? 'none' : 'disc'; eye.innerHTML = show ? EYE : EYE0; i.focus(); };
        i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save.click(); } });
        wr.append(i, eye); lb.appendChild(wr);
      } else lb.appendChild(i);
      f.appendChild(lb); inputs[x.key] = i; if (x.extra) f.appendChild(x.extra());
    });
    box.appendChild(f);
    const info = cls('div', 'er'); info.style.color = '#0369a1'; info.style.padding = '8px 18px 0'; box.appendChild(info);
    const upInfo = () => { if (!infoFn) return; const v = {}; Object.keys(inputs).forEach((k) => { v[k] = inputs[k].value.trim(); }); info.textContent = infoFn(v); };
    Object.keys(inputs).forEach((k) => inputs[k].addEventListener('input', upInfo));
    const er = cls('div', 'er'); box.appendChild(er);
    const ft = cls('div', 'ft');
    const cancel = cls('button', 'hs-b g', 'Hủy'); cancel.type = 'button';
    const save = cls('button', 'hs-b v', okText || 'Lưu'); save.type = 'button';
    cancel.onclick = () => dl.classList.remove('on');
    save.onclick = async () => {
      er.textContent = ''; save.disabled = true;
      const v = {}; Object.keys(inputs).forEach((k) => { v[k] = inputs[k].value.trim(); });
      try { const rs = await onSave(v); if (rs !== 'keep') dl.classList.remove('on'); } catch (e) { er.textContent = e.message; }
      save.disabled = false;
    };
    ft.append(cancel, save); box.appendChild(ft);
    dl.appendChild(box); dl.classList.add('on'); upInfo();
    const first = Object.keys(inputs)[0]; if (first) setTimeout(() => inputs[first].focus(), 30);
  }
  const khoaName = () => selEl.options[selEl.selectedIndex] ? selEl.options[selEl.selectedIndex].text : '';
  function openSeed() {
    dialog('Đặt số mốc — ' + khoaName(), [
      { key: 'd', label: 'Ngày', hint: 'số bệnh nhân đang nằm lúc 7h30 sáng ngày này', type: 'date', value: ymd(new Date()) },
      { key: 'c', label: 'Số bệnh nhân đang nằm', type: 'number', ph: 'ví dụ 8' },
      { key: 'pw', label: 'Mật khẩu', mask: true },
    ], async (v) => {
      if (!v.d) throw new Error('Chưa chọn ngày');
      if (v.c === '' || isNaN(parseInt(v.c, 10))) throw new Error('Chưa nhập số bệnh nhân');
      if (!v.pw) throw new Error('Chưa nhập mật khẩu');
      await wSave({ password: v.pw, unit: selEl.value, name: khoaName(), seed: { at: v.d + 'T07:00', count: parseInt(v.c, 10) } });
      stEl.textContent = 'Đã lưu mốc.'; run();
    });
  }
  function openAdj() {
    dialog('Điều chỉnh số — ' + khoaName(), [
      { key: 'd', label: 'Ngày', hint: 'ngày bắt đầu lúc 7h30', type: 'date', value: fEl.value || ymd(new Date()) },
      { key: 'v', label: 'Số điều chỉnh', hint: '+ hoặc −, nhập 0 để xóa điều chỉnh', type: 'number', ph: 'ví dụ -1' },
      { key: 'n', label: 'Ghi chú', hint: 'không bắt buộc', ph: 'lý do điều chỉnh' },
      { key: 'pw', label: 'Mật khẩu', mask: true },
    ], async (v) => {
      if (!v.d) throw new Error('Chưa chọn ngày');
      if (v.v === '' || isNaN(parseInt(v.v, 10))) throw new Error('Chưa nhập số điều chỉnh');
      if (!v.pw) throw new Error('Chưa nhập mật khẩu');
      await wSave({ password: v.pw, unit: selEl.value, name: khoaName(), adj: { date: v.d, delta: parseInt(v.v, 10), note: v.n } });
      stEl.textContent = 'Đã lưu điều chỉnh.'; run();
    });
  }

  function lastClosedDay() { const n = new Date(); const d = ymd(n); return n.getHours() * 60 + n.getMinutes() >= 450 ? addDays(d, -1) : addDays(d, -2); }
  function lockVals(d) {
    if (!last || last.rid !== selEl.value || !last.res[d]) return null;
    const o = last.res[d];
    if (!last.seed && !o.locked) return null;
    return { cu: o.cu, vao: o.vao, ra: o.ra, ck: o.ck, cv: o.cv, khac: o.khac + o.tv + o.nxv + o.tron, adj: o.adj, con: o.con, open: o.open };
  }
  function openLock() {
    dialog('Chốt ngày — ' + khoaName(), [
      { key: 'd', label: 'Ngày cần chốt', hint: 'ngày bắt đầu lúc 7h30; chỉ chốt được khi đã qua 7h30 sáng hôm sau', type: 'date', value: lastClosedDay() },
      { key: 'pw', label: 'Mật khẩu', mask: true },
    ], async (v) => {
      if (!v.d) throw new Error('Chưa chọn ngày');
      const x = lockVals(v.d);
      if (!x) throw new Error('Chưa có số của ngày này: hãy chọn ngày đó, bấm Đếm (và đã Đặt mốc) rồi chốt.');
      if (x.open) throw new Error('Ngày này chưa kết thúc (chưa qua 7h30 sáng hôm sau).');
      if (!v.pw) throw new Error('Chưa nhập mật khẩu');
      const data = { cu: x.cu, vao: x.vao, ra: x.ra, ck: x.ck, cv: x.cv, khac: x.khac, adj: x.adj, con: x.con };
      await wSave({ password: v.pw, unit: selEl.value, name: khoaName(), lock: { date: v.d, data: data } });
      stEl.textContent = 'Đã chốt ngày ' + vn(v.d) + '.'; run();
    }, (v) => {
      if (!v.d) return '';
      const x = lockVals(v.d);
      if (!x) return 'Chưa có số của ngày ' + vn(v.d) + ' trong kết quả đang xem — chọn ngày đó rồi bấm Đếm.';
      return 'Sẽ chốt ngày ' + vn(v.d) + ': Bệnh cũ ' + x.cu + ' · Vào ' + x.vao + ' · Ra ' + x.ra + ' · Chuyển khoa ' + x.ck + ' · Chuyển viện ' + x.cv + ' · Khác ' + x.khac + ' · Điều chỉnh ' + x.adj + ' → Hiện còn ' + x.con;
    });
  }
  function openUnlock() {
    dialog('Mở chốt ngày — ' + khoaName(), [
      { key: 'd', label: 'Ngày cần mở chốt', type: 'date', value: fEl.value || ymd(new Date()) },
      { key: 'pw', label: 'Mật khẩu', mask: true },
    ], async (v) => {
      if (!v.d) throw new Error('Chưa chọn ngày');
      if (!v.pw) throw new Error('Chưa nhập mật khẩu');
      await wSave({ password: v.pw, unit: selEl.value, name: khoaName(), unlock: v.d });
      stEl.textContent = 'Đã mở chốt ngày ' + vn(v.d) + '.'; run();
    });
  }

  const esc = (t) => String(t == null ? '' : t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const isDeath = (r) => /tử vong/i.test(String(r.treatment_plans_name || '') + ' ' + String(r.treatment_result_ref_name || ''));
  function printHtml(html) {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(f);
    const w = f.contentWindow; w.document.open(); w.document.write(html); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} setTimeout(() => f.remove(), 60000); }, 400);
  }
  async function buildHandover(d, tp) {
    stEl.textContent = 'Đang lấy số liệu báo cáo giao ban...';
    if (!(await ensureKhoa())) throw new Error('Chưa đọc được danh sách khoa');
    const km = khoaMap(), find = (re) => khoaList.find((k) => k.ipd && re.test(k.name));
    const defs = [['Khám bệnh – Cấp cứu', find(/cấp cứu/i)], ['Nội – Nhi – Nhiễm', find(/nội.*nhi.*nhiễm/i)], ['Ngoại – Phụ sản', find(/ngoại.*phụ\s*sản/i)]].filter((x) => x[1]);
    const opd = await opdDay(d);
    const units = [];
    for (const df of defs) { stEl.textContent = 'Đang lấy nội trú: ' + df[0] + '...'; const R = await compute(df[1].rid, km, d, d, () => {}); units.push({ name: df[0], R: R, o: R.res[d] }); }
    const xv = [], cv = [], tvl = [];
    units.forEach((u) => {
      const ev = u.o.ev || {};
      (ev.ra || []).concat(ev.xrv || []).forEach((st) => { const it = { r: st.r, t: st.e, unit: u, xin: (ev.xrv || []).indexOf(st) >= 0 }; (isDeath(st.r) ? tvl : xv).push(it); });
      (ev.cv || []).forEach((st) => cv.push({ r: st.r, t: st.e, unit: u }));
    });
    const sorted = (a) => a.sort((x, y) => (x.t < y.t ? -1 : 1));
    const det = async (it, tab) => { const tx = await buildReport(it.unit.R, it, tab); return tx.split('\n').slice(2).join('\n'); };
    stEl.textContent = 'Đang lấy tóm tắt bệnh án...';
    const cvTxt = [], tvTxt = [];
    for (const it of sorted(cv)) cvTxt.push({ u: it.unit, t: await det(it, 'cv') });
    for (const it of sorted(tvl)) tvTxt.push({ u: it.unit, t: await det(it, 'tv') });
    const o4 = (u, k) => (u.o[k] || 0);
    const colsO = [['Tổng', opd.total], ['BHYT', opd.bhyt], ['Dịch vụ', (opd.by['PK CS2_Dịch vụ'] || {}).tong || 0], ['Cấp cứu', (opd.by['PK CS2_CC'] || {}).tong || 0], ['Nội 1', (opd.by['PK CS2_Nội TH 1'] || {}).tong || 0], ['Nội 2', (opd.by['PK CS2_Nội TH 2'] || {}).tong || 0], ['Nội 3', (opd.by['PK CS2_Nội TH 3'] || {}).tong || 0], ['Ngoại', (opd.by['PK CS2_Ngoại TH'] || {}).tong || 0], ['Sản', (opd.by['PK CS2_Phụ Sản'] || {}).tong || 0], ['Nhi', (opd.by['PK CS2_Nhi'] || {}).tong || 0], ['Mắt', (opd.by['PK CS2_Mắt'] || {}).tong || 0], ['RHM', (opd.by['PK CS2_RHM'] || {}).tong || 0], ['TMH', (opd.by['PK CS2_TMH'] || {}).tong || 0], ['YHCT', (opd.by['PK CS2_YHCT'] || {}).tong || 0]];
    [['Khám Sức khỏe', 'Khám SK'], ['Tiêm ngừa', 'Tiêm ngừa']].forEach((x) => { const v = (opd.by[x[0]] || {}).tong || 0; if (v) colsO.push([x[1], v]); });
    const tbl = (head, rows) => '<table><thead><tr>' + head.map((h) => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' + rows.map((r) => '<tr>' + r.map((v, i) => '<td' + (i === 0 ? ' class="l"' : '') + '>' + esc(v) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
    const yob = (r) => (r.date_of_birth ? String(r.date_of_birth).slice(0, 4) : '');
    const lstU = (u, arr) => !arr.length ? '' : '<h4>' + esc(u.name) + '</h4>' + (arr.length ? tbl(['STT', 'Họ tên', 'Năm sinh', 'Địa chỉ', 'Chẩn đoán', 'Giờ ra'], sorted(arr).map((it, i) => [i + 1, it.r.full_name || '', yob(it.r), it.r.location || '', it.r.icd_text || '', fmtT(it.t)])) : '');
    const lst = (arr) => units.map((u) => lstU(u, arr.filter((it) => it.unit === u))).join('');
    const blocks = (a) => units.map((u) => { const b = a.filter((x) => x.u === u); return !b.length ? '' : '<h4>' + esc(u.name) + '</h4>' + (b.length ? b.map((x, i) => '<div class="pt"><pre><b>' + (i + 1) + '.</b> ' + x.t.split('\n').map((ln) => (/^\d\. [^\p{Ll}]+$/u.test(ln) ? '<b>' + esc(ln) + '</b>' : esc(ln))).join('\n') + '</pre></div>').join('') : ''); }).join('');
    return '<!doctype html><html><head><meta charset="utf-8"><title>Báo cáo trực ngày ' + vn(d) + '</title><style>'
      + '@page{size:A4;margin:12mm}body{font:13px/1.45 "Times New Roman",serif;color:#000}h1{text-align:center;font-size:17px;margin:0 0 8px}h3{margin:14px 0 4px;font-size:14px}h4{margin:8px 0 3px;font-size:13px;text-decoration:underline}p{margin:3px 0}'
      + 'table{border-collapse:collapse;width:100%;margin:4px 0}th,td{border:1px solid #000;padding:3px 5px;text-align:center;font-size:12px}td.l{text-align:left}th{background:#f0f0f0}'
      + '.n{font-style:italic}.pt{margin:4px 0}.pt pre{white-space:pre-wrap;font:12px/1.35 "Times New Roman",serif;margin:1px 0 0 14px}h3,h4{break-after:avoid;page-break-after:avoid}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}'
      + '.sig{margin-top:18px;text-align:right;padding-right:40px;page-break-inside:avoid}.sig div{display:inline-block;text-align:center;min-width:180px}.sig span{display:block;height:60px}</style></head><body>'
      + '<h1>BÁO CÁO TRỰC NGÀY ' + vn(d) + '</h1>'
      + '<p><b>I - Thành phần:</b> ' + esc(tp) + '</p>'
      + '<h3>II - Tình hình tua trực</h3><h3>Ngoại trú:</h3>' + tbl(colsO.map((c) => c[0]), [colsO.map((c) => c[1])])
      + '<h3>Nội trú (từ 7h30 ngày ' + vn(d) + ' đến 7h29 ngày ' + vn(addDays(d, 1)) + '):</h3>'
      + tbl(['Khoa', 'Bệnh cũ', 'Nhập viện', 'Ra viện', 'Chuyển khoa', 'Chuyển viện', 'Trốn viện', 'Tử vong', 'Hiện còn'], units.map((u) => [u.name, o4(u, 'cu'), o4(u, 'vao'), o4(u, 'ra'), o4(u, 'ck'), o4(u, 'cv'), o4(u, 'tron'), o4(u, 'tv'), o4(u, 'con')]))
      + (xv.length ? '<h3>Danh sách xuất viện (gồm xin ra viện)</h3>' + lst(xv) : '')
      + (blocks(cvTxt) ? '<h3>Danh sách chuyển viện</h3>' + blocks(cvTxt) : '')
      + (blocks(tvTxt) ? '<h3>Danh sách tử vong</h3>' + blocks(tvTxt) : '')
      + '<div class="sig"><div><b>Bên giao</b><span></span></div></div></body></html>';
  }
  const QUICK = [
    ['Hỗ trợ Nội', ['BS Đạt', 'BS Sâm', 'BS Dương', 'BS Hiếu']],
    ['Hỗ trợ Ngoại', ['BS Phước', 'BS Nhân', 'BS Vũ', 'BS H. Dương']],
    ['BS 1', ['BS Hoàng Anh', 'BS Nguyễn Tuyết', 'BS Dung', 'BS Thanh', 'BS Trang', 'BS Tân']],
    ['ĐD 1', ['YS Trung', 'YS Trinh', 'YS Thúy', 'YS Thảo', 'ĐD Thanh', 'ĐD Huyền', 'ĐD Linh']],
    ['ĐD 2', ['CN Hiền', 'YS Đạo', 'CĐHS Ngân', 'ĐDPS Thu', 'YS Huệ']],
    ['Trực Dược - viện phí', ['Quang Hưng', 'Hương', 'Tuấn', 'Quang']],
    ['Trực Xét nghiệm', ['CN Phượng', 'CN Thơm', 'KTV Phú', 'CN Gấm']],
    ['Trực CĐHA', ['BS Kỳ', 'BS Ngân', 'BS D.Hằng', 'YS Hải']],
    ['Bảo vệ', ['Thành', 'Trong']],
    ['Tài xế', ['Tiên', 'Nhi']],
  ];
  function showWait(title) {
    const box = dl.firstChild; box.textContent = ''; box.appendChild(cls('h3', '', title));
    const wt = cls('div', 'hs-wait'); wt.appendChild(cls('i')); wt.appendChild(cls('b', '', 'Vui lòng chờ trong giây lát!')); const sub = cls('small', '', 'Đang lấy số liệu...'); sub.style.color = '#64748b'; wt.appendChild(sub); box.appendChild(wt);
    return { say: (t) => { sub.textContent = t; }, fail: (m) => { box.textContent = ''; box.appendChild(cls('h3', '', title)); const er = cls('div', 'er', 'Lỗi: ' + m); er.style.padding = '24px 18px'; box.appendChild(er); const ft = cls('div', 'ft'); const c = cls('button', 'hs-b g', 'Đóng'); c.type = 'button'; c.onclick = () => dl.classList.remove('on'); ft.appendChild(c); box.appendChild(ft); } };
  }
  let QK = QUICK.map((g) => [g[0], g[1].slice()]);
  async function rosterLoad() {
    try {
      const r = await fetch(WORKER + '/roster/state', { cache: 'no-store' }); const j = await r.json();
      if (j && j.roster) QK = QUICK.map((g) => [g[0], Array.isArray(j.roster[g[0]]) ? j.roster[g[0]].slice() : g[1].slice()]);
    } catch (e) {}
  }
  async function rosterSave(pw) {
    const ro = {}; QK.forEach((g) => { ro[g[0]] = g[1]; });
    const r = await fetch(WORKER + '/roster/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw, roster: ro }) });
    const j = await r.json(); if (!r.ok || !j.ok) throw new Error(j.error || 'Không lưu được');
  }
  function openHandover() {
    const d0 = fEl && fEl.value ? fEl.value : ymd(new Date());
    const tokens = [];
    let renderQ = () => {}, renderSel = () => {};
    const tokOf = (gi) => tokens.filter((x) => x.gi === gi).map((x) => x.t);
    const labelTxt = (gi, nm) => (gi >= 5 ? QK[gi][0] + ': ' + nm : nm);
    const toggleName = (gi, nm) => {
      const cdha = QK[gi][0] === 'Trực CĐHA', txt = labelTxt(gi, nm), ix = tokens.findIndex((x) => x.gi === gi && x.t === txt);
      if (ix >= 0) { tokens.splice(ix, 1); return; }
      if (!cdha) { const o = tokens.findIndex((x) => x.gi === gi); if (o >= 0) { tokens[o] = { t: txt, gi: gi }; return; } }
      tokens.push({ t: txt, gi: gi });
    };
    const sepStr = () => { let o = ''; tokens.forEach((x, i) => { if (i) o += (x.gi >= 5 || tokens[i - 1].gi >= 5) ? '; ' : ', '; o += x.t; }); return o; };
    const custom = () => {
      const wrap = cls('div');
      const box = cls('div'); box.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-height:42px;padding:6px 8px;border:1px solid #cbd5e1;border-radius:8px;background:#fff';
      let dragIx = -1;
      const man = cls('input', 'hs-in'); man.type = 'text'; man.placeholder = 'Gõ tên khác rồi Enter hoặc dấu phẩy'; man.autocomplete = 'off'; man.style.cssText = 'border:0;height:28px;min-width:200px;flex:1;outline:0';
      const addMan = () => { man.value.split(',').map((x) => x.trim()).filter(Boolean).forEach((t) => tokens.push({ t: t, gi: -1 })); man.value = ''; renderSel(); renderQ(); };
      man.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addMan(); } else if (e.key === 'Backspace' && !man.value && tokens.length) { tokens.pop(); renderSel(); renderQ(); } }, true);
      man.addEventListener('blur', () => { if (man.value.trim()) addMan(); });
      renderSel = () => {
        box.querySelectorAll('.hs-tok').forEach((x) => x.remove());
        tokens.forEach((tk, ix) => {
          const c = cls('span', 'hs-tok'); c.draggable = true; c.title = 'Kéo để đổi vị trí';
          c.style.cssText = 'display:inline-flex;align-items:center;gap:6px;padding:3px 6px 3px 10px;border-radius:14px;background:#0e7490;color:#fff;font-size:13px;cursor:grab;user-select:none';
          c.appendChild(document.createTextNode(tk.t));
          const x = cls('b', '', '×'); x.style.cssText = 'cursor:pointer;padding:0 4px;opacity:.85'; x.onclick = () => { tokens.splice(ix, 1); renderSel(); renderQ(); };
          c.appendChild(x);
          c.addEventListener('dragstart', (e) => { dragIx = ix; try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', tk.t); } catch (er) {} c.style.opacity = '.5'; });
          c.addEventListener('dragend', () => { c.style.opacity = ''; });
          c.addEventListener('dragover', (e) => { e.preventDefault(); c.style.outline = '2px dashed #f97316'; });
          c.addEventListener('dragleave', () => { c.style.outline = ''; });
          c.addEventListener('drop', (e) => { e.preventDefault(); c.style.outline = ''; if (dragIx < 0 || dragIx === ix) return; const m = tokens.splice(dragIx, 1)[0]; tokens.splice(ix, 0, m); dragIx = -1; renderSel(); });
          box.insertBefore(c, man);
        });
      };
      box.appendChild(man); renderSel();
      wrap.appendChild(box);
      const w = cls('div'); w.style.cssText = 'padding:6px 0 0';
      let edit = false, pwEl = null, msg = null;
      const B2 = ['BS Ngân', 'BS D.Hằng'];
      const render = () => {
        w.textContent = '';
        const tb = cls('div'); tb.style.cssText = 'display:flex;align-items:center;justify-content:flex-end;gap:8px;margin:2px 0 8px';
        if (edit) {
          msg = cls('small', '', 'Nhập mật khẩu, bấm ✕ để xóa tên hoặc gõ tên mới rồi bấm ＋ Thêm. Lưu trên Cloudflare, mọi máy dùng chung.'); msg.style.cssText = 'color:#64748b;flex:1;text-align:left';
          pwEl = cls('input', 'hs-in'); pwEl.type = 'text'; pwEl.placeholder = 'Mật khẩu'; pwEl.autocomplete = 'off'; pwEl.name = 'hlx' + Math.random().toString(36).slice(2); pwEl.style.cssText = 'height:34px;width:130px;border:2px solid #f97316;-webkit-text-security:disc;font-weight:700';
          pwEl.setAttribute('data-lpignore', 'true');
          const xb = cls('button', 'hs-b', '✔ Xong'); xb.type = 'button'; xb.style.cssText = 'height:34px;padding:0 18px;background:#16a34a;color:#fff;font-weight:800'; xb.onclick = () => { edit = false; render(); };
          tb.append(msg, pwEl, xb);
        } else {
          const eb = cls('button', 'hs-b', '✎ Sửa danh sách tên'); eb.type = 'button'; eb.style.cssText = 'height:34px;padding:0 16px;background:#f97316;color:#fff;font-weight:800'; eb.onclick = () => { edit = true; render(); };
          tb.appendChild(eb);
        }
        w.appendChild(tb);
        QK.forEach((g, gi) => {
          const r = cls('div', 'hs-qr'); r.appendChild(cls('b', '', g[0]));
          const c = cls('div');
          const btns = {};
          const cdha = g[0] === 'Trực CĐHA';
          const refresh = () => {
            const st = new Set(tokOf(gi).map((t) => t.replace(/^[^:]+:\s*/, (gi >= 5 ? '' : 'ZZZ_NOPE'))));
            g[1].forEach((nm) => {
              let lock = false;
              if (cdha && !edit) {
                if (!st.has(nm)) {
                  if (nm === 'BS Kỳ') lock = st.size > 0;
                  else if (st.has('BS Kỳ')) lock = true;
                  else if (B2.includes(nm)) lock = B2.some((o) => st.has(o));
                }
              }
              btns[nm].disabled = lock; btns[nm].style.opacity = lock ? '.4' : ''; btns[nm].style.cursor = lock ? 'not-allowed' : '';
              btns[nm].classList.toggle('on', st.has(nm));
            });
          };
          const doSave = async (fn) => {
            const pw = pwEl ? pwEl.value.trim() : ''; if (!pw) { msg.style.color = '#dc2626'; msg.style.fontWeight = '700'; msg.textContent = 'Chưa nhập mật khẩu — nhập mật khẩu ở ô bên phải rồi bấm lại.'; pwEl.focus(); return; }
            const bak = QK.map((x) => [x[0], x[1].slice()]);
            fn();
            let err = '';
            try { await rosterSave(pw); } catch (e) { QK = bak; err = e.message; }
            const keep = pwEl.value; render(); pwEl.value = keep; renderSel();
            if (msg) { msg.style.fontWeight = '700'; msg.style.color = err ? '#dc2626' : '#16a34a'; msg.textContent = err ? 'Lỗi: ' + err : 'Đã lưu lên Cloudflare.'; }
          };
          g[1].forEach((nm) => {
            const b = cls('button', 'hs-chk', edit ? nm + '  ✕' : nm); b.type = 'button'; btns[nm] = b;
            b.onclick = () => {
              if (edit) { doSave(() => { QK[gi][1] = QK[gi][1].filter((x) => x !== nm); const ix = tokens.findIndex((x) => x.gi === gi && x.t === labelTxt(gi, nm)); if (ix >= 0) tokens.splice(ix, 1); }); return; }
              toggleName(gi, nm); renderSel(); refresh();
            };
            c.appendChild(b);
          });
          if (edit) {
            const ni = cls('input', 'hs-in'); ni.type = 'text'; ni.placeholder = '+ Thêm tên'; ni.autocomplete = 'off'; ni.style.cssText = 'height:30px;width:130px;font-size:12px;border:2px solid #16a34a';
            const addIt = () => { const t = ni.value.trim(); if (!t) return; if (QK[gi][1].indexOf(t) >= 0) { msg.style.color = '#dc2626'; msg.textContent = 'Tên đã có trong nhóm.'; return; } doSave(() => { QK[gi][1].push(t); }); };
            ni.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key !== 'Enter') return; e.preventDefault(); addIt(); }, true);
            ni.addEventListener('keyup', (e) => e.stopPropagation(), true); ni.addEventListener('keypress', (e) => e.stopPropagation(), true);
            const ab = cls('button', 'hs-b', '＋ Thêm'); ab.type = 'button'; ab.style.cssText = 'height:30px;font-size:12px;padding:0 10px;background:#16a34a;color:#fff'; ab.onclick = addIt;
            c.appendChild(ni); c.appendChild(ab);
          }
          r.appendChild(c); w.appendChild(r);
          refresh();
        });
      };
      renderQ = () => { render(); };
      render();
      wrap.appendChild(w);
      return wrap;
    };
    dialog('In báo cáo giao ban', [
      { key: 'd', label: 'Ngày trực', hint: 'Nội trú tính từ 7h30 ngày này đến 7h29 hôm sau', type: 'date', value: d0 },
      { key: 'tp', label: 'I - Thành phần', hint: 'Chọn nhanh bên dưới; tên khác nhập thêm vào đây, cách nhau bằng dấu phẩy', custom: custom },
    ], async (v) => {
      if (!v.d) throw new Error('Chưa chọn ngày');
      const tpTxt = sepStr();
      const w = showWait('In báo cáo giao ban');
      (async () => {
        try {
          const t0 = setInterval(() => { w.say(stEl.textContent); }, 300);
          let html; try { html = await buildHandover(v.d, tpTxt); } finally { clearInterval(t0); }
          dl.classList.remove('on');
          stEl.textContent = 'Đã tạo báo cáo giao ban — chọn máy in hoặc "Lưu dạng PDF" trong hộp thoại in.';
          printHtml(html);
        } catch (e) { w.fail(e.message); }
      })();
      return 'keep';
    }, null, 'In');
    rosterLoad().then(() => { for (let i = tokens.length - 1; i >= 0; i--) { const tk = tokens[i]; if (tk.gi >= 0 && QK[tk.gi][1].every((n) => labelTxt(tk.gi, n) !== tk.t)) tokens.splice(i, 1); } renderSel(); renderQ(); });
  }
  const lsGet = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const GS_URL = 'https://script.google.com/macros/s/AKfycbzeJjZOaylZ3hILNwHd9_oU4pkyhiyvnplrze7jziqACGqBm21t9UVBCxUtJVHh_fds/exec';
  const GS_KEY = 'Hx-2026-kcb-9f3a';
  const WEB_KEY = 'Hx-2026-kcb-9f3a';
  const WEB_URL = WORKER + '/web';
  async function collectSheet(d, say) {
    if (!(await ensureKhoa())) throw new Error('Chưa đọc được danh sách khoa');
    const km = khoaMap(), find = (re) => khoaList.find((k) => k.ipd && re.test(k.name));
    const S = (t) => { stEl.textContent = t; if (say) say(t); };
    S('Đang lấy số liệu ngoại trú...');
    const opd = await opdDay(d);
    const v = { 'TỔNG_KB': opd.total };
    OPD_ORDER.forEach((n) => { v[n] = (opd.by[n] || {}).tong || 0; });
    const defs = [['CC', /cấp cứu/i], ['Noi', /nội.*nhi.*nhiễm/i], ['Ng', /ngoại.*phụ\s*sản/i]];
    const F = [['Hiện còn', 'con'], ['Bệnh cũ', 'cu'], ['Vào viện', 'vao'], ['Ra viện', 'ra'], ['Chuyển khoa', 'ck'], ['Chuyển viện', 'cv'], ['Tử vong', 'tv'], ['Nặng XV', 'nxv'], ['Trốn viện', 'tron']];
    let tong = 0; const miss = [];
    for (const df of defs) {
      const k = find(df[1]); if (!k) { miss.push(df[0]); continue; }
      S('Đang lấy nội trú: ' + k.name + '...');
      const R = await compute(k.rid, km, d, d, () => {}); const o = R.res[d] || {};
      F.forEach((x) => { let lb = df[0] + '_' + x[0]; if (df[0] === 'Ng' && x[1] === 'con') lb = 'NGOAI_Hiện còn'; if (df[0] !== 'CC' && x[1] === 'tron') lb = df[0] + '_Trốn'; v[lb] = o[x[1]] || 0; });
      tong += o.con || 0;
    }
    v['Tổng_Hiện còn'] = tong;
    const vs = Object.assign({}, v);
    const rooms = {}; OPD_ORDER.forEach((n) => { const o = opd.by[n] || {}; rooms[n] = { tong: o.tong || 0, bhyt: o.bhyt || 0, dv: o.dv || 0 }; });
    return { v: v, vs: vs, miss: miss, rooms: rooms };
  }
  const nowLocalIso = () => { const n = new Date(), p = (x) => String(x).padStart(2, '0'); return n.getFullYear() + '-' + p(n.getMonth() + 1) + '-' + p(n.getDate()) + 'T' + p(n.getHours()) + ':' + p(n.getMinutes()); };
  const setLastPush = (d, how) => { const n = new Date(), p = (x) => String(x).padStart(2, '0'); lsSet('hlx-last-push', JSON.stringify({ t: n.getFullYear() + '-' + p(n.getMonth() + 1) + '-' + p(n.getDate()) + 'T' + p(n.getHours()) + ':' + p(n.getMinutes()), d: d, how: how })); try { if (window.__hlxShowLast) window.__hlxShowLast(); } catch (e) {} };
  const GS_SHEET = 'https://docs.google.com/spreadsheets/d/1nsx9ew0fDMfyNDyzUq1h8jTRtafnxswo01F8Z8wLazc/edit';
  function openSheet() {
    const tdy = ymd(new Date());
    const flds = [{ key: 'pw', label: 'Mật khẩu = ngày cần điền (ddmm)', hint: 'ví dụ 0711 = điền dữ liệu ngày 07/11. Ngoại trú theo ngày; nội trú tính 7h30 ngày đó → 7h29 hôm sau', mask: true, maxlen: 4 }];
    if (!GS_URL) flds.push({ key: 'url', label: 'Địa chỉ Web App (Apps Script)', hint: 'dán 1 lần, máy sẽ nhớ', value: lsGet('hlx-gs-url'), ph: 'https://script.google.com/macros/s/.../exec' });
    dialog('Điền dữ liệu vào Google Sheet', flds, async (v) => {
      const mm = /^(\d{2})(\d{2})$/.exec(v.pw || ''); if (!mm) throw new Error('Mật khẩu gồm 4 số ddmm (ví dụ 0711)');
      let yy = parseInt(tdy.slice(0, 4), 10); v.d = yy + '-' + mm[2] + '-' + mm[1];
      if (v.d > tdy) { yy--; v.d = yy + '-' + mm[2] + '-' + mm[1]; }
      const chk = new Date(v.d + 'T00:00:00Z'); if (isNaN(chk) || chk.toISOString().slice(0, 10) !== v.d) throw new Error('Ngày không hợp lệ: ' + mm[1] + '/' + mm[2]);
      if (!window.confirm('Bạn có chắc chắn đẩy dữ liệu của ngày ' + vn(v.d) + ' lên Google Sheet không?')) throw new Error('Đã hủy, chưa gửi gì.');
      v.url = GS_URL || v.url; v.key = GS_KEY;
      if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/.test(v.url)) throw new Error('Địa chỉ Web App chưa đúng (phải dạng https://script.google.com/macros/s/.../exec)');
      if (!GS_URL) lsSet('hlx-gs-url', v.url);
      const box = dl.firstChild; const title = box.firstChild.textContent; box.textContent = '';
      box.appendChild(cls('h3', '', title));
      const wt = cls('div', 'hs-wait'); wt.appendChild(cls('i')); wt.appendChild(cls('b', '', 'Vui lòng chờ trong giây lát!')); const sub = cls('small', '', 'Đang lấy số liệu...'); sub.style.color = '#64748b'; wt.appendChild(sub); box.appendChild(wt);
      const done = (node, withClose) => { box.textContent = ''; box.appendChild(cls('h3', '', title)); box.appendChild(node); const ft = cls('div', 'ft'); const c = cls('button', 'hs-b g', 'Đóng'); c.type = 'button'; c.onclick = () => dl.classList.remove('on'); ft.appendChild(c); box.appendChild(ft); };
      (async () => {
        try {
          const c = await collectSheet(v.d, (t) => { sub.textContent = t; });
          sub.textContent = 'Đang gửi lên Google Sheet...';
          const body = JSON.stringify({ key: v.key, date: v.d, values: c.vs });
          let link = GS_SHEET;
          try {
            const resp = await fetch(v.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body });
            const j = await resp.json();
            if (!j.ok) throw new Error(j.error || 'Apps Script báo lỗi');
            if (j.gid !== undefined) link = GS_SHEET + '?gid=' + j.gid + '#gid=' + j.gid;

          } catch (e) {
            if (e instanceof TypeError) await fetch(v.url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body });
            else throw e;
          }
          setLastPush(v.d, 'thủ công'); try { apRecord(v.d, 'thủ công', ''); } catch (e) {}
          hlxLog('push');
          let webMsg = null;
          try {
            const rr = await fetch(WORKER + '/web/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: WEB_KEY, date: v.d, v: c.v, rooms: c.rooms }) });
            const jj = await rr.json(); if (!rr.ok || !jj.ok) throw new Error(jj.error || 'HTTP ' + rr.status);
          } catch (e) { webMsg = e.message; }
          const ok = cls('div', 'hs-ok shine'); const sp = cls('span'); sp.append('Đã điền xong dữ liệu, mở '); const a = cls('a', '', 'tại đây'); a.href = link; a.target = '_blank'; a.rel = 'noopener'; sp.appendChild(a); sp.append(' để kiểm tra'); ok.appendChild(sp);
          const wl = cls('div'); wl.style.cssText = 'margin-top:10px;font-size:13px;font-weight:600';
          if (webMsg) { wl.style.color = '#dc2626'; wl.textContent = 'Chưa cập nhật được trang web xem số liệu: ' + webMsg; }
          else { wl.append('Đã cập nhật cả trang web xem số liệu — '); const wa = cls('a', '', 'mở web'); wa.href = WEB_URL; wa.target = '_blank'; wa.rel = 'noopener'; wa.style.cssText = 'color:#2563eb;text-decoration:underline'; wl.appendChild(wa); }
          ok.appendChild(wl);
          done(ok); setTimeout(() => ok.classList.remove('shine'), 5000);
          stEl.textContent = 'Đã điền xong dữ liệu ngày ' + vn(v.d) + ' lên Google Sheet.';
        } catch (e) { const er = cls('div', 'er', 'Lỗi: ' + e.message); er.style.padding = '24px 18px'; done(er); }
      })();
      return 'keep';
    }, null, 'Gửi');
  }
  async function ensureKhoa() {
    if (khoaList.length) return true;
    try {
      khoaList = await loadKhoa();
      const ordK = (k) => (/cấp cứu/i.test(k.name) ? 0 : (/nội.*nhi.*nhiễm/i.test(k.name) ? 1 : 2)); khoaList.filter((k) => k.ipd).map((k, i) => [k, i]).sort((a, b) => (ordK(a[0]) - ordK(b[0])) || (a[1] - b[1])).map((x) => x[0]).forEach((k) => { const o = document.createElement('option'); o.value = k.rid; o.textContent = k.name; selEl.appendChild(o); });
      selEl.value = DEFAULT_KHOA;
      return true;
    } catch (e) { stEl.textContent = 'Không đọc được danh sách khoa: ' + e.message + ' — tải lại trang rồi mở lại.'; return false; }
  }
  async function openMain() {
    hlxLog('open');
    ov.classList.add('on');
    if (kind === 'ipd' && !(await ensureKhoa())) return;
    upNote(); run();
  }

  let wasOpen = false, builds = 0;
  function build() {
    const root = document.body || document.documentElement;
    if (!root || document.getElementById('hlx-ipd-stats-btn')) return;
    const old = document.getElementById('hlx-stats-css'); if (old) old.remove();
    const st = document.createElement('style'); st.id = 'hlx-stats-css'; st.textContent = CSS; (document.head || document.documentElement).appendChild(st);
    const btn = el('button', 'position:fixed;right:14px;bottom:14px;z-index:2147483645;border:0;border-radius:22px;background:linear-gradient(120deg,#0b3b66,#0e8fa5);color:#fff;padding:9px 16px;font:700 13px "Segoe UI",Arial,sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.35)', '📊 Thống kê KCB');
    btn.id = 'hlx-ipd-stats-btn'; btn.type = 'button'; btn.onclick = openMain; btn.style.display = 'none';

    builds++;
    ov = document.createElement('div'); ov.id = 'hlx-st-ov';
    try { new MutationObserver(() => { wasOpen = ov.classList.contains('on'); try { if (wasOpen) sessionStorage.setItem('hlx-st-open', String(Date.now())); else sessionStorage.removeItem('hlx-st-open'); } catch (e) {} }).observe(ov, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) ov.classList.remove('on'); });
    dl = document.createElement('div'); dl.id = 'hlx-st-dl';
    dl.addEventListener('mousedown', (e) => { if (e.target === dl) dl.classList.remove('on'); });

    const card = cls('div', 'hs-card');
    const head = cls('div', 'hs-head'); headEl = cls('h2', '', 'Thống kê ngoại trú'); head.appendChild(headEl); const verEl = cls('small', '', ' v0.77'); verEl.style.cssText = 'opacity:.7;font-weight:400;font-size:12px;margin-left:8px'; headEl.appendChild(verEl);
    const x = cls('button', 'hs-x', '✕'); x.type = 'button'; x.onclick = () => ov.classList.remove('on'); const prBtn = cls('button', 'hs-b p', '🖨 In báo cáo giao ban'); prBtn.type = 'button'; prBtn.onclick = openHandover; const shBtn = cls('button', 'hs-b p', '📤 Điền Google Sheet & Web'); shBtn.type = 'button'; shBtn.onclick = openSheet;
    const hgrp = cls('div'); hgrp.style.cssText = 'display:flex;align-items:center;gap:10px'; const fs = cls('button', 'hs-fs', '⛶'); fs.type = 'button'; fs.title = 'Toàn màn hình / thu nhỏ';
    const setFull = (on) => { ov.classList.toggle('full', on); fs.textContent = on ? '🗗' : '⛶'; try { localStorage.setItem('hlx-st-full', on ? '1' : '0'); } catch (e) {} };
    fs.onclick = () => setFull(!ov.classList.contains('full'));
    let fv = '1'; try { fv = localStorage.getItem('hlx-st-full') || '1'; } catch (e) {}
    setFull(fv !== '0');
    hgrp.append(fs, x); head.appendChild(hgrp);

    const bar = cls('div', 'hs-bar');
    selEl = document.createElement('select'); selEl.onchange = () => run();
    const bar2 = cls('div', 'hs-bar2'); const lb2 = cls('label', '', 'Khoa:'); bar2.append(lb2, selEl);
    const kseg = cls('div', 'hs-seg');
    [['opd', 'Ngoại trú'], ['ipd', 'Nội trú']].forEach((m) => {
      const b = cls('button', m[0] === kind ? 'on' : '', m[1]); b.type = 'button'; kindBtns[m[0]] = b;
      b.onclick = () => {
        kind = m[0]; Object.keys(kindBtns).forEach((k) => kindBtns[k].classList.toggle('on', k === kind));
        bar2.classList.toggle('on', kind === 'ipd');
        headEl.textContent = kind === 'opd' ? 'Thống kê ngoại trú' : 'Thống kê nội trú'; headEl.appendChild(verEl);
        upNote(); if (kind === 'ipd') { ensureKhoa().then(run); } else run();
      };
      kseg.appendChild(b);
    });
    const seg = cls('div', 'hs-seg');
    [['ngay', 'Ngày'], ['thang', 'Tháng'], ['quy', 'Quý'], ['nam', 'Năm']].forEach((m) => {
      const b = cls('button', m[0] === mode ? 'on' : '', m[1]); b.type = 'button'; modeBtns[m[0]] = b;
      b.onclick = () => { mode = m[0]; Object.keys(modeBtns).forEach((k) => modeBtns[k].classList.toggle('on', k === mode)); upNote(); run(); };
      seg.appendChild(b);
    });
    fEl = document.createElement('input'); fEl.type = 'date'; fEl.value = ymd(new Date()); fEl.onchange = () => { upNote(); run(); };
    const mk = (t, c, fn) => { const b = cls('button', 'hs-b ' + c, t); b.type = 'button'; b.onclick = fn; return b; };
    const step = (n) => { fEl.value = shiftDate(fEl.value || ymd(new Date()), n); upNote(); run(); };
    goBtn = mk('⟳ Làm mới', 'g', run);
    const nav = cls('div', 'hs-nav'); const pv = mk('◀', 'g nv', () => step(-1)), nx = mk('▶', 'g nv', () => step(1)); pv.title = 'Ngày/kỳ trước'; nx.title = 'Ngày/kỳ sau';
    nav.append(pv, fEl, mk('Hôm nay', 'g', () => { fEl.value = ymd(new Date()); upNote(); run(); }), nx);
    const shWrap = cls('div'); shWrap.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:3px';
    const lastEl = cls('div'); lastEl.style.cssText = 'font-size:11px;line-height:1.2;color:#475569;text-align:center;white-space:nowrap';
    const showLast = () => {
      let r = null; try { r = JSON.parse(lsGet('hlx-last-push') || 'null'); } catch (e) {}
      const sv = window.__hlxApSrv && window.__hlxApSrv.last; if (sv && sv.t && (!r || sv.t >= r.t)) r = sv;
      lastEl.textContent = r && r.t ? 'Cập nhật cuối: ' + String(r.t).slice(11, 16) + ' ' + vn(String(r.t).slice(0, 10)).slice(0, 5) + ' · số liệu ngày ' + vn(r.d).slice(0, 5) + (r.how ? ' (' + r.how + (r.client ? ' · máy ' + r.client : '') + ')' : '') : 'Chưa có lần cập nhật nào';
    };
    showLast(); setInterval(showLast, 5000); window.__hlxShowLast = showLast;
    shWrap.append(shBtn, lastEl);
    bar.append(kseg, seg, nav, goBtn, prBtn, shWrap);

    noteEl = cls('div', 'hs-note'); stEl = cls('div', 'hs-st'); bodyEl = cls('div', 'hs-body');
    bodyEl.addEventListener('wheel', (e) => { if (e.ctrlKey || e.shiftKey) return; const k = e.deltaMode === 1 ? 16 : 1; e.preventDefault(); bodyEl.scrollTop += e.deltaY * k * 0.4; }, { passive: false });
    card.append(head, bar, bar2, noteEl, stEl, bodyEl);
    ov.appendChild(card);
    root.append(btn, ov, dl);
    upNote();
    if (builds === 1) {
      try { const t = parseInt(sessionStorage.getItem('hlx-st-open') || '0', 10); if (t && Date.now() - t < 20000) { ov.classList.add('on'); openMain(); } } catch (e) {}
    }
    if (builds > 1 && wasOpen) {

      ov.classList.add('on'); try { openMain(); } catch (e) {}
    }
  }
  function init() {
    build();
    document.addEventListener('DOMContentLoaded', build);
    window.addEventListener('load', build);
    document.addEventListener('keydown', (e) => { if (!e.isTrusted) return; if (e.key === 'Escape') { if (dl && dl.classList.contains('on')) dl.classList.remove('on'); else if (ov) ov.classList.remove('on'); } });
    const safe = () => { try { build(); if (ov && !ov.isConnected) { const rt = document.body || document.documentElement; rt.append(ov, dl); } } catch (e) {  } };
    try { new MutationObserver(safe).observe(document.documentElement, { childList: true, subtree: false }); } catch (e) {}
    document.addEventListener('readystatechange', safe);
    setInterval(safe, 700);
  }
  init();
  HLX_STATS = { open: openMain };

  let apSrv = null;
  const apId = (() => { let v = lsGet('hlx-client-id'); if (!v) { v = Math.random().toString(36).slice(2, 6).toUpperCase(); lsSet('hlx-client-id', v); } return v; })();
  async function apFetch(path, body) {
    try {
      const r = await fetch(WORKER + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ key: WEB_KEY, client: apId }, body)) } : { cache: 'no-store' });
      if (!r.ok) return null; return await r.json();
    } catch (e) { return null; }
  }
  async function apRefresh() { const j = await apFetch('/autopush/state'); if (j && j.ok) { apSrv = j; window.__hlxApSrv = j; try { if (window.__hlxShowLast) window.__hlxShowLast(); } catch (e) {} } return apSrv; }
  async function apRecord(d, how, key) { const rec = { t: nowLocalIso(), d: d, how: how, client: apId, key: key || '' }; lsSet('hlx-last-push', JSON.stringify(rec)); await apFetch('/autopush/done', { t: rec.t, d: d, how: how, slot: key || '' }); await apRefresh(); try { if (window.__hlxShowLast) window.__hlxShowLast(); } catch (e) {} }
  setInterval(() => { apRefresh(); }, 20000); setTimeout(apRefresh, 3000);

  const RM_KEY = 'hlx-remind-v1';
  const RM_SLOTS = [{ id: '0700', label: '7h00', start: 7 * 60, end: 7 * 60 + 30, at: '07:00' }, { id: '0730', label: '7h30', start: 7 * 60 + 30, end: 9 * 60, at: '07:30' }];
  const rmRoute = () => /^\/his\/(emergency|ipd)(\/|$)/.test(location.pathname || '');
  const rmEnabled = () => { try { if (typeof hlxGetLicenseStatus === 'function' && !hlxGetLicenseStatus().valid) return false; } catch (e) { return false; } try { if (typeof window.__hlxIsEnabled === 'function' && !window.__hlxIsEnabled()) return false; } catch (e) {} return true; };
  const rmLastPush = () => {
    let a = null, b = null;
    try { a = JSON.parse(lsGet('hlx-last-push') || 'null'); } catch (e) {}
    try { b = window.__hlxApSrv && window.__hlxApSrv.last; } catch (e) {}
    if (a && b) return (b.t || '') >= (a.t || '') ? b : a;
    return a || b || null;
  };
  async function rmPush(d, say) {
    if (!stEl) { try { build(); } catch (e) {} }
    const c = await collectSheet(d, say);
    say('Đang gửi lên Google Sheet...');
    const body = JSON.stringify({ key: GS_KEY, date: d, values: c.vs });
    let link = GS_SHEET;
    try {
      const resp = await fetch(GS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body });
      const j = await resp.json();
      if (!j.ok) throw new Error(j.error || 'Apps Script báo lỗi');
      if (j.gid !== undefined) link = GS_SHEET + '?gid=' + j.gid + '#gid=' + j.gid;
    } catch (e) {
      if (e instanceof TypeError) await fetch(GS_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body });
      else throw e;
    }
    setLastPush(d, 'thủ công'); try { apRecord(d, 'thủ công', ''); } catch (e) {}
    hlxLog('push');
    let webMsg = null;
    try {
      const rr = await fetch(WORKER + '/web/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: WEB_KEY, date: d, v: c.v, rooms: c.rooms }) });
      const jj = await rr.json(); if (!rr.ok || !jj.ok) throw new Error(jj.error || 'HTTP ' + rr.status);
    } catch (e) { webMsg = e.message; }
    return { link: link, webMsg: webMsg };
  }
  function rmShow(d, slot) {
    if (document.getElementById('hlx-remind-ov')) return;
    const el = (tag, css, txt) => { const x = document.createElement(tag); if (css) x.style.cssText = css; if (txt != null) x.textContent = txt; return x; };
    const card = el('div', 'position:fixed;top:84px;left:50%;transform:translateX(-50%);width:min(460px,92vw);background:#fff;border-radius:12px;box-shadow:0 14px 44px rgba(0,0,0,.35);border-top:5px solid #0e8fa5;z-index:2147483500;font-family:"Segoe UI",Arial,sans-serif;padding:14px 18px 16px');
    card.id = 'hlx-remind-ov';
    const head = el('div', 'display:flex;align-items:center;justify-content:space-between;gap:10px');
    head.appendChild(el('div', 'font-size:16px;font-weight:800;color:#0b3b66', '⏰ Nhắc đẩy số liệu thống kê khám bệnh'));
    const x = el('button', 'border:0;background:transparent;font-size:18px;cursor:pointer;color:#64748b;line-height:1', '✕'); x.type = 'button'; x.title = 'Đóng';
    head.appendChild(x);
    const msg = el('div', 'margin-top:8px;font-size:14px;color:#1e293b;line-height:1.5');
    msg.textContent = 'Đã đến ' + slot.label + '. Số liệu ngày ' + vn(d) + ' chưa được điền lên Google Sheet & trang web xem số liệu.';
    const note = el('div', 'margin-top:4px;font-size:12px;color:#64748b', slot.id === '0700' ? 'Lưu ý: nội trú chốt lúc 7h29 sáng nay, nên đẩy lại sau 7h30 để đủ số.' : 'Số nội trú đã chốt đến 7h29 sáng nay.');
    const sub = el('div', 'margin-top:8px;font-size:13px;color:#475569;display:none');
    const row = el('div', 'display:flex;gap:8px;justify-content:flex-end;margin-top:12px');
    const later = el('button', 'border:0;border-radius:6px;padding:8px 14px;font-weight:700;cursor:pointer;color:#fff;background:#64748b', 'Để sau'); later.type = 'button';
    const go = el('button', 'border:0;border-radius:6px;padding:8px 16px;font-weight:800;cursor:pointer;color:#fff;background:linear-gradient(120deg,#0b3b66,#0e8fa5)', '⬆ Đẩy dữ liệu ngày ' + vn(d) + ' lên Google Sheet & Web'); go.type = 'button';
    row.append(later, go);
    card.append(head, msg, note, sub, row);
    const close = () => { try { card.remove(); } catch (e) {} };
    x.onclick = close; later.onclick = close;
    let busy = false;
    go.onclick = async () => {
      if (busy) return; busy = true;
      go.disabled = true; later.disabled = true; go.style.opacity = '.6';
      sub.style.display = 'block'; sub.style.color = '#475569'; sub.textContent = 'Vui lòng chờ, đang lấy số liệu...';
      try {
        const r = await rmPush(d, (t) => { sub.textContent = t; });
        row.remove(); note.remove();
        sub.style.color = '#166534'; sub.style.fontWeight = '700'; sub.textContent = '';
        sub.append('Đã điền xong dữ liệu ngày ' + vn(d) + '. ');
        const a = el('a', 'color:#2563eb;text-decoration:underline', 'Mở Google Sheet'); a.href = r.link; a.target = '_blank'; a.rel = 'noopener'; sub.appendChild(a);
        if (r.webMsg) { const w = el('div', 'color:#dc2626;margin-top:4px;font-weight:600', 'Chưa cập nhật được trang web xem số liệu: ' + r.webMsg); sub.appendChild(w); }
        else { sub.append(' · '); const wa = el('a', 'color:#2563eb;text-decoration:underline', 'Mở web'); wa.href = WEB_URL; wa.target = '_blank'; wa.rel = 'noopener'; sub.appendChild(wa); }
        const ok = el('div', 'text-align:right;margin-top:10px'); const b = el('button', 'border:0;border-radius:6px;padding:7px 16px;font-weight:700;cursor:pointer;color:#fff;background:#16a34a', 'Đóng'); b.type = 'button'; b.onclick = close; ok.appendChild(b); card.appendChild(ok);
      } catch (e) {
        sub.style.color = '#dc2626'; sub.style.fontWeight = '600'; sub.textContent = 'Lỗi: ' + (e && e.message ? e.message : e);
        busy = false; go.disabled = false; later.disabled = false; go.style.opacity = '1'; go.textContent = '⬆ Thử lại';
      }
    };
    (document.body || document.documentElement).appendChild(card);
  }
  function rmTick() {
    try {
      if (document.hidden || !rmRoute() || !rmEnabled()) return;
      if (document.getElementById('hlx-remind-ov')) return;
      const n = new Date(), mins = n.getHours() * 60 + n.getMinutes(), today = ymd(n);
      let st = {}; try { st = JSON.parse(lsGet(RM_KEY) || '{}') || {}; } catch (e) { st = {}; }
      if (st.day !== today) st = { day: today, done: {} };
      const slot = RM_SLOTS.slice().reverse().find((sl) => mins >= sl.start && mins < sl.end && !st.done[sl.id]);
      if (!slot) return;
      const yd = ymd(new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1));
      st.done[slot.id] = 1; lsSet(RM_KEY, JSON.stringify(st));
      const lp = rmLastPush();
      if (lp && lp.d === yd && String(lp.t || '') >= today + 'T' + slot.at) return;
      rmShow(yd, slot);
    } catch (e) {}
  }
  setInterval(rmTick, 20000); setTimeout(rmTick, 5000);
})(typeof unsafeWindow !== 'undefined' ? unsafeWindow : window, (typeof unsafeWindow !== 'undefined' ? unsafeWindow : window).XMLHttpRequest);

  }
  let started = false;
  const go = () => {
    if (started || !document.body) return;
    started = true;
    try { run(); } catch (err) {  }
  };
  go();
  if (!started) {
    document.addEventListener('DOMContentLoaded', go);
    document.addEventListener('readystatechange', go);
    window.addEventListener('load', go);
    const t0 = Date.now();
    const iv = window.setInterval(() => {
      go();
      if (started || Date.now() - t0 > 60000) window.clearInterval(iv);
    }, 25);
  }
})();
