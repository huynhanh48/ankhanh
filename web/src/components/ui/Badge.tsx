import React from 'react';

interface BadgeProps {
  status: string;
  label?: string;
  size?: 'sm' | 'md';
}

const statusConfig: Record<string, { label: string; className: string }> = {
  DRAFT: { label: 'Bản nháp', className: 'badge--neutral' },
  CONFIRMED: { label: 'Đã xác nhận', className: 'badge--primary' },
  CREATED: { label: 'Đã tạo kiện', className: 'badge--neutral' },
  RECEIVED: { label: 'Đã tiếp nhận', className: 'badge--primary' },
  AT_HUB: { label: 'Đang ở kho', className: 'badge--primary' },
  PICKED_UP: { label: 'Đã lấy hàng', className: 'badge--info' },
  CANCELLED: { label: 'Đã hủy', className: 'badge--danger' },
  IN_TRANSIT: { label: 'Đang trung chuyển', className: 'badge--info' },
  OUT_FOR_DELIVERY: { label: 'Đang giao hàng', className: 'badge--warning' },
  DELIVERED: { label: 'Giao thành công', className: 'badge--success' },
  RETURNED: { label: 'Đã hoàn hàng', className: 'badge--danger' },
  LOST: { label: 'Thất lạc', className: 'badge--danger' },
  DAMAGED: { label: 'Hư hỏng', className: 'badge--danger' },
};

export function Badge({ status, label, size = 'md' }: BadgeProps) {
  const conf = statusConfig[status] || { label: status, className: 'badge--neutral' };
  const text = label || conf.label;

  return (
    <span className={`badge ${conf.className} ${size === 'sm' ? 'badge--sm' : ''}`}>
      <span className="badge__dot" />
      {text}
    </span>
  );
}
