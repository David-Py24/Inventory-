import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, QrCode, X } from 'lucide-react';

export interface QrQuickSuggestion {
  code: string;
  label: string;
}

interface QrScannerModalProps {
  open: boolean;
  contextTitle: string;
  helperText: string;
  placeholder?: string;
  suggestions?: QrQuickSuggestion[];
  onClose: () => void;
  onScanCode: (code: string) => { ok: boolean; message: string; autoClose?: boolean };
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  open,
  contextTitle,
  helperText,
  placeholder = 'Enter or scan QR code...',
  suggestions = [],
  onClose,
  onScanCode,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScannedRef = useRef<{ code: string; at: number } | null>(null);

  const [manualCode, setManualCode] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<'idle' | 'starting' | 'active' | 'unavailable'>(
    'idle'
  );
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraStatus('idle');
  }, []);

  const handleDetected = useCallback(
    (raw: string) => {
      const cleaned = raw.trim();
      if (!cleaned) return;
      const now = Date.now();
      if (
        lastScannedRef.current &&
        lastScannedRef.current.code === cleaned &&
        now - lastScannedRef.current.at < 1500
      ) {
        return;
      }
      lastScannedRef.current = { code: cleaned, at: now };

      const result = onScanCode(cleaned);
      setFeedback({ ok: result.ok, message: result.message });
      if (result.ok) {
        setManualCode('');
        if (result.autoClose) {
          stopCamera();
          onClose();
        }
      }
    },
    [onScanCode, onClose, stopCamera]
  );

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraStatus('unavailable');
      return;
    }

    setCameraStatus('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      setCameraStatus('active');

      if (window.BarcodeDetector) {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        const scanFrame = async () => {
          const video = videoRef.current;
          if (!video || !streamRef.current) return;
          if (video.readyState >= 2) {
            try {
              const codes = await detector.detect(video);
              const hit = codes.find((c) => typeof c.rawValue === 'string' && c.rawValue.trim());
              if (hit?.rawValue) {
                handleDetected(hit.rawValue);
              }
            } catch {
              // Ignore single-frame detection glitches
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };
        rafRef.current = requestAnimationFrame(scanFrame);
      }
    } catch {
      stopCamera();
      setCameraStatus('unavailable');
    }
  }, [handleDetected, stopCamera]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setFeedback(null);
      setManualCode('');
      lastScannedRef.current = null;
      return;
    }
    return () => {
      stopCamera();
    };
  }, [open, stopCamera]);

  if (!open) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    handleDetected(manualCode);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/55 dark:bg-black/75 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={contextTitle}
        className="w-full max-w-md rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 shadow-xl space-y-4"
      >
        {/* Simple Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#EFEAE0] dark:border-[#272B22] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E6E0D3] bg-[#F8F5EE] text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D4AE78]">
              <QrCode className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-serif text-[18px] font-semibold text-[#23281E] dark:text-[#F5F2EB] leading-tight">
                {contextTitle}
              </h2>
              <p className="mt-0.5 text-[12px] text-[#6E7166] dark:text-[#9A9E92]">
                {helperText}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close QR scanner"
            className="rounded-lg p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] dark:text-[#9A9E92] dark:hover:bg-[#22261D] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Simple Viewfinder Box */}
        <div className="relative overflow-hidden rounded-xl border border-[#E6E0D3] bg-[#1F221B] dark:border-[#2D3227] aspect-[4/3] flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
          />

          {/* Simple Corner Target Brackets */}
          <div className="pointer-events-none relative h-40 w-40">
            <span className="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-[#D4AE78] rounded-tl-sm" />
            <span className="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-[#D4AE78] rounded-tr-sm" />
            <span className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-[#D4AE78] rounded-bl-sm" />
            <span className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-[#D4AE78] rounded-br-sm" />
          </div>

          {!cameraActive && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-5 text-center">
              <Camera className="h-7 w-7 text-[#D4AE78]" />
              <div className="space-y-1">
                <p className="text-[13px] font-medium text-[#F5F2EB]">
                  {cameraStatus === 'starting'
                    ? 'Starting camera...'
                    : cameraStatus === 'unavailable'
                      ? 'Camera unavailable — enter code below'
                      : 'Point camera at QR code'}
                </p>
              </div>
              <button
                type="button"
                onClick={startCamera}
                disabled={cameraStatus === 'starting'}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#B89260] px-4 py-2 text-[12.5px] font-semibold text-[#161813] hover:bg-[#D4AE78] transition-colors disabled:opacity-50"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>{cameraStatus === 'unavailable' ? 'Retry Camera' : 'Start Camera'}</span>
              </button>
            </div>
          )}

          {cameraActive && (
            <button
              type="button"
              onClick={stopCamera}
              className="absolute right-2.5 bottom-2.5 rounded-lg bg-[#161813]/80 border border-white/15 px-3 py-1.5 text-[11.5px] font-medium text-[#F5F2EB] hover:bg-[#161813]"
            >
              Stop Camera
            </button>
          )}
        </div>

        {/* Simple Manual / Handheld Scanner Input */}
        <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder={placeholder}
            aria-label="QR code value"
            className="flex-1 min-w-0 rounded-lg border border-[#DDD6C7] bg-white px-3 py-2 font-mono text-[12.5px] text-[#23281E] placeholder-[#8E9086] focus:border-[#B89260] focus:outline-none dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:placeholder-[#6B7064]"
          />
          <button
            type="submit"
            className="rounded-lg bg-[#2C3327] px-4 py-2 text-[12.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors whitespace-nowrap shrink-0"
          >
            Submit
          </button>
        </form>

        {/* Simple Feedback */}
        {feedback && (
          <div
            role="status"
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-[12.5px] font-medium ${
              feedback.ok
                ? 'border-[#2E5A36]/30 bg-[#EEF6EF] text-[#2E5A36] dark:border-[#7BC488]/30 dark:bg-[#1A2B1D] dark:text-[#7BC488]'
                : 'border-[#B91C1C]/30 bg-[#FEF2F2] text-[#B91C1C] dark:border-[#7A3832] dark:bg-[#2D1A18] dark:text-[#F1B8B3]'
            }`}
          >
            {feedback.ok && <Check className="h-3.5 w-3.5 shrink-0" />}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Quick Sample Codes for 1-click testing without camera */}
        {suggestions.length > 0 && (
          <div className="border-t border-[#EFEAE0] dark:border-[#272B22] pt-3 space-y-2">
            <div className="text-[11px] font-medium text-[#7D8075] dark:text-[#9A9E92]">
              Quick Scan Samples
            </div>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.slice(0, 4).map((s) => (
                <button
                  key={s.code}
                  type="button"
                  onClick={() => handleDetected(s.code)}
                  className="rounded-md border border-[#E3DDD0] bg-[#F8F5EE] px-2.5 py-1 text-[11.5px] font-mono text-[#2C3327] hover:border-[#B89260] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D7D4CA] dark:hover:border-[#B89260] transition-colors truncate max-w-full"
                  title={s.label}
                >
                  {s.code}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
