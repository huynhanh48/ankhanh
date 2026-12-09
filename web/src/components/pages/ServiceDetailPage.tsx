import React, { useState } from 'react';
import { serviceDetailsData } from '../../data/serviceDetails';
import { Icon } from '../ui/Icon';
import { logisticsApi } from '../../services/api';

interface ServiceDetailPageProps {
  serviceId: string;
  onBackToHome: () => void;
  onNavigateService: (id: string) => void;
  onOpenConsultation: () => void;
  onOpenPricingTool: () => void;
}

export function ServiceDetailPage({
  serviceId,
  onBackToHome,
  onNavigateService,
  onOpenConsultation,
  onOpenPricingTool
}: ServiceDetailPageProps) {
  const service = serviceDetailsData[serviceId] || serviceDetailsData['ftl-ltl'];
  const [phone, setPhone] = useState('');
  const [consultSubmitted, setConsultSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim() || submitting) return;
    setSubmitting(true);
    setConsultSubmitted(false);
    setSubmitError('');
    try {
      await logisticsApi.createInquiry({
        type: 'CONSULTATION',
        contactName: 'Khách yêu cầu gọi lại',
        phone: phone.trim(),
        serviceType: service.id,
        notes: `Yêu cầu tư vấn dịch vụ: ${service.name}`,
      });
      setConsultSubmitted(true);
      setPhone('');
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Không thể gửi yêu cầu tư vấn.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleFaq = (idx: number) => {
    setOpenFaq(prev => (prev === idx ? null : idx));
  };

  const otherServices = Object.values(serviceDetailsData).filter(s => s.id !== service.id);

  return (
    <div className="bg-slate-50 min-h-screen">
      {/* 1. Breadcrumb Navigation */}
      <div className="bg-white border-b border-slate-200 py-3">
        <div className="max-w-7xl mx-auto px-4">
          <nav className="flex items-center gap-2 text-xs font-medium text-slate-500" aria-label="Breadcrumb">
            <button
              type="button"
              className="text-slate-600 hover:text-blue-600 transition flex items-center gap-1 cursor-pointer"
              onClick={onBackToHome}
            >
              <span>Trang chủ</span>
            </button>
            <span className="text-slate-300">/</span>
            <span className="text-slate-600">{service.category}</span>
            <span className="text-slate-300">/</span>
            <span className="text-blue-600 font-semibold truncate">{service.name}</span>
          </nav>
        </div>
      </div>

      {/* 2. Hero Banner Section */}
      <section className="bg-[#081325] text-white py-16 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left Content */}
            <div className="lg:col-span-7">
              <span className="text-blue-400 font-bold text-xs uppercase tracking-widest block mb-3">
                {service.category} • DỊCH VỤ CHUYÊN NGÀNH
              </span>

              <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-white tracking-tight leading-snug mb-4">
                {service.name}
              </h1>

              <p className="text-slate-300 text-base leading-relaxed mb-4">
                {service.tagline}
              </p>

              <p className="text-slate-400 text-sm leading-relaxed mb-6">
                {service.description}
              </p>

              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-white/10 border border-white/15 text-xs text-slate-200 mb-8">
                <Icon name="clock" size={14} className="text-amber-400" />
                <span>Cam kết thời gian: <strong className="text-white font-semibold">{service.sla}</strong></span>
              </div>

              <div className="flex flex-wrap gap-3.5">
                <button
                  type="button"
                  className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition shadow-lg cursor-pointer"
                  onClick={onOpenConsultation}
                >
                  Nhận tư vấn dịch vụ
                </button>
                <button
                  type="button"
                  className="px-6 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm border border-white/20 transition cursor-pointer flex items-center gap-2"
                  onClick={onOpenPricingTool}
                >
                  <Icon name="search" size={14} />
                  <span>Tra cứu &amp; Tính cước</span>
                </button>
                <button
                  type="button"
                  className="px-5 py-3 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 text-sm transition cursor-pointer"
                  onClick={onBackToHome}
                >
                  ← Về trang chủ
                </button>
              </div>
            </div>

            {/* Right Visual */}
            <div className="lg:col-span-5">
              <div className="relative rounded-2xl overflow-hidden shadow-2xl bg-slate-900 aspect-[4/3] border border-white/10">
                <img
                  src={service.heroImage}
                  alt={service.name}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Key Benefits Grid */}
      <section className="py-16 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-blue-600 font-bold text-xs uppercase tracking-widest block mb-2">
              ƯU ĐIỂM NỔI BẬT
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Tại sao chọn {service.name.split('-')[0].trim()} tại An Khánh?
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
            {service.keyBenefits.map((item, idx) => (
              <div
                className="p-6 rounded-2xl bg-slate-50 border border-slate-200 hover:border-blue-300 hover:shadow-md transition"
                key={idx}
              >
                <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-600 flex items-center justify-center mb-4">
                  <Icon name={item.icon} size={20} />
                </div>
                <h3 className="text-base font-bold text-slate-900 mb-2">{item.title}</h3>
                <p className="text-slate-600 text-xs sm:text-sm leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          {/* Value Checklist */}
          <div className="p-6 sm:p-8 rounded-2xl bg-slate-900 text-white">
            <h3 className="text-base font-bold text-white mb-4">Cam kết quyền lợi khách hàng</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-slate-300">
              {service.additionalBenefits.map((b, idx) => (
                <div className="flex items-center gap-2.5" key={idx}>
                  <span className="w-4 h-4 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold text-xs flex-shrink-0">✓</span>
                  <span>{b}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Pricing & Specification Table */}
      <section className="py-16 bg-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <span className="text-blue-600 font-bold text-xs uppercase tracking-widest block mb-2">
              BẢNG GIÁ THAM KHẢO &amp; TIÊU CHUẨN
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mb-2">
              Khung cước phí &amp; Thời gian vận chuyển
            </h2>
            <p className="text-slate-600 text-sm">
              Bảng giá công khai áp dụng toàn quốc, cam kết không phát sinh phụ phí ẩn.
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm mb-4">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-100 text-slate-700 font-bold uppercase text-[11px] tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="p-4">Tuyến vận chuyển / Hạng mục</th>
                    <th className="p-4">Mức trọng lượng / Quy chuẩn</th>
                    <th className="p-4">Mức cước tiêu chuẩn</th>
                    <th className="p-4">Thời gian giao hàng (SLA)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {service.pricingTable.map((row, idx) => (
                    <tr className="hover:bg-slate-50 transition" key={idx}>
                      <td className="p-4 font-semibold text-slate-900">{row.route}</td>
                      <td className="p-4 text-slate-600">{row.weight}</td>
                      <td className="p-4 font-bold text-blue-600">{row.price}</td>
                      <td className="p-4 text-slate-600 flex items-center gap-1.5">
                        <Icon name="clock" size={12} className="text-amber-500" />
                        <span>{row.sla}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Icon name="info" size={14} className="text-blue-600 flex-shrink-0" />
            <span>
              * Đối với khách hàng doanh nghiệp, sàn TMĐT có sản lượng lớn định kỳ, vui lòng liên hệ trực tiếp để nhận chính sách chiết khấu lũy tiến lên tới 25%.
            </span>
          </div>
        </div>
      </section>

      {/* 5. 4-Step Operational Workflow */}
      <section className="py-16 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <span className="text-blue-600 font-bold text-xs uppercase tracking-widest block mb-2">
              QUY TRÌNH TIẾP NHẬN
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Quy trình vận hành 4 bước tinh gọn
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {service.workflowSteps.map((st) => (
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-center relative" key={st.step}>
                <span className="text-2xl font-black text-blue-600 block mb-2">{st.step}</span>
                <h3 className="text-sm font-bold text-slate-900 mb-2">{st.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{st.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Consultation Lead Form Banner */}
      <section className="py-12 bg-[#081325] text-white">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <h3 className="text-xl sm:text-2xl font-extrabold mb-2">
            Nhận tư vấn giải pháp {service.name.split('-')[0].trim()} miễn phí
          </h3>
          <p className="text-slate-400 text-sm mb-6 max-w-xl mx-auto">
            Để lại số điện thoại, chuyên viên kinh doanh sẽ liên hệ hỗ trợ bạn.
          </p>

          <form className="max-w-md mx-auto" onSubmit={handlePhoneSubmit}>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="tel"
                placeholder="Nhập số điện thoại của bạn *"
                className="flex-1 px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder-slate-400 text-sm focus:outline-none focus:border-blue-400"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition shadow-lg cursor-pointer flex-shrink-0"
              >
                Đăng ký tư vấn
              </button>
            </div>
            {submitError && <p role="alert" className="text-red-300 text-xs mt-3">{submitError}</p>}
            {consultSubmitted && (
              <p className="text-emerald-400 text-xs mt-3">
                ✓ Cảm ơn bạn! Chuyên viên An Khánh Logistics sẽ liên hệ với bạn trong ít phút.
              </p>
            )}
          </form>
        </div>
      </section>

      {/* 7. Service FAQs */}
      <section className="py-16 bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4">
          <div className="text-center mb-10">
            <span className="text-blue-600 font-bold text-xs uppercase tracking-widest block mb-2">
              CÂU HỎI THƯỜNG GẶP
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Hỏi đáp về dịch vụ {service.name.split('-')[0].trim()}
            </h2>
          </div>

          <div className="space-y-3">
            {service.faqs.map((faq, idx) => (
              <div
                className="border border-slate-200 rounded-xl overflow-hidden cursor-pointer"
                key={idx}
                onClick={() => toggleFaq(idx)}
              >
                <div className="p-4 bg-slate-50 flex items-center justify-between gap-4">
                  <strong className="text-sm text-slate-900">{faq.question}</strong>
                  <span className="text-base text-slate-400 font-bold">{openFaq === idx ? '−' : '+'}</span>
                </div>
                {openFaq === idx && (
                  <div className="p-4 bg-white text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-slate-100">
                    <p>{faq.answer}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Explore Other Services Bar */}
      <section className="py-16 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-xl font-bold text-slate-900">Khám phá các dịch vụ khác</h3>
            <button
              type="button"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 transition cursor-pointer"
              onClick={onBackToHome}
            >
              ← Về trang chủ
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {otherServices.map((item) => (
              <div
                className="p-4 rounded-xl bg-white border border-slate-200 hover:border-blue-400 hover:shadow-md transition cursor-pointer flex flex-col justify-between"
                key={item.id}
                onClick={() => {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                  onNavigateService(item.id);
                }}
              >
                <div>
                  <span className="text-[10px] uppercase font-bold text-blue-600 block mb-1">
                    {item.category}
                  </span>
                  <h4 className="text-xs font-bold text-slate-900 mb-1 line-clamp-2">
                    {item.name}
                  </h4>
                </div>
                <span className="text-xs font-semibold text-blue-600 mt-3 inline-flex items-center">
                  <span>Chi tiết</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
