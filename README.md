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

Chỉ chạy Backend và PostgreSQL trong Docker (Backend tự restart khi lưu code):

```bash
docker compose -f compose.yaml -f compose.dev.yaml -f compose.backend-dev.yaml up -d --build backend postgres
```

Chạy giao diện ở hai terminal trên máy:

```bash
cd fe
API_PROXY_TARGET=http://localhost:4000 PORT=4001 npm run dev
```

```bash
cd web
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api/v1 NEXT_PUBLIC_ADMIN_PORTAL_URL=http://localhost:4001 npm run dev -- --port 4002
```

Cấu hình riêng này không dùng Redis; cache GPS/tuyến nằm trong bộ nhớ Backend và mất khi Backend restart. PostgreSQL vẫn dùng persistent volume hiện có. Khi chỉ sửa source không cần build lại; khi đổi dependency hoặc Dockerfile cần cập nhật dependency/build lại container.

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

## Địa chỉ quốc tế và thể tích kiện hàng

- Trong form tạo đơn, chọn **Nước ngoài** cho từng địa chỉ người gửi, người nhận, lấy hàng hoặc giao hàng; nhập quốc gia và địa chỉ đầy đủ (đường, thành phố/bang, mã bưu chính). Địa chỉ được lưu dưới dạng chuỗi đầy đủ, không dùng mã tỉnh/phường Việt Nam cho địa chỉ nước ngoài.
- Kiện hàng hỗ trợ `volumeCbm` (m³), số thập phân dương tối đa 6 chữ số sau dấu chấm. Không bắt buộc nhập dài/rộng/cao khi đã biết m³.
- `volumeCbm` là thể tích khai báo; `effectiveVolumeCbm` là thể tích sử dụng: ưu tiên khai báo, nếu không có thì tính dài × rộng × cao (cm) / 1.000.000 bằng Decimal. Thiếu kích thước thì để chưa có dữ liệu. Khi sửa, gửi `volumeCbm: null` để xóa khai báo và quay về tính theo kích thước.
- Chi tiết kiện và cột tùy chọn **Thể tích (m³)** hiển thị thể tích sử dụng. Tra cứu công khai trả `cargoDetails.volumeCbm` dạng chuỗi Decimal; tổng đơn chỉ hiển thị khi tất cả kiện đều xác định được thể tích.
- Migration `20261208070000_package_volume_cbm` chỉ thêm cột nullable và ràng buộc số dương; không thay đổi số đo hoặc dữ liệu kiện cũ. Thể tích không thay thế kiểm tra tải trọng kg của xe và không tự thay đổi chính sách cước.

## Xuất Excel và dữ liệu demo

- Trang **Kiện hàng → Xuất Excel** tải tất cả kiện khớp bộ lọc đang áp dụng, không chỉ trang hiện tại. Giới hạn 10.000 kiện mỗi lần; vượt giới hạn cần thu hẹp bộ lọc.
- Trong chi tiết chuyến ở **Vận tải và điều phối → Xuất bảng kê Excel**: tổng số kiện/kg/m³ theo kế hoạch và theo quét lên xe, xe/tải trọng/tài xế, danh sách kiện, điểm trả hàng và lộ trình trung chuyển kế hoạch.
- Tài khoản có `billing.charge.read` có thêm sheet cước và thu cước. Chưa có dữ liệu thì để trống số tiền/người thu. Có thể bổ sung vào Excel để theo dõi; các thay đổi trong file không ghi ngược về database. Công thức tổng VND tự tính khi nhập số tiền; không cộng chung các loại tiền.
- Cước hiện thuộc đơn, không có quy tắc phân bổ doanh thu theo chuyến/chặng. Mỗi đơn chỉ tính một lần trong một bảng kê, nhưng không cộng các file chuyến để tính doanh thu công ty khi đơn đi nhiều chuyến.
- Backend kiểm tra Permission và phạm vi Hub trước khi xuất; dữ liệu tài chính không được xuất cho tài khoản thiếu quyền.

Tạo dữ liệu development để test (không xóa hoặc ghi đè dữ liệu đang có):

```bash
docker compose -f compose.yaml -f compose.dev.yaml -f compose.backend-dev.yaml exec backend npm run prisma:seed:demo
```

Bộ `DEMO20`: 20 đơn, 40 kiện, 4 xe 8 tấn/tài xế/chuyến, 3 kho (có chành trung gian), tuyến, chứng từ và trạng thái mẫu. Có địa chỉ Bangkok, số đo kg/m³; cước phí để trống. Chạy lại không tạo trùng; `--force` bị từ chối. Seed chỉ chạy với `NODE_ENV=development`.

### Chọn kiện khi xuất Excel

Tích checkbox các kiện cần xuất (giữ lựa chọn khi đổi trang), rồi bấm **Xuất Excel (N kiện đã chọn)**. Đổi bộ lọc sẽ xóa lựa chọn cũ. Không chọn kiện nào thì **Xuất Excel tất cả** xuất toàn bộ kết quả theo bộ lọc, không giới hạn ở trang đang xem. Backend vẫn kiểm tra phạm vi kho cho từng kiện đã chọn; không xuất thiếu một phần nếu có kiện không còn truy cập được.

Trạng thái trên tất cả sheet được hiển thị bằng tiếng Việt. Số nguyên không có dấu thập phân thừa; phần thập phân dùng số chữ số thực tế, dấu phẩy/chấm do thiết lập vùng của Excel quyết định. Màu dòng xen kẽ, cố định cột mã, bộ lọc và thiết lập in ngang áp dụng cho các file mới tải xuống.

Nội dung hàng hóa là trường tùy chọn, chỉ lưu nội dung người dùng nhập. Bỏ trống hoặc xóa nội dung thì không sinh mô tả thay thế; seed demo cũng không tạo mô tả kỹ thuật. File Excel chỉ chứa số liệu, không chèn các dòng hướng dẫn dài.
