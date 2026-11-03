import React from 'react';
import { solutions, industries } from '../../data/siteContent';
import { Icon } from '../ui/Icon';

interface SolutionsSectionProps {
  onSelectService?: (serviceId: string) => void;
}

const defaultServiceImages: Record<string, string> = {
  'ftl-ltl': '/img/services/fcl-freight.webp',
  'bbs': '/img/services/transport.webp',
  'express': '/img/services/air-freight.webp',
  'fulfillment': '/img/services/shipping.webp',
  'cross-border': '/img/services/custom-clearance.webp',
  'value-added': '/img/services/freight-forwarding.webp'
};

export function SolutionsSection({ onSelectService }: SolutionsSectionProps) {
  const handleServiceClick = (id: string, e: React.MouseEvent) => {
    if (onSelectService) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      onSelectService(id);
    }
  };

  return (
    <section className="py-20 bg-slate-50 border-t border-slate-200" id="solutions">
      <div className="max-w-7xl mx-auto px-4">
        {/* Section Heading: Logis Benchmark */}
        <div className="text-center max-w-3xl mx-auto mb-14">
          <span className="text-blue-600 font-bold text-xs uppercase tracking-widest block mb-2">
            HỆ THỐNG DỊCH VỤ VẬN TẢI &amp; GIAO NHẬN
          </span>
          <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight mb-4">
            Dịch Vụ Vận Chuyển
          </h2>
          <p className="text-slate-600 text-base leading-relaxed">
            Hạ tầng vận tải đa phương thức kết nối toàn diện 63 tỉnh thành và cửa ngõ cảng biển quốc tế.
            Mỗi giải pháp được thiết kế tối ưu theo đặc thù hàng hóa và cam kết SLA minh bạch.
          </p>
        </div>

        {/* 6-Card Services Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {solutions.map((item) => {
            const cardImg = defaultServiceImages[item.id] || item.image || '/img/services/fcl-freight.webp';

            return (
              <article
                className="group bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm hover:shadow-xl hover:-translate-y-1 transition duration-300 flex flex-col"
                key={item.id}
                id={`service-${item.id}`}
              >
                {/* Card Media */}
                <div className="relative h-52 overflow-hidden bg-slate-900">
                  <img
                    src={cardImg}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-500 opacity-90"
                    loading="lazy"
                  />
                </div>


                {/* Card Body */}
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 mb-2.5 group-hover:text-blue-600 transition">
                      <a
                        href={`#/services/${item.id}`}
                        onClick={(e) => handleServiceClick(item.id, e)}
                      >
                        {item.title}
                      </a>
                    </h3>

                    <p className="text-slate-600 text-sm leading-relaxed mb-4 line-clamp-3">
                      {item.description}
                    </p>
                  </div>

                  <div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium mb-4 pb-4 border-b border-slate-100">
                      <Icon name="clock" size={13} className="text-amber-500" />
                      <span>{item.sla}</span>
                    </div>

                    <a
                      href={`#/services/${item.id}`}
                      className="inline-flex items-center text-xs font-bold text-blue-600 hover:text-blue-700 transition uppercase tracking-wider"
                      onClick={(e) => handleServiceClick(item.id, e)}
                    >
                      <span>Xem chi tiết dịch vụ</span>
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Industry Strip at Bottom */}
        <div className="mt-14 p-6 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-slate-900 text-sm font-bold flex-shrink-0">
            <Icon name="layers" size={18} className="text-blue-600" />
            <span>Ngành hàng phục vụ chuyên sâu:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {industries.map((item) => (
              <span
                className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition cursor-default"
                key={item}
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
