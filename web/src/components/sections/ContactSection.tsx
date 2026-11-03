import Image from 'next/image';
import React, { useState } from 'react';
import { logisticsApi } from '../../services/api';
import { SuccessModal } from '../modals/SuccessModal';

export function ContactSection() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [serviceType, setServiceType] = useState('STANDARD_ROAD');
  const [cargoScale, setCargoScale] = useState('Dưới 500 kg / tháng');
  const [errorMessage, setErrorMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successInfo, setSuccessInfo] = useState<{ isOpen: boolean; message: string; requestId?: string }>({
    isOpen: false,
    message: '',
    requestId: '',
  });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage('');

    try {
      const result = await logisticsApi.createInquiry({
        type: 'CONSULTATION',
        contactName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        serviceType: serviceType,
        notes: `Quy mô vận chuyển: ${cargoScale}`,
      });
      setFullName('');
      setEmail('');
      setPhone('');
      setSuccessInfo({
        isOpen: true,
        message: result.message || 'Yêu cầu tư vấn doanh nghiệp của bạn đã được gửi thành công!',
        requestId: result.requestId,
      });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Không thể gửi yêu cầu tư vấn');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="py-16 md:py-24 bg-gradient-to-b from-[#f8fafc] to-[#eef4fb]" id="contact">
      <div className="max-w-7xl mx-auto px-4">
        <div className="bg-white rounded-3xl shadow-[0_20px_60px_-15px_rgba(15,42,72,0.12)] border border-slate-100 overflow-hidden p-6 sm:p-10 lg:p-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            
            {/* Form Left Side */}
            <div className="lg:col-span-6 flex flex-col justify-center">
              {/* Brand mark */}
              <div className="flex items-center gap-2 mb-4">
                <span className="w-7 h-7 rounded-lg bg-blue-600/10 flex items-center justify-center text-blue-600">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </span>
                <span className="text-xs font-bold uppercase tracking-wider text-blue-600 font-title">
                  An Khánh Logistics
                </span>
              </div>

              {/* Title & Description */}
              <h2 className="text-2xl sm:text-3xl lg:text-[2.2rem] font-bold text-slate-900 tracking-tight leading-snug mb-3 font-title">
                Cùng thiết kế phương án vận hành phù hợp
              </h2>
              <p className="text-sm text-slate-500 mb-6 font-desc leading-relaxed">
                Để lại thông tin về nhu cầu vận tải và lưu kho, chuyên viên An Khánh sẽ liên hệ gửi phương án tối ưu chi phí cho bạn.
              </p>

              {/* Contact Form */}
              <form onSubmit={submit} className="space-y-4">
                <div>
                  <label htmlFor="contact-fullname" className="block text-xs font-semibold text-slate-700 mb-1.5 font-desc">
                    Họ và tên <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="contact-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    autoComplete="name"
                    required
                    className="w-full h-11 px-4 rounded-xl bg-slate-50/70 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all font-desc"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="contact-email" className="block text-xs font-semibold text-slate-700 mb-1.5 font-desc">
                      Email doanh nghiệp <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ten@doanhnghiep.vn"
                      autoComplete="email"
                      required
                      className="w-full h-11 px-4 rounded-xl bg-slate-50/70 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all font-desc"
                    />
                  </div>

                  <div>
                    <label htmlFor="contact-phone" className="block text-xs font-semibold text-slate-700 mb-1.5 font-desc">
                      Số điện thoại <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="09xx xxx xxx"
                      autoComplete="tel"
                      required
                      className="w-full h-11 px-4 rounded-xl bg-slate-50/70 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all font-desc"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="contact-service" className="block text-xs font-semibold text-slate-700 mb-1.5 font-desc">
                      Dịch vụ quan tâm
                    </label>
                    <select
                      id="contact-service"
                      value={serviceType}
                      onChange={(e) => setServiceType(e.target.value)}
                      className="w-full h-11 px-4 rounded-xl bg-slate-50/70 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all font-desc cursor-pointer"
                    >
                      <option value="STANDARD_ROAD">Vận tải đường bộ Bắc Nam</option>
                      <option value="EXPRESS_AIR">Hàng không hỏa tốc</option>
                      <option value="LCL_SEA">Đường biển hàng lẻ (LCL)</option>
                      <option value="FCL_SEA">Đường biển Container (FCL)</option>
                      <option value="WAREHOUSE">Kho bãi & Lưu kho</option>
                      <option value="CUSTOMS">Thủ tục hải quan</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="contact-scale" className="block text-xs font-semibold text-slate-700 mb-1.5 font-desc">
                      Sản lượng hàng hóa ước tính
                    </label>
                    <select
                      id="contact-scale"
                      value={cargoScale}
                      onChange={(e) => setCargoScale(e.target.value)}
                      className="w-full h-11 px-4 rounded-xl bg-slate-50/70 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all font-desc cursor-pointer"
                    >
                      <option value="Dưới 500 kg / tháng">Dưới 500 kg / tháng</option>
                      <option value="500 kg - 2 tấn / tháng">500 kg - 2 tấn / tháng</option>
                      <option value="2 - 10 tấn / tháng">2 - 10 tấn / tháng</option>
                      <option value="Trên 10 tấn hoặc nguyên Container">Trên 10 tấn hoặc Container</option>
                    </select>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition-all shadow-md shadow-blue-500/25 active:scale-[0.99] disabled:opacity-60 flex items-center justify-center font-title"
                  >
                    {submitting ? 'Đang gửi yêu cầu…' : 'Gửi yêu cầu tư vấn'}
                  </button>
                </div>

                {errorMessage && (
                  <p
                    className="text-xs font-medium mt-2.5 p-3 rounded-lg bg-red-50 text-red-700 border border-red-200"
                    role="alert"
                  >
                    {errorMessage}
                  </p>
                )}
              </form>
            </div>

            {/* Visual Right Side with Overlay Card */}
            <div className="lg:col-span-6 relative">
              <div className="relative aspect-[4/3] sm:aspect-[16/11] lg:aspect-[4/3] rounded-2xl overflow-hidden shadow-lg border border-slate-100">
                <Image
                  src="/img/contact-logistics.webp"
                  alt="An Khanh Logistics Center & Operations"
                  fill
                  className="object-cover"
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  priority
                />
                
                {/* Subtle gradient vignette */}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/40 via-transparent to-transparent pointer-events-none" />

                {/* Floating Preview Card at Bottom Right */}
                <div className="absolute right-4 bottom-4 sm:right-6 sm:bottom-6 max-w-[210px] sm:max-w-[240px] p-2.5 bg-white/70 backdrop-blur-md rounded-2xl border border-white/60 shadow-xl flex items-center gap-3 transition-transform hover:scale-105">
                  <div className="relative w-14 h-14 rounded-xl overflow-hidden flex-shrink-0 border border-white/80">
                    <Image
                      src="/img/contact-project-thumb.webp"
                      alt="Kho bãi công nghệ cao"
                      fill
                      className="object-cover"
                      sizes="56px"
                    />
                  </div>
                  <div className="min-w-0 pr-1">
                    <span className="block text-[11px] font-bold text-slate-800 font-title leading-tight">
                      Hạ tầng kho bãi & Đội xe GPS
                    </span>
                    <span className="text-[10px] text-slate-600 font-desc flex items-center gap-1 mt-0.5">
                      Xem dự án gần đây
                      <svg className="w-3 h-3 text-blue-600 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 17L17 7M17 7H7M17 7V17" />
                      </svg>
                    </span>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* Success Modal */}
      <SuccessModal
        isOpen={successInfo.isOpen}
        onClose={() => setSuccessInfo((prev) => ({ ...prev, isOpen: false }))}
        title="Yêu cầu tư vấn đã được gửi!"
        message={successInfo.message}
        requestId={successInfo.requestId}
      />
    </section>
  );
}
