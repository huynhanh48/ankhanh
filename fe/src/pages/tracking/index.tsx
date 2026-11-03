import { SearchOutlined, TruckOutlined } from '@ant-design/icons';
import { history, useParams } from '@umijs/max';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Divider,
  Input,
  Space,
  Spin,
  Tag,
  Timeline,
  Typography,
} from 'antd';
import React, { useEffect, useState } from 'react';
import {
  getApiErrorMessage,
  getPublicTrackingStatus,
  type PublicTrackingStatus,
} from '@/services/ankhanh/api';

const statusLabels: Record<string, { label: string; color: string }> = {
  DRAFT: { label: 'Nháp', color: 'default' },
  CONFIRMED: { label: 'Đã xác nhận', color: 'blue' },
  PICKED_UP: { label: 'Đã lấy hàng', color: 'processing' },
  CREATED: { label: 'Mới tạo', color: 'blue' },
  RECEIVED: { label: 'Đã tiếp nhận', color: 'cyan' },
  AT_HUB: { label: 'Tại kho', color: 'cyan' },
  IN_TRANSIT: { label: 'Đang vận chuyển', color: 'processing' },
  OUT_FOR_DELIVERY: { label: 'Đang giao', color: 'processing' },
  DELIVERED: { label: 'Đã giao', color: 'green' },
  RETURNED: { label: 'Đã hoàn', color: 'orange' },
  LOST: { label: 'Thất lạc', color: 'red' },
  DAMAGED: { label: 'Hư hỏng', color: 'red' },
  CANCELLED: { label: 'Đã hủy', color: 'default' },
  AWAITING_PACKAGES: { label: 'Chờ kiện hàng', color: 'default' },
  PARTIALLY_DELIVERED: { label: 'Đã giao một phần', color: 'orange' },
  MIXED: { label: 'Đang ở nhiều trạng thái', color: 'gold' },
  EXCEPTION: { label: 'Có ngoại lệ', color: 'red' },
  PLANNED: { label: 'Đã lên kế hoạch', color: 'default' },
  LOADED: { label: 'Đã xếp lên xe', color: 'processing' },
  ARRIVED_AWAITING_UNLOAD: {
    label: 'Đã đến Hub, chờ xác nhận dỡ',
    color: 'cyan',
  },
  LOCATION_UNCONFIRMED: { label: 'Chưa xác nhận vị trí', color: 'default' },
  DELIVERY_UNCONFIRMED: { label: 'Chưa xác nhận giao hàng', color: 'orange' },
};

const eventLabels: Record<string, string> = {
  CREATED: 'Tạo kiện',
  MEASURED: 'Cập nhật cân đo',
  PICKED_UP: 'Đã lấy hàng',
  HUB_RECEIVED: 'Nhập kho',
  HUB_DISPATCHED: 'Rời kho',
  SCANNED: 'Đã quét mã',
  DEPARTED: 'Rời điểm trung chuyển',
  ARRIVED: 'Đến điểm trung chuyển',
  LOADED: 'Đã xếp lên xe',
  UNLOADED: 'Đã dỡ khỏi xe',
  DELIVERED: 'Giao hàng thành công',
  EXCEPTION: 'Phát sinh ngoại lệ',
};

const formatDate = (value: string) =>
  new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));

const statusTag = (status: string) => {
  const display = statusLabels[status] ?? { label: status, color: 'default' };
  return <Tag color={display.color}>{display.label}</Tag>;
};

