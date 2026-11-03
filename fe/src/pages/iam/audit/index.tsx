import { PageContainer } from '@ant-design/pro-components';
import { App, Card, Table, Tag, Typography } from 'antd';
import React, { useCallback, useEffect, useState } from 'react';
import {
  getApiErrorMessage,
  getAuditLogs,
  type AuditLog,
} from '@/services/ankhanh/api';

const AuditPage: React.FC = () => {
  const { message } = App.useApp();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      setLogs(await getAuditLogs(100));
    } catch (error) {
      message.error(getApiErrorMessage(error, 'Không thể tải nhật ký hệ thống.'));
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <PageContainer
      title="Nhật ký hệ thống"
      subTitle="Các thao tác quản trị và vận hành được ghi nhận tại Backend"
      extra={
        <Typography.Link onClick={() => void loadLogs()}>
          Làm mới
        </Typography.Link>
      }
    >
      <Card>
        <Table<AuditLog>
          rowKey="id"
          size="small"
          loading={loading}
          dataSource={logs}
          pagination={{ pageSize: 20 }}
          columns={[
            {
              title: 'Thời gian',
              dataIndex: 'createdAt',
              render: (value: string) =>
                new Intl.DateTimeFormat('vi-VN', {
                  dateStyle: 'medium',
                  timeStyle: 'medium',
                }).format(new Date(value)),
            },
            {
              title: 'Thao tác',
              dataIndex: 'action',
              render: (action: string) => <Tag color="blue">{action}</Tag>,
            },
            { title: 'Loại dữ liệu', dataIndex: 'entityType' },
            {
              title: 'Mã đối tượng',
              dataIndex: 'entityId',
              render: (entityId: string | null) =>
                entityId ? <Typography.Text copyable>{entityId}</Typography.Text> : '—',
            },
            {
              title: 'Người thực hiện',
              dataIndex: 'actorId',
              render: (actorId: string | null) =>
                actorId ? <Typography.Text copyable>{actorId}</Typography.Text> : 'Hệ thống',
            },
            {
              title: 'Thông tin',
              dataIndex: 'metadata',
              render: (metadata: Record<string, unknown> | null) =>
                metadata ? (
                  <Typography.Text code>
                    {JSON.stringify(metadata)}
                  </Typography.Text>
                ) : '—',
            },
          ]}
          locale={{ emptyText: 'Chưa có nhật ký hệ thống.' }}
        />
      </Card>
    </PageContainer>
  );
};

export default AuditPage;
