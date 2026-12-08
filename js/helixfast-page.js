// Trang "Tiện ích Helixfast": TOÀN BỘ nội dung + CSS của trang nằm trong file này
// (index.html chỉ giữ khung rỗng <div class="page" id="page-helix">).
// Sửa chữ / thêm tính năng: sửa HELIX_HTML bên dưới. Sửa giao diện: sửa HELIX_CSS.
// Phần cuối file đọc @version + ChangeLog từ helix/helixfast.user.js để hiển thị.
(function () {
  const root = document.getElementById('page-helix');
  if (root && !root.querySelector('.hlx-wrap')) {
    const st = document.createElement('style');
    st.id = 'helix-page-css';
    st.textContent = `
    #page-helix .hlx-wrap{ max-width:780px; margin:0 auto; padding:28px 16px 60px; }
    #page-helix .hlx-hero{ background:linear-gradient(135deg,#0c6b60,#1f9c8f 55%,#5be6c8); border-radius:18px; padding:32px 30px 30px; color:#eafffb; box-shadow:0 10px 28px -12px rgba(12,107,96,.45); position:relative; overflow:hidden; min-height:220px; display:flex; flex-direction:column; justify-content:space-between; gap:18px; }
    #page-helix .hlx-hero::after{ content:"🧬"; position:absolute; right:-6px; bottom:-22px; font-size:120px; opacity:.13; transform:rotate(-8deg); pointer-events:none; }
    #page-helix .hlx-hero-top{ display:flex; align-items:flex-start; justify-content:space-between; gap:14px; flex-wrap:wrap; position:relative; }
    #page-helix .hlx-hero-heading{ display:flex; align-items:center; gap:14px; }
    #page-helix .hlx-icon{ font-size:28px; background:rgba(255,255,255,.16); width:52px; height:52px; border-radius:14px; display:flex; align-items:center; justify-content:center; flex-shrink:0; }
    #page-helix .hlx-hero h1{ margin:0; font-size:22px; font-weight:800; color:#fff; letter-spacing:.2px; }
    #page-helix .hlx-hero .hlx-sub{ display:inline-block; margin:8px 0 0; font-size:12px; line-height:1.5; color:#d7fff6; background:rgba(0,0,0,.14); border:1px solid rgba(255,255,255,.18); border-radius:9px; padding:5px 10px; max-width:520px; }
    #page-helix .hlx-badge{ display:inline-flex; align-items:center; gap:5px; background:rgba(255,255,255,.18); border:1px solid rgba(255,255,255,.35); color:#fff; font-size:11.5px; font-weight:700; padding:5px 12px; border-radius:999px; backdrop-filter:blur(2px); flex-shrink:0; }
    #page-helix .hlx-hero-desc{ margin:0; font-size:14px; line-height:1.7; color:#eafffb; max-width:600px; position:relative; }
    #page-helix .hlx-cta-row{ display:flex; align-items:center; gap:10px; flex-wrap:wrap; position:relative; }
    #page-helix .hlx-btn{ display:inline-flex; align-items:center; gap:7px; font-size:14px; font-weight:700; padding:11px 18px; border-radius:11px; border:none; cursor:pointer; text-decoration:none; }
    #page-helix .hlx-btn-primary{ background:#fff; color:#0c6b60; box-shadow:0 6px 16px -6px rgba(0,0,0,.35); }
    #page-helix .hlx-btn-primary:hover{ background:#eafffb; }
    #page-helix .hlx-btn-ghost{ background:rgba(255,255,255,.12); color:#fff; border:1px solid rgba(255,255,255,.4); }
    #page-helix .hlx-btn-ghost:hover{ background:rgba(255,255,255,.22); }

    #page-helix .hlx-section{ margin-top:26px; }
    #page-helix .hlx-section h2{ font-size:15.5px; margin:0 0 12px; display:flex; align-items:center; gap:8px; }
    #page-helix .hlx-gtitle{ margin:22px 0 4px; font-size:15px; font-weight:800; color:var(--green); }
    #page-helix .hlx-gtitle:first-of-type{ margin-top:6px; }
    #page-helix .hlx-gsub{ margin:0 0 8px; font-size:12px; color:var(--muted); }
    #page-helix .hlx-gtitle + .hlx-grid, #page-helix .hlx-gsub + .hlx-grid{ margin-top:8px; }
    #page-helix .hlx-grid{ display:grid; grid-template-columns:repeat(2,1fr); gap:10px; }
    @media (max-width:560px){ #page-helix .hlx-grid{ grid-template-columns:1fr; } }
    #page-helix .hlx-feat{ background:var(--surface); border:1px solid var(--green-border); border-radius:12px; padding:12px 13px; }
    #page-helix .hlx-feat b{ display:flex; align-items:center; gap:7px; font-size:13px; color:var(--text); }
    #page-helix .hlx-feat p{ margin:5px 0 0; font-size:12px; color:var(--muted); line-height:1.5; }

    #page-helix .hlx-steps{ counter-reset:hlxstep; list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:10px; }
    #page-helix .hlx-steps li{ counter-increment:hlxstep; position:relative; padding:12px 14px 12px 44px; background:var(--surface-2); border-radius:12px; font-size:13px; line-height:1.55; }
    #page-helix .hlx-steps li::before{ content:counter(hlxstep); position:absolute; left:12px; top:12px; width:22px; height:22px; border-radius:50%; background:var(--green); color:#fff; font-size:12px; font-weight:700; display:flex; align-items:center; justify-content:center; }
    #page-helix .hlx-steps li code{ background:#fff; border:1px solid var(--border); border-radius:6px; padding:1px 6px; font-size:11.5px; }
    #page-helix .hlx-note{ margin-top:10px; font-size:12px; color:var(--muted); background:var(--amber-light); border:1px solid #ecd9a6; padding:9px 12px; border-radius:10px; }

    #page-helix .hlx-changelog{ background:var(--surface); border:1px solid var(--border); border-radius:14px; padding:6px 16px; }
    #page-helix .hlx-cl-item{ padding:12px 0; border-bottom:1px dashed var(--surface-2); }
    #page-helix .hlx-cl-item:last-child{ border-bottom:none; }
    #page-helix .hlx-cl-top{ display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
    #page-helix .hlx-cl-ver{ font-weight:800; font-size:13px; color:var(--green); }
    #page-helix .hlx-cl-date{ font-size:11.5px; color:var(--muted); }
    #page-helix .hlx-cl-latest{ font-size:10px; font-weight:700; background:var(--green); color:#fff; padding:1px 7px; border-radius:999px; }
    #page-helix .hlx-cl-desc{ margin:5px 0 0; font-size:12.5px; color:var(--muted); line-height:1.55; }
    #page-helix .hlx-cl-loading, #page-helix .hlx-cl-error{ font-size:12.5px; color:var(--muted); padding:14px 0; }
  `;
    document.head.appendChild(st);
    root.innerHTML = `
    <div class="hlx-wrap">
      <div class="hlx-hero">
        <div class="hlx-hero-top">
          <div class="hlx-hero-heading">
            <div class="hlx-icon">🧬</div>
            <div>
              <h1>Tiện ích Helixfast</h1>
              <span class="hlx-sub">⚠️ Chỉ dùng cho Helix tại his.benhvienbinhduong.org.vn — BVĐK Bình Dương CS2</span>
            </div>
          </div>
          <span class="hlx-badge" id="hlxVersionBadge">⏳ Đang tải phiên bản…</span>
        </div>
        <p class="hlx-hero-desc">Cài một lần, dùng mãi: tiện ích giúp thao tác khám bệnh trên Helix nhanh, gọn hơn — bớt vài cú click, vài giây chờ mỗi lượt khám, để dồn thời gian cho bệnh nhân nhiều hơn là cho bàn phím.</p>
        <div class="hlx-cta-row">
          <a href="https://raw.githubusercontent.com/bsdha/bsdha.github.io/refs/heads/main/helix/helixfast.user.js" id="hlxDownloadBtn" class="hlx-btn hlx-btn-primary" target="_blank" rel="noopener">⬇️ Cài đặt tiện ích</a>
        </div>
      </div>

      <div class="hlx-section">
        <h2>✨ Tính năng đầy đủ của Helixfast</h2>
        <h3 class="hlx-gtitle">🩺 Khám bệnh ngoại trú</h3>
        <div class="hlx-grid">
          <div class="hlx-feat"><b>▶️ Tự bắt đầu khám &amp; focus ô triệu chứng</b><p>Bấm đúp dòng bệnh nhân là tự bấm "Bắt đầu khám"; ô Lý do khám tự focus, điền sẵn "Tái khám" và bôi đen khi còn trống.</p></div>
          <div class="hlx-feat"><b>🔁 Đồng bộ Triệu chứng ↔ Diễn biến</b><p>Gõ 1 lần ở ô Triệu chứng, ô Diễn biến bệnh tự điền theo — khỏi gõ hai lần cùng một nội dung.</p></div>
          <div class="hlx-feat"><b>⏎ Enter mở ngay ô tìm ICD</b><p>Gõ xong triệu chứng, nhấn Enter là con trỏ nhảy thẳng vào ô tìm ICD-10; ở các ô ICD, Enter nhảy sang ô kế tiếp thay cho Tab.</p></div>
          <div class="hlx-feat"><b>🔎 Ô tìm ICD-10 rộng, cảnh báo trùng mã</b><p>Khung tìm mã hiển thị rộng, dễ đọc; tự cảnh báo khi lỡ chọn trùng mã bệnh trong cùng lượt khám.</p></div>
          <div class="hlx-feat"><b>🩺 Kiểm tra đủ sinh hiệu</b><p>Nhắc nếu thiếu sinh hiệu trước khi bắt đầu khám, tránh phải quay lại bổ sung.</p></div>
          <div class="hlx-feat"><b>⚡ Chọn nhanh Toàn thân, Các bộ phận, CLS, Hướng điều trị</b><p>Hộp chọn nhanh các mục thường dùng; Tiền sử bản thân có nút chọn nhanh bệnh lý nền (đồng bộ với gõ tay) và chế độ tự điền theo mã ICD.</p></div>
          <div class="hlx-feat"><b>🧾 Tự điền Chẩn đoán ra viện / ICD</b><p>Tự điền Chẩn đoán ra viện và mã ICD từ Chẩn đoán ban đầu; có bảng quy tắc "Đổi tên ICD mặc định" để tự thay tên ICD theo ý khoa.</p></div>
          <div class="hlx-feat"><b>🩺 Tạo bệnh sử nâng cao</b><p>Popup cạnh ô Triệu chứng với thư viện lý do vào viện có sẵn, chọn nhanh các trường khai thác rồi chèn thẳng câu bệnh sử vào ô.</p></div>
          <div class="hlx-feat"><b>📝 Popup Bệnh án ngoại trú tự điền</b><p>Mở popup Bệnh án ngoại trú là tự lấy Toàn thân, Các bộ phận, Quá trình bệnh lý, Tóm tắt CLS, Phương pháp &amp; Hướng điều trị, ngày khám, Nơi giới thiệu và chọn mã ICD theo tab Khám bệnh.</p></div>
          <div class="hlx-feat"><b>🔠 Tự viết hoa chữ đầu dòng</b><p>Tự viết hoa chữ cái đầu dòng khi gõ ở các ô văn bản.</p></div>
          <div class="hlx-feat"><b>👆 Tooltip nội dung bị cắt chữ</b><p>Di chuột vào ô đang hiện "..." do quá dài, tự hiện tooltip đầy đủ nội dung.</p></div>
        </div>
        <h3 class="hlx-gtitle">🛏️ Nội trú &amp; Cấp cứu</h3>
        <div class="hlx-grid">
          <div class="hlx-feat"><b>🔁 Đồng bộ triệu chứng ↔ Toàn thân / Bộ phận</b><p>Nội dung triệu chứng tự đồng bộ sang Toàn thân và Các bộ phận, khỏi nhập lại.</p></div>
          <div class="hlx-feat"><b>📘 Tab Bệnh án tự điền</b><p>Tự chọn Trực tiếp vào / Nơi giới thiệu; tự điền Vào ngày thứ, Quá trình bệnh lý, Bản thân, Gia đình, Toàn thân, các cơ quan, CLS cần làm; điền sẵn Hướng dẫn điều trị và Hướng điều trị tiếp theo.</p></div>
          <div class="hlx-feat"><b>✨ Tóm tắt bệnh án &amp; trích xuất xét nghiệm</b><p>Nút ✨ Tạo tóm tắt bệnh án và ⤓ Trích xuất kết quả xét nghiệm; tự cộng Số tờ "Toàn bộ hồ sơ".</p></div>
          <div class="hlx-feat"><b>🧮 Tự điền mục VI từ mã ICD mục II</b><p>"Chẩn đoán khi vào khoa điều trị": tự điền Bệnh chính / Bệnh kèm theo từ mã ICD đã nhập ở mục CHẨN ĐOÁN (chỉ khi ô còn trống).</p></div>
          <div class="hlx-feat"><b>🏥 Xuất viện: chọn nhanh Phương pháp điều trị</b><p>Hàng nút Nội khoa, Ngoại khoa, Xạ trị, Hoá trị, Xạ trị + Nội khoa; ô trống thì tự điền sẵn "Nội khoa".</p></div>
          <div class="hlx-feat"><b>⚑ Nút chọn nhanh Tiên lượng &amp; tình trạng ra viện</b><p>Chọn nhanh Tiên lượng, Phương pháp điều trị, Tình trạng người bệnh ra viện trong tab Bệnh án.</p></div>
        </div>
        <h3 class="hlx-gtitle">💊 Kê đơn thuốc</h3>
        <div class="hlx-grid">
          <div class="hlx-feat"><b>💊 Tự chọn thuốc đầu danh sách</b><p>Ở khung nhà thuốc, tự chọn sẵn dòng thuốc đầu tiên; mũi tên ↑ ở dòng đầu sẽ nhảy vòng xuống dòng cuối.</p></div>
          <div class="hlx-feat"><b>🕒 Liều dùng tự động</b><p>Tự điền Sáng/Trưa/Chiều/Tối theo bảng quy tắc riêng của bạn, Tổng S.Lg tự tính, hỗ trợ thuốc "Bỏ phần dư".</p></div>
          <div class="hlx-feat"><b>💧 Cách dùng tự động</b><p>Tự chọn Đ.Dùng theo từ khoá tên thuốc khi Enter chọn thuốc; ghi chú tự sinh cách dùng kèm " - Dùng trong x ngày".</p></div>
          <div class="hlx-feat"><b>📅 Cột Số ngày &amp; ngày Tái khám</b><p>Thêm cột Số ngày trong bảng đơn (Tổng S.Lg ÷ liều mỗi ngày); ngày Tái khám tự theo số ngày lớn nhất.</p></div>
          <div class="hlx-feat"><b>↕️ Sắp xếp thứ tự thuốc</b><p>Sắp xếp lại thứ tự thuốc trong đơn ngay trên giao diện.</p></div>
          <div class="hlx-feat"><b>🖱️ Tự bấm "Nạp" &amp; điều hướng Tab/Enter</b><p>Chuyển ô mượt hơn bằng Tab/Enter theo đúng thứ tự, tự bấm nút "Nạp" giúp bạn.</p></div>
          <div class="hlx-feat"><b>⚠️ Kiểm tra tương tác thuốc</b><p>Rà soát tương tác giữa các thuốc trong đơn, có tra cứu online miễn phí (RxNorm + openFDA) và quét danh mục thuốc bệnh viện.</p></div>
          <div class="hlx-feat"><b>📝 Nút xử lý nhanh ô y lệnh / điều trị</b><p>Thêm nút tiện lợi ngay trong ô y lệnh, đỡ gõ lặp; chống mất Ghi chú (cách dùng) khi in toa.</p></div>
        </div>
        <h3 class="hlx-gtitle">🖨️ In ấn &amp; hoàn thành khám</h3>
        <div class="hlx-grid">
          <div class="hlx-feat"><b>🖨️ Nút "In nhanh BK toa về"</b><p>Thêm nút cố định cạnh "Lưu lại": bấm 1 lần là tự "Hoàn thành khám" → "Đồng ý" → chạy tiếp luồng Lưu lại / In / Thoát.</p></div>
          <div class="hlx-feat"><b>🧾 Bảng kê in nhanh hơn</b><p>Tự bấm "Nạp", Enter thay Tab; khi hoàn thành khám tự Lưu lại → In → Thoát.</p></div>
          <div class="hlx-feat"><b>📄 In bộ bệnh án ngoại trú</b><p>Gọi lại đúng các lệnh in của HIS, tải các PDF và gộp thành 1 file; có nút "In bệnh án" ngay trên từng dòng danh sách bệnh nhân.</p></div>
          <div class="hlx-feat"><b>🏷️ Đánh dấu BANT trên bảng kê</b><p>Với bệnh nhân có mã ICD thuộc danh sách làm bệnh án ngoại trú, tự dán chữ "BANT" vào bảng kê do HIS in.</p></div>
        </div>
        <h3 class="hlx-gtitle">📋 Danh sách bệnh nhân &amp; thao tác chung</h3>
        <div class="hlx-grid">
          <div class="hlx-feat"><b>✅ Tự tích "Đã hoàn thành"</b><p>Vào danh sách thăm khám ngoại trú, checkbox "Đã hoàn thành" tự được tích sẵn.</p></div>
          <div class="hlx-feat"><b>📄 Tự chọn 100 dòng/trang</b><p>Danh sách bệnh nhân tự hiển thị 100 bản ghi mỗi trang, đỡ phải phân trang.</p></div>
          <div class="hlx-feat"><b>🏠 Chọn phòng nhanh &amp; ghim phòng</b><p>Chọn nhanh phòng khám, ghim phòng mặc định, tự bấm Tìm kiếm khi đổi phòng.</p></div>
          <div class="hlx-feat"><b>⟳ Nút Làm mới sau ô Họ tên</b><p>Bấm là xoá Họ tên rồi tự bấm Tìm kiếm; mã lượt khám đứng đầu tên được gom vào tooltip cho gọn.</p></div>
          <div class="hlx-feat"><b>↔️ Kéo chỉnh độ rộng cột kiểu Excel</b><p>Kéo ranh giới cột để chỉnh độ rộng, nhấp đúp để tự vừa nội dung.</p></div>
          <div class="hlx-feat"><b>🧰 Tiện ích chung</b><p>Cuộn lên đầu, con trỏ tay, nút in và các thao tác nhỏ giúp bớt click.</p></div>
        </div>
        <h3 class="hlx-gtitle">⚡ Menu chuột phải Helixfast</h3>
        <p class="hlx-gsub">Bấm chuột phải vào nút Helixfast trên Helix để mở menu này.</p>
        <div class="hlx-grid">
          <div class="hlx-feat"><b>📊 Thống kê số liệu KCB</b><p>Đếm lượt khám theo phòng/khoa, tính số liệu giao ban, in báo cáo và điền vào Google Sheet; nhắc đẩy số liệu lúc 7h00 và 7h30 (ở trang Cấp cứu / Nội trú).</p></div>
          <div class="hlx-feat"><b>📝 DS làm bệnh án ngoại trú</b><p>Danh sách bệnh nhân cần làm bệnh án ngoại trú theo mã ICD và từ khoá dịch vụ bạn cấu hình; điền "Đã xử lý" và "Tóm tắt CLS" rồi lưu.</p></div>
          <div class="hlx-feat"><b>🏷️ Liều dùng, Cách dùng, Đổi tên ICD</b><p>Ba bảng quy tắc riêng của bạn, chỉnh trực tiếp ngay trong menu.</p></div>
          <div class="hlx-feat"><b>🧩 Chức năng của công cụ</b><p>Xem toàn bộ chức năng đang bật ở trang hiện tại; cùng với Cài đặt để bật/tắt Helixfast.</p></div>
        </div>
        <h3 class="hlx-gtitle">☁️ Quản trị, bản quyền &amp; cập nhật</h3>
        <div class="hlx-grid">
          <div class="hlx-feat"><b>☁️ Đồng bộ đám mây</b><p>Liều dùng tự động, Cách dùng, Đổi tên ICD và cấu hình làm bệnh án ngoại trú đồng bộ giữa các máy theo tài khoản Helix đang đăng nhập.</p></div>
          <div class="hlx-feat"><b>🎚️ Cơ bản / Nâng cao theo từng chức năng</b><p>Admin chọn chức năng nào thuộc nhóm Cơ bản hay Nâng cao theo từng trang (Khám bệnh, Nội trú, Cấp cứu, trang khác).</p></div>
          <div class="hlx-feat"><b>🔑 Bản quyền</b><p>Kích hoạt bản quyền trong menu chuột phải; chưa kích hoạt thì chỉ mục "Bản quyền" dùng được.</p></div>
          <div class="hlx-feat"><b>⟳ Tự cập nhật</b><p>Tampermonkey tự kiểm tra bản mới; menu "Cập nhật" báo khi có phiên bản mới.</p></div>
        </div>
      </div>

      <div class="hlx-section">
        <h2>⚙️ Cách cài đặt</h2>
        <ol class="hlx-steps">
          <li><b>Cài extension Tampermonkey</b> cho trình duyệt đang dùng (Chrome, Edge, Cốc Cốc, Firefox…) từ kho tiện ích chính thức của trình duyệt, nếu máy chưa có.</li>
          <li><b>Bật cài đặt trong Tampermonkey trước khi cài script:</b> mở <b>Tampermonkey → Dashboard (Bảng điều khiển) → Settings (Cài đặt)</b>, ở mục <b>General</b> đặt <b>Config mode</b> là <code>Beginner</code> (hoặc <code>Advanced</code>), rồi sang tab <b>Security</b> bật/tắt theo mặc định khuyến nghị của Tampermonkey — không cần chỉnh gì thêm vì tiện ích được tải từ GitHub, vốn đã nằm trong danh sách nguồn được Tampermonkey tin cậy sẵn.</li>
          <li><b>Bấm nút "Cài đặt tiện ích"</b> phía trên — Tampermonkey sẽ tự mở tab cài đặt, hiển thị nội dung script, chỉ cần bấm <b>Install</b> (Cài đặt) là xong.</li>
          <li><b>Trình duyệt nào đã cài sẵn Tampermonkey và đã cài tiện ích này rồi</b> thì lần sau chỉ cần bấm lại đúng link này là hệ thống nhận ra bản đã có, không cài lại — và Tampermonkey sẽ tự kiểm tra, báo khi có bản mới.</li>
        </ol>
        <div class="hlx-note">💡 Tiện ích chỉ chạy trên đúng địa chỉ phần mềm Helix (<a href="https://his.benhvienbinhduong.org.vn/" target="_blank" rel="noopener">his.benhvienbinhduong.org.vn</a>) và thao tác trực tiếp trên giao diện đang mở. Chỉ có hai việc kết nối ra ngoài: đồng bộ các bảng quy tắc của bạn lên máy chủ Cloudflare của nhóm, và tra cứu tương tác thuốc online (RxNorm, openFDA) khi bạn bật tính năng đó.</div>
      </div>

      <div class="hlx-section">
        <h2>🕓 Nhật ký cập nhật (Changelog)</h2>
        <div class="hlx-changelog" id="hlxChangelogBox">
          <div class="hlx-cl-loading">Đang tải nhật ký cập nhật…</div>
        </div>
      </div>
    </div>
`;
  }
})();

