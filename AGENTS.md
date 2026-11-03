# Quy tắc AI Coding — An Khánh Logistics

Đây là nguồn quy tắc chính thức cho toàn repository. Các file hướng dẫn Agent khác chỉ dẫn chiếu về tài liệu này; nếu có khác biệt, áp dụng file này và các yêu cầu nghiệp vụ đã được xác nhận. Quy tắc bổ sung trong `be/AGENTS.md` và `fe/AGENTS.md` chỉ áp dụng trong phạm vi tương ứng, không được thay thế hoặc mâu thuẫn với quy tắc chung.

## Quy trình bắt buộc

Thực hiện theo thứ tự:

**READ → ANALYZE → PLAN → IMPLEMENT → VERIFY → REPORT**

### Trước khi sửa code

- Kiểm tra cấu trúc repository và đọc các tài liệu, mã nguồn, cấu hình liên quan; bao gồm `package.json`, `tsconfig.json`, Prisma Schema và migrations nếu công việc có liên quan.
- Đọc các quy tắc gần nhất trong cây thư mục và kiểm tra convention đang được dùng trước khi tạo file.
- Không tự ý viết lại hoặc tái cấu trúc module đang hoạt động; không tạo file trùng chức năng hoặc thư mục rỗng không cần thiết.
- Không tự ý thay đổi nghiệp vụ đã xác nhận. Nếu yêu cầu xung đột hoặc cấu trúc hiện tại gây trở ngại, dừng phần xung đột, báo cáo và đề xuất phương án sửa tối thiểu.
- Không tạo lại dự án, đổi framework, xóa code đang hoạt động, tạo API giả để báo hoàn thành, bỏ qua lỗi TypeScript/test hoặc tự ý sửa dữ liệu production.

## Backend (`be/`)

- Stack Backend: Node.js, TypeScript strict, ES Modules, Express, Prisma và PostgreSQL. Xác nhận cấu hình thực tế trong `be/package.json`, `be/tsconfig.json` và các file cấu hình trước khi hành động.
- Duy trì Modular Monolith/Clean Architecture và ranh giới module hiện có. Tổ chức trách nhiệm theo controllers, services, repositories, routes, dtos, models và policies khi phù hợp với convention của module; không tái cấu trúc hàng loạt chỉ để đổi cách bố trí file.
- Đặt file trong thư mục chức năng tương ứng của `be/src/modules/<module>/`: HTTP controllers trong `controllers/`, nghiệp vụ trong `services/`, truy cập dữ liệu trong `repositories/`, định tuyến trong `routes/`, request/response DTO trong `dtos/`, domain models trong `models/`, quyền/middleware đặc thù module trong `policies/`, và schema kiểm tra trong `validators/`. Chỉ giữ tại root module các file barrel `index.ts`, types/errors dùng chung trong module và tài liệu.
- Controller chỉ xử lý HTTP và điều phối; không chứa business logic hoặc truy cập database trực tiếp. Service xử lý nghiệp vụ; repository chịu trách nhiệm truy cập dữ liệu.
- Dùng Zod cho validation. Dùng JWT authentication và Dynamic Permission-Based RBAC.
- Một User có thể có nhiều Role; Permission hiệu lực là hợp các Role đang hoạt động. Không kiểm tra quyền bằng tên Role hard-code.
- Backend phải kiểm tra Permission và phạm vi Hub; không tin Permission, User ID hoặc Hub ID do client tự khai báo.
- Dùng transaction cho thao tác nghiệp vụ cần tính nguyên tử và concurrency control phù hợp.

## Prisma và Database

- Không tạo cột dữ liệu dư thừa. Khai báo đầy đủ quan hệ/FK, unique constraint và index phù hợp với truy vấn, nghiệp vụ.
- Dùng timestamps, status, audit và soft delete khi phù hợp; bảo toàn lịch sử sự kiện, audit và chứng từ đã xác nhận.
- Không tự ý xóa/đổi bảng, cột hoặc migration; không chạy migration phá hủy dữ liệu. Trước thay đổi schema nghiệp vụ hoặc migration có nguy cơ mất dữ liệu, phải dừng và xin xác nhận.
- Không dùng JavaScript float để tính tiền, trọng lượng hoặc đại lượng Decimal. Dùng kiểu Decimal của Prisma/Database và phép tính chính xác.
- Không sửa dữ liệu production.

## Nghiệp vụ Logistics V4.1

- Một Shipment có thể có nhiều Package; mỗi Package có QR riêng.
- Package đi theo Route cố định. Các Package cùng Shipment có thể được xếp lên các Trip khác nhau. Không đồng nhất Route với Trip.
- Chỉ Package nằm trong kế hoạch của Trip mới được quét lên xe.
- Không để một Package đồng thời nằm trên hai Trip đang chất hàng.
- **Tuyệt đối không cho phép vượt tải trọng xe, kể cả Admin; không có quyền hay phê duyệt ngoại lệ vượt tải.**
- Xuất chuyến thiếu kiện cần phê duyệt hợp lệ; phê duyệt thiếu kiện không phải phê duyệt vượt tải.
- Trung chuyển phải đối soát và quét dỡ Package khỏi Trip hiện tại trước khi chất lên Trip mới; không tự ý đổi Route.
- Không triển khai COD.

## Frontend (`fe/`)

- Dùng React + TypeScript và giữ nguyên UI framework/template đang có. Frontend hiện dùng Umi Max và Ant Design Pro; không tự ý đổi sang shadcn/ui, Vite hay framework khác.
- Ưu tiên tái sử dụng component, pattern, routing, layout và thư viện sẵn có; không tạo trang/component trùng chức năng.
- Tập trung API client theo convention hiện tại. Routing/menu có thể dựa trên Permission để điều khiển hiển thị, nhưng không hard-code quyền và không coi kiểm tra Frontend là ranh giới bảo mật.
- Không đặt business validation quan trọng chỉ ở Frontend; Backend luôn phải xác thực lại.
- Giữ nguyên hướng dẫn chuyên biệt cho Ant Design Pro trong `fe/CLAUDE.md` và các quy tắc upstream khác trừ khi được yêu cầu sửa.

## Docker và môi trường

- Giữ nguyên source Backend và Frontend. Compose của dự án gồm Backend, Frontend, PostgreSQL và Redis theo cấu hình đã được xác nhận.
- Môi trường development dùng bind mount và hot reload; bind mount không được ghi đè `node_modules` của container.
- PostgreSQL phải dùng persistent volume. Không chạy `docker compose down -v`, không xóa dữ liệu/volume và không xóa tài nguyên Docker khi chưa được cho phép rõ ràng.
- Không hard-code secrets. Không tự ý đổi port hoặc cấu hình đang hoạt động; đọc cấu hình hiện có trước khi cập nhật.

## Kiểm chứng và báo cáo

- Sau thay đổi code, chạy TypeScript typecheck, lint nếu được cấu hình và test liên quan; kiểm tra import/export.
- Nếu thay Docker, kiểm tra Compose config và thực hiện kiểm tra runtime phù hợp với môi trường.
- Không bỏ qua lỗi kiểm thử; báo rõ lệnh đã chạy và lỗi còn tồn tại. Không tuyên bố thành công khi chưa kiểm chứng.
- Báo cáo ngắn gọn các file đã sửa, thay đổi chính và kết quả kiểm chứng.