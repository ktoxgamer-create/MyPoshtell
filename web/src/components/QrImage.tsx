import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

/** A QR code that fills its box. */
export function QrImage({ text, dark = '#1F1A17', className }: { text: string | null; dark?: string; className?: string }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    if (!text) return;
    let stopped = false;
    void QRCode.toString(text, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark, light: '#FFFFFF' } }).then((s) => {
      if (!stopped) setSvg(s);
    });
    return () => {
      stopped = true;
    };
  }, [text, dark]);
  return <div className={className} role="img" aria-label="QR code" dangerouslySetInnerHTML={{ __html: svg }} />;
}
