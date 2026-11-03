export interface ServiceSolution {
  id: string;
  code: string;
  icon: string;
  title: string;
  subtitle: string;
  badge?: string;
  description: string;
  features: string[];
  sla: string;
  image?: string;
}

export const solutions: ServiceSolution[] = [
  {
    id: 'express',
    code: 'EXPRESS',
    icon: 'package',
    title: 'Express - Chuyển phát nhanh Toàn quốc (<20kg)',
    subtitle: 'Lấy hàng tận nơi, giao hàng tận tay khắp 63 tỉnh thành',
    badge: 'Phổ biến nhất',
    description: 'Dịch vụ Express giao nhận tận nơi cho các sản phẩm có trọng lượng <20kg toàn quốc. Giao hàng nội thành chỉ 2h - 6h, liên tỉnh từ 12h - 24h.',
    features: [
      'Giao hàng nhanh đúng giờ, tối ưu tỷ lệ giao thành công',
      'Miễn phí thu hộ COD, đối soát tiền linh hoạt đa kênh',
      'Hỗ trợ giao lại miễn phí lên tới 3 lần',
      'Theo dõi lộ trình xe và trạng thái đơn hàng thời gian thực'
    ],
    sla: 'Nội thành 2h-6h • Liên tỉnh 12h-24h',
    image: '/img/services/transport.webp'
  },
  {
    id: 'bbs',
    code: 'BBS',
    icon: 'truck',
    title: 'BBS - Chuyển phát Hàng nặng & Cồng kềnh (>20kg)',
    subtitle: 'Đội xe chuyên dụng nâng hạ thủy lực - Vận chuyển hàng lô & máy móc',
    badge: 'Giải pháp Doanh nghiệp',
    description: 'Chuyên biệt cho hàng cồng kềnh, máy móc, nội thất, vật tư nông nghiệp & công nghiệp từ 20kg đến 5 tấn với quy trình bốc xếp an toàn chuẩn mực.',
    features: [
      'Đội xe tải chuyên dụng có bửng nâng hạ thủy lực',
      'Điều xe theo khung giờ yêu cầu, lấy tận kho giao tận nơi',
      'Dịch vụ bốc xếp 2 đầu & niêm phong chì an ninh',
      'Bảo hiểm hàng hóa toàn diện 100% giá trị khai báo'
    ],
    sla: 'Điều xe trong 60 phút • Giao hẹn giờ',
    image: '/img/services/freight-forwarding.webp'
  },
  {
    id: 'fulfillment',
    code: 'FULFILLMENT',
    icon: 'warehouse',
    title: 'Fulfillment - Quản lý Kho bãi & Xử lý Đơn hàng',
    subtitle: 'Lưu kho thông minh, đóng gói tự động & xuất kho trong 30 phút',
    badge: 'Tối ưu chi phí',
    description: 'Hệ thống kho bãi hiện đại chuẩn 3PL. Quản lý xuất nhập tồn tự động qua phần mềm WMS, đồng bộ tức thời với sàn TMĐT và website doanh nghiệp.',
    features: [
      'Giảm tới 40% chi phí vận hành kho và nhân sự thủ kho',
      'Xử lý đơn, nhặt hàng & đóng gói tự động chỉ trong 30 phút',
      'Kiểm đếm chất lượng nghiêm ngặt và quản lý hạn sử dụng FIFO/FEFO',
      'Kết nối trực tiếp chặng giao hàng cuối không qua trung gian'
    ],
    sla: 'Xuất kho ≤ 30 phút từ khi nhận đơn',
    image: '/img/services/shipping.webp'
  },
  {
    id: 'value-added',
    code: 'DỊCH VỤ GIA TĂNG',
    icon: 'shield',
    title: 'Hệ sinh thái Dịch vụ Giá trị Gia tăng',
    subtitle: 'Đồng kiểm, Thu hộ COD, Khai giá & Bảo hiểm toàn trình',
    badge: 'Tiện ích nâng cao',
    description: 'Hàng loạt tiện ích bổ trợ chuyên nghiệp bảo vệ tối đa quyền lợi của doanh nghiệp và gia tăng trải nghiệm hài lòng cho người nhận hàng.',
    features: [
      'Khai giá hàng hóa: Cam kết bồi hoàn 100% khi xảy ra sự cố',
      'Đồng kiểm hàng hóa khi giao nhận: Tăng uy tín thương hiệu',
      'Giao hàng một phần: Cho phép người mua chọn mẫu/thử size',
      'Đối soát dòng tiền COD tự động chuyển khoản hàng ngày'
    ],
    sla: 'Đối soát 24/7 • Bồi thường trong 48h',
    image: '/img/services/custom-clearance.webp'
  },
  {
    id: 'ftl-ltl',
    code: 'VẬN TẢI B2B',
    icon: 'layers',
    title: 'Vận chuyển Hàng lô & Nguyên chuyến (FTL/LTL)',
    subtitle: 'Tuyến Bắc - Nam cố định hàng ngày, hợp đồng dài hạn',
    description: 'Dịch vụ vận tải đa tải trọng từ xe tải 1.25 tấn đến container 40 feet, phục vụ vận chuyển nguyên xe hoặc ghép lô liên tỉnh linh hoạt.',
    features: [
      'Lịch trình xe cố định xuất bến 4 chuyến/ngày',
      'Định vị GPS và camera giám sát hành trình thời gian thực',
      'Hỗ trợ hóa đơn VAT, chứng từ điện tử đầy đủ',
      'Chiết khấu hấp dẫn cho hợp đồng sản lượng lớn định kỳ'
    ],
    sla: 'Tuyến Bắc - Nam 48h - 60h',
    image: '/img/transportation.png'
  },
  {
    id: 'cross-border',
    code: 'QUỐC TẾ',
    icon: 'ship',
    title: 'Vận tải Quốc tế & Thủ tục Hải quan',
    subtitle: 'Đường biển FCL/LCL, đường hàng không và thông quan trọn gói',
    description: 'Kết nối mạng lưới cảng biển quốc tế và sân bay vận tải. Tư vấn phân loại mã HS Code, kiểm dịch, xin C/O và làm thủ tục thông quan nhanh chóng.',
    features: [
      'Gom hàng lẻ LCL và hàng nguyên container FCL toàn cầu',
      'Dịch vụ Door-to-Door và kho ngoại quan thông minh',
      'Xử lý hồ sơ hải quan chuyên nghiệp, hạn chế tối đa rủi ro',
      'Bảo hiểm hàng hải quốc tế theo chuẩn hiệp hội bảo hiểm Anh ICC'
    ],
    sla: 'Thông quan trong 24h làm việc',
    image: '/img/cargo-ship.png'
  }
];

