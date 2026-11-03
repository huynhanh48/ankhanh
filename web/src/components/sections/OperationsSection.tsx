'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';

interface WorkflowStep {
  step: string;
  title: string;
  desc: string;
  image: string;
  tagline: string;
}

interface OperationFrame {
  id: number;
  steps: WorkflowStep[];
}

const operationFrames: OperationFrame[] = [
  {
    id: 0,
    steps: [
      {
        step: '01',
        title: 'Tạo đơn trực tuyến',
        desc: 'Lên đơn tức thì qua Web/App hoặc kết nối API tự động đồng bộ.',
        image: '/img/operations/step-1.webp',
        tagline: 'Khởi tạo điện tử 24/7',
      },
      {
        step: '02',
        title: 'Lấy hàng tận nơi',
        desc: 'Đội xe nhận lệnh, đến lấy hàng tận kho theo khung giờ hẹn.',
        image: '/img/operations/step-2.webp',
        tagline: 'Thu gom đa phương tiện',
      },
      {
        step: '03',
        title: 'Nhập kho & Cân đo',
        desc: 'Kiểm đếm kiện hàng, cân trọng lượng, đo thể tích & dán barcode.',
        image: '/img/operations/step-3.webp',
        tagline: 'Tiêu chuẩn hóa dữ liệu',
      },
    ],
  },
  {
    id: 1,
    steps: [
      {
        step: '04',
        title: 'Phân loại gom tuyến',
        desc: 'Phân luồng hàng hóa tự động qua băng chuyền về Hub đích.',
        image: '/img/operations/step-4.webp',
        tagline: 'Tự động hóa luồng hàng',
      },
      {
        step: '05',
        title: 'Xếp xe xuất bến',
        desc: 'Sắp xếp hàng lên xe tải/container, niêm phong chì bảo mật.',
        image: '/img/operations/step-5.webp',
        tagline: 'Niêm chì an toàn 100%',
      },
      {
        step: '06',
        title: 'Vận chuyển liên tỉnh',
        desc: 'Trung chuyển hỏa tốc trục Bắc – Nam, định vị GPS giám sát 24/7.',
        image: '/img/operations/step-6.webp',
        tagline: 'Hành trình GPS xuyên suốt',
      },
    ],
  },
  {
    id: 2,
    steps: [
      {
        step: '07',
        title: 'Nhận tại kho phát',
        desc: 'Dỡ hàng tại bưu cục đích, kiểm tra niêm chì & chia tuyến phát.',
        image: '/img/operations/step-7.webp',
        tagline: 'Kiểm soát bưu cục đích',
      },
      {
        step: '08',
        title: 'Giao hàng tận tay',
        desc: 'Bưu tá giao tận tay, thu COD và xác nhận ký số e-POD tức thì.',
        image: '/img/operations/step-8.webp',
        tagline: 'Ký số e-POD thời gian thực',
      },
      {
        step: '09',
        title: 'Đối soát & Báo cáo',
        desc: 'Đối soát COD tự động trong ngày, báo cáo SLA minh bạch trên TMS.',
        image: '/img/operations/step-9.webp',
        tagline: 'Đối soát linh hoạt 24h',
      },
    ],
  },
];

interface OperationsSectionProps {
  onOpenPortal?: () => void;
}

