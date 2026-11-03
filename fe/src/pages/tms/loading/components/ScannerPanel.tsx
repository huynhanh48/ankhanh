import {
  CameraOutlined,
  ReloadOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { Alert, Button, Card, Space, Typography } from 'antd';
import type { RefObject } from 'react';

type Props = {
  title?: string;
  videoRef: RefObject<HTMLVideoElement | null>;
  isScanning: boolean;
  starting: boolean;
  error?: string;
  canSwitch: boolean;
  disabled?: boolean;
  onToggle: () => void;
  onSwitch: () => void;
};

export const ScannerPanel: React.FC<Props> = ({
  title = 'Quét QR kiện hàng',
  videoRef,
  isScanning,
  starting,
  error,
  canSwitch,
  disabled,
  onToggle,
  onSwitch,
}) => (
  <Card size="small" title={title}>
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <div
        style={{
          position: 'relative',
          width: '100%',
          minHeight: 240,
          background: '#000',
          borderRadius: 12,
          overflow: 'hidden',
        }}
      >
        <video
          ref={videoRef}
          muted
          playsInline
          autoPlay
          style={{
            width: '100%',
            minHeight: 240,
            objectFit: 'cover',
            display: 'block',
          }}
        />
        {!isScanning ? (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              background: 'rgba(0,0,0,0.55)',
              textAlign: 'center',
              padding: 16,
            }}
          >
            <Typography.Text style={{ color: '#fff' }}>
              Camera đang tắt. Bấm “Bật camera” để bắt đầu quét liên tục.
            </Typography.Text>
          </div>
        ) : null}
      </div>
      {error ? <Alert type="warning" showIcon message={error} /> : null}
      <Space wrap>
        <Button
          type="primary"
          size="large"
          icon={isScanning ? <StopOutlined /> : <CameraOutlined />}
          loading={starting}
          disabled={disabled}
          onClick={onToggle}
        >
          {isScanning ? 'Tắt camera' : 'Bật camera'}
        </Button>
        <Button
          size="large"
          icon={<ReloadOutlined />}
          disabled={!canSwitch || disabled}
          onClick={onSwitch}
        >
          Đổi camera
        </Button>
      </Space>
    </Space>
  </Card>
);