export const industries = ['Thương mại điện tử (E-Commerce)', 'Bán lẻ & Chuỗi phân phối', 'Điện máy & Gia dụng', 'Thời trang & Mỹ phẩm', 'Hàng tiêu dùng nhanh (FMCG)', 'Nông sản & Thực phẩm chế biến'];


export interface OperationStep {
  step: string;
  title: string;
  icon: string;
  phase: 'FIRST_MILE' | 'LINEHAUL' | 'LAST_MILE';
  phaseName: string;
  role: string;
  desc: string;
  tech: string;
  output: string;
  sla: string;
}

export const operations: OperationStep[] = [
  {
    step: '01',
    title: 'Tạo & xác nhận đơn',
    icon: 'file',
    phase: 'FIRST_MILE',
    phaseName: 'Chặng Đầu (First-Mile)',
    role: 'Khách hàng / API B2B',
    desc: 'Lên đơn tự động qua Portal hoặc API webhook, hệ thống tự động gán mã vận đơn TMS và sinh nhãn barcode chuẩn GS1.',
    tech: 'REST API Webhook • Portal EDI',
    output: 'Mã vận đơn TMS & Tem nhãn Code 128',
    sla: 'Xác nhận tức thời (< 3s)'
  },
  {
    step: '02',
    title: 'Điều phối lấy hàng',
    icon: 'truck',
    phase: 'FIRST_MILE',
    phaseName: 'Chặng Đầu (First-Mile)',
    role: 'Dispatcher & Tài xế',
    desc: 'Hệ thống tự động gán tài xế khu vực tối ưu nhất, điều hướng qua ứng dụng di động và xác nhận lấy hàng tận nơi.',
    tech: 'Tối ưu lộ trình AI • Mobile Driver App',
    output: 'Biên bản nhận hàng số & GPS điểm lấy',
    sla: 'Lấy hàng ≤ 120 phút'
  },
  {
    step: '03',
    title: 'Nhập kho & cân đo DWS',
    icon: 'scale',
    phase: 'FIRST_MILE',
    phaseName: 'Chặng Đầu (First-Mile)',
    role: 'Thủ kho WMS Inbound',
    desc: 'Quét barcode kiểm đếm tại sàn nhận, máy quét laser 3D tự động đo thể tích CBM và cân trọng lượng chuẩn xác.',
    tech: 'Hệ thống DWS 3D tự động • Cân điện tử',
    output: 'Số đo CBM, Trọng lượng thực & Ảnh kiện',
    sla: 'Xử lý ≤ 15 phút / lô hàng'
  },
  {
    step: '04',
    title: 'Phân loại & gom tuyến',
    icon: 'package',
    phase: 'LINEHAUL',
    phaseName: 'Trục Chính (Linehaul)',
    role: 'Trung tâm Cross-docking Hub',
    desc: 'Băng chuyền chia chọn tự động theo mã hub đích, gom hàng theo tuyến, đóng pallet và bấm chì seal an ninh.',
    tech: 'Máy quét PDA công nghiệp • Seal điện tử',
    output: 'Mã kiện gom tuyến & Số seal niêm phong',
    sla: 'Gom tuyến ≤ 45 phút'
  },
  {
    step: '05',
    title: 'Lập chuyến & xếp tải 3D',
    icon: 'layers',
    phase: 'LINEHAUL',
    phaseName: 'Trục Chính (Linehaul)',
    role: 'Điều độ vận tải liên tỉnh',
    desc: 'Thuật toán tối ưu trọng tải xếp xe, cân đối trục tải xe container/xe tải nặng, lập bảng kê xuất bến Manifest.',
    tech: 'Thuật toán xếp tải 3D • Manifest điện tử',
    output: 'Bảng kê chuyến Manifest & Lệnh xuất bến',
    sla: 'Tối ưu hóa ≥ 95% dung tích xe'
  },
  {
    step: '06',
    title: 'Trung chuyển liên tỉnh GPS',
    icon: 'refresh',
    phase: 'LINEHAUL',
    phaseName: 'Trục Chính (Linehaul)',
    role: 'Trung tâm Vận hành TOC 24/7',
    desc: 'Vận chuyển trục Bắc - Nam qua đường bộ, đường biển hoặc hàng không, giám sát GPS hành trình và cảnh báo lệch tuyến.',
    tech: 'Hộp đen GPS 4G • Cảm biến IoT nhiệt/khóa',
    output: 'Tọa độ GPS 30s/lần & Cảnh báo an toàn',
    sla: 'Đúng giờ cam kết 99.5%'
  },
  {
    step: '07',
    title: 'Hạ tải tại kho đích',
    icon: 'warehouse',
    phase: 'LAST_MILE',
    phaseName: 'Chặng Cuối (Last-Mile)',
    role: 'Kho Outbound nhận hàng',
    desc: 'Xe đến hub đích, nhân viên kiểm tra tình trạng chì niêm phong seal, quét mã dỡ hàng và chia tuyến giao cho shipper.',
    tech: 'Barcode Handheld Scanner • WMS De-consol',
    output: 'Biên bản nhận bàn giao & Danh sách giao',
    sla: 'Hoàn tất phân tuyến ≤ 30 phút'
  },
  {
    step: '08',
    title: 'Giao tận nơi & e-POD',
    icon: 'check-circle',
    phase: 'LAST_MILE',
    phaseName: 'Chặng Cuối (Last-Mile)',
    role: 'Tài xế giao hàng chặng cuối',
    desc: 'Giao hàng tận tay người nhận, thu tiền COD (nếu có), chụp ảnh bằng chứng giao hàng và lấy chữ ký số điện tử e-POD.',
    tech: 'Ký điện tử e-Signature • Định vị Geotag',
    output: 'Chứng từ điện tử e-POD & Biên lai COD',
    sla: 'Cập nhật trạng thái tức thời'
  }
];

