import { Plus } from 'lucide-react';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { PASS_TYPES, checkPassTimes, passType } from '../../../../shared/rules.ts';
import type { PassTypeId } from '../../../../shared/types.ts';
import { errorMessage, post } from '../../api.ts';
import { Select } from '../../components/Select.tsx';
import { fieldDate, fieldTime, fromInputValue, returnFor, toInputValue } from '../../time.ts';
import { useToast } from '../../toast.tsx';
import { useResident } from './ResidentLayout.tsx';

const TYPE_OPTIONS = PASS_TYPES.map((t) => ({ value: t.id, label: t.label }));
const H = 3_600_000;

export function NewPass() {
  const { reload } = useResident();
  const navigate = useNavigate();
  const toast = useToast();

  const [type, setType] = useState<PassTypeId>('day_out');
  const [out, setOut] = useState(() => toInputValue(Date.now() + H));
  const [ret, setRet] = useState(() => returnFor('day_out', toInputValue(Date.now() + H), toInputValue(Date.now() + 5 * H)));
  const [destination, setDestination] = useState('');
  const [purpose, setPurpose] = useState('');
  const [emergency, setEmergency] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const outAt = fromInputValue(out);
  const returnBy = fromInputValue(ret);
  // These work out the return date themselves, so only the time is asked.
  const timeOnly = type === 'day_out' || type === 'night_out' || type === 'commuter';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!destination.trim()) return setError('Destination is required');
    if (!purpose.trim()) return setError('Reason is required');
    const problem = checkPassTimes(type, outAt, returnBy, Date.now());
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await post('/passes', { type, destination, purpose, outAt, returnBy, emergencyContact: emergency.trim() || undefined });
      toast('Gate pass requested');
      await reload();
      navigate('/passes');
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form className="w-card w-form" onSubmit={submit} noValidate>
      <Field label="Pass type" htmlFor="pass-type" required>
        <Select
          id="pass-type"
          value={type}
          options={TYPE_OPTIONS}
          onChange={(next) => {
            setType(next);
            setRet(returnFor(next, out, ret));
            setError(null);
          }}
        />
        <small>{passType(type).hint}</small>
      </Field>

      <Field label="Going out" htmlFor="out-at" required>
        <PickerInput
          id="out-at"
          type="datetime-local"
          value={out}
          min={toInputValue(Date.now())}
          text={fieldDate(outAt)}
          onChange={(value) => {
            setOut(value);
            setRet(returnFor(type, value, ret));
          }}
        />
      </Field>

      <Field label={timeOnly ? `Return time (${ret.slice(0, 10) === out.slice(0, 10) ? 'same day' : 'next day'})` : 'Returning'} htmlFor="return-by" required>
        <PickerInput
          id="return-by"
          type={timeOnly ? 'time' : 'datetime-local'}
          value={timeOnly ? ret.slice(11) : ret}
          min={timeOnly ? undefined : out}
          text={timeOnly ? fieldTime(returnBy) : fieldDate(returnBy)}
          onChange={(value) => setRet(timeOnly ? returnFor(type, out, `${ret.slice(0, 10)}T${value}`) : value)}
        />
      </Field>

      <Field label="Destination" htmlFor="destination" required>
        <input
          id="destination"
          className="w-input"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
          placeholder="Where are you going?"
          maxLength={80}
          autoComplete="off"
        />
      </Field>

      <Field label="Reason" htmlFor="purpose" required>
        <textarea
          id="purpose"
          className="w-input"
          rows={3}
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
          placeholder="Reason for leave"
          maxLength={120}
        />
      </Field>

      <Field label="Emergency contact (optional)" htmlFor="emergency">
        <input
          id="emergency"
          className="w-input"
          value={emergency}
          onChange={(e) => setEmergency(e.target.value)}
          placeholder="Leave blank to use your parent's mobile"
          inputMode="tel"
          maxLength={24}
          autoComplete="off"
        />
      </Field>

      {error && <p className="w-error">{error}</p>}
      <button type="submit" className="w-btn primary" disabled={busy}>
        {!busy && <Plus size={16} />}
        {busy ? 'Submitting…' : 'Request Gate Pass'}
      </button>
    </form>
  );
}

function Field({ label, htmlFor, required, children }: { label: string; htmlFor: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="w-field">
      <label htmlFor={htmlFor}>
        {label}
        {required && <i> *</i>}
      </label>
      {children}
    </div>
  );
}

/** Shows the date in words; tapping it opens the browser's own picker, which sits invisibly on top. */
function PickerInput(props: { id: string; type: 'datetime-local' | 'time'; value: string; min?: string; text: string; onChange: (value: string) => void }) {
  const { id, type, value, min, text, onChange } = props;
  const input = useRef<HTMLInputElement>(null);
  const open = () => {
    try {
      input.current?.showPicker();
    } catch {
      // Older browsers open the picker when the field itself is tapped.
    }
  };
  return (
    <span className="w-input w-picker">
      {text}
      <input ref={input} id={id} type={type} value={value} min={min} onClick={open} onChange={(e) => e.target.value && onChange(e.target.value)} />
    </span>
  );
}
