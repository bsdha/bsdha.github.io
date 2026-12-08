// Trang "Medinet AutoFill": đọc phiên bản (@version) và khối ==Changelog== ngay trong
// Medinet.user.js trên GitHub để hiển thị. Mỗi lần đẩy bản mới (có dòng changelog
// dạng "// 14.23 | 2026-12-01 | Mô tả"), trang tự cập nhật, không cần sửa index.html.
(function () {
  const SOURCE_URL = 'https://raw.githubusercontent.com/Guitar72/medinet-autofill/refs/heads/main/Medinet.user.js';
  const badge = document.getElementById('mdnVersionBadge');
  const box = document.getElementById('mdnChangelogBox');
  if (!badge && !box) return;

  function esc(str) {
    return String(str || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  function parseChangelog(text) {
    const lines = text.split(/\r?\n/);
    const start = lines.findIndex((l) => /==Changelog==/i.test(l));
    if (start < 0) return [];
    const out = [];
    for (let i = start + 1; i < lines.length; i++) {
      const m = lines[i].match(/^\/\/\s*([0-9][0-9.]*)\s*\|\s*([^|]*)\|\s*(.*)$/);
      if (!m) { if (out.length) break; else continue; }
      out.push({ version: m[1], date: m[2].trim(), desc: m[3].trim() });
    }
    return out;
  }

  fetch(SOURCE_URL + '?v=' + Date.now())
    .then((res) => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.text(); })
    .then((text) => {
      const vm = text.match(/@version\s+([^\s]+)/);
      if (badge) badge.textContent = vm ? ('🏷️ Phiên bản ' + vm[1]) : '🏷️ Chưa rõ phiên bản';
      if (!box) return;
      const entries = parseChangelog(text);
      if (!entries.length) { box.innerHTML = '<div class="hlx-cl-error">Chưa có dữ liệu nhật ký cập nhật.</div>'; return; }
      box.innerHTML = entries.map((e, i) => (
        '<div class="hlx-cl-item"><div class="hlx-cl-top">'
        + '<span class="hlx-cl-ver">v' + esc(e.version) + '</span>'
        + (e.date ? '<span class="hlx-cl-date">' + esc(e.date) + '</span>' : '')
        + (i === 0 ? '<span class="hlx-cl-latest">Mới nhất</span>' : '')
        + '</div>' + (e.desc ? '<p class="hlx-cl-desc">' + esc(e.desc) + '</p>' : '') + '</div>'
      )).join('');
    })
    .catch(() => {
      if (badge) badge.textContent = '🏷️ Không tải được phiên bản';
      if (box) box.innerHTML = '<div class="hlx-cl-error">Không tải được nhật ký cập nhật, vui lòng thử lại sau.</div>';
    });
})();
