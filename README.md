# An Khánh Logistics

Hệ thống quản lý vận tải và kho cho Công ty Cổ phần Vận tải An Khánh: đơn vận chuyển, kiện hàng, hub/kho, đội xe, tuyến đường, chuyến, bốc xếp bằng QR, phê duyệt xuất chuyến, trung chuyển, tính cước và website tra cứu công khai.

## Thành phần

| Thư mục | Thành phần | Công nghệ | Vai trò |
| --- | --- | --- | --- |
| `be/` | Backend API | Node.js, TypeScript ESM strict, Express 5, Prisma + PostgreSQL, Redis, Socket.IO, Zod, Pino | Toàn bộ nghiệp vụ, xác thực JWT, phân quyền theo Permission, API dưới `/api/v1` |
| `fe/` | Cổng vận hành | React 19, Umi Max, Ant Design Pro 6, TypeScript | Màn hình nghiệp vụ cho nhân viên: đơn, kiện, kho, chuyến, GPS, quản trị |
| `web/` | Website khách hàng | Next.js 16, React 19, Tailwind CSS | Trang giới thiệu và tra cứu vận đơn công khai |
| `compose*.yaml` | Hạ tầng Docker | Docker Compose | 5 service: `backend`, `frontend`, `web`, `postgres`, `redis` |

Nghiệp vụ chính (V4.1): một Shipment có nhiều Package và mỗi kiện có QR riêng; kiện đi theo Route cố định; các kiện cùng Shipment có thể lên nhiều Trip khác nhau; chỉ kiện nằm trong kế hoạch của Trip mới được quét lên xe; tuyệt đối không vượt tải trọng, kể cả Admin; xuất chuyến thiếu kiện cần phê duyệt hợp lệ; trung chuyển phải đối soát và quét dỡ khỏi chuyến hiện tại trước khi chất lên chuyến mới; không triển khai COD.

Chi tiết API và từng phase nghiệp vụ: xem [`be/README.md`](./be/README.md).

## Cổng vào và URL

Cổng host lấy từ `.env` (`BACKEND_PORT`, `FRONTEND_PORT`, `WEB_PORT`); giá trị dưới đây là mặc định.

| Dịch vụ | Cổng trong container | Cổng host | URL | Ghi chú |
| --- | --- | --- | --- | --- |
| Backend API | 4000 | 4000 | http://localhost:4000 | `GET /health`; API tại `/api/v1`; Socket.IO tại `/socket.io` |
| Cổng vận hành (`fe`) | 8000 (dev) / 80 (prod, nginx) | 4001 | http://localhost:4001 | Đăng nhập tại `/user/login` |
| Website khách hàng (`web`) | 5173 (dev) / 3000 (prod) | 4002 | http://localhost:4002 | Tra cứu tại `/track/{trackingNumber}` |
| PostgreSQL | 5432 | không mở ra host | — | chỉ trong mạng Docker |
| Redis | 6379 | không mở ra host | — | chỉ trong mạng Docker |

Màn hình chính của cổng vận hành:

- `/user/login` — đăng nhập
- `/van-hanh` — bảng điều hành
- `/don-van-chuyen`, `/kien-hang` — đơn vận chuyển, kiện hàng
- `/kho` — hub và kho
- `/dieu-phoi` — tuyến, xe, tài xế, chuyến
- `/dieu-phoi/loading/{tripId}` — quét QR bốc xếp trên điện thoại
- `/giam-sat-gps` — giám sát GPS trực tiếp
- `/tai-xe` — tài xế chia sẻ vị trí
- `/quan-tri/*` — người dùng, vai trò, nhật ký, liên hệ khách hàng

Website khách hàng: `/` (trang chủ), `/track/{trackingNumber}` (tra cứu), `/services/{serviceId}`, `/legal/{document}`.

## Deploy bằng Docker

### 1. Chuẩn bị `.env`

```bash
cp .env.example .env
# Sửa: POSTGRES_PASSWORD, DATABASE_URL, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, CORS_ORIGIN, các URL công khai
# Sinh secret >= 32 ký tự: openssl rand -hex 32
```

