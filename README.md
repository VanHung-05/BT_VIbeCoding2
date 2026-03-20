# Hệ thống Quản lý Thư viện

Ứng dụng quản lý thư viện dùng:
- Backend: Flask + PostgreSQL
- Frontend: HTML/CSS/JS (được backend serve trực tiếp)

## Cấu trúc thư mục
- `backend/`: API, DB schema, dữ liệu mẫu
- `frontend/`: giao diện người dùng
- `.venv_backend/`: môi trường Python ảo (tạo ở root project)

## Yêu cầu môi trường
- Python 3.8+ (khuyến nghị 3.10+)
- Docker Desktop

## Chạy dự án (từng bước)
```bash
# 1) Vào thư mục backend
cd backend

# 2) Tạo môi trường ảo (chỉ cần làm 1 lần)
python3 -m venv ../.venv_backend

# 3) Kích hoạt môi trường ảo
source ../.venv_backend/bin/activate

# 4) Cài dependencies
python3 -m pip install -r requirements.txt

# 5) Chạy PostgreSQL
docker compose up -d

# 6) Cấu hình kết nối DB (nếu chưa có trong shell)
export DB_HOST=localhost
export DB_PORT=5433
export DB_NAME=library_management
export DB_USER=postgres
export DB_PASSWORD=postgres

# 7) Tạo database + schema + tài khoản mặc định
python3 init_db.py

# 8) (Tuỳ chọn) Nạp dữ liệu giả để demo
python3 fake_data.py

# 9) Chạy backend
PORT=5001 python3 app.py
```

Mở ứng dụng tại: `http://localhost:5001/login`

## Tài khoản mặc định
- Admin: `admin / admin123`
- Thủ thư: `librarian / librarian123`

## Chức năng chính
- Đăng nhập, phân quyền `ADMIN` / `LIBRARIAN`
- Quản lý chuyên ngành, độc giả, đầu sách, bản sao
- Mượn / trả sách
- Báo cáo thống kê + dashboard

## Một số lệnh hữu ích
```bash
# Dừng services
docker compose down

# Xem trạng thái containers
docker compose ps

# Nạp lại schema (không xoá data hiện có)
python3 init_db.py
```

## Ghi chú kỹ thuật
- Mật khẩu lưu dạng hash `salt$pbkdf2_hash`
- Token đăng nhập là HMAC-signed token
- Frontend được serve từ backend qua các route `/login`, `/app/*`, `/assets/*`

