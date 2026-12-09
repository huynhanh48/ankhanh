import React, { useState } from 'react';
import { Icon } from '../ui/Icon';
import { runtimeConfig } from '../../config/runtime';

interface HubItem {
  id: string;
  code: string;
  name: string;
  type: 'PORT' | 'CENTRAL_HUB' | 'ICD' | 'WAREHOUSE';
  typeName: string;
  address: string;
  province: string;
  phone: string;
  capacity: string;
  coordinates: string;
}

const NATIONWIDE_HUBS: HubItem[] = [
  { id: 'hn', code: 'KHO-HN', name: 'Kho Hà Nội — Văn phòng trụ sở chính', type: 'WAREHOUSE', typeName: 'Kho bãi & Trụ sở chính', address: runtimeConfig.brand.headquarters, province: 'Hà Nội', phone: runtimeConfig.brand.hotline, capacity: 'Liên hệ để được hướng dẫn gửi hàng', coordinates: '' },
  { id: 'hcm', code: 'KHO-HCM', name: 'Kho Hồ Chí Minh', type: 'WAREHOUSE', typeName: 'Kho bãi & Điểm gửi hàng', address: runtimeConfig.brand.hcmWarehouse, province: 'Hồ Chí Minh', phone: runtimeConfig.brand.hotline, capacity: 'Liên hệ để được hướng dẫn gửi hàng', coordinates: '' },
];

interface HubLookupModalProps {
  onClose: () => void;
}

export function HubLookupModal({ onClose }: HubLookupModalProps) {
  const [query, setQuery] = useState('');
  const [selectedProvince, setSelectedProvince] = useState('ALL');

  const provinces = ['ALL', 'Hà Nội', 'Hồ Chí Minh'];

  const filteredHubs = NATIONWIDE_HUBS.filter(hub => {
    const matchProvince = selectedProvince === 'ALL' || hub.province === selectedProvince;
    const matchQuery =
      hub.name.toLowerCase().includes(query.toLowerCase()) ||
      hub.address.toLowerCase().includes(query.toLowerCase()) ||
      hub.code.toLowerCase().includes(query.toLowerCase());
    return matchProvince && matchQuery;
  });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="hub-modal-card" onClick={e => e.stopPropagation()}>
        <div className="hub-modal-header">
          <div>
            <span className="eyebrow" style={{ color: 'var(--blue)' }}>MẠNG LƯỚI ĐIỂM GỬI HÀNG TOÀN QUỐC</span>
            <h2>Tra Cứu Bưu Cục & Kho Hàng Toàn Quốc</h2>
            <p>Kho Hà Nội và Hồ Chí Minh. Địa chỉ kho Đà Nẵng đang cập nhật; vui lòng liên hệ hotline.</p>
          </div>
          <button className="hub-modal-close" onClick={onClose} aria-label="Đóng">
            <Icon name="close" size={20} />
          </button>
        </div>

        <div className="hub-modal-filters">
          <div className="hub-search-input-wrap">
            <Icon name="search" size={18} />
            <input
              type="text"
              placeholder="Nhập tên quận/huyện, tỉnh thành hoặc địa chỉ để tìm điểm gửi hàng gần nhất..."
              value={query}
              onChange={e => setQuery(e.target.value)}
              autoFocus
            />
            {query && (
              <button className="clear-btn" onClick={() => setQuery('')}>
                <Icon name="close" size={14} />
              </button>
            )}
          </div>

          <div className="hub-province-chips">
            {provinces.map(p => (
              <button
                key={p}
                className={`hub-chip ${selectedProvince === p ? 'is-active' : ''}`}
                onClick={() => setSelectedProvince(p)}
              >
                {p === 'ALL' ? 'Tất cả kho' : p}
              </button>
            ))}
          </div>
        </div>

        <div className="hub-list-scroll">
          {filteredHubs.length === 0 ? (
            <div className="hub-empty-state">
              <Icon name="map-pin" size={32} />
              <p>Không tìm thấy trung tâm hoặc bưu cục phù hợp với từ khóa.</p>
            </div>
          ) : (
            <div className="hub-grid">
              {filteredHubs.map(hub => (
                <div key={hub.id} className="hub-card">
                  <div className="hub-card-top">
                    <span className="hub-type-badge">{hub.typeName}</span>
                    <span className="hub-code">{hub.code}</span>
                  </div>
                  <h3>{hub.name}</h3>
                  <div className="hub-card-meta">
                    <div className="hub-meta-item">
                      <Icon name="map-pin" size={15} />
                      <span>{hub.address}</span>
                    </div>
                    <div className="hub-meta-item">
                      <Icon name="phone" size={15} />
                      <strong>Hotline hỗ trợ: {hub.phone}</strong>
                    </div>
                    <div className="hub-meta-item">
                      <Icon name="box" size={15} />
                      <span>Quy mô phục vụ: {hub.capacity}</span>
                    </div>
                  </div>
                  <div className="hub-card-footer">
                    <span className="hub-status-online">
                      <span className="live-dot" /> Liên hệ trước khi đến gửi hàng
                    </span>
                    <span className="hub-coord">{hub.coordinates}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