export function OperationsSection({ onOpenPortal }: OperationsSectionProps) {
  const [activeFrame, setActiveFrame] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const startXRef = useRef(0);
  const dragDeltaRef = useRef(0);

  const totalFrames = operationFrames.length; // Đúng 3 frames tương ứng 3 dấu dot

  const nextFrame = useCallback(() => {
    setActiveFrame((prev) => (prev + 1) % totalFrames);
  }, [totalFrames]);

  const prevFrame = useCallback(() => {
    setActiveFrame((prev) => (prev - 1 + totalFrames) % totalFrames);
  }, [totalFrames]);

  // Autoplay slideshow
  useEffect(() => {
    if (!isAutoPlaying) return;
    const timer = setInterval(() => {
      nextFrame();
    }, 4500);
    return () => clearInterval(timer);
  }, [isAutoPlaying, nextFrame]);

  // Touch and Mouse drag
  const handleTouchStart = (e: React.TouchEvent | React.MouseEvent) => {
    setIsDragging(true);
    setIsAutoPlaying(false);
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    startXRef.current = clientX;
    dragDeltaRef.current = 0;
  };

  const handleTouchMove = (e: React.TouchEvent | React.MouseEvent) => {
    if (!isDragging) return;
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    dragDeltaRef.current = clientX - startXRef.current;
  };

  const handleTouchEnd = () => {
    if (!isDragging) return;
    setIsDragging(false);
    if (dragDeltaRef.current < -50) {
      nextFrame();
    } else if (dragDeltaRef.current > 50) {
      prevFrame();
    }
    dragDeltaRef.current = 0;
  };

  const currentFrameData = operationFrames[activeFrame];

  return (
    <section className="py-16  overflow-hidden relative" id="operations">
      <div className="max-w-7xl mx-auto px-4 relative z-10">
        {/* 1. 3D Curved Showcase Frame trên nền TRẮNG, viền card màu XANH */}
        <div
          className="relative w-full py-4 select-none"
          onMouseEnter={() => setIsAutoPlaying(false)}
          onMouseLeave={() => setIsAutoPlaying(true)}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onMouseDown={handleTouchStart}
          onMouseMove={handleTouchMove}
          onMouseUp={handleTouchEnd}
        >
          {/* Subtle Ambient Edges */}
          <div className="absolute top-0 bottom-0 left-0 w-8 sm:w-16 bg-gradient-to-r from-white to-transparent z-20 pointer-events-none" />
          <div className="absolute top-0 bottom-0 right-0 w-8 sm:w-16 bg-gradient-to-l from-white to-transparent z-20 pointer-events-none" />

          {/* Curved Row Container */}
          <div
            className="flex items-center justify-center gap-5 sm:gap-7 md:gap-9 max-w-6xl mx-auto px-2"
            style={{
              perspective: '1200px',
              perspectiveOrigin: 'center 40%',
            }}
          >
            {currentFrameData.steps.map((item, idx) => {
              const isCenter = idx === 1;
              const isLeft = idx === 0;
              const isRight = idx === 2;

              const rotateY = isLeft ? 14 : isRight ? -14 : 0;
              const translateZ = isCenter ? 25 : -15;
              const scale = isCenter ? 1.04 : 0.96;

              return (
                <div
                  key={item.step}
                  className="flex-1 max-w-[360px] flex flex-col items-center group transition-all duration-700 ease-out cursor-pointer"
                  style={{
                    transform: `perspective(1200px) rotateY(${rotateY}deg) translateZ(${translateZ}px) scale(${scale})`,
                    transformStyle: 'preserve-3d',
                  }}
                >
                  {/* Photo Card: Không viền (borderless), bo góc tròn sang trọng, bóng đổ nhẹ tự nhiên */}
                  <div
                    className={`
                      relative w-full aspect-[3/4] rounded-2xl sm:rounded-3xl overflow-hidden bg-slate-900
                      transition-all duration-300
                      ${isCenter
                        ? 'shadow-2xl shadow-slate-900/20'
                        : 'shadow-lg shadow-slate-900/10 hover:shadow-xl'
                      }
                    `}
                  >
                    <img
                      src={item.image}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 pointer-events-none"
                      loading="lazy"
                      draggable={false}
                    />

                    {/* Gradient overlay nhẹ ban đầu */}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/40 via-transparent to-transparent pointer-events-none" />

                    {/* OVERLAY KHI HOVER: Hiển thị thông tin chi tiết ngắn gọn & sắc nét */}
                    <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm p-5 flex flex-col justify-center items-center text-center opacity-0 group-hover:opacity-100 transition-all duration-300 pointer-events-none">
                      <span className="inline-block text-xs font-black tracking-widest text-blue-400 uppercase mb-1 font-title">
                        BƯỚC {item.step}
                      </span>
                      <h4 className="text-base sm:text-lg font-bold text-white mb-2 font-title leading-snug">
                        {item.title}
                      </h4>
                      <p className="text-xs sm:text-[13px] text-slate-200 leading-relaxed font-desc max-w-[240px]">
                        {item.desc}
                      </p>
                    </div>
                  </div>

                  {/* Metadata bên dưới card (Chỉ số bước + Tên bước, không có mô tả dài thừa) */}
                  <div className="mt-3 text-center px-2">
                    <span className="block text-xs font-bold text-blue-600 tracking-wider mb-0.5 font-title">
                      #{item.step}
                    </span>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug font-title group-hover:text-blue-600 transition-colors">
                      {item.title}
                    </h3>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 2. CHỈ CẦN 3 DẤU DOT */}
          <div className="flex items-center justify-center gap-2.5 mt-8">
            {operationFrames.map((frame, i) => (
              <button
                key={frame.id}
                type="button"
                onClick={() => setActiveFrame(i)}
                className={`transition-all duration-300 rounded-full cursor-pointer ${i === activeFrame
                  ? 'w-9 h-2.5 bg-blue-600 shadow-md shadow-blue-500/30'
                  : 'w-2.5 h-2.5 bg-slate-300 hover:bg-slate-400'
                  }`}
                aria-label={`Chuyển tới khung ${i + 1}`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
