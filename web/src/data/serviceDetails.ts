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
  express: {
    id: 'express',
    slug: 'giao-hang-tan-noi-express',
    name: 'Express - Chuyển phát nhanh Toàn quốc (<20kg)',
    category: 'E-Commerce',
    tagline: 'Lấy hàng tận nơi - Giao tận tay khắp 63 tỉnh thành với chuẩn vận hành minh bạch thời gian thực.',
    description: 'Dịch vụ Express vận chuyển giao tận nhà - lấy tận nơi với các sản phẩm có khối lượng <20kg toàn quốc. Giải pháp tối ưu chi phí và tỷ lệ giao thành công cho các nhà bán hàng trực tuyến và doanh nghiệp bán lẻ.',
    heroImage: '/img/services/air-freight.webp',
    badge: '',
    sla: 'Nội thành 2h - 6h • Liên tỉnh 12h - 24h',
    keyBenefits: [
      {
        title: 'Tiết kiệm thời gian & chi phí',
        desc: 'Cam kết giao hàng nhanh, đúng người, đúng thời điểm với tiêu chuẩn giao hàng minh bạch theo thời gian thực. Giúp nhà bán tối ưu tỷ lệ thành công & nâng cao hiệu quả chi phí.',
        icon: 'clock'
      },
      {
        title: 'Tùy chỉnh kịch bản vận hành',
        desc: 'Cho phép dễ dàng xây dựng kịch bản vận hành phù hợp với đặc tính của từng sản phẩm, phục vụ đa dạng các ngành hàng thời trang, mỹ phẩm, đồ gia dụng của nhà bán và thị trường.',
        icon: 'layers'
      },
      {
        title: 'Quản lý dòng tiền thông minh, minh bạch',
        desc: 'Đối soát tiền COD tự động, minh bạch, nhanh chóng và linh hoạt chuyển khoản hàng ngày giúp các nhà bán chủ động kế hoạch kinh doanh và xoay vòng vốn hiệu quả hơn.',
        icon: 'shield'
      }
    ],
    pricingTable: [
      { route: 'Nội thành Hà Nội / TP.HCM', weight: 'Dưới 3kg', price: '16.500 đ', sla: 'Trong ngày (4h - 6h)' },
      { route: 'Ngoại thành Hà Nội / TP.HCM', weight: 'Dưới 3kg', price: '22.000 đ', sla: '6h - 12h' },
      { route: 'Tuyến Liên tỉnh Đặc biệt (HN - HCM - ĐN)', weight: 'Dưới 2kg', price: '28.000 đ', sla: '24h - 36h' },
      { route: 'Tuyến Liên tỉnh toàn quốc', weight: 'Dưới 2kg', price: '32.000 đ', sla: '36h - 48h' }
    ],
    additionalBenefits: [
      'Miễn phí lấy hàng tận nhà không giới hạn số lượng',
      'Miễn phí cước thu hộ tiền COD toàn quốc',
      'Miễn phí giao lại lên tới 3 lần trước khi hoàn hàng',
      'Hỗ trợ đổi địa chỉ giao hàng miễn phí lần đầu',
      'Ký nhận điện tử e-POD có kèm ảnh chụp gói hàng thực tế'
    ],
    workflowSteps: [
      { step: '01', title: 'Tạo đơn hàng', desc: 'Lên đơn trên App hoặc đẩy đơn qua API tự động chỉ trong 3 giây.' },
      { step: '02', title: 'Lấy hàng tận nơi', desc: 'Bưu tá đến lấy hàng tận nhà / kho shop theo khung giờ hẹn.' },
      { step: '03', title: 'Chia chọn & Trung chuyển', desc: 'Băng chuyền tự động phân loại theo tuyến liên tỉnh bằng mã vạch GS1.' },
      { step: '04', title: 'Giao tận tay & Đối soát', desc: 'Giao người nhận, thu tiền COD và đối soát tự động về tài khoản ví.' }
    ],
    faqs: [
      {
        question: 'Dịch vụ Express tiếp nhận các kiện hàng có khối lượng tối đa là bao nhiêu?',
        answer: 'Dịch vụ Express nhận các kiện hàng có trọng lượng tối đa 20kg và kích thước cạnh dài nhất không vượt quá 100cm.'
      },
      {
        question: 'Tiền thu hộ COD được đối soát và chuyển khoản vào thời gian nào?',
        answer: 'Hệ thống tự động đối soát và chuyển khoản vào tài khoản ngân hàng định kỳ 3 lần/tuần (Thứ 2, Thứ 4, Thứ 6) hoặc hàng ngày theo đăng ký.'
      },
      {
        question: 'Nếu người nhận vắng nhà, kiện hàng sẽ được xử lý như thế nào?',
        answer: 'Bưu tá sẽ chủ động liên hệ hẹn lại giờ giao và hỗ trợ giao lại tối đa 3 lần hoàn toàn miễn phí.'
      }
    ]
  },

  bbs: {
    id: 'bbs',
    slug: 'chuyen-phat-hang-nang-bbs',
    name: 'BBS - Chuyển phát Hàng nặng & Cồng kềnh (>20kg)',
    category: 'Business',
    tagline: 'Vận chuyển hàng lô, máy móc, nội thất & vật tư công nghiệp với đội xe tải bửng nâng chuyên dụng.',
    description: 'Dịch vụ BBS chuyên biệt dành cho hàng hóa từ 20kg đến 5 tấn. Trang bị đội xe nâng hạ thủy lực chuyên nghiệp, hỗ trợ bốc xếp 2 đầu, lấy tận kho giao tận nơi theo yêu cầu của doanh nghiệp.',
    heroImage: '/img/services/transport.webp',
    badge: '',
    sla: 'Điều xe trong 60 phút • Giao hẹn giờ chính xác',
    keyBenefits: [
      {
        title: 'Phương tiện vận chuyển chuyên dụng',
        desc: '100% đội xe tải thùng kín bạt trang bị bửng nâng hạ thủy lực tải trọng từ 1.5 tấn đến 15 tấn, đảm bảo an toàn tuyệt đối cho hàng hóa giá trị cao và dễ biến dạng.',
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
      { route: 'Nội tỉnh / Bán kính < 30km', weight: '20kg - 100kg', price: '95.000 đ', sla: 'Trong vòng 6h' },
      { route: 'Tuyến Bắc - Nam (Hà Nội - TP.HCM)', weight: '100kg - 500kg', price: '1.450 đ / kg', sla: '48h - 60h' },
      { route: 'Tuyến Liên tỉnh Miền Bắc', weight: '500kg - 2 tấn', price: '850 đ / kg', sla: '24h - 36h' },
      { route: 'Thuê nguyên xe FTL theo chuyến', weight: 'Xe tải 5 tấn', price: 'Báo giá theo km', sla: 'Chạy thẳng xuyên suốt' }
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
        answer: 'Cước phí được tính dựa trên số lớn hơn giữa trọng lượng thực tế (kg) và trọng lượng quy đổi thể tích theo công thức: (Dài x Rộng x Cao cm) / 5000.'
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
    tagline: 'Đồng kiểm, Thu hộ COD, Khai giá hàng hóa & Bảo hiểm toàn trình.',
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
      {
        title: 'Đồng kiểm hàng hóa khi giao nhận',
        desc: 'Cho phép người nhận mở hộp kiểm tra đúng mẫu mã trước khi thanh toán, tạo dựng uy tín và hạn chế khiếu nại trả hàng.',
        icon: 'package'
      },
      {
        title: 'Dịch vụ giao hàng một phần',
        desc: 'Hỗ trợ khách hàng thử size, chọn màu tại chỗ và thu tiền đúng số lượng khách giữ lại, hoàn trả các sản phẩm còn lại.',
        icon: 'truck'
      }
    ],
    pricingTable: [
      { route: 'Khai giá dưới 1 triệu VNĐ', weight: 'Mọi trọng lượng', price: 'Miễn phí', sla: 'Bồi thường 100%' },
      { route: 'Khai giá trên 1 triệu VNĐ', weight: 'Hàng giá trị cao', price: '0.5% giá trị khai', sla: 'Cam kết bồi hoàn 48h' },
      { route: 'Đồng kiểm hàng hóa', weight: 'Theo đơn hàng', price: 'Miễn phí', sla: 'Áp dụng toàn quốc' },
      { route: 'Giao hàng một phần', weight: 'Hàng thời trang/mẫu', price: '5.000 đ / đơn', sla: 'Giao tận nơi' }
    ],
    additionalBenefits: [
      'Miễn phí lưu kho đệm tại bưu cục đích trong 3 ngày',
      'Hỗ trợ thu hồi hàng đổi trả tận nhà người mua chuyển về kho shop',
      'Thông báo tin nhắn SMS / Zalo ZNS trạng thái giao nhận tự động'
    ],
    workflowSteps: [
      { step: '01', title: 'Kích hoạt tùy chọn', desc: 'Chọn các dịch vụ gia tăng mong muốn khi tạo đơn hàng.' },
      { step: '02', title: 'Vận hành đúng quy chuẩn', desc: 'Bưu tá thực hiện nghiêm ngặt theo đúng chỉ dẫn của đơn.' },
      { step: '03', title: 'Xác nhận & Cập nhật', desc: 'Trạng thái đồng kiểm và số tiền thực thu được cập nhật thời gian thực.' }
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
    description: 'Dịch vụ vận tải đường bộ chuyên tuyến Bắc - Trung - Nam, xe tải đa tải trọng từ 1.25 tấn đến container 40 feet với hệ thống quản lý TMS và giám sát GPS 24/7.',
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
      { route: 'Hà Nội - TP.HCM (Ghép LTL)', weight: 'Từ 1 tấn', price: '1.850 đ / kg', sla: '48h - 60h' },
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
