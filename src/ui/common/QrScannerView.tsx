import { useCallback, useEffect, useRef, useState } from 'react';
import { CameraOff, ImageUp, Loader2 } from 'lucide-react';
import jsQR from 'jsqr';

interface QrScannerViewProps {
  onScan: (rawValue: string) => void;
  onCancel: () => void;
}

type BarcodeDetectorLike = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
};

type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => BarcodeDetectorLike;

/**
 * Responsive in-modal QR scanner with rear-camera preference,
 * native BarcodeDetector fast-path, jsQR canvas fallback (iOS Safari/Firefox),
 * and an image-upload fallback when camera access is unavailable.
 */
export function QrScannerView({ onScan, onCancel }: QrScannerViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const handledRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [status, setStatus] = useState<'starting' | 'scanning' | 'error'>('starting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      streamRef.current = null;
    }
  }, []);

  const handleDecoded = useCallback(
    (raw: string) => {
      if (handledRef.current) return;
      const trimmed = raw.trim();
      if (!trimmed) return;
      handledRef.current = true;
      stopStream();
      onScan(trimmed);
    },
    [onScan, stopStream],
  );

  useEffect(() => {
    let active = true;
    let rafId = 0;
    let lastDecodeAt = 0;

    const Detector = (
      window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }
    ).BarcodeDetector;
    let detector: BarcodeDetectorLike | null = null;
    if (Detector) {
      try {
        detector = new Detector({ formats: ['qr_code'] });
      } catch {
        detector = null;
      }
    }

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (active) {
          setStatus('error');
          setErrorMsg('Camera is unavailable on this browser. Upload a QR screenshot instead.');
        }
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 640 },
            height: { ideal: 640 },
          },
          audio: false,
        });
        if (!active) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }
        if (active) {
          setStatus('scanning');
          rafId = requestAnimationFrame(scanFrame);
        }
      } catch {
        if (active) {
          setStatus('error');
          setErrorMsg('Camera permission denied or no camera found. Upload a QR image instead.');
        }
      }
    };

    const scanFrame = (now: number) => {
      if (!active || handledRef.current) return;
      rafId = requestAnimationFrame(scanFrame);
      if (now - lastDecodeAt < 180) return;
      lastDecodeAt = now;

      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!vw || !vh) return;

      if (detector) {
        detector
          .detect(video)
          .then((codes) => {
            if (!active || handledRef.current) return;
            const hit = codes.find((c) => c.rawValue && c.rawValue.trim());
            if (hit?.rawValue) handleDecoded(hit.rawValue);
          })
          .catch(() => {
            // Fall through to next frame
          });
        return;
      }

      const maxDim = 480;
      const scale = Math.min(1, maxDim / Math.max(vw, vh));
      const tw = Math.max(1, Math.round(vw * scale));
      const th = Math.max(1, Math.round(vh * scale));
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, tw, th);
      const imageData = ctx.getImageData(0, 0, tw, th);
      const result = jsQR(imageData.data, tw, th, { inversionAttempts: 'dontInvert' });
      if (result?.data) handleDecoded(result.data);
    };

    void startCamera();

    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      stopStream();
    };
  }, [handleDecoded, stopStream]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);

    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = canvasRef.current ?? document.createElement('canvas');
      const maxDim = 1024;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const tw = Math.max(1, Math.round(img.width * scale));
      const th = Math.max(1, Math.round(img.height * scale));
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        URL.revokeObjectURL(url);
        return;
      }
      ctx.drawImage(img, 0, 0, tw, th);
      const data = ctx.getImageData(0, 0, tw, th);
      const decoded = jsQR(data.data, tw, th);
      URL.revokeObjectURL(url);
      if (decoded?.data) {
        handleDecoded(decoded.data);
      } else {
        setErrorMsg('No QR code found in that image. Try a clearer photo or paste the link.');
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setErrorMsg('Could not read that image file.');
    };
    img.src = url;
  };

  return (
    <div className="qr-scanner-panel">
      <div className="qr-scanner-viewport">
        <video
          ref={videoRef}
          className="qr-scanner-video"
          playsInline
          muted
          autoPlay
        />
        <canvas ref={canvasRef} className="qr-scanner-hidden-canvas" aria-hidden="true" />

        {status === 'scanning' && (
          <div className="qr-scanner-reticle" aria-hidden="true">
            <span className="qr-corner tl" />
            <span className="qr-corner tr" />
            <span className="qr-corner bl" />
            <span className="qr-corner br" />
            <span className="qr-scan-line" />
          </div>
        )}

        {status === 'starting' && (
          <div className="qr-scanner-overlay-msg">
            <Loader2 size={22} className="qr-spin" />
            <span>Starting camera…</span>
          </div>
        )}

        {status === 'error' && (
          <div className="qr-scanner-overlay-msg">
            <CameraOff size={24} />
            <span>{errorMsg || 'Camera unavailable.'}</span>
          </div>
        )}
      </div>

      {status !== 'error' && errorMsg && (
        <div className="journey-status-banner" style={{ marginTop: 0 }}>
          {errorMsg}
        </div>
      )}

      <p className="qr-scanner-hint">
        Point your camera at a friend&apos;s crew QR code.
      </p>

      <div className="qr-scanner-actions">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="qr-scanner-hidden-canvas"
          onChange={handleFileChange}
        />
        <button
          type="button"
          className="step2-paste-btn"
          onClick={() => fileInputRef.current?.click()}
        >
          <ImageUp size={15} />
          <span>Upload QR</span>
        </button>
        <button
          type="button"
          className="journey-ghost-btn"
          onClick={() => {
            stopStream();
            onCancel();
          }}
        >
          Type Link
        </button>
      </div>
    </div>
  );
}
