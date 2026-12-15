# Bàn làm việc (simple-desk)

Việc cần làm, ghi chú, lối tắt, Focus (Pomodoro), bảng vẽ và trợ lý, xem theo 5 chế độ. **Không có backend**: mọi thứ chạy
trong trình duyệt và lưu ở `localStorage`. Giao diện lấy từ client web của idesk.

## Chạy

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # ra dist/ — trang tĩnh, đặt lên host tĩnh nào cũng được (không mở trực tiếp bằng file://)
npm run preview    # xem thử bản build
npm test           # kiểm thử lớp lưu trữ và bản dịch
npm run test:e2e   # Playwright trên bản build (lần đầu: npx playwright install chromium)
npm run test:e2e:update   # cập nhật snapshot (của hệ điều hành đang chạy) sau khi đổi giao diện có chủ đích
```

CI (GitHub Actions, `.github/workflows/ci.yml`): typecheck, `npm test`, build, rồi e2e trong image Docker của Playwright. Snapshot Linux
(`*-linux.png`) tạo trong chính image đó, nên khớp với CI: đổi giao diện xong thì chạy workflow **Update e2e snapshots** trên GitHub, hoặc
tại máy có Docker:

```bash
MSYS_NO_PATHCONV=1 docker run --rm --ipc=host -v "$PWD:/repo" mcr.microsoft.com/playwright:v1.66.0-noble bash /repo/scripts/update-linux-snapshots.sh
```

## E2E và snapshot

Mỗi test bắt đầu với `localStorage` trống (dữ liệu mẫu) và đồng hồ cố định, nên snapshot ổn định. Snapshot được
commit trong `e2e/__snapshots__/`:

- `*.aria.yml` — cây accessibility dạng text (vai trò, tên, nội dung), dùng chung mọi hệ điều hành.
- `*-desktop-win32.png`, `*-phone-win32.png` — ảnh 1440×900 và 390×844. Font hiển thị khác nhau theo hệ điều hành;
  trên Linux / macOS chạy `npm run test:e2e:update` một lần để tạo bộ ảnh riêng.

## Dữ liệu

| Khoá localStorage | Nội dung |
|---|---|
| `simple-desk.db` | việc, ghi chú, nhãn, lối tắt, hội thoại, cài đặt, focus |
| `simple-desk.ai` | nhà cung cấp, model và **API key** (không bao giờ nằm trong file xuất) |
| `idesk.locale` | ngôn ngữ giao diện |
| `simple-desk.draw.last` | bản vẽ mở gần nhất |

Bản vẽ (kèm ảnh dán vào) nằm trong IndexedDB `simple-desk.draw`, vì dễ vượt vài MB của `localStorage`.

Dữ liệu gắn với một trình duyệt và một địa chỉ (origin): xoá dữ liệu trình duyệt là mất. **Cài đặt › Dữ liệu** có
xuất JSON, nhập (gộp hoặc thay thế, có xem trước) và xoá toàn bộ. File sao lưu của idesk bản có server không nhập được.

## Bảng vẽ

`#/draw` (nút cạnh các chế độ) là [Excalidraw](https://github.com/excalidraw/excalidraw). Có nhiều bản vẽ; mỗi bản
tự lưu khi vẽ. Hai tab cùng mở một bản vẽ được gộp theo từng hình. Font của Excalidraw đi kèm bản build
(`dist/excalidraw/fonts/`, khoảng 14 MB, chỉ tải font nào cần) nên không gọi CDN. Menu của Excalidraw hiện tiếng Anh
khi app để tiếng Việt: bản dịch tiếng Việt của thư viện chưa đủ để nó bật. Thư viện hình mẫu bị ẩn.

### Xuất file và mẫu

Ô **Xuất…** trên đầu trang lưu bản vẽ đang mở thành ảnh PNG, ảnh SVG hoặc file `.excalidraw` (mở được ở excalidraw.com). Cả bản vẽ
được xuất, không chỉ phần đang nhìn thấy. SVG có nhúng font; Excalidraw cắt font bằng worker, và worker này hiện không chạy được
trong bản build (nó dùng chung chunk với trang vẽ) nên nó tự chuyển sang luồng chính và ghi một dòng lỗi vào console: file vẫn đúng.
Ô **Mẫu…** thêm một sơ đồ dựng sẵn (sơ đồ luồng, kanban, bản đồ tư duy) vào chỗ trống đang nhìn thấy; một lần Hoàn tác là bỏ nó đi.