Backend từ chối khởi động ở `NODE_ENV=production` nếu JWT secret vẫn là giá trị mẫu hoặc `CORS_ORIGIN` là `*`.

### 2. Development (bind mount, hot reload)

```bash
docker compose --env-file .env -f compose.yaml -f compose.dev.yaml up --build -d
docker compose ps
curl http://localhost:4000/health
```

### 3. Production

```bash
docker compose --env-file .env -f compose.yaml -f compose.prod.yaml up -d --build
```

Ở production: backend chạy `prisma migrate deploy` rồi `node dist/src/server.js`; `frontend` là nginx phục vụ `dist/`; `web` là Next.js standalone.

### 4. Vận hành

```bash
docker compose logs -f backend                                   # xem log
docker compose --env-file .env -f compose.yaml -f compose.dev.yaml down   # dừng, giữ nguyên dữ liệu
docker compose --env-file .env -f compose.yaml -f compose.dev.yaml up --build -d   # cập nhật
```

Không dùng `down -v`: lệnh đó xóa volume dữ liệu. Volume mặc định là `be_postgres_data` và `be_redis_data`.

### 5. Tài khoản admin đầu tiên

Đặt `ADMIN_EMAIL` và `ADMIN_PASSWORD` trong `.env` rồi khởi động backend. Khi khởi động, backend tự tạo permission, role `ORG_ADMIN` và tài khoản admin nếu chưa tồn tại; mật khẩu đã có không bị ghi đè. Để trống cả hai biến nếu chưa cần tạo.

## Phát triển không dùng Docker

Cần PostgreSQL 16 và Redis 7 chạy sẵn trên máy.

```bash
# Backend
cd be
cp .env.example .env          # DATABASE_URL, JWT secrets, ADMIN/PASSWORD
npm install
npx prisma migrate deploy
npm run dev                   # http://localhost:3000

# Cổng vận hành
cd fe
npm install
npm run dev                   # http://localhost:8000

# Website khách hàng
cd web
cp .env.example .env.local
npm install
npm run dev                   # http://localhost:5173
```

## Lệnh kiểm chứng

| Thư mục | Lệnh |
| --- | --- |
| `be/` | `npm run prisma:validate`, `npm run typecheck`, `npm test` |
| `fe/` | `npm run tsc`, `npm run biome:lint`, `npm test` |
| `web/` | `npm run typecheck`, `npm run build` |

## Cấu hình cần lưu ý

- `PUBLIC_TRACKING_BASE_URL` — URL trang tra cứu mà mã QR trỏ tới (mặc định `http://localhost:4002/track`).
- `PUBLIC_APP_URL` — URL cổng vận hành dùng cho QR quét bốc xếp.
- Khi quét QR bằng điện thoại, mọi URL trong `.env` phải là địa chỉ LAN truy cập được từ điện thoại; không dùng `localhost`. Camera thường yêu cầu HTTPS, trừ `localhost`.
- `DATABASE_URL` dùng host `postgres` khi chạy trong Docker và `localhost` khi chạy ngoài Docker.
- Không commit `.env` thật; chỉ commit `.env.example`.

## Cấu trúc repository

```text
be/                 Backend API (Express + Prisma + PostgreSQL + Redis)
  prisma/           schema, migrations, seed
  src/modules/      iam, oms, wms, fleet, tms, approvals, manifests, billing,
                    tracking, reports, locations, audit, notifications, public-inquiries
  src/shared/       dùng chung: middleware, lỗi, config, tiện ích
  tests/            unit + integration
  data/             vietnam-addresses.json (cache dữ liệu địa chỉ) và fonts cho PDF
fe/                 Cổng vận hành (Umi Max + Ant Design Pro)
web/                Website khách hàng (Next.js)
compose.yaml        định nghĩa service dùng chung
compose.dev.yaml    lớp dev (bind mount, hot reload, mở cổng host)
compose.prod.yaml   lớp production (image production, mở cổng host)
.env.example        mẫu cấu hình
```

Quy tắc phát triển và kiến trúc: [`AGENTS.md`](./AGENTS.md).
