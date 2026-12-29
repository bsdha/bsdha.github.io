// Trang "Helixfast Voice": quét QR trên HIS bằng camera điện thoại rồi vào trang điều khiển.
(function () {
  const root = document.getElementById('page-hlfvoice');
  if (!root) return;
  const WORKER = 'https://helixfast-voice.dhabolero.workers.dev';
  const CODE = /^[0-9a-f]{32}\.[0-9a-f]{32}\.[0-9a-f]{32}$/;
  // Mã trong QR viết gọn (3 × 22 ký tự) -> đổi lại dạng hex cho Worker
  const expand = t => /^[\w-]{22}(\.[\w-]{22}){2}$/.test(t || '') ? t.split('.').map(p =>
    Array.from(atob(p.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('')).join('.') : '';
  const isPhone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

  root.innerHTML = `<style>
  #page-hlfvoice .hv{max-width:440px;margin:0 auto;padding:20px 14px 40px;text-align:center}
  #page-hlfvoice h1{font-size:22px;margin:0 0 6px}
  #page-hlfvoice .hv-only{display:inline-block;margin:0 0 16px;padding:5px 12px;border-radius:999px;background:#fff4d6;color:#7a5200;font-size:13px;font-weight:700}
  #page-hlfvoice .hv-view{position:relative;aspect-ratio:1;border-radius:22px;overflow:hidden;background:#0e1419;color:#9fb0bd;display:flex;align-items:center;justify-content:center;font-size:56px}
  #page-hlfvoice video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  #page-hlfvoice .hv-frame{position:absolute;inset:16%;border:3px solid #5be6c8;border-radius:18px;pointer-events:none}
  #page-hlfvoice .hv-btn{display:block;box-sizing:border-box;width:100%;margin-top:12px;padding:15px;border:0;border-radius:14px;background:#1f9c8f;color:#fff;font:700 16px inherit;cursor:pointer;text-decoration:none}
  #page-hlfvoice .hv-btn:disabled{opacity:.45;cursor:not-allowed}
  #page-hlfvoice .hv-alt{background:transparent;color:#1f9c8f;border:1px solid #1f9c8f}
  #page-hlfvoice .hv-msg{min-height:20px;margin:10px 0 0;font-size:14px}
  #page-hlfvoice ol{text-align:left;font-size:14px;line-height:1.8;padding-left:20px}
  </style>
  <div class="hv"><h1>🎙️ Helixfast Voice</h1>
  <div class="hv-only">📱 Chỉ khả dụng khi dùng trên điện thoại</div>
  <div class="hv-view">📷<video playsinline muted hidden></video><div class="hv-frame" hidden></div></div>
  <button type="button" class="hv-btn">Cho phép truy cập Camera</button>
  <p class="hv-msg" role="status"></p>
  <button type="button" class="hv-btn hv-alt">Mở lại phiên đã ghép</button>
  <ol><li>Trên máy tính, mở HIS và tạo mã QR Helixfast Voice.</li><li>Bấm nút quét, chọn “Cho phép”.</li><li>Đưa mã QR vào khung, rồi đặt PIN.</li></ol></div>`;

  const $ = s => root.querySelector(s);
  const video = $('video'), btn = $('button'), msg = $('.hv-msg'), frame = $('.hv-frame');
  let stream = null, run = 0;
  let box = null;
  const close = () => { if (box) box.remove(); box = null; };
  function enter(code) {
    close();
    box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:#0e1419;padding-top:env(safe-area-inset-top,0px)';
    const x = document.createElement('button'), f = document.createElement('iframe');
    x.type = 'button'; x.textContent = '‹ Trang chủ BSDHA · Helixfast Voice'; x.onclick = () => { close(); msg.textContent = ''; };
    x.style.cssText = 'border:0;background:#182129;color:#e8eef3;text-align:left;padding:10px 14px;font:600 14px system-ui,sans-serif';
    f.allow = 'microphone'; f.title = 'Helixfast Voice';
    f.style.cssText = 'flex:1;width:100%;border:0';
    f.src = WORKER + '/' + (code ? '#' + code : '');
    box.append(x, f); document.body.appendChild(box);
  }

  function stop() {
    run++;
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null; video.hidden = frame.hidden = true;
    btn.textContent = 'Cho phép truy cập Camera';
  }
  function parse(text) {
    try {
      const u = new URL(text), code = expand(u.hash.slice(1));
      const ours = u.origin === WORKER || (u.origin === 'https://bsdha.github.io' && /^\/hlf-voice\/?$/.test(u.pathname));
      return ours && CODE.test(code) ? code : '';
    } catch (e) { return ''; }
  }
  async function reader() {
    if ('BarcodeDetector' in window) {
      const d = new BarcodeDetector({ formats: ['qr_code'] });
      return async () => ((await d.detect(video))[0] || {}).rawValue;
    }
    if (!window.jsQR) await new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
      s.onload = ok; s.onerror = no; document.head.appendChild(s);
    });
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    return async () => {
      c.width = video.videoWidth; c.height = video.videoHeight;
      if (!c.width) return '';
      g.drawImage(video, 0, 0);
      const r = window.jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
      return r && r.data;
    };
  }
  async function start() {
    stop();
    const mine = run;
    msg.textContent = 'Đang mở camera…';
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } });
      if (mine !== run) return s.getTracks().forEach(t => t.stop());
      stream = s; video.srcObject = s; video.hidden = frame.hidden = false;
      await video.play();
      btn.textContent = 'Tắt camera'; msg.textContent = 'Đưa mã QR vào khung';
      const read = await reader();
      while (mine === run) {
        const text = await read().catch(() => '');
        if (mine !== run) return;
        if (text) {
          const code = parse(text);
          if (code) { stop(); msg.textContent = 'Đã nhận mã, đang vào…'; return enter(code); }
          msg.textContent = 'Đây không phải mã Helixfast Voice';
        }
        await new Promise(r => setTimeout(r, 200));
      }
    } catch (e) {
      stop();
      msg.textContent = e.name === 'NotAllowedError' ? 'Bạn đã chặn camera. Bấm biểu tượng ổ khóa cạnh địa chỉ để cho phép.' : 'Không mở được camera. Hãy mở trang bằng Chrome hoặc Safari.';
    }
  }
  btn.disabled = $('.hv-alt').disabled = !isPhone;
  $('.hv-alt').onclick = () => { stop(); enter(''); };
  btn.onclick = () => (stream ? (stop(), msg.textContent = '') : start());
  window.addEventListener('spa:navigate', e => { if (e.detail.key !== 'hlfvoice') { stop(); close(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

  // Mở từ link trong QR (camera thường / Google Lens)
  const raw = window.__hlfQr, scanned = expand(raw);
  window.__hlfQr = '';
  if (!scanned || !CODE.test(scanned)) return;
  // Quét trong Zalo/Facebook (Android): mở lại đúng trang này bằng trình duyệt ngoài
  if (/Android/i.test(navigator.userAgent) && /Zalo|FBAN|FBAV|Instagram|; wv/i.test(navigator.userAgent)) {
    const out = document.createElement('a');
    out.className = 'hv-btn'; out.textContent = 'Mở bằng trình duyệt ngoài';
    out.href = 'intent://bsdha.github.io/hlf-voice#' + raw + '#Intent;scheme=https;end';
    btn.before(out);
    msg.textContent = 'Nếu không mở được, chọn ⋮ → Mở bằng trình duyệt, rồi quét lại QR mới.';
    return;
  }
  enter(scanned);
})();
