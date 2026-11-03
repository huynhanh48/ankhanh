import {
  MailOutlined,
  PhoneOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Card, Input, Radio, Space, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import React, { useCallback, useEffect, useState } from 'react';
import {
  getApiErrorMessage,
  getPublicInquiries,
  type PublicInquiryItem,
} from '@/services/ankhanh/api';

const typeLabels: Record<string, { label: string; color: string }> = {
  QUOTE: { label: 'Báo giá', color: 'blue' },
  CONSULTATION: { label: 'Tư vấn', color: 'purple' },
  CONTACT: { label: 'Liên hệ', color: 'cyan' },
};

const serviceTypeLabels: Record<string, string> = {
  STANDARD_ROAD: 'Đường bộ Bắc Nam',
  EXPRESS_AIR: 'Hàng không hỏa tốc',
  LCL_SEA: 'Đường biển hàng lẻ (LCL)',
  FCL_SEA: 'Đường biển Container (FCL)',
  AIR_FREIGHT: 'Vận tải hàng không',
  SEA_FREIGHT: 'Vận tải đường biển',
  ROAD_FREIGHT: 'Vận tải bộ',
  WAREHOUSE: 'Kho bãi & Lưu kho',
  CUSTOMS: 'Thủ tục hải quan',
};

const ContactInquiriesPage: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<PublicInquiryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [filterType, setFilterType] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const res = await getPublicInquiries({
        page,
        pageSize,
        type: filterType === 'ALL' ? undefined : (filterType as 'QUOTE' | 'CONSULTATION' | 'CONTACT'),
        search: search.trim() || undefined,
      });
      setData(res.items);
      setTotal(res.pagination.total);
    } catch (err) {
      setErrorMessage(getApiErrorMessage(err, 'Không thể tải danh sách yêu cầu'));
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, filterType, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSearch = () => {
    setPage(1);
    setSearch(searchInput);
  };

  const columns: ColumnsType<PublicInquiryItem> = [
    {
      title: 'Thời gian',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 170,
      render: (val: string) => (
        <span className="text-xs text-slate-600">
          {new Date(val).toLocaleString('vi-VN')}
        </span>
      ),
    },
    {
      title: 'Loại yêu cầu',
      dataIndex: 'type',
      key: 'type',
      width: 120,
      render: (type: string) => {
        const conf = typeLabels[type] || { label: type, color: 'default' };
        return <Tag color={conf.color}>{conf.label}</Tag>;
      },
    },
    {
      title: 'Khách hàng',
      key: 'contact',
      render: (_, record) => (
        <div>
          <div className="font-semibold text-slate-800">{record.contactName}</div>
          {record.companyName && (
            <div className="text-xs text-slate-500">Cty: {record.companyName}</div>
          )}
          <div className="text-xs text-slate-600 flex items-center gap-2 mt-0.5">
            <span>
              <PhoneOutlined className="mr-1" />
              <a href={`tel:${record.phone}`} className="text-blue-600">
                {record.phone}
              </a>
            </span>
            {record.email && (
              <span>
                <MailOutlined className="mr-1" />
                <a href={`mailto:${record.email}`} className="text-slate-500">
                  {record.email}
                </a>
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      title: 'Dịch vụ & Tuyến đường',
      key: 'route',
      render: (_, record) => {
        if (record.type !== 'QUOTE' && !record.origin && !record.destination) {
          return <span className="text-xs text-slate-400">Yêu cầu tư vấn chung</span>;
        }
        return (
          <div className="text-xs space-y-1">
            {record.serviceType && (
              <div className="font-medium text-slate-700">
                {serviceTypeLabels[record.serviceType] || record.serviceType}
              </div>
            )}
            {(record.origin || record.destination) && (
              <div className="text-slate-600">
                <span className="font-medium">{record.origin || '---'}</span>
                <span className="mx-1 text-slate-400">➔</span>
                <span className="font-medium">{record.destination || '---'}</span>
              </div>
            )}
            {record.weightKg && (
              <div className="text-slate-500">
                Khối lượng: <strong className="text-slate-700">{record.weightKg} kg</strong>
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: 'Ghi chú',
      dataIndex: 'notes',
      key: 'notes',
      ellipsis: true,
      render: (notes?: string | null) =>
        notes ? (
          <Typography.Paragraph
            ellipsis={{ rows: 2, expandable: true, symbol: 'Xem thêm' }}
            style={{ margin: 0, fontSize: '12px' }}
          >
            {notes}
          </Typography.Paragraph>
        ) : (
          <span className="text-xs text-slate-400">Không có</span>
        ),
    },
  ];

  return (
    <PageContainer
      title="Yêu cầu liên hệ & Báo giá"
      subTitle="Danh sách khách hàng gửi yêu cầu tư vấn, tính cước nhanh và liên hệ từ website"
      extra={[
        <button
          type="button"
          key="refresh"
          onClick={loadData}
          className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50 flex items-center gap-1.5"
        >
          <ReloadOutlined spin={loading} />
          Làm mới
        </button>,
      ]}
    >
      <Card bordered={false} className="shadow-sm rounded-xl mb-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Radio.Group
            value={filterType}
            onChange={(e) => {
              setFilterType(e.target.value);
              setPage(1);
            }}
            buttonStyle="solid"
          >
            <Radio.Button value="ALL">Tất cả</Radio.Button>
            <Radio.Button value="QUOTE">Báo giá cước</Radio.Button>
            <Radio.Button value="CONSULTATION">Tư vấn doanh nghiệp</Radio.Button>
            <Radio.Button value="CONTACT">Liên hệ chung</Radio.Button>
          </Radio.Group>

          <Space>
            <Input
              placeholder="Tìm theo tên, SĐT, email, tuyến đường..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onPressEnter={handleSearch}
              style={{ width: 280 }}
              allowClear
            />
            <button
              type="button"
              onClick={handleSearch}
              className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md flex items-center gap-1"
            >
              <SearchOutlined />
              Tìm kiếm
            </button>
          </Space>
        </div>
      </Card>

      <Card bordered={false} className="shadow-sm rounded-xl">
        {errorMessage && (
          <div className="mb-4 p-3 bg-red-50 text-red-700 rounded-lg text-xs">
            {errorMessage}
          </div>
        )}

        <Table
          rowKey="id"
          columns={columns}
          dataSource={data}
          loading={loading}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: ['10', '20', '50'],
            onChange: (p, ps) => {
              setPage(p);
              setPageSize(ps);
            },
            showTotal: (t) => `Tổng số ${t} yêu cầu`,
          }}
        />
      </Card>
    </PageContainer>
  );
};

export default ContactInquiriesPage;
