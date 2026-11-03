import { ArrowLeftOutlined, QrcodeOutlined } from '@ant-design/icons';
import { history, useLocation, useModel, useParams } from '@umijs/max';
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Empty,
  Flex,
  Input,
  Modal,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
} from 'antd';
import { QRCodeSVG } from 'qrcode.react';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  confirmManifest,
  createManifest,
  departTrip,
  type DepartureReadiness,
  getApiErrorMessage,
  getDepartureReadiness,
  scanTripLoad,
  scanTripUnload,
} from '@/services/ankhanh/api';
import { describeDepartureBlockers } from '@/services/ankhanh/departure';
import { playScanFeedback } from './utils/feedback';
import { LoadedPackageList } from './components/LoadedPackageList';
import { LoadingStats } from './components/LoadingStats';
import { ScannerPanel } from './components/ScannerPanel';
import {
  type TripSessionMode,
  useLoadingSession,
} from './hooks/useLoadingSession';
import { useQrScanner } from './hooks/useQrScanner';
import { GpsSharingCard } from '@/components';
import {
  buildLoadingUrl,
  buildUnloadingUrl,
  getLastLoadingTripId,
  isCurrentCameraContextInsecure,
  isLoadingCameraContextInsecure,
  isLoadingUrlUsingLocalhost,
  parseTrackingNumber,
} from './utils/tracking';

type Feedback = { type: 'success' | 'error' | 'info'; text: string };
const DUPLICATE_WINDOW_MS = 8000;

