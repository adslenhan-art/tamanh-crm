# Tâm Anh - Quản Lý Đơn Hàng

Ứng dụng quản lý đơn hàng may & thêu, tương thích file Excel gốc.

## Tính năng
- Thêm, sửa, xoá đơn hàng
- Import file .xlsx (đúng cấu trúc)
- Xuất Excel
- Lọc theo trạng thái, tìm kiếm
- Thống kê tổng quan

## Deploy lên Vercel (miễn phí)

### Bước 1: Tạo tài khoản GitHub
- Vào https://github.com và đăng ký tài khoản (nếu chưa có)

### Bước 2: Upload code lên GitHub
- Tạo repository mới tên `tamanh-crm`
- Upload toàn bộ thư mục này lên

### Bước 3: Deploy lên Vercel
1. Vào https://vercel.com và đăng ký bằng GitHub
2. Nhấn "New Project"
3. Chọn repository `tamanh-crm`
4. Vercel tự nhận ra Vite, nhấn Deploy
5. Sau ~1 phút có link dạng: `tamanh-crm.vercel.app`

## Google Sheet làm backend (nhiều người dùng chung dữ liệu)

Ứng dụng **không thể** gọi Google Sheets API trực tiếp từ trình duyệt với tài khoản service (sẽ lộ private key). Cách làm: **Vercel Serverless** (`/api/orders`) ghi/đọc Sheet; web chỉ gọi API cùng domain.

### 1) Tạo Google Cloud & Service Account
1. [Google Cloud Console](https://console.cloud.google.com/) → tạo project (hoặc chọn project có sẵn).
2. **APIs & Services → Library** → bật **Google Sheets API**.
3. **IAM → Service Accounts** → Create → tạo key kiểu **JSON**, lấy `client_email` và `private_key`.

### 2) Tạo Spreadsheet
1. Tạo file Google Sheet mới.
2. Đổi tên tab thành **Đơn Hàng** (hoặc đặt tên khác rồi khai báo `GOOGLE_SHEET_TAB_NAME` trên Vercel).
3. **Chia sẻ** Sheet → thêm email service account (dạng `...@...gserviceaccount.com`) với quyền **Biên tập viên**.
4. Copy **ID** trong URL: `https://docs.google.com/spreadsheets/d/`**`PASTE_ID_HERE`**`/edit`

API sẽ ghi **18 cột** (15 cột gốc + `Ngày giao thợ may`, `Ngày giao thợ thêu`, `Không cần thêu`). Sheet cũ chỉ có 15 cột vẫn đọc được; lần lưu sau sẽ mở rộng đủ cột.

### 3) Biến môi trường trên Vercel
Trong project Vercel → **Settings → Environment Variables**:

| Biến | Ghi chú |
|------|---------|
| `GOOGLE_SPREADSHEET_ID` | ID từ URL Sheet |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | `client_email` trong JSON |
| `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` | `private_key` trong JSON (giữ nguyên xuống dòng, khi dán vào Vercel thường dùng `\n` thay cho newline) |
| `GOOGLE_SHEET_TAB_NAME` | (tuỳ chọn) Mặc định `Đơn Hàng` |
| `SHEETS_SYNC_TOKEN` | (tuỳ chọn) Chuỗi bí mật; nếu có thì bắt buộc header `Authorization: Bearer …` khớp |
| `VITE_USE_SHEETS` | Đặt `true` để bật đồng bộ Sheet từ frontend |
| `VITE_SHEETS_SYNC_TOKEN` | (tuỳ chọn) Cùng giá trị với `SHEETS_SYNC_TOKEN` nếu dùng |

Sau khi thêm biến → **Redeploy** để build lại (biến `VITE_*` được nhúng lúc build).

### 4) Chạy local có API Sheet
`npm run dev` chỉ chạy Vite, không có `/api`. Dùng CLI Vercel: `npx vercel dev` (cần đăng nhập Vercel, biến môi trường lấy từ project hoặc file `.env.local`).

## Chạy local
```bash
npm install
npm run dev
```
