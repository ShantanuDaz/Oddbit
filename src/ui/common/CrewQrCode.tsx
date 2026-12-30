import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';

interface CrewQrCodeProps {
  value: string;
  size?: number;
  label?: string;
}

/**
 * High-contrast, responsive Storybook-styled QR code rendered on canvas
 * so mobile cameras can scan crew invite links quickly and reliably.
 */
export function CrewQrCode({ value, size = 180, label = 'Scan to join crew' }: CrewQrCodeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !value) return;
    let cancelled = false;
    setFailed(false);

    QRCode.toCanvas(canvas, value, {
      width: size,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#261b12',
        light: '#fffdf9',
      },
    }).catch(() => {
      if (!cancelled) setFailed(true);
    });

    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (failed) {
    return (
      <div className="crew-qr-fallback" role="img" aria-label={label}>
        QR unavailable — use the invite link below.
      </div>
    );
  }

  return (
    <div className="crew-qr-frame">
      <canvas
        ref={canvasRef}
        className="crew-qr-canvas"
        aria-label={label}
        style={{ width: size, height: size, maxWidth: '100%' }}
      />
    </div>
  );
}