// Trang "Tiện ích Helix": đọc trực tiếp phiên bản (@version) và khối ChangeLog
// nhúng ngay trong file helix/helixfast.user.js để hiển thị lên trang.
// => Mỗi lần upload bản helixfast.user.js mới (có cập nhật số version + thêm
//    dòng ChangeLog), trang này TỰ ĐỘNG nhận diện, không cần sửa index.html.
(function () {
  const SOURCE_PATH = '/helix/helixfast.user.js';

  const versionBadge = document.getElementById('hlxVersionBadge');
  const sourceBtn = document.getElementById('hlxSourceBtn');
  const changelogBox = document.getElementById('hlxChangelogBox');

  if (!versionBadge && !changelogBox) return;

  if (sourceBtn) {
    sourceBtn.href = SOURCE_PATH;
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"]/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
    }[c]));
  }

  function parseVersion(text) {
    const m = text.match(/@version\s+([^\s\r\n]+)/);
    return m ? m[1] : null;
  }

  // Khối ChangeLog dạng:
  // /* ==ChangeLog==
  // 1.5 | 2026-09-14 | Mô tả...
  // 1.4 |  | Mô tả...
  // ==/ChangeLog== */
  function parseChangelog(text) {
    const block = text.match(/==ChangeLog==([\s\S]*?)==\/ChangeLog==/);
    if (!block) return [];
    return block[1]
      .split(/\r?\n/)
      .map((line) => line.replace(/^\*+\s*/, '').trim())
      .filter((line) => line && line.indexOf('|') !== -1)
      .map((line) => {
        const parts = line.split('|').map((p) => p.trim());
        return { version: parts[0] || '', date: parts[1] || '', desc: parts.slice(2).join('|').trim() };
      })
      .filter((entry) => entry.version);
  }

  fetch(SOURCE_PATH + '?v=' + Date.now())
    .then((res) => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.text();
    })
    .then((text) => {
      const version = parseVersion(text);
      const entries = parseChangelog(text);

      if (versionBadge) {
        versionBadge.textContent = version ? ('🏷️ Phiên bản ' + version) : '🏷️ Chưa rõ phiên bản';
      }

      if (changelogBox) {
        if (!entries.length) {
          changelogBox.innerHTML = '<div class="hlx-cl-error">Chưa có dữ liệu nhật ký cập nhật.</div>';
          return;
        }
        changelogBox.innerHTML = entries.map((e, i) => (
          '<div class="hlx-cl-item">'
            + '<div class="hlx-cl-top">'
              + '<span class="hlx-cl-ver">v' + escapeHtml(e.version) + '</span>'
              + (e.date ? '<span class="hlx-cl-date">' + escapeHtml(e.date) + '</span>' : '')
              + (i === 0 ? '<span class="hlx-cl-latest">Mới nhất</span>' : '')
            + '</div>'
            + (e.desc ? '<p class="hlx-cl-desc">' + escapeHtml(e.desc) + '</p>' : '')
          + '</div>'
        )).join('');
      }
    })
    .catch(() => {
      if (versionBadge) versionBadge.textContent = '🏷️ Không tải được phiên bản';
      if (changelogBox) changelogBox.innerHTML = '<div class="hlx-cl-error">Không tải được nhật ký cập nhật, vui lòng thử lại sau.</div>';
    });
})();
