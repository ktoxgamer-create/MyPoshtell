// Dates as the Android app writes them.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const pad = (n: number) => String(n).padStart(2, '0');

/** "09:05 AM" */
export function clock(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours() % 12 || 12)}:${pad(d.getMinutes())} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}

/** "6 Dec 2026" */
export function longDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "6 Dec 26 | 9:05 AM" */
export function tileDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${pad(d.getFullYear() % 100)} | ${clock(ms).replace(/^0/, '')}`;
}

/** "6 Dec, 09:05 AM" */
export function shortDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${clock(ms)}`;
}

/** "6 Dec 2026, 09:05 AM" */
export const fullDate = (ms: number) => `${longDate(ms)}, ${clock(ms)}`;

/** "Sun, 6 Dec 2026  •  09:05 AM" */
export const stepDate = (ms: number) => `${DAYS[new Date(ms).getDay()]}, ${longDate(ms)}  •  ${clock(ms)}`;

/** "Dec 6, 26" */
export function statDate(ms: number): string {
  const d = new Date(ms);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${pad(d.getFullYear() % 100)}`;
}

/** "06/12/2026" */
export function slashDate(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}
