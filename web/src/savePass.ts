// "Download Gate Pass": draws the pass as a picture and saves it.

import { registerPlugin } from '@capacitor/core';
import QRCode from 'qrcode';
import { passType } from '../../shared/rules.ts';
import type { Pass } from '../../shared/types.ts';
import { fullDate } from './pages/android/format.ts';
import { isApp } from './platform.ts';

/** Implemented in android/…/GalleryPlugin.java. */
const Gallery = registerPlugin<{ save(options: { name: string; data: string }): Promise<void> }>('Gallery');

async function drawPass(pass: Pass, code: string): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1240;
  const c = canvas.getContext('2d')!;
  const text = (value: string, y: number, size: number, weight: number, color: string) => {
    c.font = `${weight} ${size}px Poppins, sans-serif`;
    c.fillStyle = color;
    c.fillText(value, 450, y, 800);
  };
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = '#FF7538';
  c.fillRect(0, 0, canvas.width, 24);
  c.textAlign = 'center';
  text('My Poshtell', 110, 40, 600, '#FF7538');
  text(passType(pass.type).label, 180, 46, 600, '#374151');
  text([pass.passNo, `#GP-${pass.id}`].filter(Boolean).join('  •  '), 232, 28, 400, '#6B7280');
  const qr = document.createElement('canvas');
  await QRCode.toCanvas(qr, code, { width: 560, margin: 1, errorCorrectionLevel: 'M' });
  c.drawImage(qr, 170, 270, 560, 560);
  text(pass.resident.name, 900, 40, 600, '#374151');
  if (pass.resident.unit) text(pass.resident.unit, 946, 28, 400, '#6B7280');
  text(`Out: ${fullDate(pass.outAt)}`, 1010, 30, 500, '#374151');
  text(`Return by: ${fullDate(pass.returnBy)}`, 1058, 30, 500, '#374151');
  text(pass.destination, 1106, 28, 400, '#6B7280');
  text('Show this QR code at the security desk.', 1180, 26, 400, '#9CA3AF');
  return canvas;
}

/** Saves to the phone's gallery in the Android app, and as a download on the web. */
export async function savePass(pass: Pass, code: string): Promise<void> {
  const canvas = await drawPass(pass, code);
  const name = `gate-pass-${pass.id}.png`;
  const url = canvas.toDataURL('image/png');
  if (isApp) return Gallery.save({ name, data: url.slice(url.indexOf(',') + 1) });
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
}
