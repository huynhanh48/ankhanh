import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import {
  type ActionType,
  PageContainer,
  type ProColumns,
  ProTable,
} from '@ant-design/pro-components';
import { useAccess } from '@umijs/max';
import {
  App,
  Button,
  Col,
  Descriptions,
  Drawer,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import { useRef, useState } from 'react';
import {
  createAdminInquiry,
  deletePublicInquiry,
  getApiErrorMessage,
  getPublicInquiries,
  getPublicInquiry,
  type PublicInquiryInput,
  type PublicInquiryItem,
  updatePublicInquiry,
} from '@/services/ankhanh/api';
import { inquiryFormValues } from './model';

const typeLabels = {
  QUOTE: 'Báo giá',
  CONSULTATION: 'Tư vấn',
  CONTACT: 'Liên hệ',
};
const serviceLabels: Record<string, string> = {
  STANDARD_ROAD: 'Đường bộ Bắc Nam',
  EXPRESS_AIR: 'Hàng không hỏa tốc',
  LCL_SEA: 'Hàng lẻ đường biển',
  FCL_SEA: 'Container đường biển',
  PROJECT_CARGO: 'Kho bãi & Hải quan',
  bbs: 'BBS — Hàng nặng',
  fulfillment: 'Kho bãi Fulfillment',
  'ftl-ltl': 'Hàng lô & Nguyên chuyến',
  'cross-border': 'Quốc tế & Hải quan',
  'value-added': 'Dịch vụ gia tăng',
};
const date = (value: string) => new Date(value).toLocaleString('vi-VN');

export default function ContactInquiriesPage() {
  const access = useAccess();
  const { message } = App.useApp();
  const action = useRef<ActionType>(undefined);
  const [form] = Form.useForm<PublicInquiryInput>();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PublicInquiryItem>();
  const [detail, setDetail] = useState<PublicInquiryItem>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const type = Form.useWatch('type', form);

  const load = async (id: string, edit: boolean) => {
    try {
      const item = await getPublicInquiry(id);
      if (edit) {
        setEditing(item);
        form.resetFields();
        form.setFieldsValue(inquiryFormValues(item));
        setError('');
        setOpen(true);
      } else setDetail(item);
    } catch (err) {
      message.error(getApiErrorMessage(err, 'Không thể tải yêu cầu.'));
    }
  };
  const save = async (values: PublicInquiryInput) => {
    setSaving(true);
    setError('');
    const input = { ...values };
    for (const key of Object.keys(input) as Array<keyof PublicInquiryInput>) {
      if (typeof input[key] === 'string' && !(input[key] as string).trim())
        delete input[key];
    }
    try {
      if (editing) await updatePublicInquiry(editing.id, input);
      else await createAdminInquiry(input);
      message.success(editing ? 'Đã cập nhật yêu cầu' : 'Đã tạo yêu cầu');
      setOpen(false);
      action.current?.reload();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể lưu yêu cầu.'));
    } finally {
      setSaving(false);
    }
  };
  const remove = async (item: PublicInquiryItem) => {
    try {
      await deletePublicInquiry(item.id);
      message.success('Đã xóa yêu cầu');
      action.current?.reload();
    } catch (err) {
      message.error(getApiErrorMessage(err, 'Không thể xóa yêu cầu.'));
    }
  };
  const columns: ProColumns<PublicInquiryItem>[] = [
    {
      title: 'Tìm kiếm',
      dataIndex: 'search',
      hideInTable: true,
      fieldProps: { placeholder: 'Tên, số điện thoại, email, tuyến đường...' },
    },
    {
      title: 'Loại yêu cầu',
      dataIndex: 'type',
      valueType: 'select',
      valueEnum: typeLabels,
      width: 130,
      render: (_, item) => (
        <Tag
          color={
            item.type === 'QUOTE'
              ? 'blue'
              : item.type === 'CONSULTATION'
                ? 'purple'
                : 'cyan'
          }
        >
          {typeLabels[item.type]}
        </Tag>
      ),
    },
    {
      title: 'Khách hàng',
      dataIndex: 'contactName',
      search: false,
      render: (_, item) => (
        <Space orientation="vertical" size={0}>
          <Typography.Link onClick={() => void load(item.id, false)} strong>
            {item.contactName}
          </Typography.Link>
          <Typography.Text type="secondary">{item.companyName}</Typography.Text>
          <a href={`tel:${item.phone}`}>{item.phone}</a>
          {item.email && <a href={`mailto:${item.email}`}>{item.email}</a>}
        </Space>
      ),
    },
    {
      title: 'Dịch vụ / Tuyến vận chuyển',
      dataIndex: 'serviceType',
      search: false,
      render: (_, item) => (
        <Space orientation="vertical" size={0}>
          <Typography.Text>
            {serviceLabels[item.serviceType || ''] ||
              item.serviceType ||
              'Tư vấn chung'}
          </Typography.Text>
          <Typography.Text type="secondary">
            {[item.origin, item.destination].filter(Boolean).join(' → ') || '—'}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Hàng hóa',
      key: 'cargo',
      search: false,
      render: (_, item) => {
        const cargo = inquiryFormValues(item);
        return (
          <Space orientation="vertical" size={0}>
            <span>{item.weightKg ? `${item.weightKg} kg` : '—'}</span>
            <span>
              {cargo.volumeCbm ? `${cargo.volumeCbm} m³` : ''}
              {cargo.packageCount ? ` · ${cargo.packageCount} kiện` : ''}
            </span>
          </Space>
        );
      },
    },
    {
      title: 'Ngày tiếp nhận',
      dataIndex: 'createdAt',
      search: false,
      render: (_, item) => date(item.createdAt),
      width: 170,
    },
    {
      title: 'Thao tác',
      valueType: 'option',
      width: 170,
      render: (_, item) => [
        <a key="view" onClick={() => void load(item.id, false)}>
          Chi tiết
        </a>,
        access.canUpdateInquiries && (
          <a key="edit" onClick={() => void load(item.id, true)}>
            Sửa
          </a>
        ),
        access.canDeleteInquiries && (
          <Popconfirm
            key="delete"
            title="Xóa yêu cầu này?"
            description="Yêu cầu sẽ bị xóa khỏi danh sách. Nhật ký thao tác vẫn được giữ."
            okText="Xóa"
            cancelText="Hủy"
            onConfirm={() => remove(item)}
          >
            <Typography.Link type="danger">Xóa</Typography.Link>
          </Popconfirm>
        ),
      ],
    },
  ];
  return (
    <PageContainer
      title="Yêu cầu tư vấn & Báo giá"
      subTitle="Tiếp nhận và quản lý thông tin khách hàng từ website"
    >
      <ProTable<PublicInquiryItem>
        actionRef={action}
        rowKey="id"
        columns={columns}
        headerTitle="Danh sách yêu cầu"
        scroll={{ x: 1100 }}
        search={{ labelWidth: 'auto' }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        request={async (params) => {
          try {
            const result = await getPublicInquiries({
              page: params.current,
              pageSize: params.pageSize,
              type: params.type,
              search: params.search,
            });
            return {
              data: result.items,
              total: result.pagination.total,
              success: true,
            };
          } catch (err) {
            message.error(
              getApiErrorMessage(err, 'Không thể tải danh sách yêu cầu.'),
            );
            throw err;
          }
        }}
        toolBarRender={() => [
          <Button
            key="refresh"
            icon={<ReloadOutlined />}
            onClick={() => action.current?.reload()}
          >
            Làm mới
          </Button>,
          ...(access.canCreateInquiries
            ? [
                <Button
                  key="create"
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() => {
                    setEditing(undefined);
                    form.resetFields();
                    form.setFieldsValue({ type: 'CONSULTATION' });
                    setError('');
                    setOpen(true);
                  }}
                >
                  Thêm yêu cầu
                </Button>,
              ]
            : []),
        ]}
      />
      <Modal
        title={editing ? 'Chỉnh sửa yêu cầu' : 'Thêm yêu cầu tư vấn'}
        open={open}
        onCancel={() => !saving && setOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saving}
        okText="Lưu yêu cầu"
        cancelText="Hủy"
        width={760}
        styles={{
          body: {
            maxHeight: 'calc(85vh - 120px)',
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: '16px 24px',
          },
        }}
      >
        <Form form={form} layout="vertical" onFinish={save}>
          <Row gutter={[16, 0]}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="type"
                label="Loại yêu cầu"
                rules={[{ required: true }]}
              >
                <Select
                  options={Object.entries(typeLabels).map(([value, label]) => ({
                    value,
                    label,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="contactName"
                label="Khách hàng"
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: 'Nhập tên khách hàng',
                  },
                ]}
              >
                <Input maxLength={255} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="phone"
                label="Số điện thoại"
                rules={[{ required: true, message: 'Nhập số điện thoại' }]}
              >
                <Input maxLength={32} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="email"
                label="Email"
                rules={[
                  {
                    required: type === 'CONTACT',
                    message: 'Liên hệ chung cần email',
                  },
                  { type: 'email', message: 'Email chưa hợp lệ' },
                ]}
              >
                <Input maxLength={255} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="companyName" label="Công ty">
                <Input maxLength={255} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="serviceType"
                label="Dịch vụ"
                rules={[
                  {
                    required: type === 'QUOTE',
                    message: 'Chọn dịch vụ báo giá',
                  },
                ]}
              >
                <Select
                  allowClear
                  showSearch
                  options={Object.entries(serviceLabels).map(
                    ([value, label]) => ({ value, label }),
                  )}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="origin"
                label="Địa chỉ gửi"
                rules={[{ required: type === 'QUOTE', whitespace: true }]}
              >
                <Input maxLength={255} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="destination"
                label="Địa chỉ nhận"
                rules={[{ required: type === 'QUOTE', whitespace: true }]}
              >
                <Input maxLength={255} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="weightKg"
                label="Khối lượng (kg)"
                rules={[
                  {
                    pattern: /^(?=.*[1-9])\d+(?:\.\d{1,3})?$/,
                    message: 'Nhập số dương, tối đa 3 số thập phân',
                  },
                ]}
              >
                <Input placeholder="VD: 120.5" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="volumeCbm"
                label="Số khối (m³)"
                rules={[
                  {
                    pattern: /^(?=.*[1-9])\d{1,12}(?:\.\d{1,6})?$/,
                    message: 'Nhập số dương, tối đa 6 số thập phân',
                  },
                ]}
              >
                <Input placeholder="Báo giá cần kg hoặc m³" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="packageCount"
                label="Số kiện"
                getValueFromEvent={(event) =>
                  event.target.value === ''
                    ? undefined
                    : Number(event.target.value)
                }
                rules={[
                  {
                    type: 'integer',
                    min: 1,
                    max: 2147483647,
                    message: 'Số kiện phải là số nguyên dương',
                  },
                ]}
              >
                <Input type="number" min={1} step={1} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="notes" label="Nội dung / Ghi chú">
                <Input.TextArea rows={4} maxLength={1800} showCount />
              </Form.Item>
            </Col>
          </Row>
          {error && (
            <Typography.Paragraph type="danger" role="alert">
              {error}
            </Typography.Paragraph>
          )}
        </Form>
      </Modal>
      <Drawer
        title="Chi tiết yêu cầu khách hàng"
        open={Boolean(detail)}
        onClose={() => setDetail(undefined)}
        size="large"
      >
        {detail && (
          <Descriptions
            column={1}
            bordered
            items={[
              {
                key: 'id',
                label: 'Mã yêu cầu',
                children: (
                  <Typography.Text copyable>{detail.id}</Typography.Text>
                ),
              },
              {
                key: 'type',
                label: 'Loại yêu cầu',
                children: typeLabels[detail.type],
              },
              {
                key: 'name',
                label: 'Khách hàng',
                children: detail.contactName,
              },
              {
                key: 'company',
                label: 'Công ty',
                children: detail.companyName || '—',
              },
              {
                key: 'phone',
                label: 'Điện thoại',
                children: <a href={`tel:${detail.phone}`}>{detail.phone}</a>,
              },
              { key: 'email', label: 'Email', children: detail.email || '—' },
              {
                key: 'service',
                label: 'Dịch vụ',
                children:
                  serviceLabels[detail.serviceType || ''] ||
                  detail.serviceType ||
                  '—',
              },
              {
                key: 'origin',
                label: 'Địa chỉ gửi',
                children: detail.origin || '—',
              },
              {
                key: 'destination',
                label: 'Địa chỉ nhận',
                children: detail.destination || '—',
              },
              {
                key: 'weight',
                label: 'Khối lượng',
                children: detail.weightKg
                  ? `${detail.weightKg} kg`
                  : 'Chưa cung cấp',
              },
              {
                key: 'notes',
                label: 'Nội dung & Hàng hóa',
                children: (
                  <span
                    style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
                  >
                    {detail.notes || '—'}
                  </span>
                ),
              },
              {
                key: 'time',
                label: 'Tiếp nhận',
                children: date(detail.createdAt),
              },
            ]}
          />
        )}
      </Drawer>
    </PageContainer>
  );
}
