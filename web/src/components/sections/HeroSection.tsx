import React, { useState } from 'react';

interface HeroSectionProps {
  onOpenPortal?: () => void;
  onOpenHubLookup: () => void;
  onSelectToolTab: (tab: 'tracking' | 'quote' | 'consulting', code?: string) => void;
}

export function HeroSection({
  onOpenPortal,
  onOpenHubLookup,
  onSelectToolTab
}: HeroSectionProps) {
  const [trackingInput, setTrackingInput] = useState('');

  const handleTrackingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = trackingInput.trim();
    onSelectToolTab('tracking', code || undefined);
    const el = document.getElementById('quick-tools');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollToTools = (tab: 'tracking' | 'quote' | 'consulting') => {
    onSelectToolTab(tab);
    const el = document.getElementById('quick-tools');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section className="relative w-full min-h-[82vh] min-h-[640px] flex flex-col justify-between overflow-hidden bg-[#081325]" id="top">
      {/* 1. Background Video Layer (Logis Standard with Authentic Cargo Media) */}
      <div className="absolute inset-0 w-full h-full overflow-hidden z-0 pointer-events-none" aria-hidden="true">
        <video
          autoPlay
          loop
          muted
          playsInline
          poster="/img/about.webp"
          className="w-full h-full object-cover opacity-75 scale-105 transition-opacity"
        >
          <source src="/img/video.mp4" type="video/mp4" />
        </video>
        <div className="absolute inset-0 bg-gradient-to-r from-[#081325]/85 via-[#081325]/50 to-[#081325]/25" />
      </div>

      {/* 2. Hero Body Content */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 w-full py-20 md:py-28 my-auto">
        <div className="max-w-3xl">
          {/* Hero Title (Cân đối 2 dòng, ngắn gọn, vừa vặn, không bị quá to) */}
          <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-[44px] font-bold text-white tracking-tight leading-[1.22] mb-4 drop-shadow-sm">
            Vận Tải Đa Phương Thức
            <br />
            <span className="text-transparent inline-block mt-4 bg-clip-text bg-gradient-to-r from-blue-400 to-sky-300">
              Giao Nhận Quốc Tế
            </span>
          </h1>

          {/* Description (Gọn gàng, súc tích) */}
          <p className="text-slate-200 text-sm md:text-base mb-6 leading-relaxed max-w-xl drop-shadow-sm">
            Dịch vụ vận tải đường bộ, đường biển, hàng không và giải pháp kho bãi tối ưu chi phí cho doanh nghiệp.
          </p>


          {/* Tracking Input Bar */}
          <form className="max-w-2xl bg-white/10 backdrop-blur-md p-1.5 sm:p-2 rounded-2xl border border-white/20 shadow-2xl mb-6" onSubmit={handleTrackingSubmit}>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="flex items-center flex-1 px-3">
                <svg width="20" height="20" className="w-5 h-5 text-slate-400 mr-2 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  type="text"
                  className="w-full bg-transparent text-white placeholder-slate-400 text-sm md:text-base outline-none py-2"
                  placeholder="Nhập mã vận đơn"
                  value={trackingInput}
                  onChange={(e) => setTrackingInput(e.target.value)}
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-medium text-sm transition shadow-lg flex items-center justify-center flex-shrink-0 cursor-pointer"
              >
                <span>Tra cứu vận đơn</span>
              </button>
            </div>
          </form>

        </div>
      </div>
    </section>
  );
}
