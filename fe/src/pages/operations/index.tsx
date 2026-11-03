import {
  InboxOutlined,
  PlusOutlined,
  SafetyCertificateOutlined,
  ShopOutlined,
  TruckOutlined,
} from '@ant-design/icons';
import { Pie } from '@ant-design/plots';
import { PageContainer } from '@ant-design/pro-components';
import { history, useModel } from '@umijs/max';
import {
  App,
  Button,
  Card,
  Col,
  Empty,
  Input,
  Row,
  Space,
  Statistic,
  Tag,
  Typography,
} from 'antd';
import React, { useCallback, useEffect, useState } from 'react';
import {
  getApiErrorMessage,
  getOperationsSummary,
  type OperationsSummary,
} from '@/services/ankhanh/api';

const statusLabels: Record<string, string> = {
  DRAFT: 'Nháp',
  CONFIRMED: 'Đã xác nhận',
  PICKED_UP: 'Đã lấy hàng',
  IN_TRANSIT: 'Đang vận chuyển',
  DELIVERED: 'Đã giao',
  CANCELLED: 'Đã hủy',
  CREATED: 'Mới tạo',
  RECEIVED: 'Đã tiếp nhận',
  AT_HUB: 'Tại kho',
  OUT_FOR_DELIVERY: 'Đang giao',
  RETURNED: 'Đã hoàn',
  LOST: 'Thất lạc',
  DAMAGED: 'Hư hỏng',
  PLANNED: 'Kế hoạch',
  LOADING: 'Đang xếp hàng',
  DEPARTED: 'Đã xuất bến',
  ARRIVED: 'Đã đến nơi',
  CLOSED: 'Đã hoàn tất',
};

type StatusSlice = { status: string; count: number };

