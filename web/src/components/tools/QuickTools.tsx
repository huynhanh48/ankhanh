import React, { useState } from 'react';
import { statusLabels } from '../../data/siteContent';
import { logisticsApi } from '../../services/api';
import type { ToolTab, TrackingResult } from '../../types';
import { SuccessModal } from '../modals/SuccessModal';
import { Icon } from '../ui/Icon';
import { Timeline } from '../ui/Timeline';

const tabs: Array<[ToolTab, string, string]> = [
  ['tracking', 'search', 'Tra cứu đơn hàng'],
  ['quote', 'calculator', 'Tính cước nhanh'],
  ['consulting', 'headset', 'Yêu cầu tư vấn']
];

const quoteServiceLabels: Record<string, string> = {
  STANDARD_ROAD: 'Đường bộ Bắc Nam',
  EXPRESS_AIR: 'Hàng không hỏa tốc',
  LCL_SEA: 'Đường biển hàng lẻ (LCL)',
  FCL_SEA: 'Đường biển Container (FCL)',
};

interface QuickToolsProps {
  activeTab?: ToolTab;
  initialTrackingCode?: string;
  onTabChange?: (tab: ToolTab) => void;
}

export function QuickTools({ activeTab = 'tracking', initialTrackingCode = '', onTabChange }: QuickToolsProps) {
  const [tab, setTab] = useState<ToolTab>(activeTab);

  React.useEffect(() => {
    if (activeTab) {
      setTab(activeTab);
    }
  }, [activeTab]);

  const handleSelectTab = (newTab: ToolTab) => {
    setTab(newTab);
    onTabChange?.(newTab);
  };

  return (
    <section className="quick-tools" id="quick-tools">
      <div className="container">
        <div className="tool-card">
          <div className="tool-tabs" role="tablist" aria-label="Công cụ logistics">
            {tabs.map(([id, icon, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                className={tab === id ? 'is-active' : ''}
                onClick={() => handleSelectTab(id)}
              >
                <Icon name={icon} size={20} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="tool-content">
            {tab === 'tracking' && <TrackingTool initialCode={initialTrackingCode} />}
            {tab === 'quote' && <QuoteTool />}
            {tab === 'consulting' && <ConsultingTool />}
          </div>
        </div>

      </div>
    </section>
  );
}

function TrackingTool({ initialCode = '' }: { initialCode?: string }) {
  const [code, setCode] = useState(initialCode);
  const [result, setResult] = useState<TrackingResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const executeTracking = async (searchCode: string) => {
    const trimmed = searchCode.trim().toUpperCase();
    if (!trimmed) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      setResult(await logisticsApi.track(trimmed));
    } catch (value) {
      setError(value instanceof Error ? value.message : 'Không tìm thấy vận đơn');
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    if (initialCode) {
      setCode(initialCode);
      void executeTracking(initialCode);
    }
  }, [initialCode]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    await executeTracking(code);
  }

  const originText = result?.origin?.portName || result?.origin?.hubName || result?.origin?.province || 'Điểm gửi';
  const destText = result?.destination?.portName || result?.destination?.hubName || result?.destination?.province || 'Điểm nhận';
  const mapUrl = result?.livePosition
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${result.livePosition.longitude - 0.03}%2C${result.livePosition.latitude - 0.02}%2C${result.livePosition.longitude + 0.03}%2C${result.livePosition.latitude + 0.02}&layer=mapnik&marker=${result.livePosition.latitude}%2C${result.livePosition.longitude}`
    : '';

  return (
    <div className="tool-pane">
      <div>
        <span className="eyebrow">Theo dõi hành trình</span>
        <h2>Biết đơn hàng đang ở đâu</h2>
        <p>Nhập mã đơn hoặc mã kiện để xem trạng thái hiện tại và các mốc đã được ghi nhận.</p>
      </div>

      <form className="inline-form" onSubmit={submit}>
        <label htmlFor="tracking-code">Mã vận đơn</label>
        <div>
          <input id="tracking-code" value={code} onChange={(event) => setCode(event.target.value)} placeholder="Nhập mã vận đơn" required />
          <button className="button button--primary" disabled={loading}>{loading ? 'Đang tra cứu...' : 'Tra cứu'}</button>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>

      {result && (
        <div className="result-card tracking-result">
          <div className="tracking-result__summary">
            <div className="tracking-result__status">
              <span className="status-dot" />
              <div>
                <small>{result.trackingCode}</small>
                <strong>{result.statusLabel || statusLabels[result.status] || result.status}</strong>
              </div>
            </div>
            <span className="tracking-result__route">{originText} → {destText}</span>
          </div>

          {result.livePosition ? (
            <section className="tracking-map-card" aria-label="Vị trí đơn hàng trên bản đồ">
              <div className="tracking-map-card__header">
                <div>
                  <strong>{result.livePosition.isStale ? 'Vị trí GPS ghi nhận gần nhất' : 'Vị trí GPS hiện tại'}</strong>
                  <span>{result.activeLeg ? `${result.activeLeg.from} → ${result.activeLeg.to}` : `${originText} → ${destText}`}</span>
                </div>
                <small>Cập nhật {new Date(result.livePosition.updatedAt).toLocaleString('vi-VN')}</small>
              </div>
              <iframe title={`Vị trí vận đơn ${result.trackingCode}`} src={mapUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
              <p className="tracking-map-card__note"><Icon name="map-pin" size={16} /> Vị trí công khai được làm gần đúng để bảo vệ tài xế và hàng hóa.</p>
            </section>
          ) : (
            <div className="tracking-location-fallback">
              <Icon name="map-pin" size={20} />
              <div><small>Vị trí được xác nhận gần nhất</small><strong>{result.currentLocation || originText}</strong></div>
            </div>
          )}

          {result.milestones && result.milestones.length > 0 && (
            <div className="tracking-result__timeline">
              <small>Tiến trình di chuyển ({result.milestones.length} mốc)</small>
              <Timeline
                events={result.milestones.slice(-3).map((milestone: any, index: number) => ({
                  id: milestone.id || String(index),
                  title: milestone.title,
                  description: milestone.description,
                  locationName: milestone.locationName || milestone.location,
                  timestamp: milestone.timestamp || 'Gần đây',
                  isCompleted: milestone.status === 'COMPLETED'
                }))}
                mode="public"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function QuoteTool() {
  const [form, setForm] = useState({
    serviceType: 'STANDARD_ROAD',
    weightKg: '',
    origin: '',
    destination: '',
  });

  const [contactForm, setContactForm] = useState({
    contactName: '',
    phone: '',
    email: '',
    notes: '',
  });

  const [provinces, setProvinces] = useState<Array<{ code: string; name: string }>>([]);
  const [loadingProvinces, setLoadingProvinces] = useState(false);
  const [provinceError, setProvinceError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successInfo, setSuccessInfo] = useState<{ isOpen: boolean; message: string; requestId?: string }>({
    isOpen: false,
    message: '',
    requestId: '',
  });

  // Fetch provinces from BE on mount
  React.useEffect(() => {
    let active = true;
    setLoadingProvinces(true);
    logisticsApi.getProvinces()
      .then((items) => {
        if (active && items.length > 0) {
          setProvinces(items);
        }
      })
      .catch((value) => {
        if (active) {
          setProvinceError(value instanceof Error ? value.message : 'Không thể tải danh sách tỉnh/thành phố.');
        }
      })
      .finally(() => {
        if (active) setLoadingProvinces(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleOpenContactModal = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^\d+(?:\.\d{1,3})?$/.test(form.weightKg) || !Number.isFinite(Number(form.weightKg)) || Number(form.weightKg) <= 0) {
      setError('Vui lòng nhập khối lượng hợp lệ lớn hơn 0 kg (tối đa 3 chữ số thập phân)');
      return;
    }
    if (!provinces.some((province) => province.name === form.origin)) {
      setError('Vui lòng chọn điểm gửi từ danh sách tỉnh/thành phố');
      return;
    }
    if (!provinces.some((province) => province.name === form.destination)) {
      setError('Vui lòng chọn điểm nhận từ danh sách tỉnh/thành phố');
      return;
    }
    if (loadingProvinces || provinceError) {
      setError(provinceError || 'Đang tải danh sách tỉnh/thành phố. Vui lòng thử lại.');
      return;
    }
    setModalOpen(true);
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactForm.contactName.trim() || !contactForm.phone.trim()) {
      setError('Vui lòng điền họ tên và số điện thoại liên hệ');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await logisticsApi.createInquiry({
        type: 'QUOTE',
        serviceType: form.serviceType,
        weightKg: String(form.weightKg),
        origin: form.origin.trim(),
        destination: form.destination.trim(),
        contactName: contactForm.contactName.trim(),
        phone: contactForm.phone.trim(),
        email: contactForm.email.trim() || undefined,
        notes: contactForm.notes.trim() || undefined,
      });
      setModalOpen(false);
      // Reset contact details
      setContactForm({ contactName: '', phone: '', email: '', notes: '' });
      // Open Success Modal
      setSuccessInfo({
        isOpen: true,
        message: result.message || 'Yêu cầu báo giá của bạn đã được ghi nhận thành công!',
        requestId: result.requestId,
      });
    } catch (val) {
      setError(val instanceof Error ? val.message : 'Không thể gửi yêu cầu báo giá');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="tool-pane">
      <div>
        <span className="eyebrow">Yêu cầu báo giá</span>
        <h2>Nhận phương án vận chuyển phù hợp</h2>
        <p>Chuyên viên sẽ liên hệ báo giá sau khi xem tuyến đường, phương thức và khối lượng hàng.</p>
      </div>

      <form className="quote-form" onSubmit={handleOpenContactModal}>
        {/* 1. Phương thức */}
        <div className="quote-form__field">
          <label htmlFor="quote-service">1. Phương thức</label>
          <select
            id="quote-service"
            value={form.serviceType}
            onChange={(event) => setForm({ ...form, serviceType: event.target.value })}
          >
            <option value="STANDARD_ROAD">Đường bộ Bắc Nam</option>
            <option value="EXPRESS_AIR">Hàng không hỏa tốc</option>
            <option value="LCL_SEA">Đường biển hàng lẻ (LCL)</option>
            <option value="FCL_SEA">Đường biển Container (FCL)</option>
          </select>
        </div>

        {/* 2. Khối lượng */}
        <div className="quote-form__field">
          <label htmlFor="quote-weight">2. Khối lượng (kg)</label>
          <input
            id="quote-weight"
            type="number"
            min="0.001"
            step="0.001"
            value={form.weightKg}
            onChange={(event) => setForm({ ...form, weightKg: event.target.value })}
            placeholder="50"
            required
          />
        </div>

        {/* 3. Điểm gửi (API BE) */}
        <div className="quote-form__field">
          <label htmlFor="quote-origin">3. Điểm gửi</label>
          <select
            id="quote-origin"
            value={form.origin}
            onChange={(e) => setForm({ ...form, origin: e.target.value })}
            disabled={loadingProvinces || provinces.length === 0}
            required
          >
            <option value="">
              {loadingProvinces ? 'Đang tải tỉnh/thành...' : 'Chọn tỉnh/thành gửi'}
            </option>
            {provinces.map((prov) => (
              <option key={`orig-${prov.code}`} value={prov.name}>
                {prov.name}
              </option>
            ))}
          </select>
        </div>

        {/* 4. Điểm nhận (API BE) */}
        <div className="quote-form__field">
          <label htmlFor="quote-destination">4. Điểm nhận</label>
          <select
            id="quote-destination"
            value={form.destination}
            onChange={(e) => setForm({ ...form, destination: e.target.value })}
            disabled={loadingProvinces || provinces.length === 0}
            required
          >
            <option value="">
              {loadingProvinces ? 'Đang tải tỉnh/thành...' : 'Chọn tỉnh/thành nhận'}
            </option>
            {provinces.map((prov) => (
              <option key={`dest-${prov.code}`} value={prov.name}>
                {prov.name}
              </option>
            ))}
          </select>
        </div>

        <div className="quote-form__actions">
          <button
            type="submit"
            className="button button--primary quote-form__submit"
            disabled={loadingProvinces || provinces.length === 0}
          >
            Yêu cầu báo giá
          </button>
        </div>

        {provinceError && <p className="form-error" role="alert">{provinceError}</p>}
        {error && !modalOpen && <p className="form-error" role="alert">{error}</p>}
      </form>

      {/* Success Modal */}
      <SuccessModal
        isOpen={successInfo.isOpen}
        onClose={() => setSuccessInfo((prev) => ({ ...prev, isOpen: false }))}
        title="Yêu cầu báo giá đã được gửi!"
        message={successInfo.message}
        requestId={successInfo.requestId}
      />

      {/* Modal Popup nhập thông tin liên hệ */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 sm:p-8 text-left relative overflow-hidden border border-slate-100">
            {/* Header modal */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <div>
                <h3 className="text-xl font-bold text-slate-900 font-title">Thông tin liên hệ nhận báo giá</h3>
                <p className="text-xs text-slate-500 mt-0.5 font-desc">
                  Chuyên viên sẽ dựa trên thông tin này để gửi báo giá chi tiết
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 rounded-lg p-1.5 hover:bg-slate-100 transition-colors"
                aria-label="Đóng modal"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Tóm tắt thông tin đã chọn */}
            <div className="bg-blue-50/70 border border-blue-100 rounded-xl p-3.5 mb-5 text-xs text-blue-900 space-y-1">
              <div className="flex justify-between font-desc">
                <span className="text-slate-600">Tuyến đường:</span>
                <span className="font-semibold text-slate-800">{form.origin} ➔ {form.destination}</span>
              </div>
              <div className="flex justify-between font-desc">
                <span className="text-slate-600">Phương thức:</span>
                <span className="font-semibold text-slate-800">
                  {quoteServiceLabels[form.serviceType]}
                </span>
              </div>
              <div className="flex justify-between font-desc">
                <span className="text-slate-600">Khối lượng:</span>
                <span className="font-semibold text-slate-800">{form.weightKg} kg</span>
              </div>
            </div>

            <form onSubmit={handleFinalSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Người liên hệ <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={contactForm.contactName}
                  onChange={(e) => setContactForm({ ...contactForm, contactName: e.target.value })}
                  placeholder="Họ và tên của bạn"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Số điện thoại <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  value={contactForm.phone}
                  onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                  placeholder="09xx xxx xxx"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email (tùy chọn)
                </label>
                <input
                  type="email"
                  value={contactForm.email}
                  onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                  placeholder="email@example.com"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ghi chú hoặc yêu cầu đặc biệt (tùy chọn)
                </label>
                <textarea
                  value={contactForm.notes}
                  onChange={(e) => setContactForm({ ...contactForm, notes: e.target.value })}
                  rows={2}
                  placeholder="Kích thước hàng, yêu cầu xe nâng, thời gian giao..."
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>

              {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-all shadow-md shadow-blue-500/20 disabled:opacity-50"
                >
                  {loading ? 'Đang gửi thông tin...' : 'Xác nhận & Gửi yêu cầu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function ConsultingTool() {
  const [form, setForm] = useState({ companyName: '', contactName: '', phone: '', email: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [successInfo, setSuccessInfo] = useState<{ isOpen: boolean; message: string; requestId?: string }>({
    isOpen: false,
    message: '',
    requestId: '',
  });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const result = await logisticsApi.createInquiry({
        ...form,
        type: 'CONSULTATION',
        companyName: form.companyName.trim() || undefined,
        contactName: form.contactName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
      });
      setForm({ companyName: '', contactName: '', phone: '', email: '' });
      setSuccessInfo({
        isOpen: true,
        message: result.message || 'Yêu cầu tư vấn của bạn đã được ghi nhận thành công!',
        requestId: result.requestId,
      });
    } catch (value) {
      setError(value instanceof Error ? value.message : 'Không thể gửi yêu cầu');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="tool-pane">
      <div>
        <span className="eyebrow">Giải pháp chuyên biệt</span>
        <h2>Trao đổi với chuyên gia logistics</h2>
        <p>Phù hợp với doanh nghiệp có sản lượng lớn, chuỗi cung ứng đa điểm hoặc yêu cầu SLA riêng biệt.</p>
      </div>

      <form className="consulting-form" onSubmit={submit}>
        {Object.entries({
          companyName: 'Tên Doanh nghiệp',
          contactName: 'Người liên hệ',
          phone: 'Số điện thoại',
          email: 'Email công ty'
        }).map(([name, label]) => (
          <label key={name}>
            {label}
            <input
              type={name === 'email' ? 'email' : 'text'}
              value={form[name as keyof typeof form]}
              onChange={(event) => setForm({ ...form, [name]: event.target.value })}
              required
            />
          </label>
        ))}
        <button className="button button--primary" disabled={loading}>
          {loading ? 'Đang gửi...' : 'Gửi yêu cầu chuyên viên'}
        </button>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>

      <SuccessModal
        isOpen={successInfo.isOpen}
        onClose={() => setSuccessInfo((prev) => ({ ...prev, isOpen: false }))}
        title="Yêu cầu tư vấn đã được gửi!"
        message={successInfo.message}
        requestId={successInfo.requestId}
      />
    </div>
  );
}
