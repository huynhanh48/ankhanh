import React from 'react';
import { stats } from '../../data/siteContent';
import { Icon } from '../ui/Icon';

const shippingPartners = [
  'Maersk Line',
  'MSC Mediterranean',
  'CMA CGM Group',
  'ONE (Ocean Network)',
  'COSCO Shipping',
  'Vietnam Airlines Cargo',
  'Vietjet Air Cargo',
  'VLA Logistics'
];

export function TrustSection() {
  return (
    <section className="py-20 bg-white" id="trust">
      <div className="max-w-7xl mx-auto px-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Visual with Badge */}
          <div className="lg:col-span-5 relative">
            <div className="relative rounded-2xl overflow-hidden shadow-2xl bg-slate-900 aspect-[4/3] lg:aspect-[3/4]">
              <img
                src="/img/about.webp"
                alt="Hạ tầng kho bãi và đội ngũ vận hành An Khánh Logistics"
                className="w-full h-full object-cover"
                loading="lazy"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent" />
            </div>

            {/* Experience badge */}
            <div className="absolute -bottom-5 left-4 sm:bottom-6 sm:left-6 bg-white/95 backdrop-blur-md px-5 py-3.5 sm:px-6 sm:py-4 rounded-2xl shadow-2xl shadow-slate-900/25 border border-white/80 inline-flex items-center gap-4">
              <span className="text-3xl sm:text-4xl font-black tracking-tight leading-none text-blue-600">
                15+
              </span>
              <div className="w-px h-8 bg-slate-200" />
              <div>
                <span className="block text-xs sm:text-[13px] font-bold text-slate-900 uppercase tracking-wider leading-tight">
                  Năm Kinh Nghiệm
                </span>
                <span className="block text-[11px] sm:text-xs text-slate-500 font-medium leading-tight mt-1">
                  Vận Tải &amp; Giao Nhận
                </span>
              </div>
            </div>
          </div>

          {/* Core Content */}
          <div className="lg:col-span-7">
            <span className="text-blue-600 font-bold text-xs uppercase tracking-widest block mb-2">
              NĂNG LỰC HẠ TẦNG &amp; AN TOÀN VẬN HÀNH
            </span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight mb-4">
              Kiểm Soát Toàn Hành Trình
            </h2>
            <p className="text-slate-600 text-base leading-relaxed mb-8">
              Hệ thống kết hợp đội xe chuyên dụng, kho trung chuyển hiện đại, giám sát định vị GPS 24/7
              và quy trình đối soát tự động giúp doanh nghiệp hoàn toàn yên tâm về tiến độ và an toàn hàng hóa.
            </p>

            {/* Features / Operational Commitments Cards in Template Style */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
              {[
                {
                  title: 'Giám sát thời gian thực',
                  desc: 'Hành trình luôn minh bạch',
                  icon: (
                    <div className="w-12 h-12 rounded-2xl bg-blue-50/90 text-blue-600 flex items-center justify-center flex-shrink-0">
                      <div className="w-6 h-6 rounded-full border-2 border-blue-500 flex items-center justify-center">
                        <div className="w-2.5 h-2.5 rounded-full border-2 border-blue-500" />
                      </div>
                    </div>
                  ),
                },
                {
                  title: 'Kiểm soát chính xác',
                  desc: 'Cân nặng & tải trọng',
                  icon: (
                    <div className="w-12 h-12 rounded-2xl bg-blue-50/90 text-blue-600 flex items-center justify-center flex-shrink-0">
                      <div className="w-6 h-6 rounded-md border-2 border-blue-500 flex items-center justify-center">
                        <div className="w-2.5 h-2.5 bg-blue-500 rounded-xs" />
                      </div>
                    </div>
                  ),
                },
                {
                  title: 'Giao nhận số hóa',
                  desc: 'e-POD & đối soát',
                  icon: (
                    <div className="w-12 h-12 rounded-2xl bg-blue-50/90 text-blue-600 flex items-center justify-center flex-shrink-0">
                      <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                  ),
                },
              ].map((item, idx) => (
                <div
                  key={idx}
                  className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-[0_2px_12px_rgba(15,42,72,0.04)] hover:shadow-lg hover:border-blue-300 transition-all duration-200 flex items-center gap-4"
                >
                  {item.icon}
                  <div className="min-w-0">
                    <h4 className="text-[15px] font-bold text-slate-900 leading-snug tracking-tight font-title">
                      {item.title}
                    </h4>
                    <p className="text-[13px] text-slate-500 leading-normal mt-0.5 font-desc">
                      {item.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Operational Commitments Cards */}
            <div className="space-y-3.5">
              {[
                {
                  title: 'Đối soát cân nặng và thể tích nghiêm ngặt',
                  desc: 'Kiểm soát chặt chẽ tại cửa nhập kho, ngăn chặn triệt để phát sinh lệch cước.',
                },
                {
                  title: 'Giám sát hành trình GPS & cảm biến nhiệt độ',
                  desc: 'Theo dõi thời gian thực 24/7, chuyên biệt cho hàng đông lạnh và hàng giá trị cao.',
                },
                {
                  title: 'Cảnh báo quá tải trọng trước khi xuất bến',
                  desc: 'Bảo đảm an toàn giao thông, tuân thủ tiêu chuẩn tải trọng trên toàn hành trình.',
                },
                {
                  title: 'Ký nhận điện tử e-POD kèm ảnh hiện trường',
                  desc: 'Minh bạch dữ liệu giao nhận, đối soát dòng tiền thu hộ COD chuẩn xác trong ngày.',
                },
              ].map((item, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-slate-50/80 hover:bg-white border border-slate-200/80 hover:border-blue-300 hover:shadow-md transition-all duration-200 flex items-start sm:items-center gap-4 group"
                >
                  <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center flex-shrink-0 group-hover:bg-blue-600 group-hover:text-white transition-colors duration-200 shadow-xs">
                    <Icon name="check-circle" size={20} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-[17px] sm:text-[18px] font-bold text-slate-900 leading-snug tracking-tight">
                      {item.title}
                    </h4>
                    <p className="text-[15px] sm:text-[15.5px] text-slate-600 leading-normal mt-0.5">
                      {item.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Shipping Lines & Carriers Trust Strip */}
        <div className="mt-16 pt-10 border-t border-slate-200">
          <div className="text-center mb-6">
            <span className="text-xs font-bold uppercase tracking-widest text-slate-400">
              HÃNG TÀU &amp; ĐỐI TÁC HÀNG KHÔNG LIÊN KẾT TOÀN CẦU
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {shippingPartners.map((partner) => (
              <span
                className="px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600 hover:text-blue-600 hover:border-blue-300 transition cursor-default shadow-sm"
                key={partner}
              >
                {partner}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
