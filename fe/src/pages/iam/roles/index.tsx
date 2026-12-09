import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import {
  PageContainer,
  type ProColumns,
  ProTable,
} from '@ant-design/pro-components';
import { useModel } from '@umijs/max';
import {
  App,
  Button,
  Checkbox,
  Collapse,
  Form,
  Input,
  Modal,
  Popconfirm,
  Space,
  Tooltip,
  Typography,
} from 'antd';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createRole,
  deleteRole,
  getPermissions,
  getRoles,
  type Permission,
  type Role,
  replaceRolePermissions,
  updateRole,
} from '@/services/ankhanh/api';

type RoleFormValues = {
  code: string;
  name: string;
  description?: string;
  permissionIds?: string[];
};

const permissionGroupLabels: Record<string, string> = {
  iam: 'Tài khoản và phân quyền',
  shipment: 'Đơn vận chuyển',
  package: 'Kiện hàng',
  wms: 'Quản lý kho',
  location: 'Dữ liệu địa chỉ',
  fleet: 'Phương tiện và tài xế',
  route: 'Tuyến đường',
  trip: 'Điều phối chuyến',
  manifest: 'Biên bản chuyến',
  billing: 'Cước phí và thanh toán',
  report: 'Báo cáo',
  inquiry: 'Yêu cầu từ website',
  oms: 'Hệ thống đơn hàng',
  tms: 'Hệ thống vận tải',
};

const permissionLabels: Record<string, string> = {
  'iam.permission.read': 'Xem danh sách quyền',
  'iam.role.read': 'Xem vai trò',
  'iam.role.create': 'Tạo vai trò',
  'iam.role.update': 'Cập nhật vai trò',
  'iam.role.delete': 'Xóa vai trò',
  'iam.user.read': 'Xem tài khoản',
  'iam.user.create': 'Tạo tài khoản',
  'iam.role.assign-permissions': 'Gán quyền cho vai trò',
  'iam.user.assign-role': 'Gán vai trò cho tài khoản',
  'iam.user.assign-hub': 'Quản lý phạm vi kho',
  'iam.audit.read': 'Xem nhật ký hệ thống',
  'shipment.create': 'Tạo đơn vận chuyển',
  'shipment.read': 'Xem đơn vận chuyển',
  'package.create': 'Tạo kiện hàng',
  'package.read': 'Xem kiện hàng',
  'package.measurements.update': 'Cập nhật cân đo kiện',
  'wms.hub.read': 'Xem kho',
  'wms.hub.create': 'Tạo kho',
  'wms.hub.update': 'Cập nhật kho',
  'wms.hub.delete': 'Ngừng hoạt động kho',
  'wms.location.read': 'Xem vị trí kho',
  'wms.location.create': 'Tạo vị trí kho',
  'location.read': 'Tra cứu dữ liệu địa chỉ',
  'location.refresh': 'Đồng bộ dữ liệu địa chỉ',
  'inquiry.create': 'Tạo yêu cầu tư vấn',
  'inquiry.update': 'Sửa yêu cầu tư vấn',
  'inquiry.delete': 'Xóa yêu cầu tư vấn',
  'inquiry.read': 'Xem yêu cầu liên hệ & báo giá',
  'fleet.vehicle.read': 'Xem phương tiện',
  'fleet.vehicle.create': 'Tạo phương tiện',
  'fleet.vehicle.update': 'Cập nhật phương tiện',
  'fleet.driver.read': 'Xem tài xế',
  'fleet.driver.create': 'Tạo tài xế',
  'fleet.driver.update': 'Cập nhật tài xế',
  'route.read': 'Xem tuyến đường',
  'route.create': 'Tạo tuyến đường',
  'route.update': 'Cập nhật tuyến đường',
  'trip.read': 'Xem chuyến xe',
  'trip.create': 'Tạo chuyến xe',
  'trip.plan': 'Lập kế hoạch kiện cho chuyến',
  'trip.start-loading': 'Bắt đầu xếp hàng',
  'trip.load': 'Quét kiện lên xe',
  'trip.arrive': 'Ghi nhận chuyến đến',
  'trip.unload': 'Quét dỡ kiện',
  'manifest.read': 'Xem biên bản chuyến',
  'manifest.create': 'Tạo biên bản chuyến',
  'manifest.confirm': 'Chốt biên bản chuyến',
  'trip.departure.request': 'Xin duyệt xuất chuyến',
  'trip.departure.approve': 'Duyệt xuất chuyến',
  'trip.depart': 'Xác nhận xuất bến',
  'billing.charge.read': 'Xem khoản cước',
  'billing.charge.create': 'Tạo khoản cước',
  'billing.payment.create': 'Ghi nhận thanh toán',
  'report.read': 'Xem báo cáo',
  'oms:read': 'Truy cập OMS',
  'oms:manage': 'Quản lý OMS',
  'wms:read': 'Truy cập WMS',
  'wms:manage': 'Quản lý WMS',
  'tms:read': 'Truy cập TMS',
  'tms:manage': 'Quản lý TMS',
  'billing:read': 'Truy cập thanh toán',
  'billing:manage': 'Quản lý thanh toán và cước phí',
};