const LoadingPage: React.FC = () => {
  const { tripId } = useParams<{ tripId?: string }>();
  const location = useLocation();
  const mode: TripSessionMode =
    new URLSearchParams(location.search).get('mode') === 'unload'
      ? 'unload'
      : 'load';
  const { message } = App.useApp();
  const [feedback, setFeedback] = useState<Feedback>();
  const [qrOpen, setQrOpen] = useState(false);
  const [readiness, setReadiness] = useState<DepartureReadiness>();
  const [savingManifest, setSavingManifest] = useState(false);
  const [statusOverride, setStatusOverride] = useState<string>();
  const [unloadCondition, setUnloadCondition] = useState<'OK' | 'DAMAGED'>(
    'OK',
  );
  const [unloadNote, setUnloadNote] = useState('');
  const [departing, setDeparting] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const recentScansRef = useRef<Map<string, number>>(new Map());
  const processingRef = useRef(false);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  const { session, loading, error, errorCode, reload } = useLoadingSession(
    tripId,
    mode,
  );

  const tripIdResolved = session?.trip.id;
  const tripStatus = statusOverride ?? session?.trip.status;

  const { initialState } = useModel('@@initialState');
  // Sharing writes a position, so only the permissions the Backend accepts for a write count
  // (trip.position.share | trip.dispatch | tms:manage). trip.read alone only reads trips.
  const canSharePosition = Boolean(
    initialState?.currentUser?.permissions.some(
      ({ code }) =>
        code === 'trip.position.share' ||
        code === 'trip.dispatch' ||
        code === 'tms:manage',
    ),
  );
  const canCreateManifest = Boolean(
    initialState?.currentUser?.permissions.some(
      ({ code }) => code === 'manifest.create',
    ),
  );
  const canConfirmManifest = Boolean(
    initialState?.currentUser?.permissions.some(
      ({ code }) => code === 'manifest.confirm',
    ),
  );

  useEffect(() => {
    if (mode !== 'load' || !tripIdResolved || tripStatus !== 'LOADING') {
      setReadiness(undefined);
      return;
    }
    let active = true;
    // Readiness comes from the same backend rules the departure command enforces.
    void getDepartureReadiness(tripIdResolved)
      .then((next) => {
        if (active) setReadiness(next);
      })
      .catch(() => {
        if (active) setReadiness(undefined);
      });
    return () => {
      active = false;
    };
  }, [mode, tripIdResolved, tripStatus, session]);

  useEffect(() => {
    if (tripId) return;
    const lastTripId = getLastLoadingTripId();
    if (lastTripId) {
      history.replace(
        `/dieu-phoi/loading/${lastTripId}${mode === 'unload' ? '?mode=unload' : ''}`,
      );
    }
  }, [mode, tripId]);

  useEffect(
    () => () => {
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    },
    [],
  );

  const showFeedback = useCallback((next: Feedback, autoClearMs = 6000) => {
    setFeedback(next);
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    feedbackTimer.current = setTimeout(
      () => setFeedback(undefined),
      autoClearMs,
    );
  }, []);

  const completedTracking = useMemo(
    () =>
      new Set(
        (session?.trip.packages ?? [])
          .filter((row) =>
            mode === 'load'
              ? row.status === 'LOADED'
              : row.status === 'UNLOADED',
          )
          .map((row) => row.package.trackingNumber.toUpperCase()),
      ),
    [mode, session],
  );

  const handleDecoded = useCallback(
    async (raw: string) => {
      if (!session) return;
      const trackingNumber = parseTrackingNumber(raw);
      if (!trackingNumber) {
        showFeedback({
          type: 'info',
          text: 'QR không chứa mã kiện hàng hợp lệ.',
        });
        return;
      }
      const now = Date.now();
      const lastScannedAt = recentScansRef.current.get(trackingNumber) ?? 0;
      if (now - lastScannedAt < DUPLICATE_WINDOW_MS) return;
      if (completedTracking.has(trackingNumber)) {
        recentScansRef.current.set(trackingNumber, now);
        showFeedback({
          type: 'info',
          text:
            mode === 'load'
              ? `Kiện ${trackingNumber} đã được chất lên chuyến.`
              : `Kiện ${trackingNumber} đã được dỡ khỏi chuyến.`,
        });
        return;
      }
      if (processingRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        // Never confirm a scan the backend has not stored.
        showFeedback(
          {
            type: 'error',
            text: 'Thiết bị đang mất kết nối. Chưa ghi nhận kiện nào, hãy kết nối lại rồi quét lại.',
          },
          9000,
        );
        return;
      }
      processingRef.current = true;
      try {
        let text: string;
        if (mode === 'load') {
          const result = await scanTripLoad(session.trip.id, trackingNumber);
          text = `Đã chất ${trackingNumber}. Đã xếp ${result.loadedCount} kiện, còn lại ${result.remainingPayloadKg} kg.`;
        } else {
          const result = await scanTripUnload(session.trip.id, {
            trackingNumber,
            condition: unloadCondition,
            note: unloadCondition === 'DAMAGED' ? unloadNote.trim() : undefined,
          });
          text = `Đã dỡ kiện ${trackingNumber}. Còn ${result.remainingCount} kiện trên chuyến.`;
        }
        // Only a stored scan suppresses the next scan of the same code.
        recentScansRef.current.set(trackingNumber, Date.now());
        if (mode === 'unload') {
          // Damage state is per package: the next scan starts from the default again.
          setUnloadCondition('OK');
          setUnloadNote('');
        }
        showFeedback({ type: 'success', text });
        playScanFeedback(true);
        message.success(text);
        await reload();
      } catch (scanError) {
        const text = getApiErrorMessage(
          scanError,
          mode === 'load'
            ? `Không thể chất kiện ${trackingNumber}. Kiểm tra danh sách kế hoạch, tuyến, kho và tải trọng.`
            : `Không thể dỡ kiện ${trackingNumber}. Kiểm tra kiện có thuộc chuyến và đã được chất lên xe chưa.`,
        );
        showFeedback({ type: 'error', text }, 9000);
        playScanFeedback(false);
        message.error(text);
        await reload();
      } finally {
        processingRef.current = false;
      }
    },
    [
      completedTracking,
      message,
      mode,
      reload,
      session,
      showFeedback,
      unloadCondition,
      unloadNote,
    ],
  );

  const confirmDeparture = useCallback(async () => {
    const id = session?.trip.id;
    if (!id || departing) return;
    setDeparting(true);
    try {
      await departTrip(id);
      playScanFeedback(true);
      message.success('Chuyến đã xuất bến.');
      // The trip is no longer LOADING, so a loading session cannot be reopened;
      // keep the current view (and the GPS sharing card) instead of failing.
      setStatusOverride('DEPARTED');
    } catch (departureError) {
      playScanFeedback(false);
      message.error(
        getApiErrorMessage(
          departureError,
          'Chưa thể xuất chuyến. Kiểm tra manifest, tải trọng và phê duyệt thiếu kiện.',
        ),
      );
    } finally {
      setDeparting(false);
    }
  }, [departing, message, session?.trip.id]);

  const createDepartureManifest = async () => {
    if (!tripIdResolved) return;
    setSavingManifest(true);
    try {
      const manifest = await createManifest(tripIdResolved);
      message.success(`Đã tạo manifest ${manifest.manifestNumber}.`);
      setReadiness(await getDepartureReadiness(tripIdResolved));
    } catch (manifestError) {
      message.error(
        getApiErrorMessage(
          manifestError,
          'Không thể tạo manifest từ các kiện đã chất.',
        ),
      );
    } finally {
      setSavingManifest(false);
    }
  };

  const confirmDepartureManifest = async () => {
    const draftId = readiness?.draftManifest?.id;
    if (!draftId || !tripIdResolved) return;
    setSavingManifest(true);
    try {
      const manifest = await confirmManifest(draftId);
      message.success(`Đã chốt manifest ${manifest.manifestNumber}.`);
      setReadiness(await getDepartureReadiness(tripIdResolved));
    } catch (manifestError) {
      message.error(
        getApiErrorMessage(
          manifestError,
          'Không thể chốt manifest. Hãy kiểm tra danh sách kiện đã quét.',
        ),
      );
    } finally {
      setSavingManifest(false);
    }
  };

  const scanner = useQrScanner(videoRef, (value) => void handleDecoded(value));
  const { isScanning, stop: stopScanner } = scanner;
  const isActiveSession =
    mode === 'load'
      ? tripStatus === 'LOADING'
      : tripStatus === 'ARRIVED' && Boolean(session?.trip.unloadingStartedAt);

  useEffect(() => {
    if (!isActiveSession && isScanning) {
      stopScanner();
    }
  }, [isActiveSession, isScanning, stopScanner]);

  if (!tripId) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          padding: 16,
        }}
      >
        <Empty description="Chưa có phiên Loading nào được lưu trên thiết bị này.">
          <Button
            type="primary"
            onClick={() => history.push('/dieu-phoi?tag=chuyen-xe')}
          >
            Về trang điều phối
          </Button>
        </Empty>
      </div>
    );
  }

  if (loading && !session) {
    return (
      <Flex align="center" justify="center" style={{ minHeight: '100vh' }}>
        <Space direction="vertical" align="center">
          <Spin size="large" />
          <Typography.Text>
            Đang xác thực phiên {mode === 'load' ? 'xếp' : 'dỡ'} kiện với
            Backend...
          </Typography.Text>
        </Space>
      </Flex>
    );
  }

  // The trip left the state this screen needs (for example it was already
  // departed). That is a normal state, not an error: show it as information and
  // keep the GPS sharing card reachable.
  const tripNotReady =
    errorCode === 'TRIP_NOT_LOADING' ||
    errorCode === 'TRIP_NOT_ARRIVED' ||
    errorCode === 'UNLOADING_NOT_STARTED' ||
    Boolean(error?.includes('LOADING')) ||
    Boolean(error?.includes('ARRIVED'));

  if (error || !session) {
    return (
      <div style={{ minHeight: '100vh', padding: 16, background: '#f5f5f5' }}>
        <div style={{ maxWidth: 760, margin: '0 auto' }}>
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Card>
              <Alert
                type={tripNotReady ? 'info' : 'error'}
                showIcon
                message={
                  tripNotReady
                    ? mode === 'load'
                      ? 'Chuyến đã xuất phát'
                      : 'Chuyến chưa sẵn sàng để dỡ kiện'
                    : `Không thể mở phiên ${mode === 'load' ? 'xếp' : 'dỡ'} kiện`
                }
                description={
                  tripNotReady
                    ? `${
                        error ?? ''
                      } ${
                        mode === 'load'
                          ? 'Phiên quét chất kiện đã kết thúc theo trạng thái chuyến. Bạn vẫn có thể bật chia sẻ GPS cho chuyến này ở bên dưới.'
                          : 'Phiên dỡ kiện chỉ mở được khi chuyến đã đến kho đích và bắt đầu dỡ hàng. Bạn vẫn có thể bật chia sẻ GPS cho chuyến này ở bên dưới.'
                      }`.trim()
                    : error ?? 'Chuyến không tồn tại hoặc bạn không có quyền.'
                }
              />
              <Space style={{ marginTop: 16 }} wrap>
                <Button
                  icon={<ArrowLeftOutlined />}
                  onClick={() => history.push('/dieu-phoi?tag=chuyen-xe')}
                >
                  Về trang điều phối
                </Button>
                <Button
                  type="primary"
                  onClick={() => history.push('/tai-xe')}
                >
                  Chuyến xe của tôi
                </Button>
                <Button onClick={() => void reload()}>Thử lại</Button>
              </Space>
            </Card>

            {tripNotReady && canSharePosition ? (
              <GpsSharingCard
                tripId={tripId}
                tripStatus={tripStatus ?? 'DEPARTED'}
                canShare={canSharePosition}
              />
            ) : null}
          </Space>
        </div>
      </div>
    );
  }

  const { trip, summary } = session;
  return (
    <div style={{ minHeight: '100vh', background: '#f5f5f5', padding: 12 }}>
      <div style={{ maxWidth: 760, margin: '0 auto' }}>
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Flex align="center" justify="space-between" gap={8} wrap>
            <Button
              icon={<ArrowLeftOutlined />}
              onClick={() => history.push('/dieu-phoi?tag=chuyen-xe')}
            >
              Quay lại
            </Button>
            <Space wrap>
              <Tag color={isActiveSession ? 'processing' : 'default'}>
                {tripStatus}
              </Tag>
              <Button icon={<QrcodeOutlined />} onClick={() => setQrOpen(true)}>
                QR phiên
              </Button>
            </Space>
          </Flex>

          <Card size="small" title={`Chuyến ${trip.tripNumber}`}>
            <Descriptions size="small" column={{ xs: 1, sm: 2 }}>
              <Descriptions.Item label="Xe">
                {trip.vehicle.plateNumber}
              </Descriptions.Item>
              <Descriptions.Item label="Tài xế">
                {trip.driver.fullName}
              </Descriptions.Item>
              <Descriptions.Item label="Tuyến">
                {trip.route.name} ({trip.route.code})
              </Descriptions.Item>
              <Descriptions.Item label="Lộ trình">
                {trip.originHub.name} → {trip.destinationHub.name}
              </Descriptions.Item>
              <Descriptions.Item label="Tải trọng xe">
                {summary.maxPayloadKg} kg
              </Descriptions.Item>
              <Descriptions.Item label="Mã chuyến">
                <Typography.Text copyable>{trip.id}</Typography.Text>
              </Descriptions.Item>
            </Descriptions>
          </Card>

          {!isActiveSession ? (
            <Alert
              type={
                mode === 'unload' &&
                trip.status === 'CLOSED' &&
                trip.unloadingCompletedAt
                  ? 'success'
                  : 'warning'
              }
              showIcon
              message={
                mode === 'load'
                  ? tripStatus === 'DEPARTED'
                    ? 'Chuyến đã xuất phát'
                    : 'Chuyến không ở trạng thái LOADING'
                  : trip.status === 'CLOSED' && trip.unloadingCompletedAt
                    ? 'Đã dỡ hết kiện của chuyến'
                    : 'Chưa thể dỡ kiện trong phiên này'
              }
              description={
                mode === 'load'
                  ? 'Phiên quét chất kiện đã kết thúc theo trạng thái chuyến. Bạn vẫn có thể bật chia sẻ GPS cho chuyến này ở bên dưới.'
                  : trip.status === 'CLOSED' && trip.unloadingCompletedAt
                    ? 'Phiên dỡ đã hoàn tất. Danh sách kiện và thống kê bên dưới đã được đồng bộ từ Backend.'
                    : 'Chuyến phải ở trạng thái ARRIVED và đã bắt đầu dỡ kiện. Backend đã xác thực trạng thái và quyền kho đích.'
              }
            />
          ) : null}

          {feedback ? (
            <Alert
              showIcon
              type={feedback.type === 'info' ? 'info' : feedback.type}
              message={feedback.text}
              closable
              onClose={() => setFeedback(undefined)}
            />
          ) : null}

          {mode === 'load' && readiness && isActiveSession ? (
            <Card size="small" title="Xác nhận xuất chuyến">
              <Space direction="vertical" style={{ width: '100%' }} size={8}>
                <Alert
                  showIcon
                  type={readiness.canDepart ? 'success' : 'info'}
                  message={
                    readiness.canDepart
                      ? 'Đã đủ kiện — Sẵn sàng xuất chuyến'
                      : `Đã chất ${readiness.loadedCount}/${readiness.plannedCount} kiện`
                  }
                  description={
                    readiness.canDepart
                      ? `${readiness.loadedWeightKg}/${readiness.maxPayloadKg} kg · Manifest ${
                          readiness.manifest?.manifestNumber ?? '—'
                        }. Chuyến chỉ chuyển sang DEPARTED khi bạn xác nhận.`
                      : describeDepartureBlockers(readiness.blocking)
                  }
                />
                {readiness.blocking.some(({ code }) =>
                  code.startsWith('MANIFEST_'),
                ) ? (
                  <Flex gap={8} wrap>
                    {readiness.draftManifest && canConfirmManifest ? (
                      <Button
                        type="primary"
                        loading={savingManifest}
                        onClick={() => void confirmDepartureManifest()}
                      >
                        Chốt manifest {readiness.draftManifest.manifestNumber}
                      </Button>
                    ) : null}
                    {canCreateManifest &&
                    readiness.loadedCount > 0 &&
                    (!readiness.draftManifest ||
                      readiness.blocking.some(
                        ({ code }) => code === 'MANIFEST_PACKAGE_MISMATCH',
                      )) ? (
                      <Button
                        loading={savingManifest}
                        onClick={() => void createDepartureManifest()}
                      >
                        {readiness.draftManifest
                          ? 'Tạo manifest mới từ kiện đã quét'
                          : 'Tạo manifest từ kiện đã quét'}
                      </Button>
                    ) : null}
                    {readiness.draftManifest && !canConfirmManifest ? (
                      <Typography.Text type="secondary">
                        Cần quyền “Chốt manifest” để xác nhận biên bản.
                      </Typography.Text>
                    ) : null}
                    {!readiness.draftManifest &&
                    readiness.loadedCount > 0 &&
                    !canCreateManifest ? (
                      <Typography.Text type="secondary">
                        Cần quyền “Tạo manifest” để lập biên bản chuyến.
                      </Typography.Text>
                    ) : null}
                  </Flex>
                ) : null}
                <Button
                  type="primary"
                  size="large"
                  block
                  loading={departing}
                  disabled={!readiness.canDepart || departing}
                  onClick={() => void confirmDeparture()}
                >
                  Xác nhận xuất chuyến
                </Button>
              </Space>
            </Card>
          ) : null}

          {mode === 'unload' && session.reconciliation ? (
            <Card size="small" title="Đối soát dỡ hàng">
              <Space direction="vertical" style={{ width: '100%' }} size={8}>
                <Alert
                  showIcon
                  type={
                    session.reconciliation.complete
                      ? 'success'
                      : session.reconciliation.hasException
                        ? 'warning'
                        : 'info'
                  }
                  message={
                    session.reconciliation.complete
                      ? 'Đã dỡ đủ kiện — hoàn tất đối soát'
                      : `Đã dỡ ${session.reconciliation.unloadedCount}/${session.reconciliation.expectedCount} kiện`
                  }
                  description={
                    session.reconciliation.hasException
                      ? `Cần xử lý: ${
                          session.reconciliation.damagedCount
                        } kiện hư hỏng, ${
                          session.reconciliation.unexpectedCount
                        } kiện không thuộc manifest, còn ${
                          session.reconciliation.remainingCount
                        } kiện chưa dỡ.`
                      : session.reconciliation.remainingCount
                        ? `Còn ${session.reconciliation.remainingCount} kiện chưa quét dỡ: ${session.reconciliation.missingTrackingNumbers.join(', ')}`
                        : 'Không có ngoại lệ. Hệ thống tự hoàn tất bước đối soát, không cần bấm thêm.'
                  }
                />
              </Space>
            </Card>
          ) : null}

          {isCurrentCameraContextInsecure() ? (
            <Alert
              type="warning"
              showIcon
              message="Safari không thể mở camera bằng địa chỉ HTTP này"
              description="Trên iPhone, camera chỉ hoạt động khi trang được mở bằng HTTPS. HTTP qua IP Wi-Fi sẽ không hiện hộp xin quyền và không thể bật camera. Hãy mở lại phiên từ địa chỉ HTTPS; sau đó bấm “Bật camera” và chọn “Cho phép”."
            />
          ) : null}

          {mode === 'unload' ? (
            <Card size="small" title="Xác nhận tình trạng kiện dỡ">
              <Space direction="vertical" style={{ width: '100%' }}>
                <Select<'OK' | 'DAMAGED'>
                  value={unloadCondition}
                  onChange={setUnloadCondition}
                  options={[
                    { value: 'OK', label: 'Tình trạng tốt' },
                    { value: 'DAMAGED', label: 'Bị hư hỏng' },
                  ]}
                  style={{ width: '100%' }}
                />
                {unloadCondition === 'DAMAGED' ? (
                  <Input
                    value={unloadNote}
                    onChange={(event) => setUnloadNote(event.target.value)}
                    placeholder="Mô tả tình trạng hư hỏng"
                  />
                ) : null}
              </Space>
            </Card>
          ) : null}

          {canSharePosition ? (
            <GpsSharingCard
              tripId={tripIdResolved}
              tripStatus={tripStatus}
              canShare={canSharePosition}
            />
          ) : null}

          <ScannerPanel
            title={
              mode === 'load'
                ? 'Quét QR kiện hàng lên xe'
                : 'Quét QR kiện hàng dỡ xuống'
            }
            videoRef={videoRef}
            isScanning={scanner.isScanning}
            starting={scanner.status === 'starting'}
            error={scanner.error}
            canSwitch={scanner.devices.length > 1}
            disabled={!isActiveSession}
            onToggle={() =>
              scanner.isScanning ? scanner.stop() : void scanner.start()
            }
            onSwitch={() => void scanner.switchCamera()}
          />

          <LoadingStats summary={summary} mode={mode} />
          <LoadedPackageList trip={trip} mode={mode} />
        </Space>
      </div>

      <Modal
        open={qrOpen}
        onCancel={() => setQrOpen(false)}
        footer={null}
        title={
          mode === 'load'
            ? 'QR phiên xếp hàng trên điện thoại'
            : 'QR phiên dỡ kiện trên điện thoại'
        }
        destroyOnHidden
      >
        <Flex vertical align="center" gap={12}>
          <QRCodeSVG
            value={
              mode === 'load'
                ? buildLoadingUrl(trip.id)
                : buildUnloadingUrl(trip.id)
            }
            size={220}
          />
          <Typography.Text type="secondary" style={{ textAlign: 'center' }}>
            Mỗi lần mở, ứng dụng xác thực đăng nhập, quyền thao tác và quyền kho
            tại Backend.
          </Typography.Text>
          {isLoadingUrlUsingLocalhost() ? (
            <Alert
              type="warning"
              showIcon
              message="QR localhost chỉ mở được trên thiết bị hiện tại."
              description="Cấu hình PUBLIC_APP_URL bằng địa chỉ FE truy cập được từ điện thoại rồi build lại FE."
            />
          ) : null}
          {isLoadingCameraContextInsecure() ? (
            <Alert
              type="warning"
              showIcon
              message="Camera điện thoại cần HTTPS."
              description="Trình duyệt thường chặn camera trên HTTP khi mở bằng IP mạng LAN. Hãy triển khai FE qua HTTPS."
            />
          ) : null}
        </Flex>
      </Modal>
    </div>
  );
};

export default LoadingPage;
