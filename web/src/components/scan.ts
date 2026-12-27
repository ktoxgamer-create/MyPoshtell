// Turning a scanned or typed code into an exit or a return.

import type { ScanResult } from '../../../shared/types.ts';
import { ApiError, post } from '../api.ts';

/** Does this look like the QR of one of our passes? */
export const isPassCode = (text: string) => text.startsWith('MPPASS:') || text.startsWith('MPFIX:');

/** What a code would do, without doing it. Null on a server that can't tell (an older schema.sql). */
export async function lookUp(code: string): Promise<ScanResult | null> {
  try {
    return await post<ScanResult>('/gate/lookup', { code });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404 && err.message === 'Not found') return null;
    throw err;
  }
}

export const recordScan = (code: string, direction?: 'out' | 'in') => post<ScanResult>('/gate/scan', { code, direction });
