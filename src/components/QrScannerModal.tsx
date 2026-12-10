import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, QrCode, ScanLine, X } from 'lucide-react';
import jsQR from 'jsqr';

export interface QrSuggestion {
  code: string;
  label: string;
}

export interface QrScanResult {
  ok: boolean;
  message: string;
  autoClose?: boolean;
  actionLabel?: string;
  onAction?: () => void;
}

interface QrScannerModalProps {
  open: boolean;
  contextTitle: string;
  helperText: string;
  placeholder?: string;
  suggestions?: QrSuggestion[];
  qrOnly?: boolean;
  continuous?: boolean;
  onClose: () => void;
  onScanCode: (code: string) => QrScanResult;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
}

const CAMERA_STORAGE_KEY = 'tallyledger_qr_camera_id';

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  open,
  contextTitle,
  helperText,
  placeholder = 'Scan or type code...',
  suggestions = [],
  qrOnly = false,
  continuous = false,
  onClose,
  onScanCode,
}) => {
  const [code, setCode] = useState('');
  const [feedback, setFeedback] = useState<QrScanResult | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(() => {
    try {
      return window.localStorage.getItem(CAMERA_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });

  const inputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScannedRef = useRef<{ value: string; at: number } | null>(null);
  const lastCameraSeenRef = useRef(0);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraBusy(false);
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = all.filter((d) => d.kind === 'videoinput');
      setDevices(videoInputs);
      if (
        selectedDeviceId &&
        videoInputs.length > 0 &&
        !videoInputs.some((d) => d.deviceId === selectedDeviceId)
      ) {
        setSelectedDeviceId('');
      }
    } catch {
      // Ignore enumerateDevices errors
    }
  }, [selectedDeviceId]);

  const submitCode = useCallback(
    (raw: string) => {
      const trimmed = raw.trim();
      if (!trimmed) return;
      const result = onScanCode(trimmed);
      setFeedback(result);
      if (result.ok) {
        setCode('');
        if (!result.autoClose) window.setTimeout(() => inputRef.current?.focus(), 0);
        if (result.autoClose) {
          stopCamera();
          onClose();
        }
      }
    },
    [onClose, onScanCode, stopCamera]
  );

  useEffect(() => {
    if (!open) {
      stopCamera();
      setCode('');
      setFeedback(null);
      setCameraError(null);
      lastScannedRef.current = null;
      lastCameraSeenRef.current = 0;
      return;
    }
    void refreshDevices();
    const timer = window.setTimeout(() => inputRef.current?.focus(), 50);
    return () => {
      window.clearTimeout(timer);
      stopCamera();
    };
  }, [open, refreshDevices, stopCamera]);

  const acquireCameraStream = async (preferredDeviceId?: string): Promise<MediaStream> => {
    const tries: MediaStreamConstraints[] = [];
    if (preferredDeviceId) {
      tries.push({ video: { deviceId: { exact: preferredDeviceId } }, audio: false });
    }
    tries.push({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    tries.push({ video: true, audio: false });

    let lastError: unknown;
    for (const constraints of tries) {
      try {
        return await navigator.mediaDevices.getUserMedia(constraints);
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Could not start video source.');
  };

  const startCamera = async (overrideDeviceId?: string) => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera access is not available in this environment. Use manual or USB scanner input.'
      );
      return;
    }

    stopCamera();
    setCameraBusy(true);
    try {
      const targetId = overrideDeviceId !== undefined ? overrideDeviceId : selectedDeviceId;
      const stream = await acquireCameraStream(targetId || undefined);
      streamRef.current = stream;

      const activeTrack = stream.getVideoTracks()[0];
      const activeDeviceId = activeTrack?.getSettings().deviceId;
      if (activeDeviceId) {
        setSelectedDeviceId(activeDeviceId);
        try {
          window.localStorage.setItem(CAMERA_STORAGE_KEY, activeDeviceId);
        } catch {
          // Ignore storage errors
        }
      }

      setCameraActive(true);
      window.setTimeout(() => inputRef.current?.focus(), 0);
      await refreshDevices();
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? err.message
          : 'Could not access camera. Check browser or OS camera permissions.'
      );
      stopCamera();
    } finally {
      setCameraBusy(false);
    }
  };

  const handleSelectDevice = (nextDeviceId: string) => {
    setSelectedDeviceId(nextDeviceId);
    try {
      if (nextDeviceId) {
        window.localStorage.setItem(CAMERA_STORAGE_KEY, nextDeviceId);
      } else {
        window.localStorage.removeItem(CAMERA_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
    if (cameraActive) {
      void startCamera(nextDeviceId);
    }
  };

  useEffect(() => {
    if (!cameraActive || !videoRef.current || !streamRef.current) return;
    const video = videoRef.current;
    video.srcObject = streamRef.current;
    void video.play().catch(() => {});
  }, [cameraActive]);

  const detectFromVideoFrame = useCallback(async () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }

    const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
      .BarcodeDetector;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    if (Detector) {
      const detector = new Detector({
        formats: qrOnly ? ['qr_code'] : ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e'],
      });
      try {
        const codes = await detector.detect(canvas);
        const first = codes.find((item) => item.rawValue && item.rawValue.trim().length > 0);
        if (first?.rawValue) return first.rawValue.trim();
      } catch {
        // Some browser engines expose BarcodeDetector but do not support its formats.
      }
    }

    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return (
      jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' })?.data ?? null
    );
  }, [qrOnly]);

  useEffect(() => {
    if (!cameraActive) return;

    const interval = window.setInterval(async () => {
      try {
        const value = await detectFromVideoFrame();
        const now = Date.now();
        if (!value) {
          if (continuous && lastCameraSeenRef.current && now - lastCameraSeenRef.current > 1300) {
            lastScannedRef.current = null;
            lastCameraSeenRef.current = 0;
          }
          return;
        }
        if (continuous) {
          if (lastScannedRef.current?.value === value) {
            lastCameraSeenRef.current = now;
            return;
          }
          lastScannedRef.current = { value, at: now };
          lastCameraSeenRef.current = now;
          submitCode(value);
          return;
        }
        if (
          lastScannedRef.current &&
          lastScannedRef.current.value === value &&
          now - lastScannedRef.current.at < 1800
        ) {
          return;
        }
        lastScannedRef.current = { value, at: now };
        submitCode(value);
      } catch {
        // Ignore transient frame decode errors
      }
    }, 350);

    return () => window.clearInterval(interval);
  }, [cameraActive, continuous, detectFromVideoFrame, submitCode]);

  const handleCaptureFrame = async () => {
    try {
      const value = await detectFromVideoFrame();
      if (!value) {
        setFeedback({
          ok: false,
          message: qrOnly
            ? 'No QR code detected in the frame. Center the code and try again.'
            : 'No QR or barcode detected in the frame. Center the code and try again.',
        });
        return;
      }
      submitCode(value);
    } catch {
      setFeedback({
        ok: false,
        message: 'Unable to read frame. Adjust lighting or distance and try again.',
      });
    }
  };

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitCode(code);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#EFEAE0] pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] text-[#9B7849]">
              <QrCode className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2
                id="qr-scanner-modal-title"
                className="font-serif text-[18px] font-semibold text-[#23281E]"
              >
                {contextTitle}
              </h2>
              <p className="text-[12px] text-[#6E7166]">{helperText}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close scanner"
            className="rounded-lg p-1.5 text-[#7D8075] hover:bg-[#EFEAE0] hover:text-[#23281E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Camera Capture Section */}
        <div className="mt-4 rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[12px] font-medium text-[#2C3327]">
              <Camera className="h-3.5 w-3.5 text-[#9B7849]" />
              <span>Camera Capture</span>
            </div>

            <button
              type="button"
              disabled={cameraBusy}
              onClick={() => (cameraActive ? stopCamera() : void startCamera())}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                cameraActive
                  ? 'border-[#E8C9C3] bg-[#F9ECE9] text-[#8C3A2B] hover:bg-[#F3DFDB]'
                  : 'border-[#DDD6C7] bg-[#FCFBF8] text-[#2C3327] hover:bg-[#EFEAE0]'
              }`}
            >
              {cameraActive ? (
                <>
                  <CameraOff className="h-3.5 w-3.5" />
                  <span>Stop Camera</span>
                </>
              ) : (
                <>
                  <Camera className="h-3.5 w-3.5 text-[#9B7849]" />
                  <span>{cameraBusy ? 'Starting…' : 'Open Camera'}</span>
                </>
              )}
            </button>
          </div>

          {devices.length > 1 && (
            <div className="mt-2.5">
              <select
                aria-label="Select camera device"
                value={selectedDeviceId}
                onChange={(e) => handleSelectDevice(e.target.value)}
                className="w-full rounded-lg border border-[#DDD6C7] bg-white px-2.5 py-1.5 text-[11.5px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
              >
                <option value="">Default Camera</option>
                {devices.map((device, index) => (
                  <option key={device.deviceId || index} value={device.deviceId}>
                    {device.label || `Camera ${index + 1}`}
                  </option>
                ))}
              </select>
            </div>
          )}

          {cameraError && (
            <div className="mt-2.5 rounded-lg border border-[#EAD8B8] bg-[#FBF3E4] px-3 py-2 text-[11.5px] text-[#8E6733]">
              {cameraError}
            </div>
          )}

          {cameraActive && (
            <div className="mt-3 space-y-2.5">
              <div className="relative overflow-hidden rounded-xl border border-[#DDD6C7] bg-[#1B1F17] aspect-[4/3]">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
                {/* Viewfinder Reticle */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="relative h-36 w-36 rounded-xl border border-[#B89260]/60 shadow-[0_0_0_9999px_rgba(27,31,23,0.35)]">
                    <span className="absolute -top-0.5 -left-0.5 h-4 w-4 rounded-tl-lg border-t-2 border-l-2 border-[#B89260]" />
                    <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-tr-lg border-t-2 border-r-2 border-[#B89260]" />
                    <span className="absolute -bottom-0.5 -left-0.5 h-4 w-4 rounded-bl-lg border-b-2 border-l-2 border-[#B89260]" />
                    <span className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-br-lg border-b-2 border-r-2 border-[#B89260]" />
                  </div>
                </div>
                <div className="pointer-events-none absolute bottom-2 left-2 right-2 flex justify-center">
                  <span className="rounded-full bg-[#2C3327]/85 px-2.5 py-0.5 text-[10.5px] font-medium text-[#FCFBF8]">
                    {qrOnly ? 'Align QR code inside the frame' : 'Align QR or barcode inside the frame'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleCaptureFrame()}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2C3327] px-3.5 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] transition-colors"
              >
                <ScanLine className="h-3.5 w-3.5 text-[#D4AE78]" />
                <span>Capture &amp; Scan Frame</span>
              </button>
            </div>
          )}
        </div>

        {/* Manual / Hardware Scanner Input */}
        <form onSubmit={handleSubmit} className="mt-3.5 space-y-3">
          <div className="flex gap-2">
            <input
              ref={inputRef}
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={placeholder}
              className="flex-1 rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 text-[13px] text-[#23281E] placeholder-[#8E9086] focus:border-[#B89260] focus:outline-none focus:ring-2 focus:ring-[#B89260]/20"
            />
            <button
              type="submit"
              disabled={!code.trim()}
              className="rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] disabled:opacity-45"
            >
              Scan
            </button>
          </div>

          {feedback && (
            <div
              className={`rounded-lg border px-3 py-2 text-[12px] font-medium ${
                feedback.ok
                  ? 'border-[#C8DAC0] bg-[#EEF2EA] text-[#2E5A36]'
                  : 'border-[#E8C9C3] bg-[#F9ECE9] text-[#8C3A2B]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span>{feedback.message}</span>
                {feedback.actionLabel && feedback.onAction && (
                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      feedback.onAction?.();
                    }}
                    className="shrink-0 rounded-md bg-[#2C3327] px-2.5 py-1 text-[11px] font-medium text-[#FCFBF8] hover:bg-[#3A4333]"
                  >
                    {feedback.actionLabel}
                  </button>
                )}
              </div>
            </div>
          )}
        </form>

        {suggestions.length > 0 && (
          <div className="mt-4 border-t border-[#EFEAE0] pt-3.5">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#7D8075]">
              Quick Select
            </div>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => submitCode(item.code)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-2.5 py-1.5 text-[11.5px] text-[#2C3327] hover:bg-[#EFE9DC]"
                >
                  <span className="font-mono font-semibold">{item.code}</span>
                  <span className="max-w-[140px] truncate text-[#6E7166]">{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
