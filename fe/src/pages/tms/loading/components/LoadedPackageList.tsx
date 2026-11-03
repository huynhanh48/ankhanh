import { Card, Empty, List, Tag, Typography } from 'antd';
import type { Trip } from '@/services/ankhanh/api';

type Props = { trip: Trip; mode?: 'load' | 'unload' };

export const LoadedPackageList: React.FC<Props> = ({
  trip,
  mode = 'load',
}) => {
  const packages = trip.packages.filter((row) =>
    mode === 'load'
      ? row.status === 'LOADED'
      : row.status === 'UNLOADED' || row.status === 'LOADED',
  );
  const completed = packages.filter((row) =>
    mode === 'load' ? row.status === 'LOADED' : row.status === 'UNLOADED',
  );
  return (
    <Card
      size="small"
      title={
        mode === 'load'
          ? `Kiện đã chất (${completed.length})`
          : `Kiện trên chuyến (${packages.length}) · đã dỡ ${completed.length}`
      }
    >
      {packages.length ? (
        <List
          size="small"
          dataSource={packages}
          renderItem={(row) => (
            <List.Item>
              <List.Item.Meta
                title={<Typography.Text strong>{row.package.trackingNumber}</Typography.Text>}
                description={`${row.package.weightKg ?? '—'} kg${row.package.currentHub?.name ? ` · ${row.package.currentHub.name}` : ''}`}
              />
              <Tag color={row.status === 'UNLOADED' ? 'green' : 'blue'}>
                {row.status === 'UNLOADED'
                  ? 'Đã dỡ'
                  : mode === 'load'
                    ? 'Đã chất'
                    : 'Chưa dỡ'}
              </Tag>
            </List.Item>
          )}
        />
      ) : (
        <Empty
          description={
            mode === 'load'
              ? 'Chưa có kiện nào được quét lên xe.'
              : 'Chuyến chưa có kiện để dỡ.'
          }
        />
      )}
    </Card>
  );
};
