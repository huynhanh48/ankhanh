# Backend Agent Rules

Quy tắc chuẩn của dự án nằm trong [`../AGENTS.md`](../AGENTS.md). Đọc và tuân thủ trước khi làm việc trong Backend; tài liệu root chi phối quy trình chung, kiến trúc và nghiệp vụ Logistics.

Trong `be/`, giữ nguyên convention thực tế của module và kiểm tra `package.json`, `tsconfig.json`, cấu hình môi trường, Prisma Schema và migration liên quan trước khi sửa. Dùng các lệnh được khai báo trong `package.json` để typecheck/test/validate; không giả định có công cụ hoặc cấu trúc chưa được cấu hình.

Trong `be/src/modules/<module>/`, đặt file theo trách nhiệm vào các thư mục đã có: `controllers/`, `services/`, `repositories/`, `routes/`, `dtos/`, `models/`, `policies/`, `validators/`. Middleware xác thực/phân quyền đặc thù module đặt trong `policies/`; không tạo thư mục trùng hoặc để file triển khai chức năng nằm ở root module. Chỉ giữ `index.ts`, types/errors dùng chung cấp module và tài liệu tại root khi phù hợp. Cập nhật mọi import/export và test import sau khi move.

Không dùng file này để tạo quy tắc thay thế hoặc ngoại lệ với `../AGENTS.md`.
