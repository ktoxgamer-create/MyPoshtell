// Types shared by the server and the web app. All timestamps are epoch milliseconds.

export type Role = 'resident' | 'admin' | 'gate';

export type PassTypeId = 'day_out' | 'night_out' | 'leave' | 'medical' | 'academic' | 'commuter';

export type PassStatus =
  | 'pending' // waiting for the office
  | 'approved' // can be used at the gate
  | 'rejected'
  | 'cancelled' // withdrawn by the resident
  | 'out' // resident has scanned out
  | 'returned' // resident has scanned back in
  | 'expired'; // never used before its return time

/** The mess menu for the week around today (GET /menu). Days that aren't published are left out. */
export interface Menu {
  /** By meal type, as "07:00". Empty until the first copy. */
  timings: Record<string, { start: string; end: string }>;
  days: { date: string; meals: { type: string; items: { name: string; veg: boolean | null }[] }[] }[];
  updatedAt: number | null;
}

/** How copying the menu from the original app goes, for the office (GET /admin/menu). */
export interface MenuStatus {
  triedAt: number | null;
  answeredAt: number | null;
  updatedAt: number | null;
  problem: string | null;
  /** "2026-12-31" */
  lastDay: string | null;
}

/** Where a resident stays, besides `unit` (the room number). Missing until the live database has run the current schema.sql. */
export interface Stay {
  tower?: string | null;
  bed?: string | null;
  /** "2026-08-03" */
  moveIn?: string | null;
  moveOut?: string | null;
}

export interface Me extends Stay {
  id: number;
  name: string;
  username: string;
  role: Role;
  unit: string | null;
  mustChangePassword: boolean;
  /** Profile picture as a data: URL, or null. */
  avatar: string | null;
  // The next four are missing until the live database has run the current schema.sql.
  phone?: string | null;
  parentPhone?: string | null;
  createdAt?: number;
  /** Residents only: their hostel application, for the home page. Fees in rupees. */
  application?: { no: string; year: number; fees: { hostel?: number; deposit?: number; mess?: number } | null };
}

export interface Person {
  id: number;
  name: string;
  unit: string | null;
  phone: string | null;
  parentPhone: string | null;
}

export interface Pass {
  id: number;
  passNo: string | null;
  type: PassTypeId;
  destination: string;
  purpose: string;
  outAt: number;
  returnBy: number;
  status: PassStatus;
  actualOutAt: number | null;
  actualInAt: number | null;
  remarks: string | null;
  /** As entered on the request; when empty, the resident's parentPhone is the contact. */
  emergencyContact: string | null;
  // The next three are missing until the live database has run the current schema.sql.
  /** The parent's step is a placeholder: it turns APPROVED when the office approves. NA: this pass type has none. */
  parentApproval?: 'NA' | 'PENDING' | 'APPROVED';
  parentApprovalOn?: number | null;
  /** The code on the generated pass; only in the resident's own list. */
  passCode?: string;
  decidedAt: number | null;
  decidedBy: string | null;
  createdAt: number;
  resident: Person;
}

export interface Movement {
  id: number;
  direction: 'out' | 'in';
  at: number;
  passId: number;
  passNo: string | null;
  passType: PassTypeId;
  returnBy: number;
  late: boolean;
  /** Gate name, or "Marked by <admin>" for manual entries. */
  via: string;
  resident: Person;
}

export interface UserRecord extends Stay {
  id: number;
  name: string;
  username: string;
  role: Role;
  unit: string | null;
  phone: string | null;
  parentPhone: string | null;
  active: boolean;
  mustChangePassword: boolean;
  createdAt: number;
}

/** The rotating QR a resident shows at the gate. */
export interface PassCode {
  qr: string;
  short: string;
  expiresInMs: number;
  periodMs: number;
}

export interface GateActivity {
  movements: Movement[];
  outNow: number;
  overdue: number;
}

export interface AdminSummary {
  pending: number;
  out: number;
  overdue: number;
  upcoming: number;
}

export interface ScanResult {
  pass: Pass;
  direction: 'out' | 'in';
  /** The resident's profile picture, if they added one. */
  avatar: string | null;
}

/** The rotating QR on the gate's screen, which residents scan. */
export interface GateCode {
  qr: string;
  expiresInMs: number;
  periodMs: number;
}

export interface NewPassInput {
  type: PassTypeId;
  destination: string;
  purpose: string;
  outAt: number;
  returnBy: number;
  emergencyContact?: string;
}
