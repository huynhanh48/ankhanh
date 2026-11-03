import {
  EnvironmentOutlined,
  InfoCircleOutlined,
  PauseCircleOutlined,
} from '@ant-design/icons';
import { Alert, Button, Card, Flex, Tag, Tooltip, Typography } from 'antd';
import {
  type PositionSharingStatus,
  useTripPositionSharing,
} from '@/hooks/useTripPositionSharing';
import { tripCanSharePosition } from '@/utils/gps';

type Props = {
  tripId?: string;
  tripStatus?: string;
  /** Write permission for the trip position; without it the card explains what is missing. */
  canShare: boolean;
  title?: string;
};

/**
 * The four states the driver must be able to tell apart, plus the two transitions: `starting` while
 * the Backend opens the session, and `error` when sharing could not start at all.
 */
const STATUS_TAG: Record<
  PositionSharingStatus,
  { label: string; color: string; alert: 'info' | 'warning' | 'error' }
> = {
  idle: { label: 'Đã dừng chia sẻ', color: 'default', alert: 'info' },
  starting: { label: 'Đang bật chia sẻ...', color: 'processing', alert: 'info' },
  sharing: { label: 'Đang chia sẻ GPS', color: 'green', alert: 'info' },
  paused: { label: 'Tạm dừng', color: 'gold', alert: 'info' },
  signal_lost: { label: 'Mất tín hiệu', color: 'red', alert: 'warning' },
  error: { label: 'Không chia sẻ được', color: 'red', alert: 'error' },
};

const GPS_HINT =
  'Hệ thống chỉ gửi khi xe di chuyển từ 50 m và cách lần trước tối thiểu 15 giây. Khi tắt màn hình hoặc chuyển sang ứng dụng khác, trình duyệt tạm dừng lấy vị trí để tiết kiệm pin và tự lấy lại khi bạn quay lại. Phiên đã dừng sẽ không tự bật lại.';

/**
 * One GPS consent card for every screen a driver uses (trip list and the loading/unloading page).
 * The GPS logic lives in useTripPositionSharing; this component only shows state and the button.
 */
export const GpsSharingCard = ({
  tripId,
  tripStatus,
  canShare,
  title = 'Chia sẻ vị trí GPS của chuyến',
}: Props) => {
  const tripOnTheRoad = tripCanSharePosition(tripStatus);
  const sharing = useTripPositionSharing({
    tripId,
    tripStatus,
    canShare: canShare && tripOnTheRoad,
  });
  const lastSentAt = sharing.lastSentAt
    ? new Date(sharing.lastSentAt).toLocaleTimeString('vi-VN')
    : null;
  const status = STATUS_TAG[sharing.status];

  return (
    <Card
      size="small"
      title={
        <Tooltip title={GPS_HINT}>
          <span style={{ cursor: 'help' }}>
            {title} <InfoCircleOutlined aria-label="Thông tin chia sẻ GPS" />
          </span>
        </Tooltip>
      }
    >
      <Flex vertical gap={10}>
        <Flex align="center" gap={12} wrap>
          <Tag color={status.color}>{status.label}</Tag>
          <Typography.Text type="secondary">
            Gửi tọa độ gần nhất: {lastSentAt ?? 'chưa gửi lần nào'} · Đã gửi{' '}
            {sharing.sentCount} lần
          </Typography.Text>
        </Flex>

        {!canShare ? (
          <Alert
            type="info"
            showIcon
            message="Tài khoản chưa có quyền ghi vị trí chuyến (trip.position.share) nên chưa thể chia sẻ GPS."
          />
        ) : null}

        {!tripOnTheRoad ? (
          <Alert
            type="info"
            showIcon
            message="Chuyến chưa ở trạng thái đang vận chuyển (xếp hàng, đang chạy hoặc đã đến) nên chưa thể chia sẻ GPS."
          />
        ) : null}

        <Button
          type={sharing.active ? 'default' : 'primary'}
          danger={sharing.active}
          size="large"
          block
          icon={sharing.active ? <PauseCircleOutlined /> : <EnvironmentOutlined />}
          loading={sharing.status === 'starting'}
          disabled={!canShare || !tripOnTheRoad}
          onClick={() => sharing.toggle(!sharing.active)}
        >
          {sharing.active ? 'DỪNG CHIA SẺ GPS' : 'BẮT ĐẦU CHIA SẺ GPS'}
        </Button>

        {sharing.message ? (
          <Alert type={status.alert} showIcon message={sharing.message} />
        ) : null}
      </Flex>
    </Card>
  );
};

export default GpsSharingCard;
