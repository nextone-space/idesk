# ROADMAP — đề xuất tính năng mới

Đề xuất, chưa cam kết. Mỗi mục ghi **giá trị** (vì sao nên làm), **cách làm** (gắn với code hiện có) và **cỡ**
(S ≤ 1 ngày, M vài ngày, L ≥ 1 tuần). Ràng buộc nền tảng của dự án được giữ nguyên: **không backend**, dữ liệu ở
trình duyệt, API key của người dùng, 2 ngôn ngữ (vi/en), có snapshot e2e.

## Nguyên tắc chọn ưu tiên

1. **Bảo vệ dữ liệu trước** — mọi thứ nằm ở `localStorage`/IndexedDB nên mất là mất hết; làm trước những gì giảm rủi ro này.
2. **Tận dụng trợ lý** — điểm khác biệt của app là trợ lý chạy trên chính dữ liệu của người dùng; mở rộng "tay chân" của nó trước khi thêm màn hình mới.
3. **Giữ đơn giản** — mỗi tính năng phải dùng được mà không cần cấu hình; không thêm phụ thuộc nặng khi chưa cần.

---

## P0 — Nền tảng và an toàn dữ liệu

### 1. Sao lưu tự động và nhắc sao lưu — M
- **Giá trị:** xoá dữ liệu trình duyệt là mất toàn bộ (README đã cảnh báo). Hiện chỉ có xuất thủ công.
- **Cách làm:** nhắc xuất khi đã quá N ngày hoặc sau N thay đổi; dùng File System Access API (`showSaveFilePicker`) để
  ghi đè một file cố định khi trình duyệt hỗ trợ, fallback về tải file. Mở rộng `src/local/backup.ts`, `DataPanel.tsx`.
- Gộp cả bản vẽ (IndexedDB `simple-desk.draw`) vào file sao lưu — hiện bản vẽ chưa nằm trong JSON xuất.

### 2. Cấu trúc lưu trữ bền hơn — M
- `navigator.storage.persist()` để trình duyệt không tự dọn dữ liệu; hiện cảnh báo khi dung lượng gần giới hạn
  (đã có hiển thị dung lượng, thêm ngưỡng cảnh báo).
- Cân nhắc chuyển `simple-desk.db` từ `localStorage` sang IndexedDB (không đồng bộ, hạn mức lớn hơn nhiều, hội thoại dài
  không còn đe doạ hạn mức ~5 MB). Cần migration có phiên bản trong `db.ts` và test.

### 3. PWA / dùng offline — S
- Thêm manifest + service worker (vite-plugin-pwa hoặc tay) để cài như app, mở khi mất mạng (chỉ trợ lý cần mạng).
- Có sẵn bố cục mobile nên giá trị cao so với công sức. Lưu ý precache font Excalidraw (~14 MB): cache theo nhu cầu.

### 4. Hoàn tác toàn cục — M
- Ngăn xếp undo cho thao tác trên việc/ghi chú (xoá, đổi trạng thái, sửa hàng loạt do trợ lý). Toast "Đã xoá — Hoàn tác" là đủ
  cho bản đầu. Đặc biệt quan trọng khi trợ lý có quyền sửa nhiều việc một lúc.

---

## P1 — Năng suất cốt lõi

### 5. Việc lặp lại — M
- Quy tắc lặp (hằng ngày/tuần/tháng, "thứ 2 hàng tuần", "sau N ngày kể từ khi xong"); khi hoàn thành sinh việc kế tiếp.
- Mở rộng kiểu `Task` trong `types.ts`, logic ngày ở `src/shared/dates.js` + `local/due.ts`; trợ lý hiểu "nhắc mình tưới cây mỗi sáng thứ 2".

### 6. Việc con, checklist và phụ thuộc — M
- Checklist trong việc (tiến độ x/y trên thẻ); tuỳ chọn "bị chặn bởi" việc khác.
- Trợ lý có thể "tách việc này thành các bước nhỏ".

