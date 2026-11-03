import {
  BrowserCodeReader,
  BrowserMultiFormatReader,
  type IScannerControls,
} from '@zxing/browser';
import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

type ScannerStatus = 'idle' | 'starting' | 'scanning' | 'error';

export const cameraErrorMessage = (error: unknown): string => {
  if (typeof error === 'object' && error !== null && 'name' in error) {
    if (error.name === 'NotAllowedError') {
      return 'Safari chưa được cấp quyền camera. Trong Safari, chạm aA trên thanh địa chỉ → Cài đặt trang web → Camera → Cho phép. Nếu vẫn bị chặn, vào Cài đặt iPhone → Ứng dụng → Safari → Camera, bật quyền rồi tải lại trang.';
    }
    if (error.name === 'NotFoundError')
      return 'Không tìm thấy camera trên thiết bị.';
    if (error.name === 'NotReadableError')
      return 'Camera đang được ứng dụng khác sử dụng.';
  }
  return 'Không thể mở camera. Hãy kiểm tra quyền camera của Safari và thử tải lại trang.';
};

export const useQrScanner = (
  videoRef: RefObject<HTMLVideoElement | null>,
  onDecoded: (value: string) => void,
) => {
  const readerRef = useRef<BrowserMultiFormatReader | undefined>(undefined);
  const controlsRef = useRef<IScannerControls | undefined>(undefined);
  const pendingStreamRef = useRef<MediaStream | undefined>(undefined);
  const onDecodedRef = useRef(onDecoded);
  const [status, setStatus] = useState<ScannerStatus>('idle');
  const [error, setError] = useState<string>();
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceIndex, setDeviceIndex] = useState(-1);

  useEffect(() => {
    onDecodedRef.current = onDecoded;
  }, [onDecoded]);

  const stop = useCallback(() => {
    controlsRef.current?.stop();
    controlsRef.current = undefined;
    pendingStreamRef.current?.getTracks().forEach((track) => {
      track.stop();
    });
    pendingStreamRef.current = undefined;
    setStatus('idle');
  }, []);

  const start = useCallback(
    async (deviceId?: string) => {
      const video = videoRef.current;
      if (!video) return;
      setStatus('starting');
      setError(undefined);
      if (
        typeof window === 'undefined' ||
        !window.isSecureContext ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setStatus('error');
        setError(
          'Safari chỉ cho phép camera trên HTTPS (hoặc localhost trên chính thiết bị). Địa chỉ HTTP qua IP Wi-Fi không thể hiện hộp xin quyền; hãy mở phiên bằng HTTPS rồi bấm “Bật camera”.',
        );
        return;
      }

      const constraints: MediaStreamConstraints = {
        video: deviceId
          ? { deviceId: { exact: deviceId } }
          : { facingMode: { ideal: 'environment' } },
      };
      // Request camera access directly from the button gesture; Safari may block
      // permission prompts if device enumeration is awaited first.
      try {
        const streamRequest = navigator.mediaDevices.getUserMedia(constraints);
        const reader =
          readerRef.current ??
          new BrowserMultiFormatReader(undefined, {
            delayBetweenScanAttempts: 120,
          });
        readerRef.current = reader;
        const stream = await streamRequest;
        pendingStreamRef.current = stream;
        const callback: Parameters<
          BrowserMultiFormatReader['decodeFromConstraints']
        >[2] = (result) => {
          if (result) onDecodedRef.current(result.getText());
        };
        controlsRef.current = await reader.decodeFromStream(
          stream,
          video,
          callback,
        );
        pendingStreamRef.current = undefined;
        setStatus('scanning');
        try {
          setDevices(await BrowserCodeReader.listVideoInputDevices());
        } catch (enumerationError) {
          setDevices([]);
          setError(
            `Camera đang hoạt động nhưng Safari không thể liệt kê camera khác: ${cameraErrorMessage(enumerationError)}`,
          );
        }
      } catch (startError) {
        pendingStreamRef.current?.getTracks().forEach((track) => {
          track.stop();
        });
        pendingStreamRef.current = undefined;
        setStatus('error');
        setError(cameraErrorMessage(startError));
      }
    },
    [videoRef],
  );

  const switchCamera = useCallback(async () => {
    try {
      const availableDevices = devices.length
        ? devices
        : await BrowserCodeReader.listVideoInputDevices();
      if (availableDevices.length < 2) {
        setError('Thiết bị chỉ có một camera khả dụng.');
        return;
      }
      const nextIndex = (deviceIndex + 1) % availableDevices.length;
      setDeviceIndex(nextIndex);
      stop();
      await start(availableDevices[nextIndex]?.deviceId);
    } catch (switchError) {
      setError(cameraErrorMessage(switchError));
    }
  }, [deviceIndex, devices, start, stop]);

  useEffect(
    () => () => {
      controlsRef.current?.stop();
      controlsRef.current = undefined;
      pendingStreamRef.current?.getTracks().forEach((track) => {
        track.stop();
      });
      pendingStreamRef.current = undefined;
    },
    [],
  );

  return {
    status,
    error,
    devices,
    start,
    stop,
    switchCamera,
    isScanning: status === 'scanning',
  };
};
