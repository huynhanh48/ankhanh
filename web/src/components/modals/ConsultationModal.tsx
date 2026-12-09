import React, { useState } from 'react';
import { logisticsApi } from '../../services/api';
import { Icon } from '../ui/Icon';
import type { PublicInquiryInput } from '../../types';

interface ConsultationModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultService?: string;
}

export function ConsultationModal({ isOpen, onClose, defaultService }: ConsultationModalProps) {
  const [formData, setFormData] = useState({
    contactPerson: '',
    phone: '',
    email: '',
    companyName: '',
    serviceType: defaultService || 'STANDARD_ROAD',
    origin: '',
    destination: '',
    notes: ''
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successResult, setSuccessResult] = useState<{ requestId: string; message: string } | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!formData.contactPerson.trim()) {
      setError('Vui lòng nhập họ và tên người liên hệ');
      return;
    }
    if (!formData.phone.trim()) {
      setError('Vui lòng nhập số điện thoại liên hệ');
      return;
    }

    setLoading(true);
    try {
      const payload: PublicInquiryInput = {
        type: 'CONSULTATION',
        contactName: formData.contactPerson.trim(),
        phone: formData.phone.trim(),
        serviceType: formData.serviceType
      };

      if (formData.email.trim()) payload.email = formData.email.trim();
      if (formData.companyName.trim()) payload.companyName = formData.companyName.trim();
      if (formData.origin.trim()) payload.origin = formData.origin.trim();
      if (formData.destination.trim()) payload.destination = formData.destination.trim();
      if (formData.notes.trim()) payload.notes = formData.notes.trim();

      const result = await logisticsApi.createInquiry(payload);
      setSuccessResult({
        requestId: result.requestId,
        message: result.message || 'Yêu cầu tư vấn đã được gửi thành công!'
      });
    } catch (err: any) {
      setError(err?.message || 'Không thể gửi yêu cầu lúc này. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setSuccessResult(null);
    setError(null);
    setFormData({
      contactPerson: '',
      phone: '',
      email: '',
      companyName: '',
      serviceType: 'STANDARD_ROAD',
      origin: '',
      destination: '',
      notes: ''
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div>
            <span className="text-[11px] font-extrabold tracking-wider uppercase text-blue-600 block mb-0.5">
              AN KHÁNH LOGISTICS
            </span>
            <h3 className="text-xl font-bold text-slate-900">
              Đăng Ký Tư Vấn Doanh Nghiệp
            </h3>
          </div>
          <button
            type="button"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            onClick={handleReset}
            aria-label="Đóng bảng tư vấn"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 max-h-[80vh] overflow-y-auto">
          {successResult ? (
            <div className="text-center py-8 px-4">
              <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 border border-emerald-200">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>
              <h4 className="text-xl font-bold text-slate-900 mb-2">
                Gửi Yêu Cầu Thành Công!
              </h4>
              <p className="text-sm text-slate-600 mb-4 max-w-md mx-auto">
                {successResult.message}
              </p>
              {successResult.requestId && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold mb-6">
                  <span>Mã yêu cầu:</span>
                  <strong className="font-mono text-sm">{successResult.requestId}</strong>
                </div>
              )}
              <div className="pt-2">
                <button
                  type="button"
                  className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-md transition cursor-pointer"
                  onClick={handleReset}
                >
                  Hoàn Tất
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <p className="text-xs text-slate-500 -mt-1 mb-3">
                Chuyên viên logistics sẽ liên hệ trao đổi phương án vận chuyển và gửi báo giá chi tiết trong vòng <strong>15 phút</strong>.
              </p>

              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-600 text-xs font-medium flex items-center gap-2">
                  <Icon name="alert-circle" size={16} />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Họ và tên người liên hệ <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.contactPerson}
                    onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                    placeholder="VD: Nguyễn Văn An"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Số điện thoại liên hệ <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="VD: 0988 123 456"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email công việc
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="VD: contact@company.vn"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tên doanh nghiệp / Công ty
                  </label>
                  <input
                    type="text"
                    value={formData.companyName}
                    onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                    placeholder="VD: Công ty CP Xuất Nhập Khẩu ABC"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Dịch vụ cần tư vấn
                </label>
                <select
                  value={formData.serviceType}
                  onChange={(e) => setFormData({ ...formData, serviceType: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition bg-white text-slate-800"
                >
                  <option value="STANDARD_ROAD">Vận tải đường bộ &amp; Hàng dự án (BBS / FTL)</option>
                  <option value="EXPRESS_AIR">Chuyển phát nhanh hàng không (Express Air)</option>
                  <option value="FCL_SEA">Vận tải đường biển nguyên container (FCL Sea)</option>
                  <option value="LCL_SEA">Vận tải gom hàng lẻ đường biển (LCL Sea)</option>
                  <option value="PROJECT_CARGO">Kho bãi Fulfillment &amp; Thủ tục Hải quan</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Điểm gửi / Xuất phát (nếu có)
                  </label>
                  <input
                    type="text"
                    value={formData.origin}
                    onChange={(e) => setFormData({ ...formData, origin: e.target.value })}
                    placeholder="VD: Cảng Hải Phòng / KCN Bắc Ninh"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Điểm đến / Giao hàng (nếu có)
                  </label>
                  <input
                    type="text"
                    value={formData.destination}
                    onChange={(e) => setFormData({ ...formData, destination: e.target.value })}
                    placeholder="VD: Hong Kong / Mỹ / Ấn Độ / Úc"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mô tả nhu cầu vận chuyển hoặc hàng hóa
                </label>
                <textarea
                  rows={3}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="VD: Cần vận chuyển 10 tấn linh kiện điện tử mỗi tuần, yêu cầu xe lạnh hoặc có bảo hiểm..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition text-slate-800 resize-none"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold text-sm tracking-wide shadow-lg shadow-blue-600/25 transition cursor-pointer flex items-center justify-center gap-2"
                >
                  {loading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Đang Gửi Yêu Cầu...</span>
                    </>
                  ) : (
                    <span>Gửi Yêu Cầu Tư Vấn</span>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