const RolesPage: React.FC = () => {
  const { initialState } = useModel('@@initialState');
  const { message } = App.useApp();
  const [form] = Form.useForm<RoleFormValues>();
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role>();
  const selectedPermissionIds = Form.useWatch('permissionIds', form) ?? [];
  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, Permission[]>();
    for (const permission of permissions) {
      const key = permission.code.split(/[.:]/)[0] ?? 'other';
      groups.set(key, [...(groups.get(key) ?? []), permission]);
    }
    return [...groups.entries()].map(([key, rows]) => ({
      key,
      label: permissionGroupLabels[key] ?? 'Quyền khác',
      permissions: rows,
    }));
  }, [permissions]);

  const permissionCodes = useMemo(
    () =>
      new Set(initialState?.currentUser?.permissions.map(({ code }) => code)),
    [initialState?.currentUser?.permissions],
  );
  const canCreate = permissionCodes.has('iam.role.create');
  const canUpdate = permissionCodes.has('iam.role.update');
  const canDelete = permissionCodes.has('iam.role.delete');
  const canAssignPermissions = permissionCodes.has(
    'iam.role.assign-permissions',
  );
  const canReadPermissions = permissionCodes.has('iam.permission.read');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [roleRows, permissionRows] = await Promise.all([
        getRoles(),
        canReadPermissions && canAssignPermissions
          ? getPermissions()
          : Promise.resolve([]),
      ]);
      setRoles(roleRows);
      setPermissions(permissionRows);
    } catch {
      message.error('Không tải được dữ liệu vai trò từ Backend.');
    } finally {
      setLoading(false);
    }
  }, [canAssignPermissions, canReadPermissions, message]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditingRole(undefined);
    form.resetFields();
    setModalOpen(true);
  };

  const openEdit = (role: Role) => {
    setEditingRole(role);
    form.setFieldsValue({
      code: role.code,
      name: role.name,
      description: role.description ?? '',
      permissionIds: role.permissions?.map(({ id }) => id) ?? [],
    });
    setModalOpen(true);
  };

  const saveRole = async (values: RoleFormValues) => {
    setSaving(true);
    try {
      if (editingRole) {
        if (canUpdate) {
          await updateRole(editingRole.id, {
            name: values.name,
            description: values.description || null,
          });
        }
        if (canAssignPermissions && canReadPermissions) {
          await replaceRolePermissions(
            editingRole.id,
            values.permissionIds ?? [],
          );
        }
        message.success('Đã cập nhật vai trò.');
      } else {
        const role = await createRole({
          code: values.code,
          name: values.name,
          description: values.description,
        });
        if (
          canAssignPermissions &&
          canReadPermissions &&
          values.permissionIds?.length
        ) {
          await replaceRolePermissions(role.id, values.permissionIds);
        }
        message.success('Đã tạo vai trò.');
      }
      setModalOpen(false);
      await loadData();
      return true;
    } catch {
      message.error(
        editingRole
          ? 'Không thể cập nhật vai trò hoặc quyền.'
          : 'Không thể tạo vai trò hoặc gán quyền.',
      );
      await loadData();
      return false;
    } finally {
      setSaving(false);
    }
  };

  const removeRole = async (role: Role) => {
    try {
      await deleteRole(role.id);
      message.success('Đã xóa vai trò.');
      await loadData();
    } catch {
      message.error('Không thể xóa vai trò.');
    }
  };

  const columns: ProColumns<Role>[] = [
    { title: 'Tên vai trò', dataIndex: 'name', search: false },
    { title: 'Mã vai trò', dataIndex: 'code', search: false },
    {
      title: 'Mô tả',
      dataIndex: 'description',
      search: false,
      render: (_, role) => role.description || '—',
    },
    {
      title: 'Số quyền',
      search: false,
      render: (_, role) => role.permissions?.length ?? 0,
    },
    {
      title: 'Thao tác',
      valueType: 'option',
      render: (_, role) => (
        <Space>
          {(canUpdate || canAssignPermissions) && (
            <Button
              aria-label={`Sửa ${role.name}`}
              icon={<EditOutlined />}
              type="link"
              onClick={() => openEdit(role)}
            >
              Sửa
            </Button>
          )}
          {canDelete && (
            <Popconfirm
              title="Xóa vai trò này?"
              description="Thao tác này không thể hoàn tác."
              okText="Xóa"
              cancelText="Hủy"
              onConfirm={() => removeRole(role)}
            >
              <Button
                aria-label={`Xóa ${role.name}`}
                danger
                icon={<DeleteOutlined />}
                type="link"
              >
                Xóa
              </Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <PageContainer
      title="Vai trò và quyền"
      subTitle="Quản lý vai trò và quyền truy cập được cấp trong Backend"
      extra={[
        <Button
          key="refresh"
          icon={<ReloadOutlined />}
          onClick={() => void loadData()}
        >
          Làm mới
        </Button>,
        canCreate ? (
          <Button
            key="create"
            type="primary"
            icon={<PlusOutlined />}
            onClick={openCreate}
          >
            Tạo vai trò
          </Button>
        ) : null,
      ]}
    >
      {!canAssignPermissions || !canReadPermissions ? (
        <Typography.Paragraph type="secondary">
          Tài khoản hiện không có đủ quyền để xem và gán danh sách quyền.
        </Typography.Paragraph>
      ) : null}
      <ProTable<Role>
        rowKey="id"
        search={false}
        columns={columns}
        dataSource={roles}
        loading={loading}
        pagination={{
          defaultPageSize: 10,
          pageSize: 10,
          showSizeChanger: true,
          pageSizeOptions: [10, 20, 50],
          showTotal: (total, range) =>
            `${range[0]}-${range[1]} trong ${total} vai trò`,
        }}
        options={false}
        toolBarRender={false}
      />
      <Modal
        title={editingRole ? 'Cập nhật vai trò' : 'Tạo vai trò'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saving}
        okText="Lưu"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form<RoleFormValues>
          form={form}
          layout="vertical"
          preserve={false}
          onFinish={saveRole}
        >
          {!editingRole ? (
            <Form.Item
              label="Mã vai trò"
              name="code"
              rules={[
                { required: true, message: 'Vui lòng nhập mã vai trò.' },
                {
                  pattern: /^[a-z0-9._-]+$/,
                  message:
                    'Chỉ dùng chữ thường, số, dấu chấm, gạch dưới hoặc gạch ngang.',
                },
              ]}
            >
              <Input placeholder="Ví dụ: warehouse.staff" />
            </Form.Item>
          ) : null}
          <Form.Item
            label="Tên vai trò"
            name="name"
            rules={[{ required: true, message: 'Vui lòng nhập tên vai trò.' }]}
          >
            <Input
              maxLength={100}
              disabled={Boolean(editingRole) && !canUpdate}
            />
          </Form.Item>
          <Form.Item label="Mô tả" name="description">
            <Input.TextArea
              maxLength={500}
              rows={3}
              disabled={Boolean(editingRole) && !canUpdate}
            />
          </Form.Item>
          {canAssignPermissions && canReadPermissions ? (
            <Form.Item label="Quyền được cấp">
              <Form.Item name="permissionIds" noStyle>
                <Checkbox.Group style={{ width: '100%' }}>
                  <Collapse
                    size="small"
                    style={{ width: '100%', maxHeight: 360, overflowY: 'auto' }}
                    items={groupedPermissions.map((group) => {
                      const selectedCount = group.permissions.filter(({ id }) =>
                        selectedPermissionIds.includes(id),
                      ).length;
                      return {
                        key: group.key,
                        label: `${group.label} (${selectedCount}/${group.permissions.length})`,
                        children: (
                          <Space direction="vertical" size={8}>
                            {group.permissions.map((permission) => (
                              <Tooltip
                                key={permission.id}
                                title={
                                  permission.description &&
                                  permission.description !== permission.code
                                    ? permission.description
                                    : undefined
                                }
                                placement="right"
                              >
                                <Checkbox value={permission.id}>
                                  {permission.name !== permission.code
                                    ? permission.name
                                    : (permissionLabels[permission.code] ??
                                      permission.code)}
                                </Checkbox>
                              </Tooltip>
                            ))}
                          </Space>
                        ),
                      };
                    })}
                  />
                </Checkbox.Group>
              </Form.Item>
            </Form.Item>
          ) : null}
        </Form>
      </Modal>
    </PageContainer>
  );
};

export default RolesPage;
