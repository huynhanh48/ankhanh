import React, { useState } from 'react';
import { logisticsApi } from '../../services/api';
import { Badge } from '../../components/ui/Badge';
import { Icon } from '../../components/ui/Icon';
import type { TrackingResult } from '../../types';

interface TrackingViewProps {
  initialCode?: string;
}

export function TrackingView({ initialCode = '' }: TrackingViewProps) {
  const [code, setCode] = useState(initialCode);
  const [result, setResult] = useState<TrackingResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleTrack = async (searchCode: string) => {
    const trimmed = searchCode.trim().toUpperCase();
    if (!trimmed) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await logisticsApi.track(trimmed);
      setResult(data);
    } catch (err: any) {
      setError(err.message || 'Không tìm thấy thông tin vận đơn');
      setResult(null);
    } finally {
      setIsLoading(false);
    }
  };

  React.useEffect(() => {
    if (initialCode) {
      setCode(initialCode);
      handleTrack(initialCode);
    }
  }, [initialCode]);

  const mapUrl = result?.livePosition
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${result.livePosition.longitude - 0.02}%2C${result.livePosition.latitude - 0.015}%2C${result.livePosition.longitude + 0.02}%2C${result.livePosition.latitude + 0.015}&layer=mapnik&marker=${result.livePosition.latitude}%2C${result.livePosition.longitude}`
    : null;

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleTrack(code);
  };

  return (
    <div className="feature-view">
      <div className="feature-view__header">
        <div>
          <span className="eyebrow">THEO DÕI ĐƠN HÀNG</span>
          <h2>Tra cứu trạng thái và hành trình vận đơn</h2>
          <p className="text-muted">
            Nhập mã đơn hoặc mã kiện An Khánh để xem trạng thái và lịch sử cập nhật.
          </p>
        </div>
      </div>

      {/* Tracking Search Input Card */}
      <div className="tracking-search-card">
        <form onSubmit={onSubmit} className="tracking-search-form">
          <div className="tracking-input-wrapper">
            <Icon name="search" size={20} className="search-icon-inside" />
            <input
              type="text"
              placeholder="Nhập mã vận đơn, số Vận đơn đường biển (B/L), Container hoặc mã AWB..."
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="button button--primary" disabled={isLoading}>
            {isLoading ? (
              <>
                <Icon name="refresh" className="spin-icon" size={18} />
                <span>Đang truy xuất...</span>
              </>
            ) : (
              <>
                <Icon name="search" size={18} />
                <span>Tra Cứu Ngay</span>
              </>
            )}
          </button>
        </form>

      </div>

      {error && (
        <div className="alert-box alert-box--danger" role="alert" style={{ marginTop: '20px' }}>
          <Icon name="alert-circle" size={20} />
          <div>
            <strong>Thông báo:</strong>
            <p style={{ margin: 0 }}>{error}</p>
          </div>
        </div>
      )}

      {/* Tracking Result View */}
      {result && (
        <div className="tracking-result-container">
          {/* Top Status Header */}
          <div className="tracking-top-card">
            <div className="tracking-top-card__header">
              <div>
                <span className="eyebrow">DỊCH VỤ VẬN TẢI</span>
                <h3>{result.serviceName || result.serviceType}</h3>
                <small className="text-muted">Mã theo dõi: <strong>{result.trackingCode}</strong></small>
              </div>
              <Badge status={result.status} label={result.statusLabel} size="md" />
            </div>

            {/* Route Points */}
            <div className="tracking-route-strip">
              <div className="tracking-point">
                <small>Điểm gửi (Origin)</small>
                <strong>
                  {result.origin.portName || result.origin.hubName || result.origin.province || 'Điểm gửi'}
                </strong>
                {result.origin.country && <span>{result.origin.country}</span>}
              </div>

              <div className="tracking-route-arrow">
                <div className="tracking-pulsing-ship">
                  <Icon
                    name={
                      result.serviceType?.includes('SEA')
                        ? 'ship'
                        : result.serviceType?.includes('AIR')
                        ? 'plane'
                        : 'truck'
                    }
                    size={24}
                  />
                </div>
                <div className="route-arrow-line" />
                <small className="current-loc-text">
                  Vị trí: <strong>{result.currentLocation || 'Đang cập nhật'}</strong>
                </small>
              </div>

              <div className="tracking-point">
                <small>Điểm đến (Destination)</small>
                <strong>
                  {result.destination.portName || result.destination.hubName || result.destination.province || 'Điểm nhận'}
                </strong>
                {result.destination.country && <span>{result.destination.country}</span>}
              </div>
            </div>

            {/* Shipment specs grid */}
            <div className="tracking-specs-grid">
              {result.billOfLading && (
                <div>
                  <small>Số B/L / Air AWB</small>
                  <strong>{result.billOfLading}</strong>
                </div>
              )}
              {result.containerNo && (
                <div>
                  <small>Số Container</small>
                  <strong>{result.containerNo}</strong>
                </div>
              )}
              {result.sealNo && (
                <div>
                  <small>Kẹp chì niêm phong (Seal)</small>
                  <code>{result.sealNo}</code>
                </div>
              )}
              {result.vesselName && (
                <div>
                  <small>Tàu chuyên chở / Chuyến bay</small>
                  <strong>{result.vesselName}</strong>
                </div>
              )}
              {result.cargoDetails && (
                <>
                  <div>
                    <small>Mặt hàng</small>
                    <strong>{result.cargoDetails.commodity}</strong>
                  </div>
                  <div>
                    <small>Trọng lượng thực tế</small>
                    <strong>{(result.cargoDetails.grossWeightKg || 0).toLocaleString()} kg</strong>
                  </div>
                  <div>
                    <small>Thể tích đóng gói</small>
                    <strong>{result.cargoDetails.volumeCbm ?? 'Chưa có'} m³ ({result.cargoDetails.packageCount ?? 1} kiện)</strong>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="form-card" style={{ marginTop: '24px' }}>
              <div className="form-card__header-flex">
                <div>
                  <h3>{result.livePosition?.isStale ? 'Vị trí cuối cùng của vận đơn' : 'Vị trí vận đơn'}</h3>
                  <small className="text-muted">
                    {result.activeLeg
                      ? `Chặng đang vận chuyển: ${result.activeLeg.from} → ${result.activeLeg.to}`
                      : `Mốc xác nhận gần nhất: ${result.currentLocation || 'Đang cập nhật'}`}
                  </small>
                </div>
              </div>
              {mapUrl ? (
                <>
                  <iframe
                    title={`Vị trí vận đơn ${result.trackingCode}`}
                    src={mapUrl}
                    style={{ width: '100%', height: '360px', border: 0, borderRadius: '12px', marginTop: '16px' }}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                  <p className="text-muted" style={{ marginTop: '10px' }}>
                    {result.livePosition?.isStale ? 'Thiết bị hiện ngoại tuyến. Đây là vị trí cuối cùng đã ghi nhận.' : 'Vị trí được làm tròn để bảo vệ tài xế và hàng hóa.'}{' '}
                    Cập nhật gần nhất: {result.livePosition?.updatedAt ? new Date(result.livePosition.updatedAt).toLocaleString('vi-VN') : 'Chưa xác định'}.
                  </p>
                </>
              ) : (
                <div className="alert-box" style={{ marginTop: '16px' }}>
                  <Icon name="map-pin" size={20} />
                  <div>
                    <strong>{result.currentLocation || 'Chưa có vị trí GPS trực tiếp'}</strong>
                    <p style={{ margin: 0 }}>Bản đồ xuất hiện khi kiện hàng đã được quét lên chuyến xe đang trung chuyển.</p>
                  </div>
                </div>
              )}
          </div>

          {/* Detailed Milestones Timeline */}
          <div className="form-card" style={{ marginTop: '24px' }}>
            <div className="form-card__header-flex">
              <div>
                <h3>Lịch Trình Chi Tiết Các Cột Mốc</h3>
                <small className="text-muted">Cập nhật theo dữ liệu thực từ hệ thống GPS & trạm trung chuyển WMS.</small>
              </div>
            </div>

            <div className="timeline-extended">
              {result.milestones && result.milestones.length > 0 ? (
                result.milestones.map((ms, index) => {
                  const isDone = ms.timestamp.length > 0 && ms.status !== 'IN_PROGRESS';
                  const isInProgress = ms.status === 'IN_PROGRESS';
                  return (
                    <div
                      key={ms.id || index}
                      className={`timeline-step ${isDone ? 'is-done' : ''} ${isInProgress ? 'is-current' : ''}`}
                    >
                      <div className="timeline-step__marker">
                        {isDone ? '✓' : isInProgress ? '●' : index + 1}
                      </div>
                      <div className="timeline-step__body">
                        <div className="timeline-step__header">
                          <strong>{ms.title}</strong>
                          <span className="timeline-time">
                            <Icon name="clock" size={14} /> {ms.timestamp}
                          </span>
                        </div>
                        <p className="timeline-step__desc">{ms.description || 'Hoàn tất thủ tục theo quy trình.'}</p>
                        {(ms.location || ms.locationName) && (
                          <small className="timeline-step__location">
                            <Icon name="map-pin" size={13} /> {ms.location || ms.locationName}
                          </small>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <p>Chưa có sự kiện nào được ghi nhận cho vận đơn này.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
