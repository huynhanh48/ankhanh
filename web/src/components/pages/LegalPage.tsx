type LegalDocument = 'terms' | 'privacy' | 'compensation';

interface LegalPageProps {
  document: LegalDocument;
  onBackToHome: () => void;
}

const content: Record<LegalDocument, { title: string; introduction: string; sections: Array<{ title: string; body: string }> }> = {
  terms: {
    title: 'Điều khoản vận chuyển',
    introduction: 'Các nguyên tắc chung áp dụng khi khách hàng sử dụng dịch vụ vận tải và logistics của An Khánh.',
    sections: [
      { title: 'Phạm vi dịch vụ', body: 'Phạm vi, tuyến vận chuyển, thời gian dự kiến và phụ phí được xác nhận trên báo giá hoặc hợp đồng cụ thể.' },
      { title: 'Trách nhiệm khách hàng', body: 'Khách hàng cung cấp thông tin hàng hóa chính xác, đóng gói phù hợp và khai báo đầy đủ hàng hạn chế hoặc có điều kiện.' },
      { title: 'Tra cứu và thời gian giao', body: 'Trạng thái tra cứu mang tính cập nhật vận hành. Thời gian giao có thể thay đổi do thời tiết, kiểm hóa hoặc sự kiện bất khả kháng.' }
    ]
  },
  privacy: {
    title: 'Chính sách bảo mật',
    introduction: 'An Khánh chỉ xử lý dữ liệu cần thiết để báo giá, vận chuyển, hỗ trợ khách hàng và bảo vệ hệ thống.',
    sections: [
      { title: 'Dữ liệu thu thập', body: 'Thông tin liên hệ, thông tin lô hàng, lịch sử yêu cầu và dữ liệu kỹ thuật cần thiết cho việc cung cấp dịch vụ.' },
      { title: 'Mục đích sử dụng', body: 'Dữ liệu được dùng để thực hiện dịch vụ, liên hệ hỗ trợ, đối soát, phòng chống gian lận và tuân thủ nghĩa vụ pháp lý.' },
      { title: 'Bảo vệ và chia sẻ', body: 'Dữ liệu được giới hạn theo quyền truy cập và chỉ chia sẻ với đơn vị thực hiện dịch vụ hoặc cơ quan có thẩm quyền khi pháp luật yêu cầu.' }
    ]
  },
  compensation: {
    title: 'Quy chuẩn bồi thường',
    introduction: 'Nguyên tắc tiếp nhận và xử lý yêu cầu bồi thường đối với mất mát hoặc hư hỏng hàng hóa.',
    sections: [
      { title: 'Hồ sơ yêu cầu', body: 'Khách hàng cần cung cấp mã vận đơn, chứng từ giá trị hàng, hình ảnh hiện trạng và biên bản giao nhận liên quan.' },
      { title: 'Nguyên tắc xác minh', body: 'Mức trách nhiệm được xác định theo hợp đồng, giá trị khai báo, nguyên nhân thiệt hại và quy định pháp luật áp dụng.' },
      { title: 'Thời hạn xử lý', body: 'Thời hạn phản hồi và giải quyết chính thức được ghi trong hợp đồng hoặc điều kiện dịch vụ đã được hai bên xác nhận.' }
    ]
  }
};

export function LegalPage({ document, onBackToHome }: LegalPageProps) {
  const page = content[document];
  return (
    <section className="section legal-page" aria-labelledby="legal-page-title">
      <div className="container legal-page__container">
        <button type="button" className="button button--outline" onClick={onBackToHome}>Về trang chủ</button>
        <span className="eyebrow">Thông tin pháp lý</span>
        <h1 id="legal-page-title">{page.title}</h1>
        <p className="lead">{page.introduction}</p>
        <div className="legal-page__sections">
          {page.sections.map((section) => (
            <article key={section.title}><h2>{section.title}</h2><p>{section.body}</p></article>
          ))}
        </div>
        <p className="legal-page__notice">Nội dung cuối cùng cần được đại diện pháp lý của doanh nghiệp phê duyệt trước khi phát hành chính thức.</p>
      </div>
    </section>
  );
}
