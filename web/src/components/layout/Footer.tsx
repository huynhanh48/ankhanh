import React from 'react';
import { runtimeConfig } from '../../config/runtime';

export function Footer() {
  const { brand } = runtimeConfig;
  return (
    <footer className="bg-[#081325] text-slate-400 pt-16 pb-8 border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 mb-14">
          {/* Column 1: Brand Info (4 cols) */}
          <div className="lg:col-span-4">
            <a className="inline-flex items-center gap-3 mb-5 group" href="#top" aria-label="An Khánh Logistics">
              <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shadow-md">
                <svg width="26" height="26" viewBox="0 0 36 36" fill="none">
                  <path d="M7 26L18 8L29 26H23L18 17L13 26H7Z" fill="#006cf0" />
                  <circle cx="18" cy="8" r="2.5" fill="#f59e0b" />
                </svg>
              </div>
              <div className="flex flex-col">
                <span className="text-lg font-extrabold tracking-tight text-white leading-none">
                  {brand.displayName}
                </span>
                <span className="text-[10px] font-bold tracking-[0.25em] text-blue-400 uppercase mt-0.5">
                  LOGISTICS
                </span>
              </div>
            </a>

            <p className="text-slate-400 text-sm leading-relaxed mb-6 max-w-sm">
              Nhà cung ứng giải pháp vận tải đa phương thức, giao nhận quốc tế (Freight Forwarding)
              và quản trị kho bãi 3PL số hóa hàng đầu tại Việt Nam.
            </p>

            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-slate-500">Tổng đài CSKH 24/7:</span>
                <strong className="text-white font-bold text-sm">{brand.hotline || 'Đang cập nhật'}</strong>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-500">Email điều vận:</span>
                <span className="text-slate-300">{brand.dispatchEmail || brand.contactEmail || 'Đang cập nhật'}</span>
              </div>
            </div>
          </div>

          {/* Column 2: Forwarding Services (2 cols) */}
          <div className="lg:col-span-2">
            <h3 className="text-white text-sm font-bold uppercase tracking-wider mb-4">
              Dịch vụ Forwarding
            </h3>
            <ul className="space-y-2.5 list-none p-0 m-0 text-xs">
              <li><a href="#/services/ftl-ltl" className="hover:text-white transition">Vận tải biển FCL / LCL</a></li>
              <li><a href="#/services/bbs" className="hover:text-white transition">Xe đầu kéo Bắc – Nam</a></li>
              <li><a href="#/services/express" className="hover:text-white transition">Chuyển phát hàng không</a></li>
              <li><a href="#/services/fulfillment" className="hover:text-white transition">Kho bãi 3PL Fulfillment</a></li>
              <li><a href="#/services/cross-border" className="hover:text-white transition">Khai báo Hải quan XNK</a></li>
              <li><a href="#/services/value-added" className="hover:text-white transition">Thu hộ COD &amp; Khai giá</a></li>
            </ul>
          </div>

          {/* Column 3: Quick Utilities (3 cols) */}
          <div className="lg:col-span-3">
            <h3 className="text-white text-sm font-bold uppercase tracking-wider mb-4">
              Tiện ích Tra cứu
            </h3>
            <ul className="space-y-2.5 list-none p-0 m-0 text-xs">
              <li><a href="#quick-tools" className="hover:text-white transition">Tra cứu hành trình vận đơn</a></li>
              <li><a href="#quick-tools" className="hover:text-white transition">Bảng dự toán cước phí trực tuyến</a></li>
              <li><a href="#quick-tools" className="hover:text-white transition">Đăng ký tư vấn chuỗi cung ứng</a></li>
              <li><a href="#top" className="hover:text-white transition">Mạng lưới bưu cục &amp; Hub trung chuyển</a></li>
              <li><a href="#operations" className="hover:text-white transition">Quy trình vận hành 8 bước chuẩn FWD</a></li>
              {runtimeConfig.adminPortalUrl && <li>
                <a
                  href={runtimeConfig.adminPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-400 hover:text-blue-300 font-medium transition inline-flex items-center gap-1"
                >
                  <span>Cổng điều hành TMS &amp; WMS</span>
                  <span>↗</span>
                </a>
              </li>}
            </ul>
          </div>

          {/* Column 4: Branch Offices (3 cols) */}
          <div className="lg:col-span-3">
            <h3 className="text-white text-sm font-bold uppercase tracking-wider mb-4">
              Hệ thống Chi nhánh
            </h3>
            <div className="space-y-3.5 text-xs">
              <div>
                <strong className="text-slate-200 block mb-0.5">Trụ sở chính:</strong>
                <p className="text-slate-400 m-0 leading-relaxed">{brand.headquarters || 'Thông tin trụ sở đang được cập nhật.'}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Bottom Bar */}
        <div className="pt-8 border-t border-white/10 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>
            © {new Date().getFullYear()} {brand.legalName || brand.displayName}. Giữ toàn bộ bản quyền.
          </span>
          <div className="flex items-center gap-4">
            <a href="#/legal/terms" className="hover:text-slate-300 transition">Điều khoản vận chuyển</a>
            <span>•</span>
            <a href="#/legal/privacy" className="hover:text-slate-300 transition">Chính sách bảo mật</a>
            <span>•</span>
            <a href="#/legal/compensation" className="hover:text-slate-300 transition">Quy chuẩn bồi thường</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
