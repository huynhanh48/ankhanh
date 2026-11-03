const technologies = [
  ['Control Tower', 'Một màn hình theo dõi đơn hàng, chuyến xe, kho và ngoại lệ vận hành.'],
  ['Mobility', 'Tài xế nhận việc, quét mã, cập nhật hành trình và POD ngay trên thiết bị di động.'],
  ['Data & API', 'Chuẩn hóa dữ liệu vận tải và sẵn sàng kết nối ERP, OMS hoặc kênh bán hàng.'],
  ['IoT & GPS', 'Kết nối vị trí phương tiện và thiết bị kho để giám sát theo thời gian thực.']
];

export function TechnologySection() {
  return <section className="section section--soft" id="technology"><div className="container">
    <div className="section-heading"><div><span className="eyebrow">Tự chủ công nghệ</span><h2>Hạ tầng số cho logistics hiện đại</h2></div><p>Giảm thao tác thủ công, tăng khả năng dự báo và tạo một nguồn dữ liệu vận hành thống nhất.</p></div>
    <div className="technology-grid">{technologies.map(([title, description], index) => <article key={title}><span>0{index + 1}</span><h3>{title}</h3><p>{description}</p></article>)}</div>
  </div></section>;
}
