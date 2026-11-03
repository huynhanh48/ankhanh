# Frontend Agent Rules

Quy tắc chuẩn của dự án nằm trong [`../AGENTS.md`](../AGENTS.md). Đọc và tuân thủ trước khi làm việc trong Frontend; tài liệu root chi phối quy trình chung và yêu cầu nghiệp vụ.

Frontend hiện dựa trên React, TypeScript, Umi Max và Ant Design Pro. Giữ nguyên framework/template và tuân thủ thêm hướng dẫn Ant Design Pro hiện có trong [`CLAUDE.md`](./CLAUDE.md). Kiểm tra `package.json`, cấu hình Umi, routing, API request và component liên quan trước khi sửa; dùng lệnh kiểm tra được khai báo trong `package.json`.

Không dùng file này để tạo quy tắc thay thế hoặc ngoại lệ với `../AGENTS.md`.

## Quy chuẩn Thiết kế UI/UX & Tối ưu Diện tích (Bắt buộc)

### 1. Bản đồ & Giám sát GPS (Maps & Telemetry)
- **Không xếp chồng 2 bản đồ**: Khi xem định vị chi tiết tuyến đường / chuyến xe, thay thế bản đồ tổng quan đội xe bằng bản đồ chi tiết tuyến (`TripLiveMap`) kèm nút "Đóng" (`onClose`) để quay lại. Tuyệt đối không hiển thị 2 bản đồ dọc cùng lúc.
- **Marker Kho/Hub**: Dùng icon MapPin / Warehouse màu tím (`#722ed1`) sắc nét, anchor tại đáy ghim, click mở Popup (Tên kho, Mã kho, Địa chỉ chi tiết).
- **Marker Xe GPS & Xoay theo Heading**: Dùng icon `Truck` trong badge tròn: Xanh dương (Di chuyển), Xanh lá (Đang dừng), Cam (Mất tín hiệu). Khi có `heading` hợp lệ, xoay icon xe theo hướng di chuyển (SVG hướng Bắc 0°). Nhãn biển số xe đặt phía dưới và giữ ngang, không bị xoay lộn ngược.
- **Tối ưu chống chồng lấn nhãn (Zoom Adaptation)**: Khi zoom nhỏ (< 9.5), ẩn nhãn chữ để tránh rối mắt bản đồ toàn quốc; khi zoom lớn hoặc hover chuột vào marker, nhãn chữ mới hiển thị.
- **Cập nhật tọa độ mượt mà**: Khi xe di chuyển, chỉ cập nhật vị trí bằng `marker.setLngLat()`, xoay icon qua CSS transform, tuyệt đối không tạo lại instance MapLibre map.
- **Hiển thị đầy đủ mạng lưới Kho/Hub**: Bản đồ tổng quan giám sát GPS (`GpsMonitorPage`) bắt buộc hiển thị marker cho toàn bộ các Hub/Kho đã cấu hình tọa độ, tự động căn chỉnh khung hình (`fitBounds`) bao quát toàn bộ các Hub và phương tiện đang hoạt động.
- **Thanh thông số & Chú giải (Legend & Telemetry)**: Bắt buộc gom gọn thành 1 hàng ngang duy nhất phía dưới bản đồ (`background: '#fafafa'`, padding `6px 12px`, font 12px), bên trái là các chấm chú giải (Đường dự kiến, Xe, Kho...), bên phải là các thông số GPS inline (Tọa độ, Sai số, Tốc độ, Cập nhật lúc, Điểm GPS). Không dùng bảng `<Descriptions>` nhiều dòng.
- **Cảnh báo thiếu vị trí / lỗi tuyến**: KHÔNG render `<Alert>` banner chiếm diện tích dọc phía trên bản đồ. Thay vào đó, đặt **icon cảnh báo nổi** góc trên bên trái của map container (`position: absolute`, badge tròn màu vàng cam với icon `<WarningOutlined />`), khi hover chuột (`Tooltip`) mới mở popup hiển thị thông điệp chi tiết và link "Thử lại".