const TrackingPage: React.FC = () => {
  const { trackingNumber: routeTrackingNumber = '' } = useParams<{
    trackingNumber: string;
  }>();
  const [input, setInput] = useState(routeTrackingNumber);
  const [result, setResult] = useState<PublicTrackingStatus>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setInput(routeTrackingNumber);
    if (!routeTrackingNumber) {
      setResult(undefined);
      setError('');
      return;
    }

    let active = true;
    setLoading(true);
    setError('');
    getPublicTrackingStatus(routeTrackingNumber)
      .then((status) => {
        if (active) setResult(status);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setResult(undefined);
          setError(
            getApiErrorMessage(
              requestError,
              'Không thể tra cứu vận đơn. Vui lòng thử lại sau.',
            ),
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [routeTrackingNumber]);

  const search = () => {
    const trackingCode = input.trim();
    if (trackingCode) {
      history.push(`/track/${encodeURIComponent(trackingCode)}`);
    }
  };

  return (
    <main
      style={{
        minHeight: '100vh',
        padding: '48px 20px',
        background:
          'radial-gradient(circle at 15% 10%, #e6f4ff 0, transparent 38%), #f5f7fa',
      }}
    >
      <div style={{ width: '100%', maxWidth: 760, margin: '0 auto' }}>
        <Space orientation="vertical" size={20} style={{ width: '100%' }}>
          <div style={{ textAlign: 'center' }}>
            <TruckOutlined style={{ color: '#1677ff', fontSize: 32 }} />
            <Typography.Title level={2} style={{ margin: '12px 0 4px' }}>
              Theo dõi vận đơn
            </Typography.Title>
            <Typography.Text type="secondary">
              Nhập mã vận đơn để xem trạng thái cập nhật từ An Khánh Logistics.
            </Typography.Text>
          </div>

          <Card>
            <Space.Compact style={{ width: '100%' }}>
              <Input
                allowClear
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onPressEnter={search}
                placeholder="Nhập mã đơn hoặc mã kiện"
                aria-label="Mã vận đơn"
              />
              <Button
                type="primary"
                icon={<SearchOutlined />}
                loading={loading}
                onClick={search}
              >
                Tra cứu
              </Button>
            </Space.Compact>
          </Card>

          {error ? <Alert type="error" showIcon title={error} /> : null}

          {loading ? (
            <Card style={{ textAlign: 'center' }}>
              <Spin description="Đang tra cứu vận đơn..." />
            </Card>
          ) : null}

          {result ? (
            <Card
              title={
                <Space wrap>
                  <span>
                    {result.type === 'SHIPMENT'
                      ? 'Đơn vận chuyển'
                      : 'Kiện hàng'}
                  </span>
                  {statusTag(result.status)}
                </Space>
              }
            >
              <Descriptions column={{ xs: 1, sm: 2 }} size="small">
                <Descriptions.Item label="Mã vận đơn">
                  <Typography.Text copyable>
                    {result.trackingNumber}
                  </Typography.Text>
                </Descriptions.Item>
                <Descriptions.Item label="Cập nhật lúc">
                  {formatDate(result.updatedAt)}
                </Descriptions.Item>
                {result.type === 'PACKAGE' ? (
                  <>
                    <Descriptions.Item label="Đơn liên quan">
                      {result.shipment ? (
                        <Space size={4}>
                          <Typography.Text>
                            {result.shipment.trackingNumber}
                          </Typography.Text>
                          {statusTag(result.shipment.status)}
                        </Space>
                      ) : (
                        '—'
                      )}
                    </Descriptions.Item>
                    <Descriptions.Item label="Vị trí xác nhận gần nhất">
                      {result.lastConfirmedLocation?.hub
                        ? `${result.lastConfirmedLocation.hub.name} (${result.lastConfirmedLocation.hub.code})`
                        : result.lastConfirmedLocation?.label ?? 'Chưa có vị trí xác nhận'}
                    </Descriptions.Item>
                    {result.currentTrip ? (
                      <Descriptions.Item label="Chuyến hiện tại">
                        <Space size={4}>
                          {result.currentTrip.tripNumber}
                          {statusTag(result.currentTrip.status)}
                        </Space>
                      </Descriptions.Item>
                    ) : null}
                    {result.shipment ? (
                      <>
                        <Descriptions.Item label="Tiến độ giao kiện">
                          Đã giao {result.shipment.deliveredCount ?? 0}/
                          {result.shipment.packageCount ?? 0} kiện
                        </Descriptions.Item>
                        <Descriptions.Item label="Đang vận chuyển">
                          {result.shipment.inTransitCount ?? 0}
                        </Descriptions.Item>
                        <Descriptions.Item label="Tại Hub">
                          {result.shipment.atHubCount ?? 0}
                        </Descriptions.Item>
                        <Descriptions.Item label="Ngoại lệ">
                          {result.shipment.exceptionCount ?? 0}
                        </Descriptions.Item>
                      </>
                    ) : null}
                  </>
                ) : (
                  <>
                    <Descriptions.Item label="Số kiện">
                      {result.packageCount ?? 0}
                    </Descriptions.Item>
                    <Descriptions.Item label="Ngày tạo">
                      {formatDate(result.createdAt)}
                    </Descriptions.Item>
                    <Descriptions.Item label="Đang vận chuyển">
                      {result.inTransitCount ?? 0}
                    </Descriptions.Item>
                    <Descriptions.Item label="Tại Hub">
                      {result.atHubCount ?? 0}
                    </Descriptions.Item>
                    <Descriptions.Item label="Đã giao">
                      {result.deliveredCount ?? 0}
                    </Descriptions.Item>
                    <Descriptions.Item label="Ngoại lệ">
                      {result.exceptionCount ?? 0}
                    </Descriptions.Item>
                  </>
                )}
              </Descriptions>

              {result.type === 'SHIPMENT' &&
              result.status === 'PARTIALLY_DELIVERED' ? (
                <Alert
                  type="warning"
                  showIcon
                  title={`Đã giao ${result.deliveredCount ?? 0}/${result.packageCount ?? 0} kiện`}
                  style={{ marginTop: 16 }}
                />
              ) : null}
              {result.type === 'SHIPMENT' && result.hasMixedLocations ? (
                <Alert
                  type="info"
                  showIcon
                  title="Các kiện đang được vận chuyển qua nhiều chặng"
                  style={{ marginTop: 16 }}
                />
              ) : null}
              {result.type === 'SHIPMENT' && (result.exceptionCount ?? 0) > 0 ? (
                <Alert
                  type="error"
                  showIcon
                  title={`${result.exceptionCount} kiện có ngoại lệ cần lưu ý`}
                  style={{ marginTop: 16 }}
                />
              ) : null}

              {result.type === 'SHIPMENT' && result.statusUpdates?.length ? (
                <>
                  <Divider />
                  <Typography.Title level={5}>
                    Cập nhật hành trình
                  </Typography.Title>
                  <Timeline
                    items={result.statusUpdates.map((update) => ({
                      key: update.id,
                      children: (
                        <Space orientation="vertical" size={2}>
                          <Typography.Text strong>
                            {update.label}
                          </Typography.Text>
                          {update.description ? (
                            <Typography.Text>
                              {update.description}
                            </Typography.Text>
                          ) : null}
                          <Typography.Text type="secondary">
                            {formatDate(update.occurredAt)}
                          </Typography.Text>
                        </Space>
                      ),
                    }))}
                  />
                </>
              ) : null}

              {result.type === 'SHIPMENT' ? (
                <>
                  <Divider />
                  <Typography.Title level={5}>
                    Tình trạng các kiện
                  </Typography.Title>
                  {result.packages?.length ? (
                    <Space orientation="vertical" style={{ width: '100%' }}>
                      {result.packages.map((parcel) => (
                        <Card
                          key={parcel.trackingNumber}
                          size="small"
                          style={{ width: '100%' }}
                        >
                          <Space orientation="vertical" style={{ width: '100%' }}>
                            <Space wrap>
                              <Typography.Text copyable>
                                {parcel.trackingNumber}
                              </Typography.Text>
                              {statusTag(parcel.status)}
                              {parcel.hasException ? (
                                <Tag color="red">Ngoại lệ</Tag>
                              ) : null}
                              <Typography.Text type="secondary">
                                {parcel.lastConfirmedLocation?.hub
                                  ? `Vị trí xác nhận: ${parcel.lastConfirmedLocation.hub.name} (${parcel.lastConfirmedLocation.hub.code})`
                                  : parcel.lastConfirmedLocation?.label ??
                                    'Chưa có vị trí xác nhận'}
                              </Typography.Text>
                              {parcel.currentTrip ? (
                                <Typography.Text type="secondary">
                                  Chuyến: {parcel.currentTrip.tripNumber}
                                </Typography.Text>
                              ) : null}
                              <Typography.Link
                                href={`/track/${encodeURIComponent(parcel.trackingNumber)}`}
                              >
                                Theo dõi kiện
                              </Typography.Link>
                            </Space>
                            <details>
                              <summary style={{ cursor: 'pointer' }}>
                                Xem lịch sử kiện ({parcel.timeline.length})
                              </summary>
                              {parcel.timeline.length ? (
                                <Timeline
                                  style={{ marginTop: 16 }}
                                  items={parcel.timeline.map((event) => ({
                                    children: (
                                      <Space orientation="vertical" size={2}>
                                        <Typography.Text strong>
                                          {eventLabels[event.eventType] ??
                                            event.eventType}
                                          {event.status
                                            ? ` · ${statusLabels[event.status]?.label ?? event.status}`
                                            : ''}
                                        </Typography.Text>
                                        <Typography.Text type="secondary">
                                          {formatDate(event.occurredAt)}
                                          {event.hub
                                            ? ` · ${event.hub.name} (${event.hub.code})`
                                            : ''}
                                          {event.tripNumber
                                            ? ` · Chuyến ${event.tripNumber}`
                                            : ''}
                                        </Typography.Text>
                                      </Space>
                                    ),
                                  }))}
                                />
                              ) : (
                                <Typography.Text type="secondary">
                                  Kiện chưa có lịch sử vận chuyển.
                                </Typography.Text>
                              )}
                            </details>
                          </Space>
                        </Card>
                      ))}
                    </Space>
                  ) : (
                    <Alert
                      type="info"
                      showIcon
                      title="Đơn chưa có kiện hàng. Trạng thái sẽ được cập nhật khi kiện được tạo."
                    />
                  )}
                </>
              ) : null}

              {result.type === 'PACKAGE' && result.timeline?.length ? (
                <>
                  <Divider />
                  <Typography.Title level={5}>
                    Lịch sử vận chuyển
                  </Typography.Title>
                  <Timeline
                    items={result.timeline.map((event) => ({
                      children: (
                        <Space orientation="vertical" size={2}>
                          <Typography.Text strong>
                            {eventLabels[event.eventType] ?? event.eventType}
                            {event.status
                              ? ` · ${statusLabels[event.status]?.label ?? event.status}`
                              : ''}
                          </Typography.Text>
                          <Typography.Text type="secondary">
                            {formatDate(event.occurredAt)}
                            {event.hub
                              ? ` · ${event.hub.name} (${event.hub.code})`
                              : ''}
                          </Typography.Text>
                        </Space>
                      ),
                    }))}
                  />
                </>
              ) : null}

              {result.type === 'PACKAGE' &&
              result.shipment?.statusUpdates?.length ? (
                <>
                  <Divider />
                  <Typography.Title level={5}>
                    Cập nhật đơn vận chuyển liên quan
                  </Typography.Title>
                  <Timeline
                    items={result.shipment.statusUpdates.map((update) => ({
                      key: update.id,
                      children: (
                        <Space orientation="vertical" size={2}>
                          <Typography.Text strong>
                            {update.label}
                          </Typography.Text>
                          {update.description ? (
                            <Typography.Text>
                              {update.description}
                            </Typography.Text>
                          ) : null}
                          <Typography.Text type="secondary">
                            {formatDate(update.occurredAt)}
                          </Typography.Text>
                        </Space>
                      ),
                    }))}
                  />
                </>
              ) : null}
            </Card>
          ) : null}

          <Typography.Paragraph
            type="secondary"
            style={{ margin: 0, textAlign: 'center', fontSize: 12 }}
          >
            Thông tin tra cứu công khai không hiển thị tên, số điện thoại hoặc
            địa chỉ khách hàng.
          </Typography.Paragraph>
        </Space>
      </div>
    </main>
  );
};

export default TrackingPage;