### Vẽ cùng trợ lý

Mở trợ lý trên trang Bảng vẽ (nên ghim vào cạnh phải) rồi nhắn, ví dụ “vẽ sơ đồ quy trình đăng nhập” hay chọn vài hình
rồi “nối các hình đang chọn”. Cần API key. Mô hình nhận mô tả bản vẽ đang mở (loại, vị trí, chữ, mũi tên, phần đang chọn;
không nhận ảnh dán vào) và trả về các thao tác thêm / sửa / xoá, hoặc dựng cả một mẫu (`template`) rồi điền chữ vào; mỗi câu trả lời là
một bước Hoàn tác trên bảng vẽ. Trợ lý cũng đổi qua lại giữa sơ đồ và việc / ghi chú ("biến sơ đồ này thành các việc", "vẽ các việc đang mở thành sơ đồ").

Mặc định mô hình **không thấy** hình ảnh, chỉ đọc mô tả bằng chữ. Tick **Cho trợ lý nhìn ảnh bản vẽ** (trong panel trợ lý, trên trang Bảng vẽ)
thì mỗi câu hỏi gửi kèm ảnh PNG của cả bản vẽ, kể cả ảnh dán vào, tới nhà cung cấp AI để nó nhìn được bố cục. Bản ghi thô lưu trong lịch sử chỉ
giữ dung lượng ảnh, không giữ ảnh.

## Trợ lý

**Cài đặt › Mô hình AI**: chọn Claude API (mặc định `claude-sonnet-5-5`), OpenAI hoặc Google Gemini, dán API key,
bấm *Thử kết nối*.
Trình duyệt gọi thẳng nhà cung cấp; câu hỏi được gửi kèm việc, ghi chú (rút gọn) và lối tắt.
Trợ lý tạo / sửa việc, thêm ghi chú và lối tắt, bắt đầu focus. Muốn xoá việc, ghi chú hay lối tắt, trợ lý chỉ *đề xuất*: danh sách hiện trong khung chat, bạn bỏ tick mục nào không muốn rồi bấm **Áp dụng**; sau đó còn nút **Hoàn tác** để đưa lại đúng chỗ cũ.
Panel trợ lý nổi trên bàn, hoặc ghim vào cạnh phải (nút trên đầu panel, màn hình từ 1000px) để không che nội dung.

Key được lưu **không mã hoá**: bất kỳ script nào chạy trên cùng origin, hoặc người dùng chung máy, đều đọc được.
Nên đặt app trên một origin riêng và dùng key có giới hạn chi tiêu.

Không có key, trợ lý chỉ hiểu: “thêm việc …”, “nhắc mình …”, “ghi chú …”, “còn việc gì?” và link được dán.

## Khác bản idesk

- Không có đăng nhập, nhiều người dùng, trang quản trị, yêu cầu tính năng, MCP, app di động.
- Giọng nói dùng Web Speech API của trình duyệt (không có Whisper).
- Trang web không mở được thư mục trên máy: bấm lối tắt thư mục thì đường dẫn được chép. URI ứng dụng vẫn mở được.

## Ngôn ngữ

Tiếng Việt và English. Chuỗi tiếng Việt trong code là khoá; bản dịch ở `src/shared/locales/en/`.
Thêm ngôn ngữ: thêm vào `LOCALES`, `LOCALE_NAMES`, `LOCALE_TAGS` trong `src/shared/i18n.js`, tạo
`src/shared/locales/<mã>/` và nạp nó trong `loadCatalog` (`src/ui/i18n.tsx`). Định dạng ngày trong
`src/shared/dates.js` và kiểu `Locale` cũng cần bổ sung.

## Cấu trúc

```
src/local/    “server” trong trình duyệt: api.ts (định tuyến), db.ts (lưu trữ + nâng cấp cấu trúc: MIGRATIONS), desk.ts, assistant.ts, llm.ts, backup.ts
src/draw/     bảng vẽ: DrawScreen.tsx (Excalidraw), storage.ts (IndexedDB), ops.ts + apply.ts (trợ lý vẽ), templates.ts, export.ts
src/          store.tsx, components/, modes/ (A–E), voice/
src/ui/       CSS, icon, i18n cho React
src/shared/   nhận diện link, ngày, nhãn, bản dịch
test/         node --test
e2e/          Playwright + __snapshots__/
```
