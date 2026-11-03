import React, { useState } from 'react';
import { Icon } from '../ui/Icon';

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
  {
    id: 'hub-1',
    code: 'HUB-CATLAI-HCM',
    name: 'Cảng Quốc Tế Cát Lái & Kho Hàng TP.HCM',
    type: 'PORT',
    typeName: 'Cảng biển quốc tế & Bãi container',
    address: 'Đường Nguyễn Thị Định, Cát Lái, TP. Thủ Đức, TP. Hồ Chí Minh',
    province: 'Hồ Chí Minh',
    phone: '028 3742 2234',
    capacity: 'Kho 50,000 m² • Tiếp nhận tàu biển & xe container 24/7',
    coordinates: '10.7618° N, 106.7865° E'
  },
  {
    id: 'hub-2',
    code: 'HUB-HAIPHONG',
    name: 'Cụm Cảng Container Đình Vũ - Hải Phòng',
    type: 'PORT',
    typeName: 'Cảng biển & Kho trung chuyển miền Bắc',
    address: 'Khu kinh tế Đình Vũ, Phường Đông Hải 2, Quận Hải An, Hải Phòng',
    province: 'Hải Phòng',
    phone: '0225 388 9911',
    capacity: 'Kho 38,000 m² • Giao nhận hàng xuất nhập khẩu',
    coordinates: '20.8290° N, 106.7570° E'
  },
  {
    id: 'hub-3',
    code: 'HUB-LONGBIEN-HN',
    name: 'Trung Tâm Kho Vận & Trung Chuyển Long Biên',
    type: 'CENTRAL_HUB',
    typeName: 'Kho trung chuyển Bắc - Nam & Điểm gửi hàng',
    address: 'Số 1 Huỳnh Tấn Phát, KCN Sài Đồng B, Long Biên, Hà Nội',
    province: 'Hà Nội',
    phone: '024 3875 9922',
    capacity: 'Xử lý 2,500 tấn/ngày • Kho tiêu chuẩn 32,000 m²',
    coordinates: '21.0315° N, 105.9080° E'
  },
  {
    id: 'hub-4',
    code: 'HUB-DANANG',
    name: 'Kho Vận & Cảng Tiên Sa - Đà Nẵng',
    type: 'PORT',
    typeName: 'Kho trung chuyển & Điểm gửi hàng miền Trung',
    address: 'Số 1 Yết Kiêu, Phường Thọ Quang, Quận Sơn Trà, Đà Nẵng',
    province: 'Đà Nẵng',
    phone: '0236 392 3344',
    capacity: 'Kho 18,000 m² • Kết nối đường bộ & đường biển',
    coordinates: '16.1215° N, 108.2190° E'
  },
  {
    id: 'hub-5',
    code: 'HUB-SONGTHAN-BD',
    name: 'Tổng Kho Phân Phối & Lưu Kho Sóng Thần',
    type: 'WAREHOUSE',
    typeName: 'Kho lưu trữ & Phân phối hàng hóa',
    address: 'Đại lộ Độc Lập, KCN Sóng Thần 1, Dĩ An, Bình Dương',
    province: 'Bình Dương',
    phone: '0274 379 8899',
    capacity: 'Kho 45,000 m² • Có hệ thống kho mát & kho nhiệt độ thường',
    coordinates: '10.9020° N, 106.7450° E'
  },
  {
    id: 'hub-6',
    code: 'HUB-CAIMEP-BRVT',
    name: 'Cụm Cảng Nước Sâu Quốc Tế Cái Mép',
    type: 'PORT',
    typeName: 'Cảng xuất nhập khẩu trực tiếp đi Mỹ & Châu Âu',
    address: 'Phường Phước Hòa, Thị xã Phú Mỹ, Bà Rịa - Vũng Tàu',
    province: 'Bà Rịa - Vũng Tàu',
    phone: '0254 393 8822',
    capacity: 'Tiếp nhận tàu tải trọng lớn & container đường biển',
    coordinates: '10.5180° N, 107.0250° E'
  },
  {
    id: 'hub-7',
    code: 'HUB-CANTHO',
    name: 'Trung Tâm Giao Nhận & Kho Vận Miền Tây',
    type: 'CENTRAL_HUB',
    typeName: 'Điểm gửi hàng & Trung chuyển Tây Nam Bộ',
    address: 'KCN Trà Nóc 2, Quận Ô Môn, TP. Cần Thơ',
    province: 'Cần Thơ',
    phone: '0292 384 1122',
    capacity: 'Xử lý 1,200 tấn/ngày • Kho bảo quản hàng nông sản & tiêu dùng',
    coordinates: '10.1025° N, 105.6980° E'
  }
];

interface HubLookupModalProps {
  onClose: () => void;
}

export function HubLookupModal({ onClose }: HubLookupModalProps) {
  const [query, setQuery] = useState('');
  const [selectedProvince, setSelectedProvince] = useState('ALL');

  const provinces = ['ALL', 'Hà Nội', 'Hải Phòng', 'Đà Nẵng', 'Hồ Chí Minh', 'Bình Dương', 'Bà Rịa - Vũng Tàu', 'Cần Thơ'];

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
            <p>Hệ thống 28+ trung tâm tiếp nhận hàng, kho bãi và cảng biển quốc tế sẵn sàng phục vụ 24/7</p>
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
                {p === 'ALL' ? 'Toàn quốc (28+)' : p}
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
                      <span className="live-dot" /> Đang mở cửa tiếp nhận hàng (24/7)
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
