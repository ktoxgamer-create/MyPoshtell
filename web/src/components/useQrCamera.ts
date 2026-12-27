import type QrScanner from 'qr-scanner';
import { useEffect, useRef, useState, type RefObject } from 'react';

const cameraPossible = () => window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;

/** Reads QR codes from the camera into `video`. Returns why it can't, if so. */
export function useQrCamera(video: RefObject<HTMLVideoElement | null>, onCode: (text: string) => void, facing: 'environment' | 'user' = 'environment') {
  const [problem, setProblem] = useState<string | null>(cameraPossible() ? null : 'The camera needs a secure (https) connection.');
  const handler = useRef(onCode);
  handler.current = onCode;

  useEffect(() => {
    if (!cameraPossible()) return;
    let scanner: QrScanner | null = null;
    let cancelled = false;
    (async () => {
      const { default: Scanner } = await import('qr-scanner');
      if (cancelled || !video.current) return;
      scanner = new Scanner(video.current, ({ data }) => handler.current(data), {
        preferredCamera: facing,
        maxScansPerSecond: 6,
        returnDetailedScanResult: true,
      });
      try {
        await scanner.start();
        if (!cancelled) setProblem(null);
      } catch {
        if (!cancelled) setProblem("Couldn't open the camera. Allow camera access and try again.");
      }
    })();
    return () => {
      cancelled = true;
      scanner?.destroy();
    };
  }, [video, facing]);

  return problem;
}