const OperationsPage: React.FC = () => {
  const { initialState } = useModel('@@initialState');
  const user = initialState?.currentUser;
  const { message } = App.useApp();
  const permissions = new Set(user?.permissions.map(({ code }) => code));
  const canReadReports = permissions.has('report.read');
  const [summary, setSummary] = useState<OperationsSummary>();
  const [reportFrom, setReportFrom] = useState('');
  const [reportTo, setReportTo] = useState('');
  const [reportLoading, setReportLoading] = useState(false);
  const canCreateShipment = permissions.has('shipment.create');
  const canReadShipments = permissions.has('shipment.read');
  const canCreatePackage = permissions.has('package.create');
  const canReadPackages = permissions.has('package.read');
  const canReadHubs = permissions.has('wms.hub.read');
  const canAccessTms = [
    'fleet.vehicle.read',
    'fleet.vehicle.create',
    'fleet.driver.read',
    'fleet.driver.create',
    'route.read',
    'route.create',
    'trip.read',
    'trip.create',
  ].some((permission) => permissions.has(permission));

  const loadSummary = useCallback(async () => {
    if (!canReadReports) return;
    setReportLoading(true);
    try {
      setSummary(
        await getOperationsSummary({
          from: reportFrom || undefined,
          to: reportTo || undefined,
        }),
      );
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể tải báo cáo tổng quan.'),
      );
    } finally {
      setReportLoading(false);
    }
  }, [canReadReports, message, reportFrom, reportTo]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const statusGroups: Array<{ label: string; values: Record<string, number> }> =
    [
      { label: 'Đơn vận chuyển', values: summary?.shipments.byStatus ?? {} },
      { label: 'Kiện hàng', values: summary?.packages.byStatus ?? {} },
      { label: 'Chuyến vận tải', values: summary?.trips.byStatus ?? {} },
    ];

  return (
    <PageContainer title="Trung tâm điều hành">
      <Card style={{ marginBottom: 16 }} styles={{ body: { padding: 20 } }}>
        <Space orientation="vertical" size={8}>
          <Typography.Title level={3} style={{ margin: 0 }}>
            Xin chào, {user?.email}
          </Typography.Title>
          <Space wrap>
            <Tag
              color={user?.status === 'ACTIVE' ? 'green' : 'red'}
              icon={<SafetyCertificateOutlined />}
            >
              {user?.status === 'ACTIVE' ? 'Đang hoạt động' : 'Không hoạt động'}
            </Tag>
            {user?.roles.map((role) => (
              <Tag key={role.id} color="blue">
                {role.name}
              </Tag>
            ))}
          </Space>
        </Space>
      </Card>

      {canReadReports ? (
        <Card
          title="Tổng quan vận hành"
          style={{ marginBottom: 16 }}
          extra={
            <Space wrap>
              <Input
                type="date"
                aria-label="Từ ngày"
                value={reportFrom}
                onChange={(event) => setReportFrom(event.target.value)}
              />
              <Input
                type="date"
                aria-label="Đến ngày"
                value={reportTo}
                onChange={(event) => setReportTo(event.target.value)}
              />
              <Button
                loading={reportLoading}
                onClick={() => void loadSummary()}
              >
                Cập nhật
              </Button>
            </Space>
          }
        >
          <Row gutter={[16, 16]}>
            <Col xs={24} md={8}>
              <Card size="small" loading={reportLoading}>
                <Statistic
                  title="Đơn vận chuyển"
                  value={summary?.shipments.total ?? 0}
                  prefix={<TruckOutlined />}
                />
              </Card>
            </Col>
            <Col xs={24} md={8}>
              <Card size="small" loading={reportLoading}>
                <Statistic
                  title="Kiện hàng"
                  value={summary?.packages.total ?? 0}
                  prefix={<InboxOutlined />}
                />
              </Card>
            </Col>
            <Col xs={24} md={8}>
              <Card size="small" loading={reportLoading}>
                <Statistic
                  title="Chuyến vận tải"
                  value={summary?.trips.total ?? 0}
                  prefix={<ShopOutlined />}
                />
              </Card>
            </Col>
          </Row>

          <Typography.Title level={5} style={{ margin: '24px 0 12px' }}>
            Cơ cấu trạng thái
          </Typography.Title>
          <Row gutter={[16, 16]}>
            {statusGroups.map(({ label, values }) => {
              const chartData: StatusSlice[] = Object.entries(values).map(
                ([status, count]) => ({
                  status: statusLabels[status] ?? status,
                  count,
                }),
              );

              return (
                <Col xs={24} lg={8} key={label}>
                  <Card
                    size="small"
                    title={label}
                    loading={reportLoading}
                    styles={{ body: { minHeight: 260 } }}
                  >
                    {chartData.length ? (
                      <Pie
                        height={240}
                        data={chartData}
                        angleField="count"
                        colorField="status"
                        radius={0.82}
                        innerRadius={0.56}
                        label={{
                          position: 'spider',
                          text: (datum: StatusSlice) =>
                            `${datum.status}: ${datum.count}`,
                        }}
                      />
                    ) : (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description="Chưa có dữ liệu trong khoảng thời gian này"
                      />
                    )}
                  </Card>
                </Col>
              );
            })}
          </Row>

          {summary?.finance.length ? (
            <>
              <Typography.Title level={5} style={{ margin: '24px 0 12px' }}>
                Tình hình cước phí
              </Typography.Title>
              <Row gutter={[16, 16]}>
                {summary.finance.map((item) => (
                  <Col xs={24} md={12} xl={8} key={item.currency}>
                    <Card size="small" title={`Tài chính · ${item.currency}`}>
                      <Row gutter={[12, 12]}>
                        <Col span={8}>
                          <Statistic
                            title="Đã ghi nhận"
                            value={item.chargedTotal}
                            styles={{ content: { fontSize: 18 } }}
                          />
                        </Col>
                        <Col span={8}>
                          <Statistic
                            title="Đã thu"
                            value={item.paidTotal}
                            styles={{
                              content: { fontSize: 18, color: '#237804' },
                            }}
                          />
                        </Col>
                        <Col span={8}>
                          <Statistic
                            title="Còn phải thu"
                            value={item.outstandingTotal}
                            styles={{
                              content: { fontSize: 18, color: '#d46b08' },
                            }}
                          />
                        </Col>
                      </Row>
                    </Card>
                  </Col>
                ))}
              </Row>
            </>
          ) : null}
        </Card>
      ) : null}

      <Card
        title="Truy cập nhanh"
        extra={<Tag color="blue">Theo quyền được cấp</Tag>}
      >
        <Space wrap>
          {canReadShipments || canCreateShipment ? (
            <Button
              icon={canCreateShipment ? <PlusOutlined /> : <TruckOutlined />}
              type={canCreateShipment ? 'primary' : 'default'}
              onClick={() => history.push('/don-van-chuyen')}
            >
              {canCreateShipment ? 'Tạo đơn vận chuyển' : 'Tra cứu đơn'}
            </Button>
          ) : null}
          {canReadPackages || canCreatePackage ? (
            <Button
              icon={canCreatePackage ? <PlusOutlined /> : <InboxOutlined />}
              onClick={() => history.push('/kien-hang')}
            >
              {canCreatePackage ? 'Tạo kiện hàng' : 'Tra cứu kiện'}
            </Button>
          ) : null}
          {canReadHubs ? (
            <Button
              icon={<ShopOutlined />}
              onClick={() => history.push('/kho')}
            >
              Quản lý kho
            </Button>
          ) : null}
          {canAccessTms ? (
            <Button
              icon={<TruckOutlined />}
              onClick={() => history.push('/dieu-phoi')}
            >
              Vận tải và điều phối
            </Button>
          ) : null}
        </Space>
      </Card>
    </PageContainer>
  );
};

export default OperationsPage;
