export interface ServiceFeatureBlock {
  title: string;
  desc: string;
  icon: string;
}

export interface PricingTier {
  route: string;
  weight: string;
  price: string;
  sla: string;
}

export interface ServiceDetailData {
  id: string;
  slug: string;
  name: string;
  category: 'E-Commerce' | 'Business' | 'Logistics & 3PL';
  tagline: string;
  description: string;
  heroImage: string;
  badge: string;
  sla: string;
  keyBenefits: ServiceFeatureBlock[];
  pricingTable: PricingTier[];
  additionalBenefits: string[];
  workflowSteps: { step: string; title: string; desc: string }[];
  faqs: { question: string; answer: string }[];
}

export const serviceDetailsData: Record<string, ServiceDetailData> = {
  bbs: {
    id: 'bbs',
    slug: 'chuyen-phat-hang-nang-bbs',
    name: 'BBS - Chuyển phát Hàng nặng & Cồng kềnh (>100kg)',
    category: 'Business',
    tagline: 'Vận chuyển hàng lô, máy móc, nội thất & vật tư công nghiệp với đội xe tải bửng nâng chuyên dụng.',
    description: 'Dịch vụ BBS chuyên biệt dành cho hàng hóa trên 100kg. Trang bị đội xe nâng hạ thủy lực chuyên nghiệp, hỗ trợ bốc xếp 2 đầu, lấy tận kho giao tận nơi theo yêu cầu của doanh nghiệp.',
    heroImage: '/img/services/transport.webp',
    badge: '',
    sla: 'Điều xe trong 60 phút • Giao hẹn giờ chính xác',
    keyBenefits: [
      {
        title: 'Phương tiện vận chuyển chuyên dụng',
        desc: '100% đội xe tải thùng kín bạt trang bị bửng nâng hạ thủy lực gồm xe 1 tấn 9, 2 tấn 3, 3 tấn 5, 8 tấn, xe 3 chân, đầu kéo, container lạnh và container nóng, đảm bảo an toàn tuyệt đối cho hàng hóa giá trị cao và dễ biến dạng.',
        icon: 'truck'
      },
      {
        title: 'Linh hoạt điều xe theo khung giờ',
        desc: 'Cho phép doanh nghiệp chủ động đặt lịch điều xe theo ca sản xuất, lấy hàng trực tiếp tại cửa kho nhà máy và giao tận điểm bán lẻ hoặc tổng kho trung chuyển.',
        icon: 'clock'
      },
      {
        title: 'Bốc xếp trọn gói & Niêm phong an ninh',
        desc: 'Đội ngũ bốc xếp chuyên nghiệp, hỗ trợ xe nâng, pallet, màng PE co nhiệt và bấm seal chì niêm phong bảo mật tuyệt đối cho toàn bộ kiện hàng.',
        icon: 'shield'
      }
    ],
    pricingTable: [
      { route: 'Bắc - Nam hai đầu: Hà Nội - HCM, HCM - Hà Nội', weight: 'Trên 100kg / Theo m³', price: '2.000 đ/kg hoặc 550.000 đ/m³', sla: '48h - 60h' },
      { route: 'Thuê nguyên xe FTL theo chuyến', weight: '1 tấn 9, 2 tấn 3, 3 tấn 5, 8 tấn, 3 chân, đầu kéo, container lạnh, container nóng', price: 'Báo giá theo km', sla: 'Chạy thẳng xuyên suốt' }
    ],
    additionalBenefits: [
      'Bảo hiểm hàng hóa toàn diện 100% giá trị theo hóa đơn VAT',
      'Cung cấp chứng từ ký nhận giao hàng gốc (POD giấy) trong 48h',
      'Định vị GPS theo dõi thời gian thực vị trí xe trên toàn lộ trình',
      'Chính sách công nợ linh hoạt 30 ngày cho khách hàng doanh nghiệp'
    ],
    workflowSteps: [
      { step: '01', title: 'Tiếp nhận thông tin & Khảo sát', desc: 'Khảo sát kích thước, quy cách đóng gói và địa hình bốc xếp.' },
      { step: '02', title: 'Điều phối xe chuyên dụng', desc: 'Điều xe tải bửng nâng đến tận xưởng đúng khung giờ cam kết.' },
      { step: '03', title: 'Bốc xếp & Bấm seal', desc: 'Chèn lót chống va đập, gia cố dây đai và niêm phong chì.' },
      { step: '04', title: 'Giao nhận & Bàn giao chứng từ', desc: 'Hạ hàng bằng bửng nâng an toàn, ký nhận biên bản bàn giao.' }
    ],
    faqs: [
      {
        question: 'Dịch vụ BBS có hỗ trợ dịch vụ bốc xếp tầng lầu hoặc khiêng vào kho không?',
        answer: 'Có. Đội ngũ BBS cung cấp gói dịch vụ bốc xếp nâng hạ tận nơi, hỗ trợ đưa hàng vào tận vị trí lưu trữ theo yêu cầu.'
      },
      {
        question: 'Cách tính cước đối với các mặt hàng cồng kềnh như thế nào?',
        answer: 'Tuyến Hà Nội - HCM và HCM - Hà Nội có giá 2.000 đ/kg hoặc 550.000 đ/m³. Chuyên viên xác nhận cách tính theo loại hàng, số kiện và tuyến vận chuyển khi báo giá.'
      }
    ]
  },

  fulfillment: {
    id: 'fulfillment',
    slug: 'quan-ly-kho-hang-fulfillment',
    name: 'Fulfillment - Quản lý Kho bãi & Xử lý Đơn hàng',
    category: 'Logistics & 3PL',
    tagline: 'Lưu kho thông minh, tự động nhặt hàng - đóng gói và xuất kho chỉ trong 30 phút.',
    description: 'Hệ thống kho bãi 3PL hiện đại tại các vành đai kinh tế trọng điểm. Tích hợp phần mềm WMS quản lý xuất nhập tồn tự động, đồng bộ trực tiếp với các sàn TMĐT và website doanh nghiệp.',
    heroImage: '/img/services/shipping.webp',
    badge: '',
    sla: 'Xử lý đơn & Xuất kho ≤ 30 phút',
    keyBenefits: [
      {
        title: 'Cắt giảm tới 40% chi phí cố định',
        desc: 'Doanh nghiệp không cần đầu tư thuê kho dài hạn hay duy trì bộ máy nhân sự thủ kho. Chi phí biến đổi linh hoạt theo số lượng pallet và đơn hàng thực tế phát sinh.',
        icon: 'package'
      },
      {
        title: 'Tốc độ hoàn tất đơn hàng vượt trội',
        desc: 'Hệ thống tự động đồng bộ đơn từ Shopee, TikTok Shop, Lazada, WooCommerce và xuất lệnh nhặt hàng (Pick & Pack) tự động, đóng gói chuẩn quy cách chỉ trong 30 phút.',
        icon: 'clock'
      },
      {
        title: 'Kiểm soát tồn kho theo thời gian thực',
        desc: 'Hệ thống WMS quản lý chính xác từng SKU theo số Serial, Lô sản xuất (Lot) và hạn sử dụng (FIFO/FEFO), chống thất thoát hàng hóa 100%.',
        icon: 'layers'
      }
    ],
    pricingTable: [
      { route: 'Phí lưu kho tiêu chuẩn', weight: 'Theo m3 / tháng', price: '120.000 đ / m3', sla: 'Kho mát 24/7' },
      { route: 'Phí xử lý đơn hàng (Pick & Pack)', weight: 'Đơn dưới 3 món', price: '3.500 đ / đơn', sla: 'Xuất kho < 30 phút' },
      { route: 'Vật tư đóng gói tiêu chuẩn', weight: 'Hộp carton + Bubble', price: 'Từ 2.000 đ / hộp', sla: 'Quy chuẩn sàn TMĐT' },
      { route: 'Dán tem phụ / Barcode nhãn', weight: 'Theo kiện sản phẩm', price: '300 đ / nhãn', sla: 'Kiểm tra 100%' }
    ],
    additionalBenefits: [
      'Miễn phí 15 ngày lưu kho đầu tiên cho khách hàng ký hợp đồng năm',
      'Được kết nối trực tiếp với đội xe chuyển phát chặng cuối lấy hàng tại chỗ',
      'Báo cáo tự động chỉ số tồn kho, hàng cận hạn và tỷ lệ quay vòng hàng ngày',
      'Hệ thống camera giám sát an ninh và PCCC tiêu chuẩn quốc gia 24/7'
    ],
    workflowSteps: [
      { step: '01', title: 'Nhập kho & Kiểm đếm', desc: 'Hàng về kho được quét mã barcode, cân đo DWS và xếp vào vị trí ô kệ.' },
      { step: '02', title: 'Đồng bộ đơn tự động', desc: 'Đơn phát sinh trên các kênh bán hàng tự động đổ về WMS.' },
      { step: '03', title: 'Nhặt hàng & Đóng gói', desc: 'Thủ kho nhặt hàng theo lộ trình tối ưu và đóng gói bảo hộ đa lớp.' },
      { step: '04', title: 'Bàn giao vận chuyển', desc: 'Bàn giao ngay cho bưu tá giao hàng mà không cần khâu trung chuyển.' }
    ],
    faqs: [
      {
        question: 'Hệ thống kho Fulfillment có đồng bộ được với phần mềm bán hàng KiotViet, Sapo, Haravan không?',
        answer: 'Có. Chúng tôi cung cấp cổng Open API và ứng dụng kết nối trực tiếp với Sapo, KiotViet, Haravan, Shopee, TikTok Shop, v.v.'
      }
    ]
  },

  'value-added': {
    id: 'value-added',
    slug: 'dich-vu-gia-tang',
    name: 'Hệ sinh thái Dịch vụ Giá trị Gia tăng',
    category: 'Logistics & 3PL',
    tagline: 'Khai giá hàng hóa & Bảo hiểm toàn trình.',
    description: 'Hàng loạt tiện ích bổ trợ chuyên nghiệp bảo vệ tối đa quyền lợi của doanh nghiệp và gia tăng trải nghiệm an tâm, hài lòng cho người mua hàng.',
    heroImage: '/img/services/freight-forwarding.webp',
    badge: '',
    sla: 'Đối soát 24/7 • Bồi thường sự cố trong 48h',
    keyBenefits: [
      {
        title: 'Bảo hiểm khai giá hàng hóa 100%',
        desc: 'Bồi thường 100% giá trị khai báo hóa đơn khi xảy ra sự cố hư hỏng, thất lạc trong quá trình lưu thông hàng hóa.',
        icon: 'shield'
      },

    ],
    pricingTable: [
      { route: 'Khai giá dưới 1 triệu VNĐ', weight: 'Mọi trọng lượng', price: 'Miễn phí', sla: 'Bồi thường 100%' },
      { route: 'Khai giá trên 1 triệu VNĐ', weight: 'Hàng giá trị cao', price: '0.5% giá trị khai', sla: 'Cam kết bồi hoàn 48h' },
    ],
    additionalBenefits: [
      'Miễn phí lưu kho đệm tại bưu cục đích trong 3 ngày',
      'Hỗ trợ thu hồi hàng đổi trả tận nhà người mua chuyển về kho shop',
      'Thông báo tin nhắn SMS / Zalo ZNS trạng thái giao nhận tự động'
    ],
    workflowSteps: [
      { step: '01', title: 'Kích hoạt tùy chọn', desc: 'Chọn các dịch vụ gia tăng mong muốn khi tạo đơn hàng.' },
      { step: '02', title: 'Vận hành đúng quy chuẩn', desc: 'Bưu tá thực hiện nghiêm ngặt theo đúng chỉ dẫn của đơn.' },
      { step: '03', title: 'Xác nhận & Cập nhật', desc: 'Chứng từ giao nhận và tình trạng hàng hóa được cập nhật sau bàn giao.' }
    ],
    faqs: [
      {
        question: 'Mức bồi thường đối với hàng hóa không khai giá là bao nhiêu?',
        answer: 'Hàng hóa không sử dụng dịch vụ khai giá sẽ được bồi thường tối đa 4 lần cước phí vận chuyển theo quy định của Luật Bưu chính.'
      }
    ]
  },

  'ftl-ltl': {
    id: 'ftl-ltl',
    slug: 'van-tai-hang-lo-ftl-ltl',
    name: 'Vận chuyển Hàng lô & Nguyên chuyến (FTL/LTL)',
    category: 'Business',
    tagline: 'Tuyến Bắc - Nam cố định hàng ngày, điều vận xe tải và container nội địa dài hạn.',
    description: 'Dịch vụ vận tải đường bộ chuyên tuyến Bắc - Trung - Nam, xe tải đa tải trọng gồm 1 tấn 9, 2 tấn 3, 3 tấn 5, 8 tấn, 3 chân, đầu kéo, container lạnh và container nóng với hệ thống quản lý TMS và giám sát GPS 24/7.',
    heroImage: '/img/services/fcl-freight.webp',
    badge: '',
    sla: 'Tuyến Bắc - Nam 48h - 60h',
    keyBenefits: [
      {
        title: 'Tuyến chạy cố định 4 chuyến / ngày',
        desc: 'Đảm bảo hàng hóa không bị lưu kho chờ ghép tải, xuất bến đúng lịch trình cam kết bất kể điều kiện thời tiết.',
        icon: 'truck'
      },
      {
        title: 'Đa dạng chủng loại phương tiện',
        desc: 'Hơn 250 đầu xe tải thùng kín, xe container, xe sàn và xe lạnh sẵn sàng đáp ứng mọi hợp đồng vận tải quy mô lớn.',
        icon: 'layers'
      },
      {
        title: 'Hồ sơ pháp lý & Chứng từ minh bạch',
        desc: 'Cung cấp đầy đủ hóa đơn GTGT, hợp đồng vận chuyển nguyên tắc, biên bản giao nhận và bảng kê đối soát chi tiết.',
        icon: 'file'
      }
    ],
    pricingTable: [
      { route: 'Hà Nội - Đà Nẵng (Ghép LTL)', weight: 'Từ 1 tấn', price: '1.200 đ / kg', sla: '24h - 36h' },
      { route: 'Bắc - Nam hai đầu: Hà Nội - HCM, HCM - Hà Nội', weight: 'Theo kg / m³', price: '2.000 đ/kg hoặc 550.000 đ/m³', sla: '48h - 60h' },
      { route: 'Nguyên xe 8 tấn (Hà Nội - Hải Phòng)', weight: 'Tải trọng 8 tấn', price: 'Theo chuyến', sla: 'Trong ngày (4h)' },
      { route: 'Container 40 feet Bắc - Nam', weight: 'Tải trọng 28 tấn', price: 'Theo hợp đồng', sla: '50h - 65h' }
    ],
    additionalBenefits: [
      'Chiết khấu lên tới 15% cho hợp đồng định kỳ trên 6 tháng',
      'Đội ngũ điều độ chuyên trách hỗ trợ theo dõi chuyến xe 24/7'
    ],
    workflowSteps: [
      { step: '01', title: 'Lên lịch điều xe', desc: 'Đăng ký lịch xếp xe trước 2h qua portal vận tải.' },
      { step: '02', title: 'Bốc hàng tại kho', desc: 'Tài xế có mặt đúng giờ, kiểm tra niêm phong.' },
      { step: '03', title: 'Vận chuyển chặng chính', desc: 'Theo dõi GPS hành trình trực tiếp trên bản đồ số.' },
      { step: '04', title: 'Giao hàng & Trả POD', desc: 'Bàn giao người nhận và gửi biên bản POD điện tử.' }
    ],
    faqs: [
      {
        question: 'Có hỗ trợ vận chuyển hàng cấm hay hàng nguy hiểm không?',
        answer: 'Chúng tôi chỉ vận chuyển các mặt hàng hợp pháp theo pháp luật Việt Nam. Hàng nguy hiểm cần có giấy phép vận chuyển chuyên ngành.'
      }
    ]
  },

  'cross-border': {
    id: 'cross-border',
    slug: 'van-tai-quoc-te-hai-quan',
    name: 'Vận tải Quốc tế & Thủ tục Hải quan',
    category: 'Business',
    tagline: 'Đường biển FCL/LCL, đường hàng không quốc tế và khai báo thủ tục hải quan trọn gói.',
    description: 'Kết nối mạng lưới cảng biển quốc tế và sân bay vận tải. Tư vấn phân loại mã HS Code, kiểm dịch, xin C/O và làm thủ tục thông quan nhanh chóng.',
    heroImage: '/img/services/custom-clearance.webp',
    badge: '',
    sla: 'Thông quan trong 24h làm việc',
    keyBenefits: [
      {
        title: 'Mạng lưới đại lý toàn cầu',
        desc: 'Kết nối trực tiếp với hơn 50 hãng tàu và hãng hàng không lớn, cước phí cạnh tranh nhất trên các tuyến châu Á, châu Âu và châu Mỹ.',
        icon: 'ship'
      },
      {
        title: 'Thông quan hải quan chuyên nghiệp',
        desc: 'Đội ngũ chuyên viên chứng từ hơn 10 năm kinh nghiệm xử lý thông quan điện tử VNACCS/VCIS, hạn chế tối đa rủi ro kiểm hóa.',
        icon: 'file'
      },
      {
        title: 'Dịch vụ trọn gói Door to Door',
        desc: 'Nhận hàng tại nhà máy nước ngoài, vận chuyển quốc tế, thông quan và giao hàng đến tận kho tại Việt Nam.',
        icon: 'package'
      }
    ],
    pricingTable: [
      { route: 'Hải Phòng - Thượng Hải (FCL 20ft)', weight: 'Container 20ft', price: 'Theo thời điểm thị trường', sla: '3 - 5 ngày' },
      { route: 'TP.HCM - Singapore (LCL)', weight: 'Theo CBM', price: 'Báo giá theo tuần', sla: '2 - 3 ngày' },
      { route: 'Khai thuê hải quan trọn gói', weight: 'Theo tờ khai', price: 'Từ 600.000 đ / tờ khai', sla: 'Trong 24h' }
    ],
    additionalBenefits: [
      'Tư vấn miễn phí mã HS Code và tối ưu thuế suất nhập khẩu',
      'Hỗ trợ kiểm tra chuyên ngành và thủ tục công bố hợp quy'
    ],
    workflowSteps: [
      { step: '01', title: 'Tư vấn biểu thuế & Booking', desc: 'Kiểm tra chính sách mặt hàng và đặt chỗ hãng tàu/bay.' },
      { step: '02', title: 'Vận chuyển quốc tế', desc: 'Vận chuyển an toàn, cập nhật Bill of Lading.' },
      { step: '03', title: 'Thông quan hàng hóa', desc: 'Truyền tờ khai hải quan điện tử và nộp thuế.' },
      { step: '04', title: 'Kéo hàng về kho', desc: 'Điều xe container kéo hàng từ cảng về kho khách hàng.' }
    ],
    faqs: [
      {
        question: 'Thời gian thông quan hàng nhập khẩu thường mất bao lâu?',
        answer: 'Với luồng xanh: thông quan tức thì. Với luồng vàng: 1 - 2 ngày làm việc. Luồng đỏ: 2 - 3 ngày làm việc sau khi kiểm hóa.'
      }
    ]
  }
};