### 7. Thông báo nhắc hạn — M
- Web Notifications + `setTimeout`/service worker (kết hợp #3) báo việc đến hạn, kết thúc phiên Focus.
- Giới hạn của web: chỉ chạy tin cậy khi tab/PWA còn sống; nói rõ trong UI. Âm báo hết phiên Pomodoro là bản S đi trước.

### 8. Lịch / xem theo tuần — M
- Một chế độ mới (hoặc widget trong mode B) hiển thị việc theo ngày/tuần, kéo thả để đổi hạn.
- Xuất `.ics` (S) để xem hạn việc trong Google Calendar/Outlook; nhập `.ics` để tạo việc.

### 9. Thống kê Focus và thói quen — S/M
- Biểu đồ số phiên/ngày, tổng giờ theo nhãn hoặc theo việc, chuỗi ngày liên tiếp. Dữ liệu focus đã có trong `db`.
- Báo cáo tuần ngắn do trợ lý viết ("tuần này bạn xong 12 việc, nhiều nhất ở nhãn …").

### 10. Ghi chú tốt hơn — M
- Markdown (xem + sửa), liên kết hai chiều `[[ghi chú]]`, ghim, kèm ảnh (lưu IndexedDB như bản vẽ).
- Tìm kiếm toàn văn có xếp hạng, lọc theo nhãn/loại/khoảng ngày, lưu bộ lọc (mở rộng `Search.tsx`).

---

## P2 — Trợ lý

### 11. Cho trợ lý thêm quyền (có kiểm soát) — M · *xoá có xác nhận + hoàn tác: đã làm; thao tác hàng loạt: chưa*
- Hiện không xoá được gì. Thêm **xoá/lưu trữ có xác nhận** (hiện danh sách thay đổi, người dùng bấm *Áp dụng*), kết hợp #4 để hoàn tác.
- Thao tác hàng loạt: "gán nhãn *mua sắm* cho các việc có chữ 'mua'", "dời mọi việc quá hạn sang thứ 6".

### 12. Tóm tắt và lập kế hoạch ngày — S
- Nút "Kế hoạch hôm nay": trợ lý đề xuất thứ tự việc theo hạn, ước lượng thời gian, số phiên Focus; áp dụng thành danh sách.
- Tóm tắt buổi sáng/tối dựa trên việc quá hạn và ghi chú gần đây.

### 13. Ước lượng chi phí và giới hạn — S
- Hiện số token/chi phí mỗi lượt (đã lưu raw trace tuỳ chọn → đọc từ đó), tổng theo ngày, ngưỡng cảnh báo.
- Tuỳ chọn mức "ngữ cảnh gửi đi" (ít/vừa/nhiều) để người dùng kiểm soát dữ liệu rời máy.

### 14. Mô hình cục bộ — M
- Hỗ trợ endpoint tương thích OpenAI (Ollama, LM Studio) cùng `llm.ts`: dữ liệu không rời máy, không cần key.
  Cần xử lý CORS và ghi rõ trong Cài đặt.

### 15. Mở rộng giọng nói — M
- Hiện dùng Web Speech API (chất lượng khác nhau theo trình duyệt). Tuỳ chọn gửi âm thanh tới dịch vụ phiên âm khi có key;
  lệnh thoại rảnh tay ("thêm việc …") ở chế độ Focus.

---

## P2 — Bảng vẽ

### 16. Xuất bản vẽ và đính vào ghi chú — S/M · *xuất PNG/SVG/.excalidraw và mẫu: đã làm; đính vào ghi chú: chưa*
- Xuất PNG/SVG/`.excalidraw` từ danh sách bản vẽ.
- Mẫu có sẵn (sơ đồ luồng, kanban, bản đồ tư duy) để trợ lý bắt đầu nhanh hơn thư viện hình mẫu đang bị ẩn.
- Chèn bản vẽ như một thẻ trong ghi chú hoặc việc

### 17. Trợ lý vẽ nâng cao — M · *đã làm (nhìn ảnh bản vẽ có công tắc, mẫu cho trợ lý, đổi qua lại sơ đồ ↔ việc)*
- Cho trợ lý *nhìn* bản vẽ (gửi ảnh chụp khung hình) để sửa bố cục, căn lề, giải thích sơ đồ; hiện chỉ nhận mô tả văn bản.
- Chuyển ghi chú/danh sách việc thành sơ đồ và ngược lại ("biến sơ đồ này thành các việc").

### 18. Cộng tác khi không có server — L
- Chia sẻ bản vẽ/danh sách bằng link dữ liệu nén trong hash (chỉ đọc), hoặc WebRTC P2P cho đồng bộ hai thiết bị.
  Rủi ro cao, chỉ làm sau khi #1 và #2 ổn.

---

## P3 — Đồng bộ và mở rộng

### 19. Đồng bộ giữa thiết bị không cần server của mình — L
- Tuỳ chọn tự chọn: ghi file sao lưu vào thư mục đồng bộ (Dropbox/OneDrive/Drive) qua File System Access API, hoặc WebDAV.
  Xung đột giải theo từng bản ghi (`updatedAt`) — đã có logic gộp ở bản vẽ để tái dùng.
- Nếu đi đường mã hoá: mã hoá phía client trước khi đẩy; **không** lưu API key vào dữ liệu đồng bộ.

### 20. Mã hoá API key — S/M
- Hiện lưu **không mã hoá**. Cho phép đặt mật khẩu cục bộ (WebCrypto PBKDF2 + AES-GCM), hỏi một lần mỗi phiên.
  Không phải bảo mật tuyệt đối (XSS cùng origin vẫn lấy được sau khi mở khoá) nhưng chặn đọc lén từ đĩa/người dùng chung máy.

### 21. Nhập từ nguồn khác — S/M
- Nhập CSV/JSON từ Todoist, Google Tasks, Notion; nhập bookmark HTML thành lối tắt; nhập `.ics`.
- Nhập file sao lưu của idesk bản có server (README nói hiện chưa được).

### 22. Thêm ngôn ngữ và trợ năng — S mỗi mục
- Thêm ngôn ngữ theo hướng dẫn trong README; bản dịch tiếng Việt cho menu Excalidraw khi thư viện đủ.
- Rà soát WCAG (tương phản, phím tắt, focus) — đã có `focusTrap`, `ShortcutsHelp`; thêm chế độ tương phản cao và cỡ chữ.

### 23. Tiện ích mở rộng trình duyệt / thêm nhanh từ trang — M
- Bookmarklet hoặc extension: gửi tab hiện tại thành lối tắt/việc (nhận diện link đã có ở `shared/links.js`).
- Giao thức `web+desk:` hoặc Web Share Target (khi là PWA, #3) để chia sẻ từ điện thoại vào app.

---

## Chất lượng kỹ thuật (làm song song)

- **Test** *(đã làm: test parse/action/ops/mẫu/migration, CI, snapshot Linux)*: thêm test đơn vị cho `assistant.ts`/`ops.ts` (phân tích phản hồi lỗi/thiếu trường của mô hình), test migration
  khi đổi schema; chạy e2e trên CI (GitHub Actions) và tạo snapshot Linux để không phụ thuộc `win32`.
- **Hiệu năng** *(đã có sẵn lazy; thêm tải trước khi rê chuột + test)*: tách chunk Excalidraw (đã nặng) và chỉ tải khi vào `#/draw`; kiểm tra thời gian khởi động với nhiều việc (≥ 5.000).
- **Schema có phiên bản:** thêm `schemaVersion` và bước migration cho `simple-desk.db` trước khi đổi cấu trúc `Task`/`Note` (#5, #6, #10).
- **Quan sát cục bộ:** màn hình "Chẩn đoán" (dung lượng, phiên bản, lỗi gần đây) để người dùng báo lỗi mà không cần server.

---

## Gợi ý thứ tự thực hiện

| Đợt | Mục | Lý do |
|---|---|---|
| 1 | #1, #4, #3, schema có phiên bản | giảm rủi ro mất dữ liệu, nền cho mọi thứ sau |
| 2 | #5, #6, #7, #12 | lấp thiếu sót lớn nhất của một app việc cần làm |
| 3 | #11, #13, #9 | làm trợ lý hữu ích hơn mà vẫn an toàn |
| 4 | #8, #10, #16, #17 | mở rộng màn hình/chế độ |
| 5 | #2, #19, #20, #14 | thay đổi kiến trúc lớn, làm khi nhu cầu rõ |

## Không nằm trong kế hoạch

- Tài khoản, đăng nhập, nhiều người dùng, trang quản trị — trái với định hướng "không backend" (xem README, mục *Khác bản idesk*).
- Backend riêng chỉ để đồng bộ: nếu cần, nên là dự án/bản tách biệt.