export const stats = [
  ['34+', 'Tỉnh thành kết nối'], ['99.5%', 'Tỷ lệ giao đúng cam kết'], ['24/7', 'Giám sát hành trình'], ['8', 'Công đoạn số hóa']
];

export const statusLabels: Record<string, string> = {
  DRAFT: 'Bản nháp',
  CONFIRMED: 'Đã xác nhận',
  CREATED: 'Đã tạo kiện',
  RECEIVED: 'Đã tiếp nhận',
  AT_HUB: 'Đang ở kho',
  PENDING_PICKUP: 'Chờ lấy hàng',
  PICKING_UP: 'Đang lấy hàng',
  PICKED_UP: 'Đã lấy hàng',
  IN_ORIGIN_HUB: 'Đã nhập kho',
  SORTED: 'Đã phân loại',
  LOADED: 'Đã xếp xe',
  IN_TRANSIT: 'Đang trung chuyển',
  ARRIVED_DEST_HUB: 'Đã đến kho đích',
  OUT_FOR_DELIVERY: 'Đang giao hàng',
  DELIVERED: 'Giao thành công',
  DELIVERY_FAILED: 'Giao chưa thành công',
  RETURNED: 'Đã hoàn hàng',
  LOST: 'Thất lạc',
  DAMAGED: 'Hư hỏng',
  CANCELLED: 'Đã hủy',
};
