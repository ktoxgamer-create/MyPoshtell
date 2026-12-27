import { useState, type FormEvent } from 'react';
import type { Me, Stay, UserRecord } from '../../../shared/types.ts';
import { errorMessage, post } from '../api.ts';
import { useSession } from '../session.tsx';
import { hasStay } from '../stay.ts';
import { useToast } from '../toast.tsx';

export interface StayValues {
  tower: string;
  unit: string;
  bed: string;
  moveIn: string;
  moveOut: string;
}

export const stayValues = (user?: Stay & { unit: string | null }): StayValues => ({
  tower: user?.tower ?? '',
  unit: user?.unit ?? '',
  bed: user?.bed ?? '',
  moveIn: user?.moveIn ?? '',
  moveOut: user?.moveOut ?? '',
});

/** What to send: only the room while the database doesn't have the other fields yet. */
export const stayBody = (values: StayValues, full: boolean): Partial<StayValues> => (full ? values : { unit: values.unit });

interface Props {
  values: StayValues;
  onChange: (values: StayValues) => void;
  /** False while the database only has the room. */
  full: boolean;
}

/** Tower, room, bed, move-in and move-out. */
export function StayFields({ values, onChange, full }: Props) {
  const text = (key: 'tower' | 'unit' | 'bed', label: string, placeholder: string) => (
    <label className="field">
      <span>{label}</span>
      <input className="input" value={values[key]} onChange={(e) => onChange({ ...values, [key]: e.target.value })} placeholder={placeholder} maxLength={24} autoComplete="off" />
    </label>
  );
  const date = (key: 'moveIn' | 'moveOut', label: string) => (
    <label className="field">
      <span>{label}</span>
      <input
        className="input"
        type="date"
        value={values[key]}
        min={key === 'moveOut' ? values.moveIn || undefined : undefined}
        onChange={(e) => onChange({ ...values, [key]: e.target.value })}
      />
    </label>
  );
  if (!full) return text('unit', 'Room no.', 'e.g. 312');
  return (
    <>
      <div className="field-row three">
        {text('tower', 'Tower', 'Tower - 5')}
        {text('unit', 'Room no.', '312')}
        {text('bed', 'Bed no.', 'C')}
      </div>
      <div className="field-row">
        {date('moveIn', 'Move-in')}
        {date('moveOut', 'Move-out')}
      </div>
    </>
  );
}

/** People can change their own details; the database must have run the current schema.sql. */
export const canEditDetails = (user: Me | UserRecord) => user.role !== 'gate' && hasStay(user);

/** The signed-in person's own details. */
export function MyDetailsForm({ onDone }: { onDone: () => void }) {
  const { user, setUser } = useSession();
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [parentPhone, setParentPhone] = useState(user.parentPhone ?? '');
  const [stay, setStay] = useState(stayValues(user));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const resident = user.role === 'resident';

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await post<{ user: Me }>('/auth/profile', resident ? { name, phone, parentPhone, ...stay } : { name, phone });
      setUser(res.user);
      toast('Your details are saved.');
      onDone();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form className="card form" onSubmit={(e) => void save(e)}>
      <label className="field">
        <span>Full name</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" required />
      </label>
      {resident && <StayFields values={stay} onChange={setStay} full />}
      <label className="field">
        <span>Phone</span>
        <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={24} autoComplete="tel" />
      </label>
      {resident && (
        <label className="field">
          <span>Parent's mobile</span>
          <input className="input" value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} inputMode="tel" maxLength={24} autoComplete="off" />
        </label>
      )}
      {error && <p className="form-error">{error}</p>}
      <div className="btn-row">
        <button type="button" className="btn btn-quiet" onClick={onDone}>
          Cancel
        </button>
        <button className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}