### 2. Modal Tạo / Sửa dữ liệu (Form Modals)
- **Tránh thanh cuộn ngang và cuộn dọc thừa**:
  - Luôn cấu hình `styles={{ body: { maxHeight: 'calc(85vh - 120px)', overflowY: 'auto', overflowX: 'hidden', padding: '16px 24px' } }}`.
  - Phân bổ input theo lưới 2 cột cân xứng (`<Row gutter={[16, 0]}>` kèm `<Col xs={24} sm={12}>`).
  - Lược bỏ các hộp banner thông báo thừa (ví dụ: "Chế độ tài nguyên", "Chuyến sẵn sàng", "Cửa sổ Backend..."). Giữ modal gọn nhẹ, vừa vặn khung hình.
- **Thay banner cảnh báo bằng Tooltip hover**: Tuyệt đối không chèn `<Alert>` banner lớn chiếm diện tích dọc trong modal. Thay vào đó, đặt icon `<InfoCircleOutlined style={{ color: '#faad14' }} />` kèm `<Tooltip>` trực tiếp cạnh title/label của Form Item để người dùng hover vào xem chi tiết khi cần.

### 3. Phân biệt Trạng thái trong Table (Không dùng Row Background Highlight)
- **Tuyệt đối KHÔNG tô màu nền cả dòng table** (highlight background row) để phân biệt trạng thái vì gây rối mắt và phá vỡ thiết kế Ant Design Pro.
- **Sử dụng Segmented / Tabs lọc nhanh** ở đầu bảng (`Tất cả`, `Đang xếp hàng`, `Đang vận chuyển`, `Kế hoạch`, `Đã hoàn tất`, `Đã hủy`) để người dùng lọc ngay trạng thái quan tâm.
- **Tag trạng thái chuẩn hóa**:
  - Đang diễn ra: `LOADING` (Tag vàng xoay `<SyncOutlined spin />`), `DEPARTED` (Tag xanh dương icon `<CarOutlined />`).
  - Sắp tới: `PLANNED` (Tag cam warning).
  - Quá khứ: `CLOSED` (Tag xám mờ `opacity: 0.65`), `CANCELLED` (Tag đỏ error).
- **Độ tương phản Typography**: Mã chuyến đang hoạt động hiển thị chữ đậm màu xanh link kèm chấm live dot; mã chuyến đã kết thúc/hủy hiển thị chữ thường màu secondary.

### 4. Tìm kiếm Địa điểm & Bản đồ Tương tác (Geocoding & Location Picking)
- **Nút mở rộng toàn màn hình (Fullscreen)**: Mọi bản đồ chính (`TripLiveMap`, bản đồ giám sát đội xe `GpsMonitorPage`, modal chọn vị trí `LocationPickerModal`) đều có nút "Toàn màn hình" / "Thu nhỏ" (`<FullscreenOutlined />` / `<FullscreenExitOutlined />`) và hỗ trợ phím `Esc` để thoát mượt mà.
- **Lọc danh sách giám sát GPS**: Danh sách xe trong Giám sát GPS dùng `Select` dropdown thu gọn (`Tất cả (X)`, `Di chuyển (X)`, `Đang dừng (X)`, ...) thay vì dàn hàng ngang 5 nút button gây chật chội.
- **Neo vị trí theo Tỉnh/Thành**: Khi người dùng chọn Tỉnh/Thành trong form địa chỉ (`AddressFields`), bản đồ tự động neo (`flyTo`) về tọa độ của tỉnh/thành tương ứng.
- **Modal tìm kiếm địa điểm (`LocationPickerModal`)**:
  - Tích hợp ô tìm kiếm Autocomplete qua Backend proxy (ưu tiên Goong API, fallback an toàn sang OSM Photon).
  - Debounce 300–400ms, hủy request cũ, hiển thị gợi ý địa điểm trực quan.
  - Ghim marker draggable, hỗ trợ click bản đồ để đặt vị trí và tự động reverse-geocode cập nhật địa chỉ.
  - Chỉ lưu tọa độ kho do người dùng xác nhận ("Xác nhận vị trí"), tuyệt đối không sinh tọa độ/địa chỉ ngẫu nhiên.


