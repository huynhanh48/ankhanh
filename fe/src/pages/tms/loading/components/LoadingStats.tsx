import { Card, Col, Progress, Row, Statistic } from 'antd';
import type { TripLoadSummary } from '@/services/ankhanh/api';
import { loadingProgress } from '../utils/progress';

type Props = {
  summary: TripLoadSummary;
  mode?: 'load' | 'unload';
};

export const LoadingStats: React.FC<Props> = ({ summary, mode = 'load' }) => {
  const progress = loadingProgress(summary, mode);
  return (
    <Row gutter={[12, 12]}>
      <Col xs={24} md={12}>
        <Card size="small" title="Tiến độ kiện">
          <Progress
            percent={progress.countPercent}
            status={progress.countPercent >= 100 ? 'success' : 'active'}
          />
          <Statistic
            value={progress.countDone}
            suffix={`/ ${progress.countTotal} kiện`}
          />
        </Card>
      </Col>
      <Col xs={24} md={12}>
        <Card size="small" title="Tiến độ khối lượng">
          <Progress
            percent={progress.weightPercent}
            status={progress.weightPercent >= 100 ? 'success' : 'active'}
            strokeColor="#faad14"
          />
          <Statistic
            value={progress.weightDoneKg}
            suffix={`/ ${progress.weightTotalKg} kg`}
          />
        </Card>
      </Col>
      <Col xs={12} md={8}>
        <Card size="small">
          <Statistic title="Kiện kế hoạch" value={summary.plannedCount} />
        </Card>
      </Col>
      <Col xs={12} md={8}>
        <Card size="small">
          <Statistic
            title={mode === 'load' ? 'Đã quét lên xe' : 'Đã dỡ tại kho'}
            value={progress.countDone}
            valueStyle={{ color: '#1677ff' }}
          />
        </Card>
      </Col>
      <Col xs={12} md={8}>
        <Card size="small">
          <Statistic
            title={
              mode === 'load' ? 'Trọng lượng đã chất' : 'Trọng lượng chuyến'
            }
            value={progress.weightDoneKg}
            suffix="kg"
          />
        </Card>
      </Col>
      <Col xs={12} md={8}>
        <Card size="small">
          <Statistic
            title={mode === 'load' ? 'Tải trọng còn lại' : 'Kiện đã lên chuyến'}
            value={
              mode === 'load'
                ? summary.remainingPayloadKg
                : summary.plannedCount
            }
            suffix={mode === 'load' ? 'kg' : 'kiện'}
            valueStyle={{ color: '#52c41a' }}
          />
        </Card>
      </Col>
      <Col xs={12} md={8}>
        <Card size="small">
          <Statistic
            title="Tải trọng xe"
            value={summary.maxPayloadKg}
            suffix="kg"
          />
        </Card>
      </Col>
      <Col xs={12} md={8}>
        <Card size="small">
          <Statistic title="Phiên kế hoạch" value={summary.planVersion} />
        </Card>
      </Col>
    </Row>
  );
};
