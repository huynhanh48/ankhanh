import React, { useState, useEffect, useRef } from 'react';
import { Icon } from '../ui/Icon';
import { runtimeConfig } from '../../config/runtime';

interface HeaderProps {
  onOpenPortal?: () => void;
  onOpenConsultation?: () => void;
  onNavigateService?: (serviceId: string) => void;
  onNavigateHome?: () => void;
  currentServiceId?: string | null;
}

export function Header({
  onOpenPortal,
  onOpenConsultation,
  onNavigateService,
  onNavigateHome,
  currentServiceId
}: HeaderProps) {
  const { brand } = runtimeConfig;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [currentLang, setCurrentLang] = useState<'VI' | 'EN'>('VI');
  const [isLangOpen, setIsLangOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setIsLangOpen(false);
        setActiveDropdown(null);
      }
    };
    document.addEventListener('click', handleDocumentClick);
    return () => document.removeEventListener('click', handleDocumentClick);
  }, []);

  const dropdownTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleMouseEnterDropdown = (name: string) => {
    if (dropdownTimeoutRef.current) {
      clearTimeout(dropdownTimeoutRef.current);
      dropdownTimeoutRef.current = null;
    }
    setActiveDropdown(name);
  };

  const handleMouseLeaveDropdown = () => {
    dropdownTimeoutRef.current = setTimeout(() => {
      setActiveDropdown(null);
    }, 220);
  };

  const toggleDropdown = (name: string) => {
    setActiveDropdown(prev => (prev === name ? null : name));
  };


  const handleHomeClick = (e: React.MouseEvent) => {
    if (onNavigateHome) {
      e.preventDefault();
      onNavigateHome();
      setMobileMenuOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleServiceClick = (id: string, e: React.MouseEvent) => {
    if (onNavigateService) {
      e.preventDefault();
      onNavigateService(id);
      setActiveDropdown(null);
      setMobileMenuOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <>


      {/* 2. Main Corporate Header (Sticky, Backdrop Blur) */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm font-menu" ref={headerRef}>
        <div className="max-w-7xl mx-auto px-4 flex items-center justify-between h-20">
          {/* Logo / Brand */}
          <a
            className="flex items-center gap-3 group focus:outline-none"
            href="#top"
            onClick={handleHomeClick}
            aria-label="An Khánh Logistics - Trang chủ"
          >
            <div className="w-10 h-10 rounded-xl bg-slate-900 flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
              <svg width="26" height="26" viewBox="0 0 36 36" fill="none">
                <path d="M7 26L18 8L29 26H23L18 17L13 26H7Z" fill="#006cf0" />
                <circle cx="18" cy="8" r="2.5" fill="#f59e0b" />
              </svg>
            </div>
            <div className="flex flex-col">
              <span className="text-lg font-bold tracking-tight text-slate-900 leading-none group-hover:text-blue-600 transition">
                {brand.displayName}
              </span>
              <span className="text-[10px] font-bold tracking-[0.25em] text-blue-600 uppercase mt-0.5">
                LOGISTICS
              </span>
            </div>
          </a>

          {/* Mobile Menu Toggle Button */}
          <button
            className="lg:hidden p-2 rounded-lg text-slate-700 hover:text-blue-600 hover:bg-slate-100 transition focus:outline-none"
            aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            <Icon name={mobileMenuOpen ? 'close' : 'menu'} size={24} />
          </button>

          {/* Desktop & Mobile Navigation Bar */}
          <nav
            className={`
              ${mobileMenuOpen ? 'flex flex-col absolute top-full left-0 w-full bg-white border-b border-slate-200 p-6 shadow-xl' : 'hidden'}
              lg:flex lg:flex-row lg:static lg:w-auto lg:bg-transparent lg:border-none lg:p-0 lg:shadow-none lg:items-center lg:gap-7 lg:h-full
            `}
            aria-label="Điều hướng chính"
          >
            <ul className="flex flex-col lg:flex-row items-start lg:items-center gap-4 lg:gap-6 w-full lg:w-auto list-none m-0 p-0 lg:h-full">
              {/* Trang chủ */}
              <li className="lg:h-full lg:flex lg:items-center">
                <a
                  href="#top"
                  className={`text-sm font-semibold transition py-1 ${!currentServiceId ? 'text-blue-600 font-bold' : 'text-slate-800 hover:text-blue-600'}`}
                  onClick={handleHomeClick}
                >
                  Trang chủ
                </a>
              </li>

              {/* Dịch vụ (Theo phong cách GATS.vn) */}
              <li
                className="relative w-full lg:w-auto lg:h-full lg:flex lg:items-center"
                onMouseEnter={() => handleMouseEnterDropdown('services')}
                onMouseLeave={handleMouseLeaveDropdown}
              >
                <a
                  href="#solutions"
                  className={`inline-flex items-center gap-1.5 text-[15px] font-medium transition py-2 cursor-pointer ${activeDropdown === 'services' || currentServiceId
                    ? 'text-blue-600 font-semibold'
                    : 'text-slate-800 hover:text-blue-600'
                    }`}
                  onClick={(e) => {
                    if (window.innerWidth <= 1024) {
                      e.preventDefault();
                      toggleDropdown('services');
                    }
                  }}
                >
                  <span>Dịch vụ</span>
                  <svg
                    width="12"
                    height="12"
                    className={`w-3 h-3 transition-transform duration-200 ${activeDropdown === 'services' ? 'rotate-180 text-blue-600' : 'text-slate-400'
                      }`}
                    viewBox="0 0 12 12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                  >
                    <path d="M2.5 4.5L6 8L9.5 4.5" />
                  </svg>
                </a>

                {/* Dropdown Container (Chuẩn thiết kế GATS.vn: Viền trên màu xanh border-t-[3px] border-t-blue-600, bo góc dưới rounded-b-2xl, đổ bóng sâu shadow-2xl) */}
                <div
                  className={`
                    ${activeDropdown === 'services' ? 'block' : 'hidden'}
                    lg:absolute lg:top-full lg:left-0 min-w-[250px] w-64 bg-white rounded-b-2xl rounded-t-none shadow-2xl shadow-slate-900/12 border border-slate-100 border-t-[3px] border-t-blue-600 py-3 px-2 z-50
                    before:content-[''] before:absolute before:-top-3 before:left-0 before:right-0 before:h-3
                  `}
                  onMouseEnter={() => handleMouseEnterDropdown('services')}
                  onMouseLeave={handleMouseLeaveDropdown}
                >
                  <a
                    href="#solutions"
                    className="block px-4 py-2.5 text-[14px] font-medium text-slate-700 hover:text-blue-600 hover:bg-slate-50 rounded-lg transition-all"
                    onClick={(e) => {
                      handleHomeClick({ preventDefault: () => { } } as any);
                      setActiveDropdown(null);
                      const el = document.getElementById('solutions');
                      if (el) el.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    Tất cả dịch vụ
                  </a>
                  <a
                    href="#/services/express"
                    className="block px-4 py-2.5 text-[14px] font-medium text-slate-700 hover:text-blue-600 hover:bg-slate-50 rounded-lg transition-all"
                    onClick={(e) => handleServiceClick('express', e)}
                  >
                    Express – Chuyển phát nhanh
                  </a>
                  <a
                    href="#/services/bbs"
                    className="block px-4 py-2.5 text-[14px] font-medium text-slate-700 hover:text-blue-600 hover:bg-slate-50 rounded-lg transition-all"
                    onClick={(e) => handleServiceClick('bbs', e)}
                  >
                    BBS – Hàng cồng kềnh &amp; xe tải
                  </a>
                  <a
                    href="#/services/fulfillment"
                    className="block px-4 py-2.5 text-[14px] font-medium text-slate-700 hover:text-blue-600 hover:bg-slate-50 rounded-lg transition-all"
                    onClick={(e) => handleServiceClick('fulfillment', e)}
                  >
                    Fulfillment – Kho bãi &amp; Đơn
                  </a>
                  <a
                    href="#/services/ftl-ltl"
                    className="block px-4 py-2.5 text-[14px] font-medium text-slate-700 hover:text-blue-600 hover:bg-slate-50 rounded-lg transition-all"
                    onClick={(e) => handleServiceClick('ftl-ltl', e)}
                  >
                    Vận tải FCL / LCL đường biển
                  </a>
                  <a
                    href="#/services/cross-border"
                    className="block px-4 py-2.5 text-[14px] font-medium text-slate-700 hover:text-blue-600 hover:bg-slate-50 rounded-lg transition-all"
                    onClick={(e) => handleServiceClick('cross-border', e)}
                  >
                    Hải quan &amp; Xuất nhập khẩu
                  </a>
                  <a
                    href="#/services/value-added"
                    className="block px-4 py-2.5 text-[14px] font-medium text-slate-700 hover:text-blue-600 hover:bg-slate-50 rounded-lg transition-all"
                    onClick={(e) => handleServiceClick('value-added', e)}
                  >
                    Dịch vụ giá trị gia tăng
                  </a>
                </div>
              </li>

              {/* Tra cứu & Báo giá */}
              <li>
                <a
                  href="#quick-tools"
                  className="text-sm font-semibold text-slate-700 hover:text-blue-600 transition py-1"
                  onClick={(e) => {
                    setMobileMenuOpen(false);
                    const el = document.getElementById('quick-tools');
                    if (el) {
                      e.preventDefault();
                      el.scrollIntoView({ behavior: 'smooth' });
                    }
                  }}
                >
                  Tra cứu &amp; Báo giá
                </a>
              </li>

              {/* Liên hệ */}
              <li>
                <a
                  href="#contact"
                  className="text-sm font-semibold text-slate-700 hover:text-blue-600 transition py-1"
                  onClick={(e) => {
                    setMobileMenuOpen(false);
                    const el = document.getElementById('contact');
                    if (el) {
                      e.preventDefault();
                      el.scrollIntoView({ behavior: 'smooth' });
                    }
                  }}
                >
                  Liên hệ
                </a>
              </li>
            </ul>


          </nav>
        </div>
      </header>
    </>
  );
}
