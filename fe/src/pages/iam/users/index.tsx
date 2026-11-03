import {
  DeleteOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useModel } from '@umijs/max';
import {
  App,
  Button,
  Card,
  Drawer,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  type AdminUser,
  addUserHubAccess,
  addUserRole,
  createUser,
  getApiErrorMessage,
  getHubs,
  getRoles,
  getUserHubAccess,
  getUsers,
  type Hub,
  type Role,
  removeUserHubAccess,
  removeUserRole,
  type UserHubAccess,
} from '@/services/ankhanh/api';

const userStatus: Record<string, { label: string; color: string }> = {
  ACTIVE: { label: 'Đang hoạt động', color: 'green' },
  INVITED: { label: 'Chờ kích hoạt', color: 'gold' },
  SUSPENDED: { label: 'Tạm khóa', color: 'orange' },
  DISABLED: { label: 'Đã vô hiệu hóa', color: 'default' },
};

type CreateUserValues = {
  email: string;
  fullName: string;
  phone?: string;
  password: string;
  roleId: string;
};

const UsersPage: React.FC = () => {
  const { initialState } = useModel('@@initialState');
  const { message } = App.useApp();
  const [createForm] = Form.useForm<CreateUserValues>();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [selectedUser, setSelectedUser] = useState<AdminUser>();
  const [hubAccess, setHubAccess] = useState<UserHubAccess[]>([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const permissions = useMemo(
    () =>
      new Set(initialState?.currentUser?.permissions.map(({ code }) => code)),
    [initialState?.currentUser?.permissions],
  );
  const actorId = initialState?.currentUser?.id;
  const canAssignRoles = permissions.has('iam.user.assign-role');
  const canAssignHubs = permissions.has('iam.user.assign-hub');
  const isOrganizationAdmin = initialState?.currentUser?.roles.some(
    ({ code }) => code === 'ORG_ADMIN',
  );
  const canCreateUsers =
    permissions.has('iam.user.create') || Boolean(isOrganizationAdmin);

  const loadUsers = useCallback(
    async (nextPage = 1, query = '') => {
      setLoading(true);
      try {
        const result = await getUsers({
          page: nextPage,
          pageSize: 10,
          search: query.trim() || undefined,
        });
        setUsers(result.items);
        setTotal(result.total);
        setPage(result.page);
      } catch (error) {
        message.error(
          getApiErrorMessage(error, 'Không thể tải danh sách tài khoản.'),
        );
      } finally {
        setLoading(false);
      }
    },
    [message],
  );

  const loadAssignments = useCallback(
    async (user: AdminUser) => {
      setSelectedUser(user);
      if (!canAssignHubs) {
        setHubAccess(user.hubAccess);
        return;
      }
      try {
        const result = await getUserHubAccess(user.id);
        setHubAccess(result);
      } catch (error) {
        setHubAccess(user.hubAccess);
        if (canAssignHubs) {
          message.error(
            getApiErrorMessage(
              error,
              'Không thể tải phạm vi kho của tài khoản.',
            ),
          );
        }
      }
    },
    [canAssignHubs, message],
  );

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (canAssignRoles || canCreateUsers) {
      getRoles()
        .then(setRoles)
        .catch((error: unknown) =>
          message.error(
            getApiErrorMessage(error, 'Không thể tải danh sách vai trò.'),
          ),
        );
    }
    if (canAssignHubs) {
      getHubs()
        .then(({ items }) => setHubs(items))
        .catch((error: unknown) =>
          message.error(
            getApiErrorMessage(error, 'Không thể tải danh sách kho.'),
          ),
        );
    }
  }, [canAssignHubs, canAssignRoles, canCreateUsers, message]);

  const submitCreateUser = async (values: CreateUserValues) => {
    setSaving(true);
    try {
      await createUser({
        ...values,
        phone: values.phone?.trim() || undefined,
      });
      message.success('Đã tạo tài khoản và gán vai trò ban đầu.');
      setCreateOpen(false);
      createForm.resetFields();
      await loadUsers(1, search);
    } catch (error) {
      message.error(getApiErrorMessage(error, 'Không thể tạo tài khoản.'));
    } finally {
      setSaving(false);
    }
  };

  const refreshSelected = async () => {
    if (!selectedUser) return;
    const result = await getUsers({
      page,
      pageSize: 10,
      search: search.trim() || undefined,
    });
    setUsers(result.items);
    setTotal(result.total);
    const refreshedUser = result.items.find(({ id }) => id === selectedUser.id);
    if (refreshedUser) await loadAssignments(refreshedUser);
  };

  const assignRole = async (roleId?: string) => {
    if (!roleId) return;
    if (!selectedUser) return;
    setSaving(true);
    try {
      await addUserRole(selectedUser.id, roleId);
      message.success('Đã gán vai trò.');
      await loadUsers(page, search);
      const result = await getUsers({
        page,
        pageSize: 10,
        search: search || undefined,
      });
      const updated = result.items.find(({ id }) => id === selectedUser.id);
      if (updated) setSelectedUser(updated);
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể gán vai trò cho tài khoản.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const revokeRole = async (roleId: string) => {
    if (!selectedUser) return;
    setSaving(true);
    try {
      await removeUserRole(selectedUser.id, roleId);
      message.success('Đã gỡ vai trò.');
      await loadUsers(page, search);
      const result = await getUsers({
        page,
        pageSize: 10,
        search: search || undefined,
      });
      const updated = result.items.find(({ id }) => id === selectedUser.id);
      if (updated) setSelectedUser(updated);
    } catch (error) {
      message.error(getApiErrorMessage(error, 'Không thể gỡ vai trò.'));
    } finally {
      setSaving(false);
    }
  };

  const grantHub = async (hubId?: string) => {
    if (!hubId) return;
    if (!selectedUser) return;
    setSaving(true);
    try {
      const access = await addUserHubAccess(selectedUser.id, hubId);
      setHubAccess((current) => [
        ...current.filter(({ hubId: currentHubId }) => currentHubId !== hubId),
        access,
      ]);
      message.success('Đã cấp phạm vi truy cập kho.');
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể cấp quyền truy cập kho.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const revokeHub = async (hubId: string) => {
    if (!selectedUser) return;
    setSaving(true);
    try {
      await removeUserHubAccess(selectedUser.id, hubId);
      setHubAccess((current) =>
        current.filter((entry) => entry.hubId !== hubId),
      );
      message.success('Đã thu hồi phạm vi kho.');
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể thu hồi phạm vi kho.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      title: 'Tài khoản',
      dataIndex: 'email',
      render: (email: string, user: AdminUser) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>{user.fullName}</Typography.Text>
          <Typography.Text type="secondary">{email}</Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Số điện thoại',
      dataIndex: 'phone',
      render: (phone: string | null) => phone || '—',
    },
    {
      title: 'Vai trò',
      render: (_: unknown, user: AdminUser) => (
        <Space wrap>
          {user.roles.length ? (
            user.roles.map(({ role }) => (
              <Tag key={role.id} color="blue">
                {role.name}
              </Tag>
            ))
          ) : (
            <Tag>Chưa gán</Tag>
          )}
        </Space>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      render: (status: string) => (
        <Tag color={userStatus[status]?.color ?? 'default'}>
          {userStatus[status]?.label ?? status}
        </Tag>
      ),
    },
    {
      title: 'Thao tác',
      render: (_: unknown, user: AdminUser) => (
        <Button type="link" onClick={() => void loadAssignments(user)}>
          Phân quyền
        </Button>
      ),
    },
  ];

  const assignedRoleIds = new Set(
    selectedUser?.roles.map(({ role }) => role.id) ?? [],
  );
  const activeHubIds = new Set(
    hubAccess.filter(({ isActive }) => isActive).map(({ hubId }) => hubId),
  );
  const cannotManageSelf = selectedUser?.id === actorId;

  return (
    <PageContainer
      title="Tài khoản người dùng"
      extra={
        <Space>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => void loadUsers(page, search)}
          >
            Làm mới
          </Button>
          {canCreateUsers ? (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                createForm.resetFields();
                setCreateOpen(true);
              }}
            >
              Tạo tài khoản
            </Button>
          ) : null}
        </Space>
      }
    >
      <Card
        title="Danh sách tài khoản"
        extra={
          <Space.Compact>
            <Input
              allowClear
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onPressEnter={() => void loadUsers(1, search)}
              placeholder="Email, tên hoặc điện thoại"
              style={{ width: 280 }}
            />
            <Button
              icon={<SearchOutlined />}
              onClick={() => void loadUsers(1, search)}
            >
              Tìm
            </Button>
          </Space.Compact>
        }
      >
        <Table<AdminUser>
          rowKey="id"
          size="small"
          columns={columns}
          dataSource={users}
          loading={loading}
          onRow={(user) => ({
            onDoubleClick: () => void loadAssignments(user),
          })}
          pagination={{
            current: page,
            pageSize: 10,
            total,
            showSizeChanger: false,
            onChange: (nextPage) => void loadUsers(nextPage, search),
          }}
          locale={{ emptyText: 'Không tìm thấy tài khoản.' }}
        />
      </Card>

      <Drawer
        title={
          selectedUser ? `Phân quyền · ${selectedUser.fullName}` : 'Phân quyền'
        }
        open={Boolean(selectedUser)}
        onClose={() => setSelectedUser(undefined)}
        width={560}
        extra={<Button onClick={() => void refreshSelected()}>Làm mới</Button>}
      >
        {selectedUser ? (
          <Space direction="vertical" size={24} style={{ display: 'flex' }}>
            <div>
              <Typography.Text type="secondary">
                {selectedUser.email}
              </Typography.Text>
              <Typography.Paragraph copyable={{ text: selectedUser.id }}>
                ID: {selectedUser.id}
              </Typography.Paragraph>
              {cannotManageSelf ? (
                <Typography.Text type="warning">
                  Backend không cho phép tự gán vai trò hoặc phạm vi kho cho
                  chính tài khoản đang đăng nhập.
                </Typography.Text>
              ) : null}
            </div>

            <section>
              <Typography.Title level={5}>Vai trò</Typography.Title>
              {canAssignRoles && !cannotManageSelf ? (
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="Chọn vai trò để gán"
                  value={undefined}
                  loading={saving}
                  options={roles
                    .filter(({ id }) => !assignedRoleIds.has(id))
                    .map((role) => ({
                      value: role.id,
                      label: `${role.name} (${role.code})`,
                    }))}
                  onChange={(roleId) => void assignRole(roleId)}
                  style={{ width: '100%', marginBottom: 12 }}
                />
              ) : null}
              <Space direction="vertical" style={{ width: '100%' }}>
                {selectedUser.roles.length ? (
                  selectedUser.roles.map(({ role }) => (
                    <Card key={role.id} size="small">
                      <Space
                        style={{
                          width: '100%',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>
                          {role.name}{' '}
                          <Typography.Text type="secondary">
                            ({role.code})
                          </Typography.Text>
                        </span>
                        {canAssignRoles && !cannotManageSelf ? (
                          <Popconfirm
                            title="Gỡ vai trò khỏi tài khoản này?"
                            okText="Gỡ"
                            cancelText="Hủy"
                            onConfirm={() => void revokeRole(role.id)}
                          >
                            <Button
                              danger
                              type="text"
                              icon={<DeleteOutlined />}
                              loading={saving}
                            />
                          </Popconfirm>
                        ) : null}
                      </Space>
                    </Card>
                  ))
                ) : (
                  <Typography.Text type="secondary">
                    Chưa được gán vai trò.
                  </Typography.Text>
                )}
              </Space>
            </section>

            <section>
              <Typography.Title level={5}>Phạm vi kho</Typography.Title>
              {canAssignHubs && !cannotManageSelf ? (
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="Chọn kho để cấp quyền"
                  value={undefined}
                  loading={saving}
                  options={hubs
                    .filter(({ id }) => !activeHubIds.has(id))
                    .map((hub) => ({
                      value: hub.id,
                      label: `${hub.name} (${hub.code})`,
                    }))}
                  onChange={(hubId) => void grantHub(hubId)}
                  style={{ width: '100%', marginBottom: 12 }}
                />
              ) : null}
              <Space direction="vertical" style={{ width: '100%' }}>
                {hubAccess.length ? (
                  hubAccess.map((access) => (
                    <Card key={access.hubId} size="small">
                      <Space
                        style={{
                          width: '100%',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>
                          {access.hub.name} ({access.hub.code})
                          {!access.isActive ? (
                            <Tag style={{ marginLeft: 8 }}>Đã thu hồi</Tag>
                          ) : null}
                        </span>
                        {canAssignHubs &&
                          access.isActive &&
                          !cannotManageSelf ? (
                          <Popconfirm
                            title="Thu hồi quyền truy cập kho?"
                            okText="Thu hồi"
                            cancelText="Hủy"
                            onConfirm={() => void revokeHub(access.hubId)}
                          >
                            <Button
                              danger
                              type="text"
                              icon={<DeleteOutlined />}
                              loading={saving}
                            />
                          </Popconfirm>
                        ) : null}
                      </Space>
                    </Card>
                  ))
                ) : (
                  <Typography.Text type="secondary">
                    Chưa được cấp kho.
                  </Typography.Text>
                )}
              </Space>
            </section>
          </Space>
        ) : null}
      </Drawer>

      <Modal
        title="Tạo tài khoản người dùng"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={() => createForm.submit()}
        confirmLoading={saving}
        okText="Tạo tài khoản"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form<CreateUserValues>
          form={createForm}
          layout="vertical"
          onFinish={submitCreateUser}
          requiredMark="optional"
        >
          <Form.Item
            label="Họ và tên"
            name="fullName"
            rules={[
              { required: true, whitespace: true, message: 'Nhập họ và tên.' },
            ]}
          >
            <Input maxLength={255} autoComplete="name" />
          </Form.Item>
          <Form.Item
            label="Email đăng nhập"
            name="email"
            rules={[
              { required: true, message: 'Nhập email đăng nhập.' },
              { type: 'email', message: 'Email không hợp lệ.' },
            ]}
          >
            <Input maxLength={320} autoComplete="email" />
          </Form.Item>
          <Form.Item label="Số điện thoại" name="phone">
            <Input maxLength={32} autoComplete="tel" />
          </Form.Item>
          <Form.Item
            label="Mật khẩu khởi tạo"
            name="password"
            rules={[
              { required: true, message: 'Nhập mật khẩu khởi tạo.' },
              { min: 12, message: 'Mật khẩu phải có ít nhất 12 ký tự.' },
            ]}
            extra="Tài khoản được kích hoạt ngay. Hãy gửi mật khẩu ban đầu cho người dùng qua kênh an toàn."
          >
            <Input.Password autoComplete="new-password" maxLength={1024} />
          </Form.Item>
          <Form.Item
            label="Vai trò ban đầu"
            name="roleId"
            rules={[{ required: true, message: 'Chọn vai trò cho tài khoản.' }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Chọn vai trò"
              options={roles.map((role) => ({
                value: role.id,
                label: role.name,
              }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  );
};

export default UsersPage;
