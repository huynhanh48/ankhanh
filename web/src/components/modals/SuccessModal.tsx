import React from 'react';

interface SuccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  message?: string;
  requestId?: string;
}

export function SuccessModal({
  isOpen,
  onClose,
  title = 'Gửi yêu cầu thành công!',
  message = 'Yêu cầu của bạn đã được ghi nhận. Chuyên viên sẽ liên hệ lại với bạn trong thời gian sớm nhất.',
  requestId,
}: SuccessModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 p-6 sm:p-8 text-center overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Decorative Success Glow Icon */}
        <div className="relative mx-auto mb-5 w-20 h-20 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full bg-emerald-100/70 animate-ping opacity-25" />
          <div className="w-20 h-20 rounded-full bg-emerald-50 border-2 border-emerald-200 flex items-center justify-center text-emerald-600 shadow-lg shadow-emerald-500/15">
            <svg
              className="w-10 h-10 transform scale-110"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              strokeWidth={3}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
        </div>

        {/* Title */}
        <h3 className="text-xl sm:text-2xl font-bold text-slate-900 mb-2 font-title">
          {title}
        </h3>

        {/* Message */}
        <p className="text-sm text-slate-600 font-desc leading-relaxed mb-5 max-w-sm mx-auto">
          {message}
        </p>

        {/* Request ID Badge */}
        {requestId && (
          <div className="mb-6 p-3 rounded-xl bg-slate-50 border border-slate-200/80 inline-flex items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium">Mã yêu cầu:</span>
            <span className="font-mono font-bold text-blue-600 tracking-wide">{requestId}</span>
          </div>
        )}

        {/* Action Button */}
        <div>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition-all shadow-md shadow-blue-500/25 active:scale-[0.99] font-title"
          >
            Đã hiểu &amp; Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

